import crypto from 'node:crypto';

// =========================================================================
// HUNTER X — Module 2: Intelligent Status & WAF Gate + Soft-404 Baseline
//
// Core Rules:
// - NEVER treat HTTP 403 as proof of vulnerability OR proof of security.
// - NEVER treat HTTP 200 alone as proof of sensitive content access.
// - NEVER issue Confirmed findings when blocked, rate-limited, or CAPTCHA-gated.
// - Always classify assets into canonical states:
//   Accessible | Restricted | Rate Limited | Protected | Unknown | Requires Manual Review
// =========================================================================

export const ASSET_STATES = {
  ACCESSIBLE: 'Accessible',
  RESTRICTED: 'Restricted',
  RATE_LIMITED: 'Rate Limited',
  PROTECTED: 'Protected',
  UNKNOWN: 'Unknown',
  REQUIRES_MANUAL_REVIEW: 'Requires Manual Review'
};

const CAPTCHA_BOT_SIGNATURES = [
  { name: 'Cloudflare Challenge / Turnstile', pattern: /cf-browser-verification|challenges\.cloudflare\.com|just a moment\.\.\.|__cf_chl_opt|cf-turnstile/i },
  { name: 'Google reCAPTCHA', pattern: /g-recaptcha|www\.google\.com\/recaptcha|recaptcha\/api\.js/i },
  { name: 'hCaptcha', pattern: /h-captcha|js\.hcaptcha\.com/i },
  { name: 'Imperva / Incapsula Bot Gate', pattern: /_incapsula_resource|incapsula incident id/i },
  { name: 'Akamai Bot Manager', pattern: /akamai.*access denied|_abck/i },
  { name: 'DataDome Anti-Bot', pattern: /datadome\.co|geo\.captcha-delivery\.com/i },
  { name: 'AWS WAF Captcha', pattern: /awswaf|captcha\.awswaf\.com/i },
  { name: 'Generic Human Verification', pattern: /verify you are human|are you a robot|bot protection|human verification required/i }
];

const WAF_HEADER_SIGNATURES = [
  { name: 'Cloudflare WAF/CDN', check: (h) => Boolean(h['cf-ray'] || /cloudflare/i.test(h.server || '')) },
  { name: 'AWS CloudFront / WAF', check: (h) => Boolean(h['x-amz-cf-id'] || h['x-amzn-requestid'] && /awselb|cloudfront/i.test(h.via || h.server || '')) },
  { name: 'Akamai Edge/WAF', check: (h) => Boolean(h['x-akamai-transformed'] || /akamai/i.test(h.server || h.via || '')) },
  { name: 'Imperva / Incapsula WAF', check: (h) => Boolean(h['x-cdn'] === 'Imperva' || h['x-iinfo']) },
  { name: 'Sucuri CloudProxy WAF', check: (h) => Boolean(h['x-sucuri-id'] || /sucuri/i.test(h.server || '')) },
  { name: 'Fastly CDN', check: (h) => Boolean(h['x-served-by'] && /cache-/i.test(h['x-served-by'])) || /fastly/i.test(h.via || '') },
  { name: 'F5 BIG-IP ASM', check: (h) => Boolean(h['x-wa-info'] || /big-ip|bigip/i.test(h.server || '')) },
  { name: 'ModSecurity', check: (h) => /mod_security|modsecurity/i.test(h.server || '') }
];

export function detectWafAndBotChallenge(response) {
  const headers = response?.headers || {};
  const body = String(response?.body || '');
  const wafMatches = WAF_HEADER_SIGNATURES.filter((sig) => sig.check(headers)).map((s) => s.name);
  const captchaMatches = CAPTCHA_BOT_SIGNATURES.filter((sig) => sig.pattern.test(body)).map((s) => s.name);
  const hasWafBlockBody =
    (response?.status === 403 || response?.status === 406 || response?.status === 429 || response?.status === 503) &&
    (/access denied|request blocked|web application firewall|attention required|ray id:/i.test(body) || wafMatches.length > 0);

  return {
    wafDetected: wafMatches.length > 0,
    wafNames: wafMatches,
    captchaDetected: captchaMatches.length > 0,
    captchaNames: captchaMatches,
    likelyWafBlocked: hasWafBlockBody || captchaMatches.length > 0
  };
}

export function hashBodyNormalized(body) {
  const clean = String(body || '')
    .replace(/\b[0-9a-f]{8,}\b/gi, '<hex>')
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[.\dZ+-]*/g, '<ts>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12000);
  return crypto.createHash('sha256').update(clean).digest('hex').slice(0, 16);
}

export async function captureSoft404Baseline(httpClient) {
  const probePath = `/__hunterx_soft404_check_${crypto.randomBytes(6).toString('hex')}`;
  const res = await httpClient.request(probePath, { method: 'GET', readBody: true, bypassRobots: true });
  if (!res.ok) {
    return { captured: false, status: res.status || 0, reason: res.error || res.reason };
  }
  const isSpaFallback = res.status === 200 && (res.contentType.includes('text/html') || /<!doctype html|<html/i.test(res.body));
  return {
    captured: true,
    probePath,
    status: res.status,
    contentType: res.contentType,
    bodyLength: res.body.length,
    bodyHash: hashBodyNormalized(res.body),
    isSpaFallback
  };
}

export function isLikelySoft404(response, soft404Baseline) {
  if (!soft404Baseline?.captured || !response?.ok) return false;
  if (response.status === 404 || response.status === 410) return true;
  if (soft404Baseline.status !== response.status) return false;

  // Fix HEAD vs GET Soft-404 comparison: HEAD responses have empty body, so match SPA HTML Content-Type & Content-Length!
  if (String(response.method || '').toUpperCase() === 'HEAD') {
    if (soft404Baseline.isSpaFallback && response.status === 200 && response.contentType.includes('text/html')) {
      const hdrLen = Number(response.headers?.['content-length'] || 0);
      if (hdrLen === 0) return true;
      const lenDiff = Math.abs(hdrLen - soft404Baseline.bodyLength);
      if (soft404Baseline.bodyLength > 0 && lenDiff / soft404Baseline.bodyLength < 0.08) {
        return true;
      }
    }
    return false;
  }

  const h = hashBodyNormalized(response.body);
  if (h && h === soft404Baseline.bodyHash) return true;

  // For SPAs returning HTTP 200 index.html on unknown routes, compare content-type & near-identical length
  if (soft404Baseline.isSpaFallback && response.status === 200 && response.contentType.includes('text/html')) {
    const lenDiff = Math.abs(response.body.length - soft404Baseline.bodyLength);
    if (soft404Baseline.bodyLength > 0 && lenDiff / soft404Baseline.bodyLength < 0.05) {
      return true;
    }
  }
  return false;
}

export function classifyResponseStatusGate(response, soft404Baseline = null) {
  if (!response || response.skipped) {
    return {
      state: ASSET_STATES.UNKNOWN,
      httpStatus: response?.status || 0,
      shouldHaltProbing: false,
      allowConfirmedFindings: false,
      soft404: false,
      waf: { wafDetected: false, wafNames: [], captchaDetected: false, captchaNames: [], likelyWafBlocked: false },
      rationale: response?.reason === 'robots_disallowed'
        ? 'Path disallowed by robots.txt — respected and skipped.'
        : response?.reason === 'out_of_scope'
          ? 'URL is outside authorized scope — skipped.'
          : response?.haltReason || 'Request skipped or unreachable.'
    };
  }

  if (!response.ok || response.status === 0) {
    return {
      state: ASSET_STATES.UNKNOWN,
      httpStatus: 0,
      shouldHaltProbing: false,
      allowConfirmedFindings: false,
      soft404: false,
      waf: { wafDetected: false, wafNames: [], captchaDetected: false, captchaNames: [], likelyWafBlocked: false },
      rationale: response.error || 'No HTTP response received.'
    };
  }

  const status = response.status;
  const waf = detectWafAndBotChallenge(response);
  const soft404 = isLikelySoft404(response, soft404Baseline);

  // 1. CAPTCHA / Bot Protection Challenge -> Protected + Halt!
  if (waf.captchaDetected) {
    return {
      state: ASSET_STATES.PROTECTED,
      httpStatus: status,
      shouldHaltProbing: true,
      allowConfirmedFindings: false,
      soft404: false,
      waf,
      rationale: `CAPTCHA / Bot Protection detected (${waf.captchaNames.join(', ')}). Automated probing halted cleanly; requires manual authorized review.`
    };
  }

  // 2. 429 Rate Limited -> Halt immediately!
  if (status === 429) {
    const retryAfter = response.headers['retry-after'] || 'unspecified';
    return {
      state: ASSET_STATES.RATE_LIMITED,
      httpStatus: status,
      shouldHaltProbing: true,
      allowConfirmedFindings: false,
      soft404: false,
      waf,
      rationale: `HTTP 429 Rate Limited (Retry-After: ${retryAfter}). Halting further probing to respect target availability.`
    };
  }

  // 3. 401 Unauthorized -> Restricted (auth boundary working)
  if (status === 401) {
    return {
      state: ASSET_STATES.RESTRICTED,
      httpStatus: status,
      shouldHaltProbing: false,
      allowConfirmedFindings: false,
      soft404: false,
      waf,
      rationale: 'HTTP 401 Unauthorized — authentication required. No bypass attempted.'
    };
  }

  // 4. 403 Forbidden -> Protected (if WAF) or Restricted (NEVER proof of vulnerability or safety!)
  if (status === 403) {
    return {
      state: waf.likelyWafBlocked ? ASSET_STATES.PROTECTED : ASSET_STATES.RESTRICTED,
      httpStatus: status,
      shouldHaltProbing: waf.likelyWafBlocked,
      allowConfirmedFindings: false,
      soft404: false,
      waf,
      rationale: waf.likelyWafBlocked
        ? `HTTP 403 with WAF block signature (${waf.wafNames.join(', ') || 'WAF'}). Not proof of vulnerability or security; automated probing paused.`
        : 'HTTP 403 Forbidden — access restricted. HTTP 403 alone is neither proof of a vulnerability nor proof of complete security.'
    };
  }

  // 5. 404 / 410 or Soft-404
  if (status === 404 || status === 410 || soft404) {
    return {
      state: soft404 && status === 200 ? ASSET_STATES.REQUIRES_MANUAL_REVIEW : ASSET_STATES.UNKNOWN,
      httpStatus: status,
      shouldHaltProbing: false,
      allowConfirmedFindings: false,
      soft404: true,
      waf,
      rationale: soft404 && status === 200
        ? 'HTTP 200 matches SPA Soft-404 baseline — NOT evidence of a real resource or sensitive exposure.'
        : `HTTP ${status} Not Found.`
    };
  }

  // 6. 301 / 302 / 307 / 308 Redirect
  if (status >= 300 && status < 400) {
    const location = response.headers.location || '';
    return {
      state: ASSET_STATES.ACCESSIBLE,
      httpStatus: status,
      redirectLocation: location,
      shouldHaltProbing: false,
      allowConfirmedFindings: true,
      soft404: false,
      waf,
      rationale: `HTTP ${status} Redirect → ${location || '(no Location header)'}.`
    };
  }

  // 7. 5xx Server Errors -> Requires Manual Review (do not auto-confirm exploitability!)
  if (status >= 500) {
    return {
      state: ASSET_STATES.REQUIRES_MANUAL_REVIEW,
      httpStatus: status,
      shouldHaltProbing: waf.likelyWafBlocked,
      allowConfirmedFindings: false,
      soft404: false,
      waf,
      rationale: `HTTP ${status} Server Error observed — requires manual investigation; does not confirm exploitability by itself.`
    };
  }

  // 8. 200 OK (and 2xx) -> Accessible (NOT automatic proof of sensitive data exposure!)
  if (status >= 200 && status < 300) {
    return {
      state: ASSET_STATES.ACCESSIBLE,
      httpStatus: status,
      shouldHaltProbing: false,
      allowConfirmedFindings: true,
      soft404: false,
      waf,
      rationale: `HTTP ${status} Accessible (${response.contentType || 'unknown content-type'}, ${response.body.length} bytes). HTTP 200 alone does not prove sensitive exposure without content verification.`
    };
  }

  return {
    state: ASSET_STATES.REQUIRES_MANUAL_REVIEW,
    httpStatus: status,
    shouldHaltProbing: false,
    allowConfirmedFindings: false,
    soft404: false,
    waf,
    rationale: `Uncommon HTTP ${status} status — requires manual review.`
  };
}

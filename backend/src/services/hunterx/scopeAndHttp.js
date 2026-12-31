import dns from 'node:dns/promises';
import net from 'node:net';
import { assertValidPublicHttpsTarget, isSharedPaasHostname } from '../websiteScanner.js';

// =========================================================================
// HUNTER X — Module 0 & 9: Authorization, Scope Guard, Robots.txt & Resource Manager
// Strictly defensive, non-destructive, rate-limited, same-scope enforced.
// =========================================================================

export const ALLOWED_READ_ONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const DEFAULT_RESOURCE_POLICY = {
  maxRequests: 28,
  maxConcurrency: 2,
  minDelayMs: 120,
  requestTimeoutMs: 8000,
  maxBodyBytes: 180 * 1024,
  respectRobotsTxt: true,
  haltOnRateLimitOrWaf: true,
  strictHostOnly: true,
  readOnlyEnforced: true,
  maxConsecutive5xx: 2,
  maxLatencyMs: 5000,
  userAgent: 'CyberShieldAI-HunterX-DefensiveAuditor/2.0'
};

const SENSITIVE_HEADER_NAMES = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'x-api-key',
  'x-auth-token',
  'x-access-token',
  'x-session-token',
  'x-csrf-token'
]);

export function redactSetCookieValue(rawCookie) {
  return String(rawCookie || '').replace(/^([^=;\r\n]+)=([^;\r\n]*)/, '$1=[REDACTED_COOKIE]');
}

export function redactHeadersMap(headers = {}) {
  const safe = {};
  for (const [rawKey, rawVal] of Object.entries(headers || {})) {
    const k = String(rawKey).toLowerCase();
    if (k === 'set-cookie') {
      safe[k] = Array.isArray(rawVal)
        ? rawVal.map(redactSetCookieValue)
        : redactSetCookieValue(rawVal);
    } else if (SENSITIVE_HEADER_NAMES.has(k)) {
      safe[k] = '[REDACTED_HEADER]';
    } else {
      safe[k] = redactSensitiveEvidence(String(rawVal ?? ''));
    }
  }
  return safe;
}

export function redactSensitiveEvidence(input) {
  let text = String(input || '');
  if (!text) return '';
  // Mask JWTs
  text = text.replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g, '[REDACTED_JWT]');
  // Mask known API key prefixes (AWS, GCP, OpenAI, Stripe, GitHub)
  text = text.replace(/\b(?:AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|pk_live_[A-Za-z0-9]{16,})\b/g, '[REDACTED_API_KEY]');
  // Mask Authorization Bearer / Basic credentials
  text = text.replace(/(Authorization\s*:\s*)([^\r\n]+)/gi, '$1[REDACTED_AUTH]');
  text = text.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 [REDACTED_TOKEN]');
  // Mask Cookie / Set-Cookie raw values while preserving cookie names and flags
  text = text.replace(/(Set-Cookie\s*:\s*[A-Za-z0-9_.-]+=)([^;\r\n]+)/gi, '$1[REDACTED_COOKIE]');
  text = text.replace(/(Cookie\s*:\s*)([^\r\n]+)/gi, '$1[REDACTED_COOKIE_HEADER]');
  // Mask key=value secret/password/token/api_key patterns
  text = text.replace(/\b(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|session[_-]?id|token)\s*[:=]\s*["']?[^"'\s;,&|]{3,}["']?/gi, '$1=[REDACTED]');
  // Mask personal email addresses (preserve obvious RFC/placeholder security@example or mailto:security@ disclosures? No — redact all emails except @yourdomain.com / @example.com)
  text = text.replace(/\b[A-Za-z0-9._%+-]+@(?!example\.(?:com|org|net)\b|yourdomain\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/gi, '[REDACTED_EMAIL]');
  // Mask phone-like international numbers (+XXX XXXXXXX+)
  text = text.replace(/\+\d{1,3}[\s-]?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g, '[REDACTED_PHONE]');
  // Mask credit-card-like 13-19 digit sequences separated by spaces/dashes
  text = text.replace(/\b(?:\d[ -]?){13,19}\b/g, (m) => (m.replace(/\D/g, '').length >= 13 && m.replace(/\D/g, '').length <= 19 ? '[REDACTED_CARD]' : m));
  return text;
}

function getRootDomain(hostname) {
  const parts = String(hostname || '').toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return hostname.toLowerCase();
  const multiTlds = new Set(['edu.iq', 'gov.iq', 'com.iq', 'org.iq', 'net.iq', 'co.uk', 'ac.uk', 'com.au', 'org.uk']);
  const lastTwo = parts.slice(-2).join('.');
  if (multiTlds.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

export function validateAuthorizedScope({
  url,
  authorized,
  strictHostOnly = true,
  allowedSubdomains = [],
  allowLocalLabForTests = false
}) {
  if (authorized !== true) {
    const err = new Error('Explicit written authorization confirmation is required before starting HUNTER X.');
    err.statusCode = 400;
    throw err;
  }

  let trimmed = String(url || '').trim();
  if (!trimmed) {
    const err = new Error('Target URL is required.');
    err.statusCode = 400;
    throw err;
  }

  const normalizedAllowlist = [...new Set((Array.isArray(allowedSubdomains) ? allowedSubdomains : [])
    .map((h) => String(h || '').trim().toLowerCase().replace(/\.+$/, ''))
    .filter(Boolean))];

  // Only programmatic local lab tests may target loopback HTTP; public API always enforces public HTTPS + SSRF defense
  if (allowLocalLabForTests && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(trimmed)) {
    const parsed = new URL(trimmed);
    const baseOrigin = `${parsed.protocol}//${parsed.host}`;
    return {
      targetUrl: `${baseOrigin}/`,
      origin: baseOrigin,
      hostname: parsed.hostname.toLowerCase(),
      port: parsed.port || (parsed.protocol === 'https:' ? '443' : '80'),
      protocol: parsed.protocol,
      rootDomain: parsed.hostname.toLowerCase(),
      sharedPaasSuffix: null,
      strictHostOnly: true,
      allowedSubdomains: normalizedAllowlist,
      isLocalLab: true
    };
  }

  const { hostname, targetUrl } = assertValidPublicHttpsTarget(trimmed);
  const rootDomain = getRootDomain(hostname);
  const sharedPaasSuffix = isSharedPaasHostname(hostname);

  return {
    targetUrl,
    origin: `https://${hostname}`,
    hostname,
    port: '443',
    protocol: 'https:',
    rootDomain,
    sharedPaasSuffix,
    strictHostOnly: strictHostOnly !== false,
    allowedSubdomains: normalizedAllowlist,
    isLocalLab: false
  };
}

export function isHostInAuthorizedScope(candidateHost, scope) {
  const h = String(candidateHost || '').toLowerCase().replace(/\.+$/, '');
  if (!h || !scope?.hostname) return false;
  if (h === scope.hostname) return true;
  if (Array.isArray(scope.allowedSubdomains) && scope.allowedSubdomains.includes(h)) return true;
  if (scope.isLocalLab) return h === scope.hostname;
  // Strict exact-host lock (default) prevents expanding scans into unauthorized subdomains!
  if (scope.strictHostOnly !== false) return false;
  // On shared PaaS (*.onrender.com, *.herokuapp.com), NEVER expand scope to sibling tenants!
  if (scope.sharedPaasSuffix) return h === scope.hostname;
  return h === scope.rootDomain || h.endsWith(`.${scope.rootDomain}`);
}

export function isUrlInAuthorizedScope(rawUrl, scope) {
  try {
    const parsed = new URL(rawUrl, scope.targetUrl);
    if (!scope.isLocalLab && parsed.protocol !== 'https:') return false;
    if (scope.isLocalLab && parsed.origin !== scope.origin) return false;
    return isHostInAuthorizedScope(parsed.hostname, scope);
  } catch {
    return false;
  }
}

export function parseRobotsTxt(rawText) {
  const text = String(rawText || '');
  const disallow = [];
  const allow = [];
  const sitemaps = [];
  let inApplicableGroup = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();

    if (key === 'user-agent') {
      const ua = val.toLowerCase();
      inApplicableGroup = ua === '*' || ua.includes('cybershield') || ua.includes('hunterx');
    } else if (key === 'sitemap' && val) {
      sitemaps.push(val);
    } else if (inApplicableGroup && key === 'disallow' && val) {
      disallow.push(val);
    } else if (inApplicableGroup && key === 'allow' && val) {
      allow.push(val);
    }
  }

  return {
    disallow: [...new Set(disallow)],
    allow: [...new Set(allow)],
    sitemaps: [...new Set(sitemaps)]
  };
}

export function isPathAllowedByRobots(pathname, robotsPolicy) {
  if (!robotsPolicy || !Array.isArray(robotsPolicy.disallow) || robotsPolicy.disallow.length === 0) {
    return true;
  }
  const p = String(pathname || '/');
  // Longest-match wins between Allow and Disallow (RFC 9309)
  let longestDisallow = -1;
  let longestAllow = -1;

  for (const rule of robotsPolicy.disallow) {
    if (rule === '/') {
      longestDisallow = Math.max(longestDisallow, 1);
    } else if (p.startsWith(rule)) {
      longestDisallow = Math.max(longestDisallow, rule.length);
    }
  }
  for (const rule of robotsPolicy.allow || []) {
    if (p.startsWith(rule)) {
      longestAllow = Math.max(longestAllow, rule.length);
    }
  }
  if (longestDisallow === -1) return true;
  return longestAllow >= longestDisallow;
}

function isPrivateIp(ip) {
  if (net.isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (net.isIP(ip) === 6) {
    const l = ip.toLowerCase();
    return l === '::1' || l === '::' || l.startsWith('fe80:') || l.startsWith('fc') || l.startsWith('fd');
  }
  return true;
}

export async function resolveAuthorizedHostIps(hostname, scope) {
  if (scope.isLocalLab) {
    return ['127.0.0.1'];
  }
  const records = await dns.lookup(hostname, { all: true });
  const ips = [...new Set((records || []).map((r) => r.address))];
  if (ips.length === 0) {
    const err = new Error(`DNS resolution returned no records for ${hostname}`);
    err.statusCode = 400;
    throw err;
  }
  for (const ip of ips) {
    if (isPrivateIp(ip)) {
      const err = new Error(`Resolved IP ${ip} for ${hostname} is private/reserved (blocked by SSRF protection).`);
      err.statusCode = 403;
      throw err;
    }
  }
  return ips;
}

export class ResourceManagedHttpClient {
  constructor(scope, policyOverrides = {}) {
    this.scope = scope;
    this.policy = { ...DEFAULT_RESOURCE_POLICY, ...policyOverrides, readOnlyEnforced: true };
    this.requestsSent = 0;
    this.skippedOutOfScope = [];
    this.skippedByRobots = [];
    this.blockedWriteAttempts = 0;
    this.halted = false;
    this.haltReason = null;
    this.circuitTripped = false;
    this.baselineRttMs = null;
    this.consecutiveServerErrors = 0;
    this.consecutiveSlowResponses = 0;
    this.lastRequestAt = 0;
    this.robotsPolicy = null;
    this.auditLog = [];
  }

  setRobotsPolicy(robotsPolicy) {
    this.robotsPolicy = robotsPolicy;
  }

  halt(reason, { circuitBreaker = false } = {}) {
    this.halted = true;
    this.haltReason = reason;
    if (circuitBreaker) this.circuitTripped = true;
  }

  recordAudit({ method, url, status = 0, latencyMs = 0, outcome, reason = '' }) {
    if (this.auditLog.length >= 250) return;
    this.auditLog.push({
      seq: this.auditLog.length + 1,
      timestamp: new Date().toISOString(),
      method: String(method || 'GET').toUpperCase(),
      url: redactSensitiveEvidence(String(url || '')),
      status: Number(status || 0),
      latencyMs: Number(latencyMs || 0),
      outcome,
      reason: redactSensitiveEvidence(reason)
    });
  }

  getStats() {
    return {
      requestsSent: this.requestsSent,
      maxRequests: this.policy.maxRequests,
      maxConcurrency: this.policy.maxConcurrency,
      minDelayMs: this.policy.minDelayMs,
      respectRobotsTxt: this.policy.respectRobotsTxt,
      strictHostOnly: this.scope?.strictHostOnly !== false,
      readOnlyEnforced: true,
      noCredentialGuessing: true,
      blockedWriteAttempts: this.blockedWriteAttempts,
      halted: this.halted,
      haltReason: this.haltReason,
      circuitTripped: this.circuitTripped,
      baselineRttMs: this.baselineRttMs,
      consecutiveServerErrors: this.consecutiveServerErrors,
      skippedOutOfScopeCount: this.skippedOutOfScope.length,
      skippedByRobotsCount: this.skippedByRobots.length,
      skippedByRobots: this.skippedByRobots.slice(0, 20),
      auditLogCount: this.auditLog.length
    };
  }

  getAuditLog() {
    return this.auditLog.slice();
  }

  async request(targetPathOrUrl, { method = 'GET', readBody = true, bypassRobots = false, headers = {} } = {}) {
    const resolvedUrl = new URL(targetPathOrUrl, this.scope.targetUrl).toString();
    const parsed = new URL(resolvedUrl);
    const upperMethod = String(method || 'GET').toUpperCase();

    // Guardrail #2 & #3: Strictly Read-Only (GET/HEAD/OPTIONS only — never modify/delete data or submit credentials!)
    if (!ALLOWED_READ_ONLY_METHODS.has(upperMethod)) {
      this.blockedWriteAttempts += 1;
      this.recordAudit({
        method: upperMethod,
        url: resolvedUrl,
        outcome: 'blocked_guardrail',
        reason: `Non-read-only HTTP method '${upperMethod}' blocked by Read-Only & No-Data-Modification guardrail.`
      });
      return { ok: false, skipped: true, reason: 'write_method_blocked', url: resolvedUrl, status: 0, headers: {}, body: '' };
    }

    if (!isUrlInAuthorizedScope(resolvedUrl, this.scope)) {
      this.skippedOutOfScope.push(resolvedUrl);
      this.recordAudit({
        method: upperMethod,
        url: resolvedUrl,
        outcome: 'skipped_scope',
        reason: 'Host is outside strict authorized scope.'
      });
      return { ok: false, skipped: true, reason: 'out_of_scope', url: resolvedUrl, status: 0, headers: {}, body: '' };
    }

    if (this.halted) {
      this.recordAudit({
        method: upperMethod,
        url: resolvedUrl,
        outcome: 'skipped_halted',
        reason: this.haltReason || 'Pipeline halted.'
      });
      return { ok: false, skipped: true, reason: 'halted', haltReason: this.haltReason, url: resolvedUrl, status: 0, headers: {}, body: '' };
    }

    if (this.policy.respectRobotsTxt && !bypassRobots && this.robotsPolicy && !isPathAllowedByRobots(parsed.pathname, this.robotsPolicy)) {
      this.skippedByRobots.push(parsed.pathname);
      this.recordAudit({
        method: upperMethod,
        url: resolvedUrl,
        outcome: 'skipped_robots',
        reason: 'Disallowed by robots.txt (respected).'
      });
      return { ok: false, skipped: true, reason: 'robots_disallowed', url: resolvedUrl, status: 0, headers: {}, body: '' };
    }

    if (this.requestsSent >= this.policy.maxRequests) {
      this.halt(`Request budget limit reached (${this.policy.maxRequests} requests).`);
      this.recordAudit({
        method: upperMethod,
        url: resolvedUrl,
        outcome: 'skipped_budget',
        reason: this.haltReason
      });
      return { ok: false, skipped: true, reason: 'budget_exhausted', url: resolvedUrl, status: 0, headers: {}, body: '' };
    }

    // Enforce polite rate-limit pacing
    const elapsed = Date.now() - this.lastRequestAt;
    if (this.lastRequestAt > 0 && elapsed < this.policy.minDelayMs) {
      await new Promise((r) => setTimeout(r, this.policy.minDelayMs - elapsed));
    }

    this.requestsSent += 1;
    this.lastRequestAt = Date.now();
    const startedAt = Date.now();

    try {
      const res = await fetch(resolvedUrl, {
        method: upperMethod,
        redirect: 'manual',
        headers: {
          'User-Agent': this.policy.userAgent,
          Accept: 'text/html,application/json,application/xhtml+xml;q=0.9,*/*;q=0.8',
          ...headers
        },
        signal: AbortSignal.timeout(this.policy.requestTimeoutMs)
      });

      const latencyMs = Date.now() - startedAt;
      if (this.baselineRttMs === null && res.status > 0 && res.status < 500) {
        this.baselineRttMs = Math.max(1, latencyMs);
      }

      const responseHeaders = {};
      res.headers.forEach((v, k) => {
        responseHeaders[k.toLowerCase()] = v;
      });
      const setCookies = typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);

      let body = '';
      if (readBody && upperMethod !== 'HEAD') {
        try {
          const text = await res.text();
          body = text.slice(0, this.policy.maxBodyBytes);
        } catch {
          body = '';
        }
      } else {
        res.body?.cancel?.().catch(() => {});
      }

      // Guardrail #1: Service-Impact Circuit Breaker (consecutive 5xx, 429, or severe latency degradation)
      if (res.status === 429) {
        this.halt('Service-Impact Circuit Breaker tripped: HTTP 429 Rate Limited received.', { circuitBreaker: true });
      } else if (res.status >= 500) {
        this.consecutiveServerErrors += 1;
        if (this.consecutiveServerErrors >= this.policy.maxConsecutive5xx) {
          this.halt(
            `Service-Impact Circuit Breaker tripped: ${this.consecutiveServerErrors} consecutive HTTP 5xx server errors detected.`,
            { circuitBreaker: true }
          );
        }
      } else {
        this.consecutiveServerErrors = 0;
      }

      const latencyThreshold = Math.max(this.policy.maxLatencyMs, (this.baselineRttMs || 250) * 4);
      if (latencyMs >= latencyThreshold) {
        this.consecutiveSlowResponses += 1;
        if (this.consecutiveSlowResponses >= 2) {
          this.halt(
            `Service-Impact Circuit Breaker tripped: sustained latency spike (${latencyMs}ms vs baseline ${this.baselineRttMs || 0}ms).`,
            { circuitBreaker: true }
          );
        }
      } else {
        this.consecutiveSlowResponses = 0;
      }

      this.recordAudit({
        method: upperMethod,
        url: resolvedUrl,
        status: res.status,
        latencyMs,
        outcome: this.circuitTripped ? 'circuit_breaker_halted' : 'executed',
        reason: this.circuitTripped ? this.haltReason : `HTTP ${res.status}`
      });

      return {
        ok: true,
        skipped: false,
        url: resolvedUrl,
        pathname: parsed.pathname,
        method: upperMethod,
        status: res.status,
        headers: responseHeaders,
        setCookies,
        body,
        contentType: (responseHeaders['content-type'] || '').toLowerCase(),
        contentLength: body.length || Number(responseHeaders['content-length'] || 0),
        responseTimeMs: latencyMs,
        observedAt: new Date().toISOString()
      };
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      this.consecutiveServerErrors += 1;
      if (this.consecutiveServerErrors >= this.policy.maxConsecutive5xx) {
        this.halt(
          `Service-Impact Circuit Breaker tripped: ${this.consecutiveServerErrors} consecutive network/timeout errors (${err.message}).`,
          { circuitBreaker: true }
        );
      }
      this.recordAudit({
        method: upperMethod,
        url: resolvedUrl,
        status: 0,
        latencyMs,
        outcome: this.circuitTripped ? 'circuit_breaker_halted' : 'network_error',
        reason: err.message || 'Network request failed'
      });
      return {
        ok: false,
        skipped: false,
        error: err.message || 'Network request failed',
        url: resolvedUrl,
        pathname: parsed.pathname,
        method: upperMethod,
        status: 0,
        headers: {},
        setCookies: [],
        body: '',
        contentType: '',
        contentLength: 0,
        responseTimeMs: latencyMs,
        observedAt: new Date().toISOString()
      };
    }
  }
}

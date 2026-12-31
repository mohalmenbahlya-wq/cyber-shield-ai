import dns from 'node:dns/promises';
import net from 'node:net';
import { assertValidPublicHttpsTarget, isSharedPaasHostname } from '../websiteScanner.js';

// =========================================================================
// HUNTER X — Module 0 & 9: Authorization, Scope Guard, Robots.txt & Resource Manager
// Strictly defensive, non-destructive, rate-limited, same-scope enforced.
// =========================================================================

export const DEFAULT_RESOURCE_POLICY = {
  maxRequests: 28,
  maxConcurrency: 2,
  minDelayMs: 120,
  requestTimeoutMs: 8000,
  maxBodyBytes: 180 * 1024,
  respectRobotsTxt: true,
  haltOnRateLimitOrWaf: true,
  userAgent: 'CyberShieldAI-HunterX-DefensiveAuditor/2.0'
};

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

export function validateAuthorizedScope({ url, authorized, allowLocalLabForTests = false }) {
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
    isLocalLab: false
  };
}

export function isHostInAuthorizedScope(candidateHost, scope) {
  const h = String(candidateHost || '').toLowerCase().replace(/\.+$/, '');
  if (!h || !scope?.hostname) return false;
  if (h === scope.hostname) return true;
  if (scope.isLocalLab) return h === scope.hostname;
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
    this.policy = { ...DEFAULT_RESOURCE_POLICY, ...policyOverrides };
    this.requestsSent = 0;
    this.skippedOutOfScope = [];
    this.skippedByRobots = [];
    this.halted = false;
    this.haltReason = null;
    this.lastRequestAt = 0;
    this.robotsPolicy = null;
  }

  setRobotsPolicy(robotsPolicy) {
    this.robotsPolicy = robotsPolicy;
  }

  halt(reason) {
    this.halted = true;
    this.haltReason = reason;
  }

  getStats() {
    return {
      requestsSent: this.requestsSent,
      maxRequests: this.policy.maxRequests,
      maxConcurrency: this.policy.maxConcurrency,
      minDelayMs: this.policy.minDelayMs,
      respectRobotsTxt: this.policy.respectRobotsTxt,
      halted: this.halted,
      haltReason: this.haltReason,
      skippedOutOfScopeCount: this.skippedOutOfScope.length,
      skippedByRobotsCount: this.skippedByRobots.length,
      skippedByRobots: this.skippedByRobots.slice(0, 20)
    };
  }

  async request(targetPathOrUrl, { method = 'GET', readBody = true, bypassRobots = false, headers = {} } = {}) {
    const resolvedUrl = new URL(targetPathOrUrl, this.scope.targetUrl).toString();
    const parsed = new URL(resolvedUrl);

    if (!isUrlInAuthorizedScope(resolvedUrl, this.scope)) {
      this.skippedOutOfScope.push(resolvedUrl);
      return { ok: false, skipped: true, reason: 'out_of_scope', url: resolvedUrl, status: 0, headers: {}, body: '' };
    }

    if (this.halted) {
      return { ok: false, skipped: true, reason: 'halted', haltReason: this.haltReason, url: resolvedUrl, status: 0, headers: {}, body: '' };
    }

    if (this.policy.respectRobotsTxt && !bypassRobots && this.robotsPolicy && !isPathAllowedByRobots(parsed.pathname, this.robotsPolicy)) {
      this.skippedByRobots.push(parsed.pathname);
      return { ok: false, skipped: true, reason: 'robots_disallowed', url: resolvedUrl, status: 0, headers: {}, body: '' };
    }

    if (this.requestsSent >= this.policy.maxRequests) {
      this.halt(`Request budget limit reached (${this.policy.maxRequests} requests).`);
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
        method,
        redirect: 'manual',
        headers: {
          'User-Agent': this.policy.userAgent,
          Accept: 'text/html,application/json,application/xhtml+xml;q=0.9,*/*;q=0.8',
          ...headers
        },
        signal: AbortSignal.timeout(this.policy.requestTimeoutMs)
      });

      const responseHeaders = {};
      res.headers.forEach((v, k) => {
        responseHeaders[k.toLowerCase()] = v;
      });
      const setCookies = typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);

      let body = '';
      if (readBody && method !== 'HEAD') {
        try {
          const text = await res.text();
          body = text.slice(0, this.policy.maxBodyBytes);
        } catch {
          body = '';
        }
      } else {
        res.body?.cancel?.().catch(() => {});
      }

      return {
        ok: true,
        skipped: false,
        url: resolvedUrl,
        pathname: parsed.pathname,
        method,
        status: res.status,
        headers: responseHeaders,
        setCookies,
        body,
        contentType: (responseHeaders['content-type'] || '').toLowerCase(),
        contentLength: body.length || Number(responseHeaders['content-length'] || 0),
        responseTimeMs: Date.now() - startedAt,
        observedAt: new Date().toISOString()
      };
    } catch (err) {
      return {
        ok: false,
        skipped: false,
        error: err.message || 'Network request failed',
        url: resolvedUrl,
        pathname: parsed.pathname,
        method,
        status: 0,
        headers: {},
        setCookies: [],
        body: '',
        contentType: '',
        contentLength: 0,
        responseTimeMs: Date.now() - startedAt,
        observedAt: new Date().toISOString()
      };
    }
  }
}

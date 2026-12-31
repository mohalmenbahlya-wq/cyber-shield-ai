import { auditDnsAndEmailSecurity } from '../websiteScanner.js';
import { fetchPassiveSubdomainsCt } from '../enterpriseAuditEngine.js';
import { isHostInAuthorizedScope, isUrlInAuthorizedScope, parseRobotsTxt, resolveAuthorizedHostIps } from './scopeAndHttp.js';
import { ASSET_STATES, classifyResponseStatusGate, detectWafAndBotChallenge } from './statusGate.js';

// =========================================================================
// HUNTER X — Stages 1, 2, 3 & 5:
//   Stage 1: Smart Discovery & Reconnaissance
//   Stage 2: Independent DNS Validation
//   Stage 3: Technology, Server, WAF & CDN Detection
//   Stage 5: Authorized Passive Attack Surface Mapping
// =========================================================================

function classifyAssetType(hostname, techNames = []) {
  const h = String(hostname || '').toLowerCase();
  const techs = techNames.join(' ').toLowerCase();
  if (/^api\.|api-|graphql/i.test(h)) return 'API';
  if (/^docs\.|^swagger\.|^developer\./i.test(h)) return 'Documentation';
  if (/^admin\.|^portal\.|^manage\.|^cpanel\./i.test(h)) return 'Admin Interface';
  if (/^cdn\.|^static\.|^assets\.|^media\./i.test(h) || /cloudfront|fastly/i.test(techs)) return 'CDN / Static';
  if (/^auth\.|^sso\.|^login\.|^id\./i.test(h)) return 'Authentication';
  return 'Web Application';
}

export async function runStage1Discovery(scope, httpClient) {
  const startedAt = new Date().toISOString();
  const assets = [];

  // 1. Primary authorized target asset
  const primaryRes = await httpClient.request('/', { method: 'GET', readBody: true, bypassRobots: true });
  const primaryGate = classifyResponseStatusGate(primaryRes);

  assets.push({
    hostname: scope.hostname,
    url: scope.targetUrl,
    role: 'primary',
    assetType: classifyAssetType(scope.hostname),
    status: primaryGate.state,
    httpStatus: primaryRes.status,
    responseTimeMs: primaryRes.responseTimeMs,
    source: 'Authorized Primary Target',
    discoveredAt: startedAt
  });

  // 2. Passive Certificate Transparency Subdomain Discovery (zero traffic to target!)
  // Guardrail #4: When strictHostOnly is enabled (default), NEVER expand active probing into sibling/parent subdomains!
  let ctResult = { queried: false, rootDomain: scope.rootDomain, subdomains: [], note: '' };
  if (scope.strictHostOnly !== false && !scope.isLocalLab) {
    ctResult = {
      queried: false,
      rootDomain: scope.hostname,
      subdomains: [],
      note: `Strict Exact-Host Scope Lock active (${scope.hostname} only) — sibling/parent subdomain expansion disabled.`
    };
  } else if (!scope.isLocalLab) {
    ctResult = await fetchPassiveSubdomainsCt(scope.hostname);
    const scopedSubs = (ctResult.subdomains || [])
      .filter((sub) => sub !== scope.hostname && isHostInAuthorizedScope(sub, scope))
      .slice(0, 12);

    for (const sub of scopedSubs) {
      assets.push({
        hostname: sub,
        url: `https://${sub}/`,
        role: 'discovered_subdomain',
        assetType: classifyAssetType(sub),
        status: ASSET_STATES.UNKNOWN,
        httpStatus: 0,
        responseTimeMs: 0,
        source: 'Passive Certificate Transparency (crt.sh)',
        discoveredAt: new Date().toISOString()
      });
    }
  } else {
    ctResult = {
      queried: false,
      rootDomain: scope.hostname,
      subdomains: [],
      note: 'Local lab target — external Certificate Transparency lookup skipped.'
    };
  }

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    rootDomain: scope.rootDomain,
    sharedPaasSuffix: scope.sharedPaasSuffix,
    ctSummary: ctResult,
    assets,
    primaryResponse: primaryRes
  };
}

export async function runStage2DnsValidation(scope, discoveryOutput) {
  const startedAt = new Date().toISOString();
  const resolvedPrimaryIps = await resolveAuthorizedHostIps(scope.hostname, scope);

  let dnsEmailAudit = null;
  if (!scope.isLocalLab) {
    dnsEmailAudit = await auditDnsAndEmailSecurity(scope.hostname);
  } else {
    dnsEmailAudit = {
      checkedAt: startedAt,
      dataSource: { resolver: 'Local Lab Loopback', servers: ['127.0.0.1'] },
      hostname: scope.hostname,
      rootDomain: scope.hostname,
      isSubdomain: false,
      sharedPaasSuffix: null,
      domains: {
        target: {
          domain: scope.hostname,
          txt: { status: 'LOCAL_LAB', records: [] },
          spf: { present: false, record: null, strength: 'missing' },
          dmarc: { status: 'LOCAL_LAB', present: false, record: null, policy: 'missing', subdomainPolicy: null },
          dkim: { checkedSelectors: [], observed: [], note: 'Local lab target.' },
          mx: { status: 'LOCAL_LAB', present: false, count: 0, records: [] },
          caa: { status: 'LOCAL_LAB', present: false, count: 0, issuers: [] },
          ns: { status: 'LOCAL_LAB', count: 0, records: [] }
        },
        root: null
      },
      spf: { present: false, record: null, strength: 'missing' },
      dmarc: { present: false, record: null, policy: 'missing', sourceDomain: null, inherited: false },
      effectiveDmarc: { present: false, sourceDomain: null, inherited: false, policy: 'missing', record: null },
      caa: { present: false, count: 0, issuers: [] },
      mxCount: 0,
      nsCount: 0
    };
  }

  // Validate DNS resolution for up to 6 discovered subdomains (pure DNS, non-intrusive)
  const subdomainDnsChecks = [];
  const subs = (discoveryOutput?.assets || []).filter((a) => a.role === 'discovered_subdomain').slice(0, 6);
  for (const sub of subs) {
    try {
      const ips = await resolveAuthorizedHostIps(sub.hostname, scope);
      subdomainDnsChecks.push({ hostname: sub.hostname, resolved: true, ips });
    } catch (err) {
      subdomainDnsChecks.push({ hostname: sub.hostname, resolved: false, ips: [], error: err.message });
    }
  }

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    hostname: scope.hostname,
    resolvedIps: resolvedPrimaryIps,
    dnsEmailAudit,
    subdomainDnsChecks
  };
}

export function runStage3TechDetection(scope, primaryResponse) {
  const startedAt = new Date().toISOString();
  const headers = primaryResponse?.headers || {};
  const body = String(primaryResponse?.body || '');
  const technologies = [];
  const addTech = (category, name, evidence, confidence = 'Confirmed') => {
    if (!technologies.some((t) => t.name === name && t.category === category)) {
      technologies.push({ category, name, evidence, confidence });
    }
  };

  if (headers.server) addTech('Web Server', headers.server, `Header Server: ${headers.server}`);
  if (headers['x-powered-by']) addTech('Runtime / Framework', headers['x-powered-by'], `Header X-Powered-By: ${headers['x-powered-by']}`);
  if (headers['x-aspnet-version']) addTech('Framework', `ASP.NET ${headers['x-aspnet-version']}`, `Header X-AspNet-Version: ${headers['x-aspnet-version']}`);
  if (headers['x-render-origin-server']) addTech('Cloud PaaS', 'Render Cloud', 'Header x-render-origin-server present');
  if (headers['x-vercel-id']) addTech('Cloud PaaS', 'Vercel Edge', 'Header x-vercel-id present');
  if (headers['x-netlify-id'] || /netlify/i.test(headers.server || '')) addTech('Cloud PaaS', 'Netlify', 'Netlify response header');

  // WAF & CDN signatures
  const wafInfo = detectWafAndBotChallenge(primaryResponse);
  for (const w of wafInfo.wafNames) {
    addTech('WAF / CDN', w, 'Observed in HTTP response headers');
  }

  // Passive HTML & Frontend Framework Signatures
  if (/ng-version=|app-root/i.test(body)) addTech('Frontend Framework', 'Angular', 'Observed ng-version / app-root in HTML');
  if (/__NEXT_DATA__|_next\/static/i.test(body)) addTech('Frontend Framework', 'Next.js', 'Observed __NEXT_DATA__ / _next/static in HTML');
  if (/data-reactroot|react-dom|__REACT_DEVTOOLS/i.test(body)) addTech('Frontend Framework', 'React', 'Observed React DOM marker in HTML', 'Potential');
  if (/data-v-[a-f0-9]+|__VUE__/i.test(body)) addTech('Frontend Framework', 'Vue.js', 'Observed Vue marker in HTML', 'Potential');
  if (/wp-content|wp-includes/i.test(body)) addTech('CMS', 'WordPress', 'Observed wp-content/wp-includes paths in HTML');
  if (/owasp juice shop/i.test(body)) addTech('Training Application', 'OWASP Juice Shop', 'Observed OWASP Juice Shop title/metadata in HTML');
  if (/swagger-ui|openapi/i.test(body)) addTech('API Documentation', 'Swagger / OpenAPI', 'Observed Swagger/OpenAPI reference in HTML');

  const metaGen = /<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)["']/i.exec(body);
  if (metaGen?.[1]) addTech('Generator', metaGen[1].trim(), `HTML <meta name="generator">`);

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    hostname: scope.hostname,
    technologies,
    wafDetected: wafInfo.wafDetected,
    wafNames: wafInfo.wafNames,
    captchaDetected: wafInfo.captchaDetected,
    captchaNames: wafInfo.captchaNames
  };
}

// Curated, small, non-intrusive public standard surface paths (NO brute-force wordlists, NO sensitive file downloads!)
const CURATED_SURFACE_CHECKS = [
  { path: '/robots.txt', category: 'Public Metadata', method: 'GET', readBody: true, bypassRobots: true },
  { path: '/sitemap.xml', category: 'Public Pages', method: 'HEAD', readBody: false },
  { path: '/.well-known/security.txt', category: 'Public Metadata', method: 'GET', readBody: true, bypassRobots: true },
  { path: '/api-docs', category: 'Swagger / OpenAPI', method: 'GET', readBody: true },
  { path: '/swagger.json', category: 'Swagger / OpenAPI', method: 'GET', readBody: true },
  { path: '/openapi.json', category: 'Swagger / OpenAPI', method: 'GET', readBody: true },
  { path: '/api', category: 'API Endpoints', method: 'GET', readBody: true },
  { path: '/rest/user/login', category: 'Authentication Interfaces', method: 'OPTIONS', readBody: false },
  { path: '/login', category: 'Authentication Interfaces', method: 'GET', readBody: true },
  { path: '/admin', category: 'Administrative Interfaces', method: 'HEAD', readBody: false },
  { path: '/rest/admin/application-version', category: 'Administrative Interfaces', method: 'GET', readBody: true },
  { path: '/ftp', category: 'Exposed Files', method: 'GET', readBody: true },
  { path: '/.env', category: 'Configuration Exposure', method: 'HEAD', readBody: false },
  { path: '/backup.zip', category: 'Backup Files', method: 'HEAD', readBody: false }
];

function classifyDiscoveredPathCategory(pathname) {
  const p = String(pathname || '/').toLowerCase();
  if (/swagger|openapi|api-docs/i.test(p)) return 'Swagger / OpenAPI';
  if (/login|signin|auth|oauth|register|password|whoami/i.test(p)) return 'Authentication Interfaces';
  if (/admin|dashboard|manage|console|staff/i.test(p)) return 'Administrative Interfaces';
  if (/^\/api\/|^\/rest\/|graphql/i.test(p)) return 'API Endpoints';
  if (/\.bak$|\.zip$|\.tar|\.sql$|backup/i.test(p)) return 'Backup Files';
  if (/\.env|config\.json|web\.config|settings/i.test(p)) return 'Configuration Exposure';
  if (/\/ftp|\/uploads|\/files|\/public/i.test(p)) return 'Exposed Files';
  return 'Public Pages';
}

function extractPassiveHtmlEndpoints(htmlText, scope) {
  const text = String(htmlText || '');
  const paths = new Set();
  const forms = [];
  const redirectParams = [];

  const attrRegex = /(?:href|src|action)=["']([^"'#]+)["']/gi;
  let m;
  while ((m = attrRegex.exec(text)) !== null && paths.size < 40) {
    const raw = m[1].trim();
    if (!raw || raw.startsWith('javascript:') || raw.startsWith('mailto:') || raw.startsWith('data:')) continue;
    try {
      const u = new URL(raw, scope.targetUrl);
      if (!isUrlInAuthorizedScope(u.toString(), scope)) continue;
      if (u.pathname && u.pathname !== '/') paths.add(u.pathname);
      for (const [k] of u.searchParams.entries()) {
        if (/^(redirect|to|next|url|return|returnurl|continue|dest|goto)$/i.test(k)) {
          redirectParams.push({ url: u.toString(), param: k });
        }
      }
    } catch {
      // ignore invalid URL
    }
  }

  const formRegex = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  while ((m = formRegex.exec(text)) !== null && forms.length < 15) {
    const attrs = m[1] || '';
    const inner = m[2] || '';
    const actionMatch = /action=["']([^"']+)["']/i.exec(attrs);
    const methodMatch = /method=["']([^"']+)["']/i.exec(attrs);
    const hasPassword = /type=["']password["']/i.test(inner);
    const hasCsrfToken = /name=["'][^"']*(?:csrf|xsrf|_token|authenticity_token)[^"']*["']/i.test(inner);
    const hasAutocompleteOff = /autocomplete=["']off["']/i.test(inner);
    forms.push({
      action: actionMatch?.[1] || '/',
      method: (methodMatch?.[1] || 'GET').toUpperCase(),
      hasPassword,
      hasCsrfToken,
      hasAutocompleteOff
    });
  }

  return { paths: [...paths], forms, redirectParams };
}

export async function runStage5SurfaceMapping(scope, httpClient, primaryResponse, statusGateOutput) {
  const startedAt = new Date().toISOString();
  const soft404Baseline = statusGateOutput?.soft404Baseline || null;

  // 1. Fetch and parse robots.txt first so all subsequent checks respect it!
  let robotsInfo = { found: false, disallow: [], allow: [], sitemaps: [], rawSnippet: '' };
  const robotsRes = await httpClient.request('/robots.txt', { method: 'GET', readBody: true, bypassRobots: true });
  if (robotsRes.ok && robotsRes.status === 200 && !robotsRes.contentType.includes('text/html')) {
    const parsed = parseRobotsTxt(robotsRes.body);
    httpClient.setRobotsPolicy(parsed);
    robotsInfo = {
      found: true,
      ...parsed,
      rawSnippet: robotsRes.body.slice(0, 600)
    };
  }

  // 2. Passive extraction from root HTML (zero extra requests!)
  const htmlSurface = extractPassiveHtmlEndpoints(primaryResponse?.body || '', scope);

  const endpoints = [];
  const blockedAssets = [];
  const observedResponses = {};

  // Always record root page
  endpoints.push({
    path: '/',
    url: scope.targetUrl,
    category: 'Public Pages',
    method: 'GET',
    httpStatus: primaryResponse?.status || 0,
    gateState: statusGateOutput?.primaryGate?.state || ASSET_STATES.UNKNOWN,
    soft404: false,
    contentType: primaryResponse?.contentType || '',
    source: 'Primary Target',
    observedAt: primaryResponse?.observedAt || startedAt
  });
  if (primaryResponse?.ok) observedResponses['/'] = primaryResponse;

  // Add passively extracted HTML links (without probing them)
  for (const p of htmlSurface.paths.slice(0, 20)) {
    endpoints.push({
      path: p,
      url: new URL(p, scope.targetUrl).toString(),
      category: classifyDiscoveredPathCategory(p),
      method: 'PASSIVE_HTML',
      httpStatus: null,
      gateState: ASSET_STATES.UNKNOWN,
      soft404: false,
      contentType: '',
      source: 'Passive Root HTML Reference',
      observedAt: startedAt
    });
  }

  // 3. If Status Gate halted on WAF/429/CAPTCHA, stop active surface checks immediately!
  if (statusGateOutput?.primaryGate?.shouldHaltProbing || httpClient.halted) {
    blockedAssets.push({
      url: scope.targetUrl,
      state: statusGateOutput?.primaryGate?.state || ASSET_STATES.PROTECTED,
      reason: statusGateOutput?.primaryGate?.rationale || httpClient.haltReason || 'Halted by Status & WAF Gate.'
    });
  } else {
    for (const check of CURATED_SURFACE_CHECKS) {
      if (check.path === '/robots.txt') {
        if (robotsInfo.found) {
          endpoints.push({
            path: '/robots.txt',
            url: new URL('/robots.txt', scope.targetUrl).toString(),
            category: 'Public Metadata',
            method: 'GET',
            httpStatus: robotsRes.status,
            gateState: ASSET_STATES.ACCESSIBLE,
            soft404: false,
            contentType: robotsRes.contentType,
            source: 'Authorized Surface Check',
            observedAt: robotsRes.observedAt
          });
          observedResponses['/robots.txt'] = robotsRes;
        }
        continue;
      }

      if (httpClient.halted) {
        blockedAssets.push({
          url: new URL(check.path, scope.targetUrl).toString(),
          state: ASSET_STATES.RATE_LIMITED,
          reason: httpClient.haltReason
        });
        break;
      }

      // Never download private/sensitive file bodies (HEAD only for config/backup/admin checks!)
      const res = await httpClient.request(check.path, {
        method: check.method,
        readBody: check.readBody,
        bypassRobots: Boolean(check.bypassRobots)
      });

      if (res.skipped) {
        blockedAssets.push({
          url: res.url,
          state: res.reason === 'robots_disallowed' ? ASSET_STATES.RESTRICTED : ASSET_STATES.UNKNOWN,
          reason: res.reason === 'robots_disallowed' ? 'Disallowed by robots.txt (respected).' : (res.haltReason || res.reason)
        });
        continue;
      }

      const gate = classifyResponseStatusGate(res, soft404Baseline);
      if (gate.shouldHaltProbing && httpClient.policy.haltOnRateLimitOrWaf) {
        httpClient.halt(gate.rationale);
        blockedAssets.push({ url: res.url, state: gate.state, reason: gate.rationale });
      }

      // Record non-404 endpoints (and record Soft-404 explicitly so Verification marks them False Positive!)
      if (res.status > 0 && res.status !== 404 && res.status !== 410) {
        endpoints.push({
          path: check.path,
          url: res.url,
          category: check.category,
          method: check.method,
          httpStatus: res.status,
          gateState: gate.state,
          soft404: gate.soft404,
          contentType: res.contentType,
          bodyLength: res.contentLength,
          source: 'Authorized Surface Check',
          observedAt: res.observedAt,
          rationale: gate.rationale
        });
        observedResponses[check.path] = { ...res, gate };
      }
    }
  }

  // Group summary counts by category
  const categorySummary = {};
  for (const ep of endpoints) {
    categorySummary[ep.category] = (categorySummary[ep.category] || 0) + 1;
  }

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    robotsTxt: robotsInfo,
    forms: htmlSurface.forms,
    redirectParams: htmlSurface.redirectParams,
    endpoints,
    categorySummary,
    blockedAssets,
    observedResponses
  };
}

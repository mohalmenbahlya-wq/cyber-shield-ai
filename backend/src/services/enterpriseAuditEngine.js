import crypto from 'node:crypto';
import { getSharedPool } from './db.js';
import { performWebsiteScan, isSharedPaasHostname } from './websiteScanner.js';
import { runCyberShieldAiChat } from './aiEngine.js';

// =========================================================================
// ENTERPRISE DEFENSIVE AUDIT & SAST SUITE (100% Authorized & Non-Destructive)
// - Enriches passive website scan findings with 14 expert compliance fields:
//   CVSS v3.1 + Vector, CWE, OWASP Top 10 (2021), Evidence, Impact,
//   Safe Non-Destructive Verification, Ready-to-Copy Secure Code Fix
// - Passive Certificate Transparency (crt.sh) subdomain discovery
// - PostgreSQL Scan History & Regression Diff (FIXED / NEW / PERSISTENT)
// - 12-Class Static Source-Code SAST Auditor + AI Auto-Patch
// =========================================================================

export const OWASP_TOP_10_2021 = [
  { id: 'A01:2021', nameEn: 'Broken Access Control', nameAr: 'ضعف التحكم في الوصول' },
  { id: 'A02:2021', nameEn: 'Cryptographic Failures', nameAr: 'إخفاقات التشفير' },
  { id: 'A03:2021', nameEn: 'Injection', nameAr: 'ثغرات الحقن (Injection / XSS)' },
  { id: 'A04:2021', nameEn: 'Insecure Design', nameAr: 'التصميم غير الآمن' },
  { id: 'A05:2021', nameEn: 'Security Misconfiguration', nameAr: 'أخطاء الإعدادات الأمنية' },
  { id: 'A06:2021', nameEn: 'Vulnerable & Outdated Components', nameAr: 'المكونات الضعيفة والقديمة' },
  { id: 'A07:2021', nameEn: 'Identification & Authentication Failures', nameAr: 'إخفاقات المصادقة والهوية' },
  { id: 'A08:2021', nameEn: 'Software & Data Integrity Failures', nameAr: 'إخفاقات سلامة البرمجيات والبيانات' },
  { id: 'A09:2021', nameEn: 'Security Logging & Monitoring Failures', nameAr: 'ضعف السجلات والمراقبة' },
  { id: 'A10:2021', nameEn: 'Server-Side Request Forgery (SSRF)', nameAr: 'تزوير طلبات الخادم (SSRF)' }
];

const FINDING_STANDARDS_MAP = [
  {
    match: /hsts|strict-transport/i,
    type: 'Transport Layer Hardening',
    cvssScore: 6.5,
    cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:L/A:N',
    cweId: 'CWE-319',
    cweName: 'Cleartext Transmission of Sensitive Information',
    owaspId: 'A02:2021',
    impactAr: 'إمكانية تنفيذ هجوم خفض التشفير (SSL Stripping) واعتراض الجلسات على الشبكات العامة.',
    impactEn: 'Enables SSL stripping / downgrade attacks and session interception on untrusted networks.',
    verify: (host) => `curl -sI https://${host} | grep -i strict-transport-security`,
    secureCodeFix: `# Nginx\nadd_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;\n\n// Node.js (Express + Helmet)\napp.use(helmet.hsts({ maxAge: 31536000, includeSubDomains: true, preload: true }));`
  },
  {
    match: /csp|content-security-policy/i,
    type: 'Client-Side Injection Defense',
    cvssScore: 6.1,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N',
    cweId: 'CWE-693',
    cweName: 'Protection Mechanism Failure (Missing/Weak CSP)',
    owaspId: 'A05:2021',
    impactAr: 'يزيد بشكل كبير من خطورة تنفيذ سكربتات خبيثة (XSS) وتحميل موارد خارجية غير موثوقة.',
    impactEn: 'Significantly increases blast radius of XSS and unauthorized third-party script execution.',
    verify: (host) => `curl -sI https://${host} | grep -i content-security-policy`,
    secureCodeFix: `// Node.js (Express + Helmet)\napp.use(helmet.contentSecurityPolicy({\n  directives: {\n    defaultSrc: ["'self'"],\n    scriptSrc: ["'self'"],\n    objectSrc: ["'none'"],\n    frameAncestors: ["'none'"]\n  }\n}));`
  },
  {
    match: /clickjack|x-frame-options|frame-ancestors/i,
    type: 'UI Redressing / Clickjacking',
    cvssScore: 5.4,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:N',
    cweId: 'CWE-1021',
    cweName: 'Improper Restriction of Rendered UI Layers',
    owaspId: 'A05:2021',
    impactAr: 'يمكن تضمين صفحات الموقع داخل إطار خفي (iframe) لخداع المستخدمين وتنفيذ نقرات غير مقصودة.',
    impactEn: 'Allows embedding site pages in hidden iframes to trick authenticated users into unintended actions.',
    verify: (host) => `curl -sI https://${host} | grep -iE "x-frame-options|frame-ancestors"`,
    secureCodeFix: `# Nginx\nadd_header X-Frame-Options "DENY" always;\nadd_header Content-Security-Policy "frame-ancestors 'none';" always;`
  },
  {
    match: /nosniff|x-content-type/i,
    type: 'MIME Sniffing Protection',
    cvssScore: 4.3,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:N/I:L/A:N',
    cweId: 'CWE-693',
    cweName: 'Missing X-Content-Type-Options',
    owaspId: 'A05:2021',
    impactAr: 'قد يفسّر المتصفح ملفات غير برمجية كسكربتات قابلة للتنفيذ.',
    impactEn: 'Browsers may MIME-sniff non-script uploads as executable scripts.',
    verify: (host) => `curl -sI https://${host} | grep -i x-content-type-options`,
    secureCodeFix: `# Nginx\nadd_header X-Content-Type-Options "nosniff" always;`
  },
  {
    match: /cookie|httponly|samesite|secure flag/i,
    type: 'Session Cookie Security',
    cvssScore: 6.8,
    cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:H/A:N',
    cweId: 'CWE-614',
    cweName: 'Sensitive Cookie Without Secure / HttpOnly / SameSite',
    owaspId: 'A07:2021',
    impactAr: 'تعرض جلسات المستخدمين للسرقة عبر JavaScript أو هجمات CSRF أو الاتصال غير المشفر.',
    impactEn: 'Exposes session cookies to XSS theft, CSRF, or cleartext network interception.',
    verify: (host) => `curl -sI https://${host} | grep -i set-cookie`,
    secureCodeFix: `// Node.js Express Session Cookie\nres.cookie('session_id', token, {\n  httpOnly: true,\n  secure: true,\n  sameSite: 'strict',\n  path: '/'\n});`
  },
  {
    match: /cors|access-control-allow-origin/i,
    type: 'Cross-Origin Policy Misconfiguration',
    cvssScore: 7.5,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N',
    cweId: 'CWE-942',
    cweName: 'Permissive Cross-domain Policy with Untrusted Domains',
    owaspId: 'A01:2021',
    impactAr: 'قد تسمح إعدادات CORS الواسعة لمواقع خارجية بقراءة بيانات حساسة من واجهات API.',
    impactEn: 'Permissive CORS policies can allow unauthorized origins to read sensitive API responses.',
    verify: (host) => `curl -sI -H "Origin: https://untrusted.example" https://${host} | grep -i access-control`,
    secureCodeFix: `// Express Explicit Allowlist CORS\nconst ALLOWED = new Set(['https://yourdomain.com']);\napp.use(cors({ origin: (o, cb) => cb(null, !o || ALLOWED.has(o)), credentials: true }));`
  },
  {
    match: /tls|ssl|cert|cipher|plaintext|http-plaintext/i,
    type: 'Cryptographic / TLS Configuration',
    cvssScore: 7.4,
    cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N',
    cweId: 'CWE-295',
    cweName: 'Improper Certificate Validation / Weak Transport Encryption',
    owaspId: 'A02:2021',
    impactAr: 'ضعف أو انعدام التشفير يعرّض بيانات المستخدمين وكلمات المرور للاعتراض والتعديل.',
    impactEn: 'Weak or missing TLS exposes user credentials and data in transit to interception.',
    verify: (host) => `openssl s_client -connect ${host}:443 -servername ${host} </dev/null 2>/dev/null | openssl x509 -noout -dates -issuer`,
    secureCodeFix: `# Nginx Strong TLS 1.2/1.3 & 301 Redirect\nserver { listen 80; return 301 https://$host$request_uri; }\nssl_protocols TLSv1.2 TLSv1.3;\nssl_prefer_server_ciphers off;`
  },
  {
    match: /server|x-powered-by|version|fingerprint|banner|disclosure/i,
    type: 'Information Disclosure',
    cvssScore: 5.3,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
    cweId: 'CWE-200',
    cweName: 'Exposure of Sensitive System Information',
    owaspId: 'A05:2021',
    impactAr: 'كشف نوع وإصدار الخادم يسهّل على المهاجمين تحديد الثغرات المعروفة (CVEs) المطابقة للإصدار.',
    impactEn: 'Revealing exact server/framework versions helps attackers map known CVEs quickly.',
    verify: (host) => `curl -sI https://${host} | grep -iE "^(server|x-powered-by|x-aspnet-version):"`,
    secureCodeFix: `# Nginx\nserver_tokens off;\n\n// Express\napp.disable('x-powered-by');`
  },
  {
    match: /spf|dmarc|dns|caa|spoof/i,
    type: 'DNS & Email Sender Authenticity',
    cvssScore: 3.1,
    cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:L/A:N',
    cweId: 'CWE-345',
    cweName: 'Insufficient Verification of Data Authenticity',
    owaspId: 'A05:2021',
    impactAr: 'قد يقلل غياب أو ضعف ضوابط التحقق من هوية المرسل (SPF/DMARC/DKIM) من قدرة الخوادم المستقبلة على التحقق من الرسائل، وذلك فقط في حال وجود خدمة بريد فعّالة وغياب DMARC الصارم.',
    impactEn: 'Incomplete email sender authenticity controls (SPF/DMARC/DKIM) may reduce sender verification strength only if active mail services exist and DMARC enforcement is absent.',
    verify: (host) => `dig +short TXT ${host} && dig +short MX ${host} && dig +short TXT _dmarc.${host}`,
    secureCodeFix: `; Advisory note only — applies strictly to authoritative domain owners after verifying email service usage.\n; Do NOT modify DNS records on third-party or shared domains.`
  },
  {
    match: /sri|integrity|mixed|form|html|referrer|permissions/i,
    type: 'Web Integrity & Browser Hardening',
    cvssScore: 4.8,
    cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:L/A:N',
    cweId: 'CWE-353',
    cweName: 'Missing Support for Integrity Check / Browser Policy',
    owaspId: 'A08:2021',
    impactAr: 'يقلل من حماية سلامة الموارد الخارجية وخصوصية المتصفح.',
    impactEn: 'Reduces subresource integrity assurance and browser feature isolation.',
    verify: (host) => `curl -sI https://${host} | grep -iE "referrer-policy|permissions-policy"`,
    secureCodeFix: `# Nginx\nadd_header Referrer-Policy "strict-origin-when-cross-origin" always;\nadd_header Permissions-Policy "geolocation=(), camera=(), microphone=()" always;\n<!-- HTML External Script SRI -->\n<script src="https://cdn.example.com/lib.js" integrity="sha384-..." crossorigin="anonymous"></script>`
  }
];

function defaultStandardForSeverity(sev, host) {
  const s = String(sev || 'Low').toLowerCase();
  const cvss = s === 'critical' ? 9.1 : s === 'high' ? 7.5 : s === 'medium' ? 5.3 : s === 'low' ? 3.7 : 0;
  return {
    type: 'Web Security Finding',
    cvssScore: cvss,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:N',
    cweId: 'CWE-693',
    cweName: 'Protection Mechanism Failure',
    owaspId: 'A05:2021',
    impactAr: 'قد يضعف مستوى التحصين الدفاعي للخادم ويزيد سطح الهجوم.',
    impactEn: 'Weakens defensive hardening posture and increases attack surface.',
    verify: () => `curl -sI https://${host}`,
    secureCodeFix: `// Apply strict OWASP defensive configuration & verify with automated re-scan.`
  };
}

export function enrichFindingWithStandards(finding, hostname, scannedAtIso) {
  const hay = `${finding.id || ''} ${finding.title?.en || finding.name || ''} ${finding.evidence || ''}`;
  const spec = FINDING_STANDARDS_MAP.find((r) => r.match.test(hay)) || defaultStandardForSeverity(finding.severity, hostname);
  const resolvedOwaspId = finding.owaspId || spec.owaspId;
  const owaspObj = OWASP_TOP_10_2021.find((o) => o.id === resolvedOwaspId) || OWASP_TOP_10_2021[4];
  const sevUpper = String(finding.severity || 'LOW').toUpperCase();
  const cvssScore = finding.cvssScore !== undefined ? Number(finding.cvssScore) : spec.cvssScore;

  return {
    id: finding.id || `f-${crypto.randomBytes(4).toString('hex')}`,
    nameEn: finding.title?.en || finding.name || 'Security Finding',
    nameAr: finding.title?.ar || finding.title?.en || finding.name || 'ملاحظة أمنية',
    type: finding.type || spec.type,
    location: finding.affectedUrl || finding.url || `https://${hostname}/`,
    severity: sevUpper,
    cvssScore,
    cvssVector: finding.cvssVector || spec.cvssVector,
    cweId: finding.cweId || spec.cweId,
    cweName: finding.cweName || spec.cweName,
    owaspId: owaspObj.id,
    owaspLabelEn: `${owaspObj.id}: ${owaspObj.nameEn}`,
    owaspLabelAr: `${owaspObj.id}: ${owaspObj.nameAr}`,
    evidence: String(finding.evidence || finding.description || 'Observed during passive HTTP/TLS inspection.'),
    impactAr: finding.impactAr || spec.impactAr,
    impactEn: finding.impactEn || spec.impactEn,
    safeVerification:
      finding.safeVerification || (typeof spec.verify === 'function' ? spec.verify(hostname) : `curl -sI https://${hostname}`),
    remediationAr: finding.remediation?.ar || finding.solution || 'راجع إعدادات الأمان القياسية وطبّق التحصين المقترح.',
    remediationEn: finding.remediation?.en || finding.solution || 'Apply OWASP defensive hardening recommendations.',
    secureCodeFix: finding.secureCodeFix || spec.secureCodeFix,
    status: finding.confidence || 'Confirmed',
    scannedAt: scannedAtIso,
    rescanSupported: true,
    ...(finding.dnsEvidence ? { dnsEvidence: finding.dnsEvidence } : {})
  };
}

export function buildOwaspTop10Matrix(enrichedFindings = []) {
  return OWASP_TOP_10_2021.map((cat) => {
    const items = enrichedFindings.filter((f) => f.owaspId === cat.id);
    const maxCvss = items.reduce((m, f) => Math.max(m, Number(f.cvssScore || 0)), 0);
    const hasHigh = items.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH');
    return {
      ...cat,
      findingsCount: items.length,
      maxCvss,
      status: items.length === 0 ? 'pass' : hasHigh ? 'fail' : 'warning'
    };
  });
}

// ---------- Passive Certificate Transparency Subdomain Lookup (crt.sh — Zero Target Traffic) ----------
export async function fetchPassiveSubdomainsCt(hostname) {
  const cleanHost = String(hostname || '').toLowerCase().replace(/^www\./, '').trim();
  if (!cleanHost || !cleanHost.includes('.')) return { queried: false, subdomains: [] };
  const paasSuffix = isSharedPaasHostname(cleanHost);
  if (paasSuffix) {
    return {
      queried: false,
      rootDomain: cleanHost,
      sharedPaas: paasSuffix,
      subdomains: [],
      note: `Shared PaaS subdomain (*.${paasSuffix}) — wildcard CT lookup skipped (applies to custom domains).`
    };
  }
  const parts = cleanHost.split('.');
  const rootDomain = parts.length >= 3 && /^(edu|gov|com|org|net|ac)\.[a-z]{2}$/i.test(parts.slice(-2).join('.'))
    ? parts.slice(-3).join('.')
    : parts.slice(-2).join('.');

  try {
    const res = await fetch(`https://crt.sh/?q=%25.${encodeURIComponent(rootDomain)}&output=json`, {
      headers: { Accept: 'application/json', 'User-Agent': 'CyberShieldAI-PassiveAudit/1.0' },
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) return { queried: true, rootDomain, subdomains: [], note: `crt.sh HTTP ${res.status}` };
    const rows = await res.json();
    const set = new Set();
    if (Array.isArray(rows)) {
      for (const r of rows) {
        const names = String(r?.name_value || '').split(/\r?\n/);
        for (const n of names) {
          const dom = n.trim().toLowerCase().replace(/^\*\./, '');
          if (dom && dom.endsWith(rootDomain) && !dom.includes(' ')) {
            set.add(dom);
            if (set.size >= 40) break;
          }
        }
        if (set.size >= 40) break;
      }
    }
    return { queried: true, rootDomain, subdomains: [...set].sort() };
  } catch (err) {
    return { queried: true, rootDomain, subdomains: [], note: err.message };
  }
}

// ---------- PostgreSQL Scan History & Regression Diff ----------
let historySchemaPromise = null;
const memAuditHistory = []; // { id, hostname, url, grade, score, findingIds, findingsCount, scannedAt }

async function ensureAuditHistorySchema() {
  const db = getSharedPool();
  if (!db) return null;
  if (!historySchemaPromise) {
    historySchemaPromise = db
      .query(`
        CREATE TABLE IF NOT EXISTS enterprise_audit_history (
          id TEXT PRIMARY KEY,
          hostname TEXT NOT NULL,
          url TEXT NOT NULL,
          grade TEXT NOT NULL,
          score INTEGER NOT NULL DEFAULT 0,
          findings_count INTEGER NOT NULL DEFAULT 0,
          finding_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_enterprise_audit_host_ts
          ON enterprise_audit_history (hostname, scanned_at DESC);
      `)
      .then(() => db)
      .catch(() => {
        historySchemaPromise = null;
        return null;
      });
  }
  return historySchemaPromise;
}

export async function recordAndDiffAuditHistory({ hostname, url, grade, score, enrichedFindings }) {
  const cleanHost = String(hostname || '').toLowerCase().trim();
  const currentIds = enrichedFindings.map((f) => ({ id: f.id, nameAr: f.nameAr, nameEn: f.nameEn, severity: f.severity }));
  const currentIdSet = new Set(currentIds.map((f) => f.id));

  let previous = null;
  const db = await ensureAuditHistorySchema();
  if (db) {
    try {
      const { rows } = await db.query(
        `SELECT id, grade, score, finding_ids, scanned_at
         FROM enterprise_audit_history
         WHERE hostname = $1
         ORDER BY scanned_at DESC
         LIMIT 1`,
        [cleanHost]
      );
      if (rows.length) {
        previous = {
          grade: rows[0].grade,
          score: Number(rows[0].score || 0),
          findingIds: Array.isArray(rows[0].finding_ids) ? rows[0].finding_ids : [],
          scannedAt: rows[0].scanned_at instanceof Date ? rows[0].scanned_at.toISOString() : String(rows[0].scanned_at)
        };
      }
      await db.query(
        `INSERT INTO enterprise_audit_history (id, hostname, url, grade, score, findings_count, finding_ids, scanned_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())`,
        [`aud_${crypto.randomBytes(6).toString('hex')}`, cleanHost, url, grade, Math.round(score || 0), currentIds.length, JSON.stringify(currentIds)]
      );
    } catch {
      // fallback to memory
    }
  } else {
    const prevMem = memAuditHistory.find((h) => h.hostname === cleanHost);
    if (prevMem) previous = prevMem;
    memAuditHistory.unshift({
      id: `aud_${crypto.randomBytes(6).toString('hex')}`,
      hostname: cleanHost,
      url,
      grade,
      score: Math.round(score || 0),
      findingIds: currentIds,
      findingsCount: currentIds.length,
      scannedAt: new Date().toISOString()
    });
    if (memAuditHistory.length > 60) memAuditHistory.length = 60;
  }

  if (!previous) {
    return { hasPrevious: false, fixed: [], newFindings: [], persistent: currentIds, scoreDelta: 0 };
  }

  const prevIds = previous.findingIds || [];
  const prevIdSet = new Set(prevIds.map((f) => f.id));
  return {
    hasPrevious: true,
    previousScanAt: previous.scannedAt,
    previousGrade: previous.grade,
    previousScore: previous.score,
    scoreDelta: Math.round(score || 0) - previous.score,
    fixed: prevIds.filter((f) => !currentIdSet.has(f.id)),
    newFindings: currentIds.filter((f) => !prevIdSet.has(f.id)),
    persistent: currentIds.filter((f) => prevIdSet.has(f.id))
  };
}

export async function listEnterpriseAuditHistory(limit = 15) {
  const lim = Math.min(40, Math.max(1, Number(limit) || 15));
  const db = await ensureAuditHistorySchema();
  if (db) {
    try {
      const { rows } = await db.query(
        `SELECT id, hostname, url, grade, score, findings_count, scanned_at
         FROM enterprise_audit_history
         ORDER BY scanned_at DESC
         LIMIT $1`,
        [lim]
      );
      return rows.map((r) => ({
        id: r.id,
        hostname: r.hostname,
        url: r.url,
        grade: r.grade,
        score: Number(r.score || 0),
        findingsCount: Number(r.findings_count || 0),
        scannedAt: r.scanned_at instanceof Date ? r.scanned_at.toISOString() : String(r.scanned_at)
      }));
    } catch {
      return memAuditHistory.slice(0, lim);
    }
  }
  return memAuditHistory.slice(0, lim);
}

export function buildExpertMarkdownReport({ title, target, grade, score, scannedAt, findings = [], observations = [], dnsEmailAudit = null }) {
  const lines = [
    `# ${title}`,
    '',
    `- **الهدف / Target**: \`${target}\``,
    `- **التقييم العام / Grade**: **${grade}** (${score}/100)`,
    `- **عدد الملاحظات / Findings**: ${findings.length}`,
    `- **ملاحظات معلوماتية / Informational Observations**: ${observations.length}`,
    `- **تاريخ الفحص / Date**: ${scannedAt}`,
    '',
    '---',
    ''
  ];

  if (dnsEmailAudit?.domains?.target) {
    const t = dnsEmailAudit.domains.target;
    const r = dnsEmailAudit.domains.root;
    lines.push('## DNS & Email Authenticity Forensics (فحص DNS المستقل)');
    lines.push(`- **وقت التحقق (UTC)**: \`${dnsEmailAudit.checkedAt}\``);
    lines.push(`- **مصدر البيانات**: \`${dnsEmailAudit.dataSource?.resolver || 'Node.js DNS Resolver'}\` (${(dnsEmailAudit.dataSource?.servers || []).join(', ') || 'default'})`);
    lines.push(`- **النطاق المستهدف**: \`${t.domain}\` | TXT (\`${t.txt.status}\`): ${t.txt.records.join(' | ') || 'None'} | MX (\`${t.mx.status}\`): ${t.mx.records.map((m) => `${m.priority} ${m.exchange}`).join(', ') || 'None'} | DMARC (\`${t.dmarc.status}\`): ${t.dmarc.record || 'None'}`);
    if (r && r.domain !== t.domain) {
      lines.push(`- **النطاق الرئيسي (Apex)**: \`${r.domain}\` | TXT (\`${r.txt.status}\`): ${r.txt.records.join(' | ') || 'None'} | MX (\`${r.mx.status}\`): ${r.mx.records.map((m) => `${m.priority} ${m.exchange}`).join(', ') || 'None'} | DMARC (\`${r.dmarc.status}\`): ${r.dmarc.record || 'None'}`);
    }
    if (dnsEmailAudit.effectiveDmarc) {
      lines.push(`- **سياسة DMARC الفعلية (RFC 7489)**: \`${dnsEmailAudit.effectiveDmarc.present ? `${dnsEmailAudit.effectiveDmarc.record} (from _dmarc.${dnsEmailAudit.effectiveDmarc.sourceDomain}${dnsEmailAudit.effectiveDmarc.inherited ? ', inherited' : ''})` : 'None'}\``);
    }
    lines.push('');
  }

  findings.forEach((f, idx) => {
    lines.push(`## ${idx + 1}. ${f.nameAr} (${f.nameEn})`);
    lines.push(`- **نوع الثغرة**: ${f.type}`);
    lines.push(`- **مكان الاكتشاف**: \`${f.location}\``);
    lines.push(`- **مستوى الخطورة**: **${f.severity}**`);
    lines.push(`- **تصنيف CVSS v3.1**: \`${f.cvssScore}\` (${f.cvssVector})`);
    lines.push(`- **تصنيف CWE**: \`${f.cweId}\` — ${f.cweName}`);
    lines.push(`- **معيار OWASP**: ${f.owaspLabelAr}`);
    lines.push(`- **الحالة / الثقة**: ${f.status}`);
    lines.push(`- **التأثير المحتمل**: ${f.impactAr}`);
    lines.push(`- **الدليل التقني**:\n\`\`\`\n${f.evidence}\n\`\`\``);
    lines.push(`- **طريقة التحقق الآمن**:\n\`\`\`bash\n${f.safeVerification}\n\`\`\``);
    lines.push(`- **الحل المقترح**: ${f.remediationAr}`);
    lines.push(`- **مثال الكود الآمن**:\n\`\`\`javascript\n${f.secureCodeFix}\n\`\`\``);
    lines.push('');
  });

  if (observations.length > 0) {
    lines.push('---', '', '## ملاحظات معلوماتية (Informational Observations — غير مصنّفة كثغرات مؤكدة)', '');
    observations.forEach((o, idx) => {
      lines.push(`### ${idx + 1}. ${o.title?.ar || o.title?.en || o.id}`);
      lines.push(`- **الحالة**: ${o.confidence || 'Informational'} | **الشدة**: ${o.severity || 'Informational'}`);
      lines.push(`- **الدليل**:\n\`\`\`\n${o.evidence}\n\`\`\``);
      if (o.remediation?.ar) lines.push(`- **الملاحظة الاستشارية**: ${o.remediation.ar}`);
      lines.push('');
    });
  }

  return lines.join('\n');
}

export async function runEnterprisePassiveAudit({ url, authorized = false } = {}) {
  if (!authorized) {
    const err = new Error('Explicit written authorization confirmation is required before running an Enterprise Audit.');
    err.statusCode = 400;
    throw err;
  }

  const scan = await performWebsiteScan({ url, authorized: true, scanMode: 'deep' });
  const scannedAtIso = scan.scannedAt || new Date().toISOString();
  const hostname = scan.hostname || new URL(scan.finalUrl || url).hostname;

  const [ctSubdomains] = await Promise.all([fetchPassiveSubdomainsCt(hostname)]);

  // Combine passive findings + ZAP passive alerts (if configured)
  const rawFindings = [...(scan.findings || [])];
  if (Array.isArray(scan.zap?.alerts) && scan.zap.alerts.length) {
    for (const z of scan.zap.alerts) {
      rawFindings.push({
        id: `zap-${z.id}`,
        severity: z.risk || 'Medium',
        confidence: z.confidence || 'Confirmed',
        affectedUrl: z.url || scan.finalUrl,
        title: { en: `[OWASP ZAP] ${z.name}`, ar: `[OWASP ZAP] ${z.name}` },
        evidence: z.description || 'Reported by passive OWASP ZAP scanner.',
        remediation: { en: z.solution || '', ar: z.solution || '' }
      });
    }
  }

  const enrichedFindings = rawFindings
    .map((f) => enrichFindingWithStandards(f, hostname, scannedAtIso))
    .sort((a, b) => Number(b.cvssScore || 0) - Number(a.cvssScore || 0));

  const owaspMatrix = buildOwaspTop10Matrix(enrichedFindings);
  const grade = scan.postureGrade?.grade || scan.grade || 'B';
  const score = Number(scan.postureGrade?.score ?? scan.score ?? 80);

  // Passive Tech Stack Fingerprinting from HTTP headers
  const hdrs = scan.headers?.raw || scan.responseHeaders || {};
  const techStack = [];
  if (hdrs.server) techStack.push({ label: 'Server', value: String(hdrs.server) });
  if (hdrs['x-powered-by']) techStack.push({ label: 'Powered-By', value: String(hdrs['x-powered-by']) });
  if (hdrs['cf-ray']) techStack.push({ label: 'CDN / WAF', value: 'Cloudflare' });
  if (hdrs['x-vercel-id']) techStack.push({ label: 'Hosting', value: 'Vercel Edge' });
  if (hdrs['x-render-origin-server']) techStack.push({ label: 'Hosting', value: 'Render Cloud' });
  if (scan.tls?.protocol) techStack.push({ label: 'TLS Protocol', value: String(scan.tls.protocol) });

  const regressionDiff = await recordAndDiffAuditHistory({
    hostname,
    url: scan.finalUrl || url,
    grade,
    score,
    enrichedFindings
  });

  const markdownReport = buildExpertMarkdownReport({
    title: 'تقرير التدقيق الأمني الاحترافي — CYBER SHIELD Enterprise Audit',
    target: scan.finalUrl || url,
    grade,
    score,
    scannedAt: scannedAtIso,
    findings: enrichedFindings,
    observations: scan.observations || [],
    dnsEmailAudit: scan.dnsEmailAudit || null
  });

  return {
    hostname,
    targetUrl: scan.finalUrl || url,
    httpStatus: scan.httpStatus,
    responseTimeMs: scan.responseTimeMs,
    scannedAt: scannedAtIso,
    grade,
    score,
    counts: {
      critical: enrichedFindings.filter((f) => f.severity === 'CRITICAL').length,
      high: enrichedFindings.filter((f) => f.severity === 'HIGH').length,
      medium: enrichedFindings.filter((f) => f.severity === 'MEDIUM').length,
      low: enrichedFindings.filter((f) => f.severity === 'LOW').length,
      informational: (scan.observations || []).length,
      passed: (scan.passedControls || []).length
    },
    techStack,
    ctSubdomains,
    dnsEmailAudit: scan.dnsEmailAudit || null,
    owaspMatrix,
    regressionDiff,
    findings: enrichedFindings,
    observations: scan.observations || [],
    passedControls: scan.passedControls || [],
    tls: scan.tls || null,
    markdownReport
  };
}

// =========================================================================
// 12-CLASS STATIC SOURCE-CODE SAST AUDITOR (Zero Code Execution!)
// =========================================================================
const SAST_RULES = [
  {
    id: 'sast-sql-injection',
    nameEn: 'SQL Injection via String Interpolation / Concatenation',
    nameAr: 'ثغرة حقن قواعد البيانات (SQL Injection)',
    type: 'SQL Injection',
    severity: 'CRITICAL',
    cvssScore: 9.8,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    cweId: 'CWE-89',
    cweName: 'Improper Neutralization of Special Elements used in an SQL Command',
    owaspId: 'A03:2021',
    pattern: /(?:SELECT|INSERT|UPDATE|DELETE)\b[^\n;]*(?:\$\{[^}]+\}|['"]\s*\+\s*[a-zA-Z_$]|\.\s*\$_[A-Z]+)/i,
    impactAr: 'تمكّن المهاجم من تجاوز تسجيل الدخول، سحب قاعدة البيانات بالكامل، أو تعديل/حذف السجلات.',
    impactEn: 'Allows attackers to bypass authentication, dump sensitive tables, or modify/delete records.',
    safeVerification: 'Review every DB query call and confirm all user inputs are passed as bound parameters ($1, ?).',
    remediationAr: 'استخدم الاستعلامات المعلمية (Prepared Statements / Parameterized Queries) أو ORM بدلاً من دمج المتغيرات نصياً.',
    remediationEn: 'Use parameterized queries / prepared statements ($1, $2) or a safe ORM instead of string interpolation.',
    secureCodeFix: `// Safe Parameterized Query (PostgreSQL / pg)\nconst result = await client.query(\n  'SELECT id, username FROM users WHERE username = $1 AND password_hash = $2',\n  [username, passwordHash]\n);`
  },
  {
    id: 'sast-command-injection',
    nameEn: 'OS Command Injection Risk',
    nameAr: 'ثغرة حقن أوامر نظام التشغيل (Command Injection)',
    type: 'Command Injection',
    severity: 'CRITICAL',
    cvssScore: 9.8,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    cweId: 'CWE-78',
    cweName: 'OS Command Injection',
    owaspId: 'A03:2021',
    pattern: /\b(?:exec|execSync|shell_exec|system|passthru|popen|os\.system)\s*\([^)]*(?:\$\{|req\.|\+|f['"]|\$_)/i,
    impactAr: 'تسمح بتنفيذ أوامر نظام عشوائية والسيطرة الكاملة على الخادم (RCE).',
    impactEn: 'Enables arbitrary Remote Code Execution (RCE) on the underlying server.',
    safeVerification: 'Verify shell calls use execFile/spawn with shell: false and strict argument allowlists.',
    remediationAr: 'تجنب تشغيل الـ Shell مع مدخلات المستخدم؛ استخدم execFile أو spawn مع shell: false وقائمة سماح صارمة.',
    remediationEn: 'Avoid shell execution with user input; use execFile/spawn with shell: false and strict allowlists.',
    secureCodeFix: `import { execFile } from 'node:child_process';\nexecFile('/usr/bin/ping', ['-c', '2', validatedHost], { shell: false }, cb);`
  },
  {
    id: 'sast-eval-exec',
    nameEn: 'Unsafe Dynamic Code Evaluation (eval / new Function)',
    nameAr: 'تنفيذ كود ديناميكي غير آمن (eval / new Function)',
    type: 'Code Injection',
    severity: 'HIGH',
    cvssScore: 8.8,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:H',
    cweId: 'CWE-95',
    cweName: 'Improper Neutralization of Directives in Dynamically Evaluated Code',
    owaspId: 'A03:2021',
    pattern: /\b(?:eval|new\s+Function)\s*\(/,
    impactAr: 'تنفيذ شيفرات برمجية خبيثة داخل التطبيق أو المتصفح.',
    impactEn: 'Allows arbitrary code execution inside the application runtime.',
    safeVerification: 'Search codebase for eval() and replace with JSON.parse() or explicit dispatch maps.',
    remediationAr: 'استبدل eval بـ JSON.parse أو جدول دوال صريح ومحدد مسبقاً.',
    remediationEn: 'Replace eval() / new Function() with JSON.parse() or an explicit handler map.',
    secureCodeFix: `// Safe Alternative\nconst data = JSON.parse(rawInput);`
  },
  {
    id: 'sast-xss-sink',
    nameEn: 'Cross-Site Scripting (DOM / Reflected XSS Sink)',
    nameAr: 'ثغرة حقن السكربتات عبر المواقع (XSS)',
    type: 'Cross-Site Scripting (XSS)',
    severity: 'HIGH',
    cvssScore: 7.1,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N',
    cweId: 'CWE-79',
    cweName: 'Improper Neutralization of Input During Web Page Generation',
    owaspId: 'A03:2021',
    pattern: /(?:\.innerHTML\s*=|\.outerHTML\s*=|document\.write\s*\(|dangerouslySetInnerHTML|res\.send\s*\(\s*`[^`]*<[^`]*\$\{)/,
    impactAr: 'تسمح بحقن كود JavaScript خبيث لسرقة الجلسات أو تنفيذ عمليات باسم الضحية.',
    impactEn: 'Enables arbitrary JavaScript execution in victim browsers, session hijacking, and defacement.',
    safeVerification: 'Verify HTML output is escaped via textContent or sanitized with DOMPurify.',
    remediationAr: 'استخدم textContent بدلاً من innerHTML أو نظّف المخرجات بمكتبة DOMPurify مع تفعيل CSP صارم.',
    remediationEn: 'Use textContent instead of innerHTML or sanitize with DOMPurify alongside strict CSP.',
    secureCodeFix: `// Safe DOM Output\nelement.textContent = userInput;\n// Or sanitize HTML explicitly:\nelement.innerHTML = DOMPurify.sanitize(userHtml);`
  },
  {
    id: 'sast-hardcoded-secret',
    nameEn: 'Hardcoded Secret / Password / API Key in Source Code',
    nameAr: 'كلمة مرور أو مفتاح API مكتوب بشكل صريح داخل الكود',
    type: 'Hardcoded Credentials',
    severity: 'HIGH',
    cvssScore: 8.2,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N',
    cweId: 'CWE-798',
    cweName: 'Use of Hard-coded Credentials',
    owaspId: 'A07:2021',
    pattern: /(?:password|passwd|secret|api_?key|jwt_?secret|private_?key)\s*[:=]\s*['"][^'"]{6,}['"]/i,
    impactAr: 'تسريب المفاتيح وكلمات المرور في الكود المصدري أو مستودعات Git يؤدي لاختراق مباشر للخدمة.',
    impactEn: 'Exposing credentials in source code or repositories grants immediate unauthorized access.',
    safeVerification: 'Audit source files for literal secrets and rotate any exposed keys immediately.',
    remediationAr: 'انقل جميع الأسرار ومفاتيح API إلى متغيرات البيئة (process.env) ولا تحفظها داخل الكود أبداً.',
    remediationEn: 'Move all secrets and passwords to server environment variables (process.env) and rotate exposed keys.',
    secureCodeFix: `// Load strictly from Environment Variables\nconst dbPassword = process.env.DATABASE_PASSWORD;\nif (!dbPassword) throw new Error('Missing DATABASE_PASSWORD');`
  },
  {
    id: 'sast-ssrf',
    nameEn: 'Server-Side Request Forgery (SSRF) via Unvalidated URL',
    nameAr: 'تزوير طلبات الخادم (SSRF) عبر رابط غير متحقق منه',
    type: 'SSRF',
    severity: 'HIGH',
    cvssScore: 8.6,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:N/A:N',
    cweId: 'CWE-918',
    cweName: 'Server-Side Request Forgery (SSRF)',
    owaspId: 'A10:2021',
    pattern: /\b(?:fetch|axios\.(?:get|post|request)|http\.get|https\.get)\s*\(\s*(?:req\.(?:body|query|params)|url\b)/i,
    impactAr: 'يسمح للمهاجم بالوصول لخدمات الشبكة الداخلية أو بيانات Metadata السحابية (169.254.169.254).',
    impactEn: 'Allows probing internal services and cloud metadata endpoints (169.254.169.254).',
    safeVerification: 'Verify outbound requests enforce HTTPS allowlists and block RFC1918/loopback/link-local IPs.',
    remediationAr: 'تحقق من أن الرابط عام (Public HTTPS) وافحص عنوان IP بعد حل DNS لمنع الشبكات الداخلية.',
    remediationEn: 'Validate URL scheme/host against an allowlist and block private/loopback/link-local IPs after DNS resolution.',
    secureCodeFix: `const parsed = new URL(inputUrl);\nif (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {\n  throw new Error('Blocked SSRF target');\n}`
  },
  {
    id: 'sast-path-traversal',
    nameEn: 'Path Traversal in File System Access',
    nameAr: 'ثغرة تجاوز المسار والوصول لملفات الخادم (Path Traversal)',
    type: 'Path Traversal',
    severity: 'HIGH',
    cvssScore: 7.5,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N',
    cweId: 'CWE-22',
    cweName: 'Improper Limitation of a Pathname to a Restricted Directory',
    owaspId: 'A01:2021',
    pattern: /\b(?:readFile|readFileSync|sendFile|createReadStream|open)\s*\([^)]*(?:req\.(?:query|params|body)|\+\s*[a-zA-Z_$])/i,
    impactAr: 'قد تتيح قراءة ملفات حساسة من الخادم مثل /etc/passwd أو .env عبر تسلسل ../',
    impactEn: 'Can allow reading arbitrary server files such as .env or /etc/passwd via ../ sequences.',
    safeVerification: 'Verify resolved paths start strictly with the intended base directory using path.resolve().',
    remediationAr: 'استخدم path.basename وتحقق من أن المسار النهائي يبدأ فعلياً بمجلد الملفات المسموح فقط.',
    remediationEn: 'Use path.basename() and assert path.resolve(baseDir, name).startsWith(baseDir + path.sep).',
    secureCodeFix: `const safeName = path.basename(req.params.file);\nconst fullPath = path.resolve(SAFE_DIR, safeName);\nif (!fullPath.startsWith(SAFE_DIR + path.sep)) return res.status(403).end();`
  },
  {
    id: 'sast-tls-disabled',
    nameEn: 'Disabled TLS Certificate Verification',
    nameAr: 'تعطيل التحقق من شهادات التشفير TLS',
    type: 'Broken TLS Verification',
    severity: 'HIGH',
    cvssScore: 7.4,
    cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N',
    cweId: 'CWE-295',
    cweName: 'Improper Certificate Validation',
    owaspId: 'A02:2021',
    pattern: /(?:rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0['"]?)/i,
    impactAr: 'يعرّض الاتصالات الصادرة لهجمات الوسيط (Man-in-the-Middle) وتزوير الشهادات.',
    impactEn: 'Exposes outbound connections to Man-in-the-Middle (MITM) certificate spoofing.',
    safeVerification: 'Confirm rejectUnauthorized is true and NODE_TLS_REJECT_UNAUTHORIZED is never set to 0 in production.',
    remediationAr: 'فعّل التحقق الكامل من الشهادات (rejectUnauthorized: true) ولا تعطله في بيئة الإنتاج.',
    remediationEn: 'Keep rejectUnauthorized: true and trust proper CA certificates in production.',
    secureCodeFix: `const agent = new https.Agent({ rejectUnauthorized: true });`
  },
  {
    id: 'sast-weak-crypto',
    nameEn: 'Weak Cryptographic Hash (MD5 / SHA-1)',
    nameAr: 'استخدام خوارزمية تجزئة ضعيفة (MD5 / SHA-1)',
    type: 'Weak Cryptography',
    severity: 'MEDIUM',
    cvssScore: 6.5,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:N',
    cweId: 'CWE-327',
    cweName: 'Use of a Broken or Risky Cryptographic Algorithm',
    owaspId: 'A02:2021',
    pattern: /(?:createHash\s*\(\s*['"](?:md5|sha1)['"]\s*\)|\bmd5\s*\(|\bsha1\s*\()/i,
    impactAr: 'خوارزميات MD5 وSHA-1 سهلة الكسر ولا تصلح أبداً لتشفير كلمات المرور أو التوقيعات.',
    impactEn: 'MD5 and SHA-1 are cryptographically broken and unsafe for passwords or integrity signatures.',
    safeVerification: 'Verify passwords use bcrypt/Argon2 and hashes use SHA-256/SHA-512.',
    remediationAr: 'استخدم bcrypt أو Argon2 لكلمات المرور وSHA-256 للبصمات.',
    remediationEn: 'Use Argon2 or bcrypt for passwords and SHA-256+ for cryptographic digests.',
    secureCodeFix: `import bcrypt from 'bcryptjs';\nconst passwordHash = await bcrypt.hash(plainPassword, 12);`
  },
  {
    id: 'sast-cors-wildcard',
    nameEn: 'Permissive Wildcard CORS Configuration',
    nameAr: 'إعداد CORS مفتوح للجميع (*)',
    type: 'CORS Misconfiguration',
    severity: 'MEDIUM',
    cvssScore: 6.5,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N',
    cweId: 'CWE-942',
    cweName: 'Overly Permissive Cross-domain Whitelist',
    owaspId: 'A05:2021',
    pattern: /(?:Access-Control-Allow-Origin['"]?\s*[:=,]\s*['"]\*['"]|cors\s*\(\s*\{\s*origin\s*:\s*(?:true|['"]\*['"]))/i,
    impactAr: 'يسمح لأي نطاق خارجي بإرسال طلبات وقراءة استجابات واجهات API.',
    impactEn: 'Allows arbitrary external origins to interact with API endpoints.',
    safeVerification: 'Confirm CORS origin is restricted to trusted frontend hostnames.',
    remediationAr: 'قيّد CORS بقائمة نطاقات موثوقة ومحددة بدقة بدلاً من * أو true.',
    remediationEn: 'Restrict CORS to an explicit allowlist of trusted origins.',
    secureCodeFix: `app.use(cors({ origin: ['https://yourdomain.com'], credentials: true }));`
  },
  {
    id: 'sast-open-redirect',
    nameEn: 'Unvalidated Open Redirect',
    nameAr: 'إعادة توجيه مفتوحة غير محمية (Open Redirect)',
    type: 'Open Redirect',
    severity: 'MEDIUM',
    cvssScore: 6.1,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N',
    cweId: 'CWE-601',
    cweName: 'URL Redirection to Untrusted Site',
    owaspId: 'A01:2021',
    pattern: /res\.redirect\s*\(\s*req\.(?:query|body|params)\b/i,
    impactAr: 'يُستغل في حملات التصيّد لإعادة توجيه المستخدمين من نطاق موثوق إلى موقع مزيف.',
    impactEn: 'Abused in phishing campaigns to redirect users from a trusted domain to malicious sites.',
    safeVerification: 'Verify redirect targets are restricted to relative paths starting with "/" (not "//").',
    remediationAr: 'اقبل المسارات الداخلية الآمنة فقط أو قائمة روابط معتمدة قبل استدعاء res.redirect.',
    remediationEn: 'Allow only validated relative internal paths or allowlisted redirect destinations.',
    secureCodeFix: `const nextUrl = String(req.query.next || '/');\nconst safeNext = nextUrl.startsWith('/') && !nextUrl.startsWith('//') ? nextUrl : '/';\nres.redirect(safeNext);`
  },
  {
    id: 'sast-jwt-weak',
    nameEn: 'Insecure JWT Verification (jwt.decode or alg: none)',
    nameAr: 'تحقق JWT غير آمن (بدون توقيع أو خوارزمية none)',
    type: 'Broken Authentication',
    severity: 'HIGH',
    cvssScore: 8.1,
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N',
    cweId: 'CWE-347',
    cweName: 'Improper Verification of Cryptographic Signature',
    owaspId: 'A07:2021',
    pattern: /(?:jwt\.decode\s*\(|algorithms?\s*:\s*\[?\s*['"]none['"])/i,
    impactAr: 'يتيح تزوير رموز الدخول وانتحال صلاحيات المدير بدون معرفة المفتاح السري.',
    impactEn: 'Allows forging authentication tokens and impersonating privileged accounts.',
    safeVerification: 'Verify jwt.verify() is used with an explicit strong algorithm (HS256/RS256).',
    remediationAr: 'استخدم jwt.verify() مع تحديد الخوارزمية صراحةً (algorithms: ["HS256"]).',
    remediationEn: 'Always call jwt.verify(token, secret, { algorithms: ["HS256"] }) instead of jwt.decode().',
    secureCodeFix: `const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });`
  }
];

export function runSastCodeAudit({ code, fileName = 'snippet.js', language = 'javascript' } = {}) {
  const src = String(code || '');
  if (!src.trim()) {
    const err = new Error('Source code is required for SAST analysis.');
    err.statusCode = 400;
    throw err;
  }
  if (src.length > 120000) {
    const err = new Error('Code snippet exceeds maximum 120 KB limit.');
    err.statusCode = 413;
    throw err;
  }

  const lines = src.split(/\r?\n/);
  const scannedAtIso = new Date().toISOString();
  const findings = [];

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineText = lines[idx];
    if (!lineText.trim() || /^\s*(\/\/|#|\*)/.test(lineText)) continue;

    for (const rule of SAST_RULES) {
      if (rule.pattern.test(lineText)) {
        const owaspObj = OWASP_TOP_10_2021.find((o) => o.id === rule.owaspId) || OWASP_TOP_10_2021[2];
        const startCtx = Math.max(0, idx - 1);
        const endCtx = Math.min(lines.length - 1, idx + 1);
        const snippet = lines
          .slice(startCtx, endCtx + 1)
          .map((l, offset) => `${startCtx + offset + 1}: ${l}`)
          .join('\n');

        findings.push({
          id: `${rule.id}-L${idx + 1}`,
          nameEn: rule.nameEn,
          nameAr: rule.nameAr,
          type: rule.type,
          location: `${fileName} • Line ${idx + 1}`,
          lineNumber: idx + 1,
          severity: rule.severity,
          cvssScore: rule.cvssScore,
          cvssVector: rule.cvssVector,
          cweId: rule.cweId,
          cweName: rule.cweName,
          owaspId: owaspObj.id,
          owaspLabelEn: `${owaspObj.id}: ${owaspObj.nameEn}`,
          owaspLabelAr: `${owaspObj.id}: ${owaspObj.nameAr}`,
          evidence: snippet,
          impactAr: rule.impactAr,
          impactEn: rule.impactEn,
          safeVerification: rule.safeVerification,
          remediationAr: rule.remediationAr,
          remediationEn: rule.remediationEn,
          secureCodeFix: rule.secureCodeFix,
          status: 'Confirmed',
          scannedAt: scannedAtIso,
          rescanSupported: true
        });
      }
    }
  }

  findings.sort((a, b) => Number(b.cvssScore || 0) - Number(a.cvssScore || 0));

  const penalty = findings.reduce(
    (sum, f) => sum + (f.severity === 'CRITICAL' ? 28 : f.severity === 'HIGH' ? 18 : f.severity === 'MEDIUM' ? 10 : 5),
    0
  );
  const score = Math.max(0, Math.min(100, 100 - penalty));
  const grade = score >= 95 ? 'A+' : score >= 85 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';
  const owaspMatrix = buildOwaspTop10Matrix(findings);

  const markdownReport = buildExpertMarkdownReport({
    title: `تقرير تدقيق الكود المصدري (SAST) — ${fileName}`,
    target: `${fileName} (${language})`,
    grade,
    score,
    scannedAt: scannedAtIso,
    findings
  });

  return {
    fileName,
    language,
    linesAnalyzed: lines.length,
    scannedAt: scannedAtIso,
    grade,
    score,
    counts: {
      critical: findings.filter((f) => f.severity === 'CRITICAL').length,
      high: findings.filter((f) => f.severity === 'HIGH').length,
      medium: findings.filter((f) => f.severity === 'MEDIUM').length,
      low: findings.filter((f) => f.severity === 'LOW').length
    },
    owaspMatrix,
    findings,
    markdownReport
  };
}

export async function runAiAutoPatchCode({ code, findings = [], language = 'javascript', lang = 'ar' } = {}) {
  const prompt =
    lang === 'ar'
      ? `أنت مهندس أمن سيبراني خبير (AppSec). أعد كتابة الكود التالي بشكل آمن تماماً مع إصلاح كل الثغرات المكتشفة أدناه، ثم اشرح التغييرات في 3 نقاط مختصرة:\n\nالثغرات المكتشفة:\n${JSON.stringify(findings.map((f) => ({ line: f.lineNumber, name: f.nameEn, cwe: f.cweId })))}\n\nالكود الأصلي (${language}):\n\`\`\`${language}\n${String(code || '').slice(0, 12000)}\n\`\`\``
      : `You are a Principal AppSec Engineer. Rewrite the following ${language} code securely fixing every detected vulnerability below, followed by 3 concise bullet points explaining the fixes:\n\nDetected Findings:\n${JSON.stringify(findings.map((f) => ({ line: f.lineNumber, name: f.nameEn, cwe: f.cweId })))}\n\nOriginal Code:\n\`\`\`${language}\n${String(code || '').slice(0, 12000)}\n\`\`\``;
  const ai = await runCyberShieldAiChat({ message: prompt, lang });
  return { patchedReply: ai?.reply || '', provider: ai?.provider || 'ai' };
}

export async function runAiFindingAdvisor({ finding, stack = 'Node.js / Express / Nginx', lang = 'ar' } = {}) {
  const prompt =
    lang === 'ar'
      ? `بصفتك خبير أمن سيبراني دفاعي، اشرح بإيجاز عملي كيفية إصلاح هذه الملاحظة الأمنية في بيئة (${stack}) مع مثال كود آمن جاهز وطريقة تحقق آمنة بعد الإصلاح:\n${JSON.stringify(finding)}`
      : `As a Principal Defensive Security Engineer, give concise practical remediation steps, ready-to-use secure code for (${stack}), and safe post-fix verification for this finding:\n${JSON.stringify(finding)}`;
  const ai = await runCyberShieldAiChat({ message: prompt, lang });
  return { advice: ai?.reply || '', provider: ai?.provider || 'ai' };
}

export function resetEnterpriseAuditForTests() {
  memAuditHistory.length = 0;
}

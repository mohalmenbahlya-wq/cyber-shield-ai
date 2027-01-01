import net from 'node:net';
import { getRootDomain } from './safeWebAndDomain.js';

// =========================================================================
// CYBER SHIELD AI — Advanced Phishing Intelligence Engine
// Layer 3: URL Structure, Brand Impersonation (Typosquatting/Homoglyph),
//          Phishing Evidence Correlation & 0–100 Intelligent Risk Scorer
// =========================================================================

export const BRAND_CATALOG = [
  { name: 'Almarai', nameAr: 'المراعي', keywords: ['almarai', 'المراعي'], officialDomains: ['almarai.com'] },
  { name: 'Microsoft', nameAr: 'مايكروسوفت', keywords: ['microsoft', 'office365', 'outlook', 'onedrive', 'sharepoint'], officialDomains: ['microsoft.com', 'microsoftonline.com', 'live.com', 'office.com', 'outlook.com', 'azure.com'] },
  { name: 'Google', nameAr: 'جوجل', keywords: ['google', 'gmail', 'googlepay'], officialDomains: ['google.com', 'gmail.com', 'youtube.com', 'gstatic.com', 'googleapis.com', 'abc.xyz'] },
  { name: 'Apple', nameAr: 'أبل', keywords: ['apple', 'icloud', 'appleid'], officialDomains: ['apple.com', 'icloud.com'] },
  { name: 'PayPal', nameAr: 'باي بال', keywords: ['paypal'], officialDomains: ['paypal.com', 'paypal.me'] },
  { name: 'Amazon', nameAr: 'أمازون', keywords: ['amazon', 'aws'], officialDomains: ['amazon.com', 'amazon.ae', 'amazon.sa', 'amazonaws.com'] },
  { name: 'Facebook / Meta', nameAr: 'فيسبوك / ميتا', keywords: ['facebook', 'fb-verify', 'meta-business'], officialDomains: ['facebook.com', 'fb.com', 'meta.com', 'messenger.com'] },
  { name: 'Instagram', nameAr: 'إنستغرام', keywords: ['instagram'], officialDomains: ['instagram.com'] },
  { name: 'WhatsApp', nameAr: 'واتساب', keywords: ['whatsapp'], officialDomains: ['whatsapp.com', 'wa.me'] },
  { name: 'Telegram', nameAr: 'تيليغرام', keywords: ['telegram'], officialDomains: ['telegram.org', 't.me'] },
  { name: 'Netflix', nameAr: 'نتفلكس', keywords: ['netflix'], officialDomains: ['netflix.com'] },
  { name: 'DHL', nameAr: 'دي إتش إل', keywords: ['dhl-express', 'dhl-track', 'dhl'], officialDomains: ['dhl.com'] },
  { name: 'Aramex', nameAr: 'أرامكس', keywords: ['aramex', 'أرامكس'], officialDomains: ['aramex.com'] },
  { name: 'Zain', nameAr: 'زين', keywords: ['zain-iq', 'zainiraq', 'زين العراق'], officialDomains: ['zain.com', 'iq.zain.com'] },
  { name: 'ZainCash', nameAr: 'زين كاش', keywords: ['zaincash', 'زين كاش'], officialDomains: ['zaincash.iq'] },
  { name: 'Asiacell', nameAr: 'آسياسيل', keywords: ['asiacell', 'آسياسيل'], officialDomains: ['asiacell.com'] },
  { name: 'Korek Telecom', nameAr: 'كورك تليكوم', keywords: ['korektel', 'korek'], officialDomains: ['korektel.com'] },
  { name: 'QiCard', nameAr: 'كي كارد', keywords: ['qicard', 'كي كارد', 'ماستر النخيل'], officialDomains: ['qi.iq', 'qicard.net'] },
  { name: 'First Iraqi Bank (FIB)', nameAr: 'المصرف العراقي الأول', keywords: ['fib-iq', 'firstiraqibank'], officialDomains: ['fib.iq'] },
  { name: 'Rafidain Bank', nameAr: 'مصرف الرافدين', keywords: ['rafidain', 'مصرف الرافدين'], officialDomains: ['rafidain-bank.gov.iq'] },
  { name: 'Trade Bank of Iraq (TBI)', nameAr: 'المصرف العراقي للتجارة', keywords: ['tbi-iraq', 'tradebankofiraq'], officialDomains: ['tbi.com.iq'] },
  { name: 'STC', nameAr: 'إس تي سي', keywords: ['stc-sa', 'mystc'], officialDomains: ['stc.com.sa'] },
  { name: 'Al Rajhi Bank', nameAr: 'مصرف الراجحي', keywords: ['alrajhi', 'الراجحي'], officialDomains: ['alrajhibank.com.sa'] },
  { name: 'Binance', nameAr: 'باينانس', keywords: ['binance'], officialDomains: ['binance.com'] },
  { name: 'GitHub', nameAr: 'غيت هاب', keywords: ['github'], officialDomains: ['github.com', 'github.io'] },
  { name: 'LinkedIn', nameAr: 'لينكدإن', keywords: ['linkedin'], officialDomains: ['linkedin.com'] },
  { name: 'Adobe', nameAr: 'أدوبي', keywords: ['adobe'], officialDomains: ['adobe.com'] },
  { name: 'Dropbox', nameAr: 'دروب بوكس', keywords: ['dropbox'], officialDomains: ['dropbox.com'] }
];

const URL_SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'rb.gy', 'is.gd', 'ow.ly', 'cutt.ly',
  'shorturl.at', 'tiny.cc', 'rebrand.ly', 'lnkd.in', 'buff.ly', 's.id', 'goo.gl'
]);

const HIGH_ABUSE_TLDS = new Set(['tk', 'ml', 'ga', 'cf', 'gq', 'xyz', 'top', 'click', 'zip', 'mov', 'work', 'buzz', 'icu']);

function normalizeHomoglyphs(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/3/g, 'e')
    .replace(/5/g, 's')
    .replace(/4/g, 'a')
    .replace(/7/g, 't')
    .replace(/@/g, 'a');
}

export function levenshteinDistance(a, b) {
  const s = String(a || '');
  const t = String(b || '');
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  const v0 = new Array(t.length + 1);
  const v1 = new Array(t.length + 1);
  for (let i = 0; i <= t.length; i++) v0[i] = i;
  for (let i = 0; i < s.length; i++) {
    v1[0] = i + 1;
    for (let j = 0; j < t.length; j++) {
      const cost = s[i] === t[j] ? 0 : 1;
      v1[j + 1] = Math.min(v1[j] + 1, v0[j + 1] + 1, v0[j] + cost);
    }
    for (let j = 0; j <= t.length; j++) v0[j] = v1[j];
  }
  return v0[t.length];
}

export function isOfficialDomainOfBrand(hostname, brand) {
  const h = String(hostname || '').toLowerCase();
  return brand.officialDomains.some((dom) => h === dom || h.endsWith(`.${dom}`));
}

export function findExactOfficialBrand(hostname) {
  return BRAND_CATALOG.find((b) => isOfficialDomainOfBrand(hostname, b)) || null;
}

// ---------- Stage 1: Advanced URL Structure Analysis ----------
export function analyzeUrlStructure(parsedUrl, rawInput) {
  const hostname = parsedUrl.hostname.toLowerCase();
  const rootDomain = getRootDomain(hostname);
  const labels = hostname.split('.').filter(Boolean);
  const tld = labels.length >= 2 && !net.isIP(hostname) ? labels[labels.length - 1] : '';
  const subdomainPart = hostname === rootDomain ? '' : hostname.slice(0, -(rootDomain.length + 1));
  const fullUrl = parsedUrl.toString();
  const officialBrand = findExactOfficialBrand(hostname);

  const isIpHost = Boolean(net.isIP(hostname));
  const isPunycode = hostname.includes('xn--');
  const hasAtTrick = Boolean(parsedUrl.username || parsedUrl.password || /@/.test(rawInput.split(/[?#]/)[0]));
  const isShortener = URL_SHORTENERS.has(hostname) || URL_SHORTENERS.has(rootDomain);
  const encodedMatches = fullUrl.match(/%[0-9a-f]{2}/gi) || [];
  const hasHeavyEncoding = encodedMatches.length >= 4 || /%25[0-9a-f]{2}/i.test(fullUrl); // double encoding!
  const isPlainHttp = parsedUrl.protocol === 'http:';
  const subdomainDepth = isIpHost ? 0 : Math.max(0, labels.length - rootDomain.split('.').length);
  const isHighAbuseTld = Boolean(tld && HIGH_ABUSE_TLDS.has(tld) && !officialBrand);

  const indicators = [];

  if (isIpHost) {
    indicators.push({
      id: 'ip-host',
      category: 'url_structure',
      severity: 'High',
      points: 24,
      title: { en: 'Raw IP Address Used Instead of Domain', ar: 'استخدام عنوان IP مباشر بدلاً من اسم نطاق' },
      reason: {
        en: `Hostname is a raw IP (${hostname}) instead of a registered domain name.`,
        ar: `الرابط يستخدم عنوان IP مباشر (${hostname}) بدلاً من اسم نطاق مسجل، وهو أسلوب شائع لتجاوز فلاتر النطاقات.`
      },
      evidence: `Host: ${hostname}`
    });
  }

  if (isPunycode) {
    indicators.push({
      id: 'punycode-idn',
      category: 'url_structure',
      severity: 'High',
      points: 22,
      title: { en: 'Punycode / IDN Homograph Encoding (xn--)', ar: 'ترميز نطاق دولي Punycode (xn--)' },
      reason: {
        en: 'Hostname contains xn-- punycode labels frequently abused in visual homograph spoofing.',
        ar: 'يحتوي النطاق على ترميز xn-- الذي يُستغل أحياناً لتقليد أسماء النطاقات بأحرف متشابهة بصرياً.'
      },
      evidence: `Punycode Hostname: ${hostname}`
    });
  }

  if (hasAtTrick) {
    indicators.push({
      id: 'at-symbol-obfuscation',
      category: 'url_structure',
      severity: 'High',
      points: 24,
      title: { en: 'Embedded Credentials / "@" Authority Obfuscation', ar: 'وجود رمز @ لإخفاء الوجهة الحقيقية' },
      reason: {
        en: 'URL authority contains "@" which tricks browsers/users into misreading the real target host.',
        ar: 'وجود رمز @ في الجزء الأول من الرابط يُستخدم لخداع المستخدم وإخفاء النطاق الفعلي.'
      },
      evidence: `Authority contains embedded userinfo before host ${hostname}`
    });
  }

  if (isShortener) {
    indicators.push({
      id: 'url-shortener',
      category: 'url_structure',
      severity: 'Low',
      points: 10,
      title: { en: `URL Shortener Service (${hostname})`, ar: `رابط مختصر يخفي الوجهة النهائية (${hostname})` },
      reason: {
        en: 'Shortened URLs obscure the actual landing domain until expanded via redirect analysis.',
        ar: 'الروابط المختصرة تخفي الوجهة الحقيقية للرابط؛ تم تتبع التحويل للتحقق من النطاق النهائي.'
      },
      evidence: `Shortener host: ${hostname}`
    });
  }

  if (hasHeavyEncoding) {
    indicators.push({
      id: 'url-encoding-obfuscation',
      category: 'url_structure',
      severity: 'Medium',
      points: 12,
      title: { en: `Excessive or Double URL Encoding (${encodedMatches.length} sequences)`, ar: `تشفير مفرط أو مزدوج داخل الرابط (${encodedMatches.length})` },
      reason: {
        en: 'Heavy or double percent-encoding (%25xx) is often used to evade URL inspection filters.',
        ar: 'استخدام ترميز مفرط أو مزدوج في الرابط قد يهدف لإخفاء الكلمات المشبوهة عن أنظمة الفحص.'
      },
      evidence: `Encoded sequences found: ${encodedMatches.slice(0, 8).join(', ')}`
    });
  }

  if (subdomainDepth >= 3 && !officialBrand) {
    indicators.push({
      id: 'deep-subdomains',
      category: 'url_structure',
      severity: 'Medium',
      points: 12,
      title: { en: `Excessive Subdomain Nesting (${subdomainDepth} levels)`, ar: `تعدد مفرط في النطاقات الفرعية (${subdomainDepth} مستويات)` },
      reason: {
        en: `Subdomain stack "${subdomainPart}" sits above root domain "${rootDomain}".`,
        ar: `النطاق الفرعي "${subdomainPart}" متداخل بشكل غير معتاد فوق النطاق الرئيسي "${rootDomain}".`
      },
      evidence: `Subdomains: ${subdomainPart} | Root: ${rootDomain}`
    });
  }

  if (isPlainHttp) {
    indicators.push({
      id: 'plain-http',
      category: 'url_structure',
      severity: 'Low',
      points: 8,
      title: { en: 'Unencrypted Plain HTTP Protocol', ar: 'اتصال غير مشفر عبر HTTP' },
      reason: {
        en: 'URL uses plaintext HTTP (note: plain HTTP alone is not proof of phishing, nor does HTTPS prove safety).',
        ar: 'الرابط يستخدم HTTP بدون تشفير (ملاحظة: غياب HTTPS وحده لا يثبت التصيد، كما أن وجود HTTPS لا يثبت الأمان).'
      },
      evidence: `Protocol: HTTP`
    });
  }

  // Strictly non-decisive contextual note for high-abuse TLDs (.xyz alone NEVER classifies a site as malicious!)
  if (isHighAbuseTld) {
    indicators.push({
      id: 'tld-context-note',
      category: 'url_structure',
      severity: 'Informational',
      points: 4,
      title: { en: `Contextual TLD Note (.${tld} — Not Sufficient Alone)`, ar: `ملاحظة سياقية حول الامتداد (.${tld} — غير كافٍ وحده)` },
      reason: {
        en: `The .${tld} TLD appears frequently in disposable campaigns, but is NEVER treated as sufficient proof of phishing on its own.`,
        ar: `الامتداد .${tld} يُلاحظ بكثرة في الحملات المؤقتة، لكنه لا يُعتبر إطلاقاً دليلاً كافياً وحده على التصيد.`
      },
      evidence: `TLD: .${tld} (low weight: +4 pts only)`
    });
  }

  if (fullUrl.length > 120 && !officialBrand) {
    indicators.push({
      id: 'long-url',
      category: 'url_structure',
      severity: 'Informational',
      points: 4,
      title: { en: `Long URL (${fullUrl.length} chars)`, ar: `طول رابط غير معتاد (${fullUrl.length} حرفاً)` },
      reason: {
        en: 'Very long URLs can obscure the true destination host on mobile screens.',
        ar: 'الروابط الطويلة قد تُخفي النطاق الحقيقي على شاشات الهواتف.'
      },
      evidence: `Length: ${fullUrl.length} chars`
    });
  }

  return {
    hostname,
    rootDomain,
    subdomainPart,
    subdomainDepth,
    tld,
    isIpHost,
    isPunycode,
    hasAtTrick,
    isShortener,
    hasHeavyEncoding,
    isPlainHttp,
    officialBrandMatch: officialBrand ? { name: officialBrand.name, nameAr: officialBrand.nameAr, domains: officialBrand.officialDomains } : null,
    indicators
  };
}

// ---------- Stage 4: Brand Impersonation & Typosquatting Engine ----------
export function detectBrandImpersonation({ originalUrl, finalUrl, content }) {
  const urlsToCheck = [...new Set([originalUrl, finalUrl].filter(Boolean))];
  const detected = [];
  const seenBrands = new Set();

  for (const raw of urlsToCheck) {
    let parsed;
    try { parsed = new URL(raw); } catch { continue; }
    const hostname = parsed.hostname.toLowerCase();
    const rootDomain = getRootDomain(hostname);
    const rootLabel = rootDomain.split('.')[0] || '';
    const normRootLabel = normalizeHomoglyphs(rootLabel);
    const pathAndSub = `${hostname === rootDomain ? '' : hostname.slice(0, -(rootDomain.length + 1))} ${decodeURIComponentSafe(parsed.pathname)}`.toLowerCase();
    const pageText = content?.inspected ? `${content.title || ''} ${content.metaDescription || ''} ${content.textSample || ''}`.toLowerCase() : '';

    for (const brand of BRAND_CATALOG) {
      // Official domain of this brand is legitimate — never flag as impersonation!
      if (isOfficialDomainOfBrand(hostname, brand)) continue;
      if (seenBrands.has(brand.name)) continue;

      const evidences = [];
      let method = null;
      let points = 0;

      // 1. Typosquatting / Homoglyph on root domain label (e.g., rnicrosoft.com, micr0soft.com, almarai-gifts.xyz)
      for (const dom of brand.officialDomains) {
        const officialLabel = dom.split('.')[0];
        if (officialLabel.length < 4) continue;
        const distRaw = levenshteinDistance(rootLabel, officialLabel);
        const distNorm = levenshteinDistance(normRootLabel, officialLabel);
        if (normRootLabel === officialLabel && rootLabel !== officialLabel) {
          evidences.push(`Homoglyph/character substitution on root domain "${rootDomain}" imitating "${dom}"`);
          method = 'homoglyph_spoofing';
          points = Math.max(points, 36);
        } else if (distNorm >= 1 && distNorm <= (officialLabel.length >= 7 ? 2 : 1) && rootLabel.length >= officialLabel.length - 1) {
          evidences.push(`Typosquatting similarity (edit distance ${distNorm}) between "${rootDomain}" and official "${dom}"`);
          method = method || 'typosquatting';
          points = Math.max(points, 32);
        } else if (normRootLabel.includes(officialLabel) && rootLabel !== officialLabel) {
          evidences.push(`Root domain "${rootDomain}" embeds brand name "${officialLabel}" outside official domain "${dom}"`);
          method = method || 'brand_in_domain';
          points = Math.max(points, 30);
        }
      }

      // 2. Misleading brand keyword in subdomain or path (e.g., login.microsoft.evil.com or evil.com/almarai-gift)
      const kwHit = brand.keywords.find((kw) => kw.length >= 4 && pathAndSub.includes(kw.toLowerCase()));
      if (kwHit) {
        evidences.push(`Misleading brand reference "${kwHit}" in URL subdomain/path on unrelated domain "${rootDomain}"`);
        method = method || 'brand_in_subdomain_or_path';
        points = Math.max(points, 26);
      }

      // 3. Brand identity claimed inside webpage title/content on non-official domain
      const pageKwHit = pageText && brand.keywords.find((kw) => kw.length >= 4 && pageText.includes(kw.toLowerCase()));
      if (pageKwHit && (evidences.length > 0 || content?.hasLoginForm || (content?.prizeLureSignals?.length || 0) > 0 || (content?.personalDataSignals?.length || 0) > 0)) {
        evidences.push(`Page content/title references "${brand.name}" (${pageKwHit}) alongside login/prize/PII lure on non-official host "${hostname}"`);
        method = method || 'content_brand_impersonation';
        points = Math.max(points, 28);
      }

      if (evidences.length > 0) {
        seenBrands.add(brand.name);
        detected.push({
          brand: brand.name,
          brandAr: brand.nameAr,
          officialDomains: brand.officialDomains,
          method,
          points,
          evidence: evidences
        });
      }
    }
  }

  return detected;
}

function decodeURIComponentSafe(s) {
  try { return decodeURIComponent(s || ''); } catch { return String(s || ''); }
}

// ---------- Stage 7 & 8: Phishing Correlation Engine + 0–100 Intelligent Risk Scorer ----------
export function correlateAndScorePhishing({
  urlStructure,
  domainIntel,
  threatIntel,
  brandImpersonation,
  redirectTrace
}) {
  const indicators = [...(urlStructure.indicators || [])];
  const content = redirectTrace?.content || { inspected: false };
  const isKnownOfficial = Boolean(urlStructure.officialBrandMatch && !redirectTrace?.crossDomainRedirect);

  // Add Threat Intelligence Indicators
  for (const src of threatIntel?.matchedSources || []) {
    indicators.unshift({
      id: `ti-match-${src.id}`,
      category: 'threat_intel',
      severity: 'Critical',
      points: 65,
      title: {
        en: `Confirmed Malicious Match in ${src.name}`,
        ar: `تطابق مؤكد في قاعدة ${src.name}`
      },
      reason: {
        en: src.detail,
        ar: `أبلغ مصدر الاستخبارات ${src.name} عن هذا الرابط/النطاق كمصدر تصيّد أو برمجيات خبيثة (${src.detail}).`
      },
      evidence: `${src.name} @ ${src.checkedAt}: ${src.detail}`
    });
  }

  // Add Brand Impersonation Indicators
  for (const imp of brandImpersonation || []) {
    indicators.push({
      id: `brand-impersonation-${imp.brand.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      category: 'brand_impersonation',
      severity: 'High',
      points: imp.points,
      title: {
        en: `Suspected Brand Impersonation: ${imp.brand}`,
        ar: `اشتباه انتحال علامة تجارية: ${imp.brandAr} (${imp.brand})`
      },
      reason: {
        en: `Target does not belong to official domain (${imp.officialDomains.join(', ')}): ${imp.evidence.join(' ; ')}`,
        ar: `النطاق لا يتبع الموقع الرسمي (${imp.officialDomains.join(', ')}): ${imp.evidence.join(' ; ')}`
      },
      evidence: imp.evidence.join(' | ')
    });
  }

  // Add Domain Intelligence Indicators (RDAP age, TLS untrusted, DNS unresolvable)
  if (domainIntel?.rdap?.status === 'available' && domainIntel.rdap.domainAgeDays !== null && domainIntel.rdap.domainAgeDays < 30 && !isKnownOfficial) {
    indicators.push({
      id: 'newly-registered-domain',
      category: 'domain_intel',
      severity: 'Medium',
      points: 18,
      title: { en: `Newly Registered Domain (${domainIntel.rdap.domainAgeDays} days old)`, ar: `نطاق مسجل حديثاً (${domainIntel.rdap.domainAgeDays} يوماً)` },
      reason: {
        en: `RDAP registration date (${domainIntel.rdap.registeredAt}) shows domain is less than 30 days old.`,
        ar: `تاريخ تسجيل النطاق عبر RDAP (${domainIntel.rdap.registeredAt}) أقل من 30 يوماً، وهو مؤشر شائع في حملات التصيد الجديدة.`
      },
      evidence: `Registered: ${domainIntel.rdap.registeredAt} | Age: ${domainIntel.rdap.domainAgeDays}d`
    });
  }

  if (domainIntel?.tls?.available && !domainIntel.tls.trusted) {
    indicators.push({
      id: 'untrusted-tls-cert',
      category: 'domain_intel',
      severity: 'Medium',
      points: 14,
      title: { en: 'Untrusted or Invalid TLS Certificate', ar: 'شهادة TLS غير موثوقة أو غير صالحة' },
      reason: {
        en: `TLS certificate verification failed (${domainIntel.tls.authError || 'untrusted'}).`,
        ar: `فشل التحقق من موثوقية شهادة التشفير (${domainIntel.tls.authError || 'غير موثوقة'}).`
      },
      evidence: `TLS Error: ${domainIntel.tls.authError || 'untrusted'}`
    });
  }

  // Add Redirect Indicators
  if (redirectTrace?.crossDomainRedirect && !isKnownOfficial) {
    indicators.push({
      id: 'cross-domain-redirect',
      category: 'redirect_analysis',
      severity: 'Medium',
      points: 14,
      title: {
        en: `Cross-Domain Redirect (${urlStructure.rootDomain} → ${redirectTrace.finalRootDomain})`,
        ar: `إعادة توجيه إلى نطاق خارجي مختلف (${urlStructure.rootDomain} ← ${redirectTrace.finalRootDomain})`
      },
      reason: {
        en: `Link redirected across ${redirectTrace.redirectCount} hop(s) to a different root domain (${redirectTrace.finalHostname}).`,
        ar: `قام الرابط بإعادة التوجيه عبر ${redirectTrace.redirectCount} قفزة إلى نطاق رئيسي مختلف (${redirectTrace.finalHostname}).`
      },
      evidence: redirectTrace.hops.map((h) => `${h.status} ${h.hostname}`).join(' → ')
    });
  }

  if (redirectTrace?.blockedReason) {
    indicators.push({
      id: 'ssrf-blocked-destination',
      category: 'redirect_analysis',
      severity: 'High',
      points: 25,
      title: { en: 'Blocked Private / Internal Network Destination (SSRF Defense)', ar: 'حظر وجهة داخلية أو محلية (حماية SSRF)' },
      reason: { en: redirectTrace.blockedReason, ar: `تم حظر الوصول للوجهة حمايةً من SSRF: ${redirectTrace.blockedReason}` },
      evidence: redirectTrace.blockedReason
    });
  }

  // Add Safe Webpage Content Indicators (only weighted heavily when on non-official domain!)
  if (content.inspected && !isKnownOfficial) {
    if (content.hasLoginForm && (brandImpersonation.length > 0 || urlStructure.isIpHost || urlStructure.isPlainHttp || (domainIntel?.rdap?.domainAgeDays !== null && domainIntel.rdap.domainAgeDays < 30))) {
      indicators.push({
        id: 'suspicious-login-form',
        category: 'web_content',
        severity: 'High',
        points: 22,
        title: { en: 'Credential Login Form on Unverified / Suspicious Domain', ar: 'نموذج تسجيل دخول على نطاق غير موثق أو مشبوه' },
        reason: {
          en: 'Page contains password/login inputs combined with domain spoofing or suspicious host indicators.',
          ar: 'تحتوي الصفحة على نموذج كلمة مرور بالتزامن مع مؤشرات انتحال أو نطاق غير موثوق.'
        },
        evidence: `Title: "${content.title || 'Untitled'}" | Password input present: ${content.hasPasswordInput}`
      });
    }
    if ((content.prizeLureSignals || []).length > 0) {
      indicators.push({
        id: 'prize-giveaway-lure',
        category: 'web_content',
        severity: 'Medium',
        points: 18,
        title: { en: `Social-Engineering Lure Detected (${content.prizeLureSignals.join(', ')})`, ar: `مؤشر هندسة اجتماعية / جوائز مزيفة (${content.prizeLureSignals.join('، ')})` },
        reason: {
          en: 'Page text uses prize/giveaway, survey reward, or urgent account-suspension pressure language.',
          ar: 'تستخدم الصفحة عبارات استدراج (جوائز/استبيان/تهديد بتعليق الحساب) شائعة في حملات التصيد.'
        },
        evidence: `Signals: ${content.prizeLureSignals.join(', ')} | Title: "${content.title || 'Untitled'}"`
      });
    }
    if ((content.personalDataSignals || []).length > 0) {
      indicators.push({
        id: 'personal-data-harvest-fields',
        category: 'web_content',
        severity: 'Medium',
        points: 18,
        title: { en: `Sensitive Personal / Payment Data Requested (${content.personalDataSignals.join(', ')})`, ar: `طلب بيانات شخصية أو مالية حساسة (${content.personalDataSignals.join('، ')})` },
        reason: {
          en: 'Page asks for payment card, OTP, phone, or national ID details on an unverified host.',
          ar: 'تطلب الصفحة بيانات بطاقة دفع أو رمز OTP أو معلومات شخصية على نطاق غير موثق.'
        },
        evidence: `Requested fields: ${content.personalDataSignals.join(', ')}`
      });
    }
    if ((content.externalFormActions || []).length > 0) {
      indicators.push({
        id: 'external-form-exfiltration',
        category: 'web_content',
        severity: 'High',
        points: 24,
        title: { en: `Form Submits Data to Different External Domain (${content.externalFormActions.join(', ')})`, ar: `نموذج يرسل البيانات إلى نطاق خارجي مختلف (${content.externalFormActions.join('، ')})` },
        reason: {
          en: 'HTML form posts user inputs to an unrelated third-party domain.',
          ar: 'يرسل نموذج HTML البيانات المدخلة إلى نطاق خارجي مختلف عن موقع الصفحة.'
        },
        evidence: `External form targets: ${content.externalFormActions.join(', ')}`
      });
    }
  }

  // Credential-lure keyword in URL (only when NOT an official brand domain and not already covered by brand impersonation!)
  const lureKw = /(login|verify|signin|account|update|secure|wallet|banking|confirm|prize|gift|reward|suspended)/i.exec(
    `${urlStructure.hostname}${redirectTrace?.finalUrl ? new URL(redirectTrace.finalUrl).pathname : ''}`
  );
  if (lureKw && !isKnownOfficial) {
    indicators.push({
      id: 'credential-lure-keyword',
      category: 'url_structure',
      severity: 'Low',
      points: 10,
      title: { en: `Lure / Action Keyword in URL ("${lureKw[1]}")`, ar: `كلمة استدراج في الرابط ("${lureKw[1]}")` },
      reason: {
        en: `URL includes lure keyword "${lureKw[1]}" outside an allowlisted official domain (evaluated alongside other evidence).`,
        ar: `يحتوي الرابط على كلمة "${lureKw[1]}" خارج النطاقات الرسمية الموثوقة ويُقيَّم ضمن السياق العام للأدلة.`
      },
      evidence: `Matched keyword: ${lureKw[1]}`
    });
  }

  // ---------- Phishing Correlation Engine (Synthesizes Multi-Layer Campaign Patterns!) ----------
  const hasTiMatch = (threatIntel?.matchedSources?.length || 0) > 0;
  const hasBrandImp = (brandImpersonation?.length || 0) > 0;
  const hasPrize = (content.prizeLureSignals?.length || 0) > 0;
  const hasPii = (content.personalDataSignals?.length || 0) > 0;
  const hasLogin = Boolean(content.hasLoginForm);
  const hasCrossRedirect = Boolean(redirectTrace?.crossDomainRedirect);

  const correlatedChains = [];
  let correlationBonus = 0;

  if (hasBrandImp && (hasPrize || hasPii || hasLogin)) {
    const brandName = brandImpersonation[0].brand;
    const brandAr = brandImpersonation[0].brandAr;
    correlationBonus += 16;
    correlatedChains.push({
      id: 'corr-brand-campaign',
      severity: 'Critical',
      titleEn: `Coordinated Brand-Impersonation ${hasPrize ? 'Prize/Survey Scam' : 'Credential Phishing'} (${brandName})`,
      titleAr: `حملة انتحال علامة تجارية مترابطة (${brandAr}) — ${hasPrize ? 'جوائز/استبيان وهمي' : 'سرقة بيانات دخول'}`,
      narrativeAr: `رصد محرك الترابط اجتماع عدة أدلة متكاملة: انتحال هوية "${brandAr}" على نطاق غير رسمي (${redirectTrace?.finalHostname || urlStructure.hostname})${hasPrize ? ' + عرض جوائز/استبيان ترويجي غير موثق' : ''}${hasPii ? ' + طلب بيانات شخصية/مالية' : ''}${hasLogin ? ' + نموذج تسجيل دخول' : ''}${hasCrossRedirect ? ' + إعادة توجيه لنطاق خارجي' : ''}.`,
      narrativeEn: `Correlated multi-layer campaign detected: impersonation of "${brandName}" on non-official host (${redirectTrace?.finalHostname || urlStructure.hostname})${hasPrize ? ' + unverified prize/survey lure' : ''}${hasPii ? ' + personal/payment data request' : ''}${hasLogin ? ' + login form' : ''}${hasCrossRedirect ? ' + cross-domain redirect' : ''}.`
    });
  } else if (hasBrandImp && (Boolean(lureKw) || urlStructure.isPlainHttp || urlStructure.isIpHost || urlStructure.subdomainDepth >= 2)) {
    const brandName = brandImpersonation[0].brand;
    const brandAr = brandImpersonation[0].brandAr;
    correlationBonus += 14;
    correlatedChains.push({
      id: 'corr-brand-url-lure',
      severity: 'High',
      titleEn: `Brand Impersonation Combined with ${lureKw ? 'Credential-Lure' : 'Suspicious Transport/Host'} (${brandName})`,
      titleAr: `انتحال علامة تجارية (${brandAr}) مقترن بـ${lureKw ? 'كلمات استدراج دخول' : 'مؤشرات نطاق مشبوهة'}`,
      narrativeAr: `يجمع الرابط بين انتحال هوية "${brandAr}" خارج نطاقها الرسمي و${lureKw ? `كلمة الاستدراج "${lureKw[1]}"` : 'بنية رابط غير آمنة'}${urlStructure.isPlainHttp ? ' مع اتصال HTTP غير مشفر' : ''}${urlStructure.isIpHost ? ' واستخدام عنوان IP مباشر' : ''}.`,
      narrativeEn: `URL combines impersonation of "${brandName}" on a non-official domain with ${lureKw ? `lure keyword "${lureKw[1]}"` : 'suspicious URL structure'}${urlStructure.isPlainHttp ? ' over unencrypted HTTP' : ''}${urlStructure.isIpHost ? ' and raw IP host' : ''}.`
    });
  }

  if (hasTiMatch && (hasBrandImp || hasLogin || hasPii || urlStructure.isIpHost || hasCrossRedirect)) {
    correlationBonus += 15;
    correlatedChains.push({
      id: 'corr-ti-confirmed-campaign',
      severity: 'Critical',
      titleEn: `Threat-Intel Confirmed Phishing Infrastructure (${threatIntel.matchedSources.map((s) => s.name).join(', ')})`,
      titleAr: `بنية تصيّد مؤكدة عبر استخبارات التهديدات (${threatIntel.matchedSources.map((s) => s.name).join('، ')})`,
      narrativeAr: `تطابق الرابط في مصادر الاستخبارات الأمنية الحية مع وجود مؤشرات تقنية داعمة، مما يؤكد خطورة الرابط كحملة تصيّد نشطة.`,
      narrativeEn: `Confirmed match in live Threat Intelligence feeds corroborated by structural/content indicators.`
    });
  }

  if (hasCrossRedirect && (hasPii || hasLogin || urlStructure.isShortener)) {
    correlationBonus += 8;
    correlatedChains.push({
      id: 'corr-redirect-funnel',
      severity: 'High',
      titleEn: 'Obfuscated Redirect Funnel to External Host',
      titleAr: 'مسار تحويل مخفي يقود إلى نطاق خارجي',
      narrativeAr: `يستخدم الرابط ${urlStructure.isShortener ? 'خدمة اختصار روابط و' : ''}تحويلاً خارجياً إلى ${redirectTrace.finalHostname} لإخفاء الوجهة النهائية.`,
      narrativeEn: `Link uses ${urlStructure.isShortener ? 'a URL shortener and ' : ''}cross-domain redirection to ${redirectTrace.finalHostname} to mask the final landing page.`
    });
  }

  // ---------- 0–100 Intelligent Risk Score Calculation ----------
  let rawScore = indicators.reduce((sum, ind) => sum + Number(ind.points || 0), 0) + correlationBonus;
  // Official verified domain with no threat-intel hit and no cross-domain redirect caps near 0!
  if (isKnownOfficial && !hasTiMatch) {
    rawScore = Math.min(rawScore, 10);
  }
  const riskScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  let riskTier = 'very_low';
  let riskTierLabel = { ar: 'منخفض جداً', en: 'Very Low' };
  let legacyRiskLevel = 'low';

  if (riskScore >= 80) {
    riskTier = 'critical';
    riskTierLabel = { ar: 'حرج', en: 'Critical' };
    legacyRiskLevel = 'high';
  } else if (riskScore >= 60) {
    riskTier = 'high';
    riskTierLabel = { ar: 'مرتفع', en: 'High' };
    legacyRiskLevel = 'high';
  } else if (riskScore >= 40) {
    riskTier = 'medium';
    riskTierLabel = { ar: 'متوسط', en: 'Medium' };
    legacyRiskLevel = 'medium';
  } else if (riskScore >= 20) {
    riskTier = 'low';
    riskTierLabel = { ar: 'منخفض', en: 'Low' };
    legacyRiskLevel = 'low';
  }

  // Confidence Score based on data completeness (TI sources checked + content inspected + DNS resolved + RDAP available)
  let confidenceScore = 35;
  if ((threatIntel?.checkedCount || 0) >= 1) confidenceScore += 20;
  if ((threatIntel?.checkedCount || 0) >= 3) confidenceScore += 10;
  if (hasTiMatch) confidenceScore += 20;
  if (content.inspected) confidenceScore += 15;
  if (domainIntel?.resolvable) confidenceScore += 10;
  if (domainIntel?.rdap?.status === 'available') confidenceScore += 5;
  if (isKnownOfficial) confidenceScore = Math.max(confidenceScore, 90);
  confidenceScore = Math.min(98, confidenceScore);
  const confidenceLevel = confidenceScore >= 75 ? 'High' : confidenceScore >= 50 ? 'Medium' : 'Low';

  const reasonsForClassification = [];
  if (hasTiMatch) {
    reasonsForClassification.push({
      ar: `تطابق مؤكد في ${threatIntel.matchedSources.length} مصدر استخبارات تهديدات (${threatIntel.matchedSources.map((s) => s.name).join('، ')}).`,
      en: `Confirmed match in ${threatIntel.matchedSources.length} threat intelligence source(s) (${threatIntel.matchedSources.map((s) => s.name).join(', ')}).`
    });
  }
  if (hasBrandImp) {
    reasonsForClassification.push({
      ar: `اكتشاف مؤشرات انتحال لعلامة تجارية (${brandImpersonation.map((b) => b.brandAr).join('، ')}) خارج نطاقها الرسمي.`,
      en: `Brand impersonation indicators targeting ${brandImpersonation.map((b) => b.brand).join(', ')} outside official domains.`
    });
  }
  if (correlatedChains.length > 0) {
    reasonsForClassification.push({
      ar: `ترابط ${correlatedChains.length} سلسلة أدلة متعددة الطبقات تدعم تصنيف الخطورة.`,
      en: `${correlatedChains.length} correlated multi-layer evidence chain(s) reinforce the risk verdict.`
    });
  }
  if (isKnownOfficial && !hasTiMatch) {
    reasonsForClassification.push({
      ar: `النطاق يطابق النطاق الرسمي المعتمد لعلامة ${urlStructure.officialBrandMatch.nameAr} دون أي بلاغات في مصادر التهديدات.`,
      en: `Hostname matches verified official domain of ${urlStructure.officialBrandMatch.name} with zero threat-intel hits.`
    });
  }
  if (reasonsForClassification.length === 0) {
    reasonsForClassification.push({
      ar: indicators.length === 0
        ? 'لم تُرصد مؤشرات تصيّد بنيوية أو محتوى خبيث أو تطابق في المصادر المتاحة.'
        : `تم احتساب الدرجة (${riskScore}/100) بناءً على ${indicators.length} مؤشر تقني مرصود.`,
      en: indicators.length === 0
        ? 'No structural phishing patterns, malicious content signals, or threat-intel hits observed.'
        : `Score (${riskScore}/100) derived from ${indicators.length} verified technical indicator(s).`
    });
  }

  const recommendations = [];
  if (riskScore >= 60) {
    recommendations.push(
      { ar: 'لا تفتح الرابط ولا تُدخل أي كلمة مرور أو رمز تحقق OTP أو بيانات بطاقة دفع.', en: 'Do NOT open the link or submit passwords, OTP codes, or payment details.' },
      { ar: 'احظر النطاق في جدار الحماية أو DNS / البريد الإلكتروني وأبلغ فريق الأمن السيبراني.', en: 'Block the domain in DNS/firewall/email gateways and report it to your SOC.' }
    );
  } else if (riskScore >= 40) {
    recommendations.push(
      { ar: 'تعامل مع الرابط بحذر شديد وتواصل مع الجهة الرسمية مباشرة عبر موقعها المعروف بدلاً من النقر على الرابط.', en: 'Treat with high caution; visit the organization via its known official domain directly.' }
    );
  } else {
    recommendations.push(
      { ar: 'الرابط لا يُظهر مؤشرات تصيّد مرتفعة حالياً؛ ومع ذلك تحقّق دائماً من عنوان النطاق قبل إدخال أي بيانات حساسة.', en: 'No elevated phishing indicators detected; always verify the exact domain before entering sensitive data.' }
    );
  }
  if ((threatIntel?.sources || []).some((s) => s.status === 'not_configured')) {
    recommendations.push({
      ar: 'لرفع تغطية الاستخبارات، يمكن للمشرف إضافة مفاتيح VirusTotal وGoogle Safe Browsing في متغيرات البيئة على السيرفر.',
      en: 'For broader coverage, configure VIRUSTOTAL_API_KEY and GOOGLE_SAFE_BROWSING_API_KEY in server environment variables.'
    });
  }

  return {
    riskScore,
    riskTier,
    riskTierLabel,
    riskLevel: legacyRiskLevel,
    confidenceScore,
    confidenceLevel,
    indicators,
    correlatedChains,
    reasonsForClassification,
    recommendations
  };
}

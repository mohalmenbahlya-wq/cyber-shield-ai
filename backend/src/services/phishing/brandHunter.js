import dns from 'node:dns/promises';
import { getRootDomain } from './safeWebAndDomain.js';

// =========================================================================
// CYBER SHIELD AI — BRAND & LOOKALIKE DOMAIN HUNTER
// 100% Real DNS Resolution, Certificate Transparency (crt.sh), and
// Full Institutional Email Anti-Spoofing Audit (SPF, DMARC, BIMI, MTA-STS, CAA)
// =========================================================================

export function normalizeTargetDomain(raw) {
  let input = String(raw || '').trim().toLowerCase();
  if (!input) {
    const err = new Error('Target domain is required (e.g., uomus.edu.iq).');
    err.statusCode = 400;
    throw err;
  }
  input = input.replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].replace(/^www\./, '');
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z]{2,})+$/.test(input)) {
    const err = new Error('Invalid domain format. Example: uomus.edu.iq or example.com');
    err.statusCode = 400;
    throw err;
  }
  return getRootDomain(input);
}

export function generateLookalikeCandidates(rootDomain) {
  const parts = rootDomain.split('.');
  const label = parts[0];
  const tld = parts.slice(1).join('.');
  const candidates = new Map(); // domain -> technique

  const add = (dom, technique) => {
    const clean = dom.toLowerCase();
    if (clean === rootDomain || candidates.has(clean)) return;
    if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(clean)) return;
    candidates.set(clean, technique);
  };

  // 1. Homoglyph / Character substitution
  const glyphs = [
    ['o', '0'],
    ['l', '1'],
    ['i', 'l'],
    ['m', 'rn'],
    ['a', '4'],
    ['e', '3']
  ];
  for (const [from, to] of glyphs) {
    if (label.includes(from)) {
      add(`${label.replace(from, to)}.${tld}`, 'Homoglyph');
    }
  }

  // 2. Omission (dropped letter) & Adjacent Transposition
  if (label.length >= 4) {
    add(`${label.slice(0, 1)}${label.slice(2)}.${tld}`, 'Omission');
    add(`${label.slice(0, -1)}.${tld}`, 'Omission');
    add(`${label[0]}${label[2]}${label[1]}${label.slice(3)}.${tld}`, 'Transposition');
    add(`${label}${label[label.length - 1]}.${tld}`, 'Repetition');
  }

  // 3. Combisquatting (Phishing Lure Prefixes / Suffixes)
  const lures = ['login', 'verify', 'secure', 'portal', 'mail', 'support', 'official', 'pay'];
  for (const kw of lures) {
    add(`${label}-${kw}.com`, 'Combisquatting');
    add(`${kw}-${label}.com`, 'Combisquatting');
    if (tld !== 'com') add(`${label}-${kw}.${tld}`, 'Combisquatting');
  }

  // 4. TLD Swaps
  const altTlds = ['com', 'net', 'org', 'xyz', 'top', 'info', 'online', 'site', 'iq'];
  for (const alt of altTlds) {
    if (alt !== tld) add(`${label}.${alt}`, 'TLD Swap');
  }

  return [...candidates.entries()].slice(0, 32).map(([domain, technique]) => ({ domain, technique }));
}

async function resolveWithTimeout(fn, ms = 2500) {
  return Promise.race([
    fn().catch(() => null),
    new Promise((resolve) => setTimeout(() => resolve(null), ms))
  ]);
}

async function inspectEmailAndDnsPosture(rootDomain, dnsResolver = dns) {
  const [aRecs, mxRecs, txtRecs, dmarcRecs, bimiRecs, mtaStsRecs, caaRecs] = await Promise.all([
    resolveWithTimeout(() => dnsResolver.resolve4(rootDomain)),
    resolveWithTimeout(() => dnsResolver.resolveMx(rootDomain)),
    resolveWithTimeout(() => dnsResolver.resolveTxt(rootDomain)),
    resolveWithTimeout(() => dnsResolver.resolveTxt(`_dmarc.${rootDomain}`)),
    resolveWithTimeout(() => dnsResolver.resolveTxt(`default._bimi.${rootDomain}`)),
    resolveWithTimeout(() => dnsResolver.resolveTxt(`_mta-sts.${rootDomain}`)),
    resolveWithTimeout(() => dnsResolver.resolveCaa(rootDomain))
  ]);

  const flat = (arr) => (arr || []).map((x) => (Array.isArray(x) ? x.join('') : String(x)));
  const spfRecord = flat(txtRecs).find((t) => /^v=spf1\b/i.test(t.trim())) || null;
  const dmarcRecord = flat(dmarcRecs).find((t) => /^v=dmarc1\b/i.test(t.trim())) || null;
  const bimiRecord = flat(bimiRecs).find((t) => /^v=bimi1\b/i.test(t.trim())) || null;
  const mtaStsRecord = flat(mtaStsRecs).find((t) => /^v=STSv1\b/i.test(t.trim())) || null;

  const dmarcPolicy = dmarcRecord ? (/p=(reject|quarantine|none)/i.exec(dmarcRecord)?.[1]?.toLowerCase() || 'unknown') : 'missing';
  const spfStrict = spfRecord ? /-all\b/i.test(spfRecord) : false;

  let score = 0;
  if (spfRecord) score += spfStrict ? 25 : 18;
  if (dmarcPolicy === 'reject') score += 35;
  else if (dmarcPolicy === 'quarantine') score += 25;
  else if (dmarcPolicy === 'none') score += 10;
  if (bimiRecord) score += 15;
  if (mtaStsRecord) score += 15;
  if ((caaRecs || []).length > 0) score += 10;

  return {
    ips: aRecs || [],
    mxHosts: (mxRecs || []).map((m) => m.exchange).filter(Boolean),
    spf: { present: Boolean(spfRecord), strict: spfStrict, record: spfRecord },
    dmarc: { present: Boolean(dmarcRecord), policy: dmarcPolicy, record: dmarcRecord },
    bimi: { present: Boolean(bimiRecord), record: bimiRecord },
    mtaSts: { present: Boolean(mtaStsRecord), record: mtaStsRecord },
    caa: { present: (caaRecs || []).length > 0, count: (caaRecs || []).length },
    readinessScore: Math.min(100, score)
  };
}

async function queryCertificateTransparency(rootDomain, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`https://crt.sh/?q=%25.${encodeURIComponent(rootDomain)}&output=json`, {
      headers: { Accept: 'application/json', 'User-Agent': 'CyberShieldAI-BrandHunter/1.0' },
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) return { ok: false, subdomains: [], note: `crt.sh HTTP ${res.status}` };
    const rows = await res.json();
    const subs = new Set();
    if (Array.isArray(rows)) {
      for (const r of rows.slice(0, 120)) {
        const names = String(r.name_value || '').split(/\r?\n/);
        for (const n of names) {
          const clean = n.trim().toLowerCase().replace(/^\*\./, '');
          if (clean.endsWith(`.${rootDomain}`) && clean !== rootDomain) subs.add(clean);
        }
      }
    }
    return { ok: true, subdomains: [...subs].sort().slice(0, 30), note: null };
  } catch (err) {
    return { ok: false, subdomains: [], note: err.message || 'crt.sh timeout' };
  }
}

export async function runBrandLookalikeHunt(rawDomain, { dnsResolver = dns, fetchImpl = fetch, skipCt = false } = {}) {
  const rootDomain = normalizeTargetDomain(rawDomain);
  const candidates = generateLookalikeCandidates(rootDomain);

  // Run DNS posture, crt.sh, and batched real DNS checks for all lookalike candidates
  const [posture, ct] = await Promise.all([
    inspectEmailAndDnsPosture(rootDomain, dnsResolver),
    skipCt ? Promise.resolve({ ok: false, subdomains: [], note: 'Skipped in test mode' }) : queryCertificateTransparency(rootDomain, fetchImpl)
  ]);

  const registeredLookalikes = [];
  const BATCH = 8;
  for (let i = 0; i < candidates.length; i += BATCH) {
    const chunk = candidates.slice(i, i + BATCH);
    const results = await Promise.all(
      chunk.map(async (c) => {
        const [ips, mx] = await Promise.all([
          resolveWithTimeout(() => dnsResolver.resolve4(c.domain), 2000),
          resolveWithTimeout(() => dnsResolver.resolveMx(c.domain), 2000)
        ]);
        const hasA = Array.isArray(ips) && ips.length > 0;
        const hasMx = Array.isArray(mx) && mx.length > 0;
        if (!hasA && !hasMx) return null;
        return {
          domain: c.domain,
          technique: c.technique,
          ips: ips || [],
          mxHosts: (mx || []).map((m) => m.exchange).filter(Boolean),
          canReceiveEmail: hasMx,
          riskLevel: hasA && hasMx ? 'High' : 'Medium'
        };
      })
    );
    results.filter(Boolean).forEach((r) => registeredLookalikes.push(r));
  }

  return {
    tool: 'Brand & Lookalike Domain Hunter',
    scannedAt: new Date().toISOString(),
    rootDomain,
    candidatesChecked: candidates.length,
    registeredLookalikesCount: registeredLookalikes.length,
    registeredLookalikes,
    emailAndDnsPosture: posture,
    certificateTransparency: ct
  };
}

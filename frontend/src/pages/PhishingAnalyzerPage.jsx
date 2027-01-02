import React, { useEffect, useState } from 'react';
import {
  Link2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Loader2,
  FileDown,
  Radio,
  Search,
  Database,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Globe,
  GitBranch,
  FileCode2,
  History,
  Sparkles,
  Lock,
  Unlock,
  ExternalLink,
  RefreshCw,
  Clock,
  Layers
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { downloadJsonReport, downloadTextReport } from '../utils/downloadReport';

const DEFAULT_STAGES = [
  { id: 'url_structure', order: 1, en: 'URL Structure Analysis', ar: 'تحليل بنية الرابط' },
  { id: 'domain_intel', order: 2, en: 'Domain Intelligence (DNS / TLS / RDAP)', ar: 'استخبارات النطاق (DNS وTLS وعمر الدومين)' },
  { id: 'threat_intel', order: 3, en: 'Multi-Source Threat Database Lookup', ar: 'فحص قواعد استخبارات التهديدات (6 مصادر)' },
  { id: 'redirect_analysis', order: 4, en: 'Safe Redirect Chain Analysis', ar: 'تتبع سلاسل التحويل الآمنة' },
  { id: 'web_content', order: 5, en: 'Safe Webpage Content Analysis', ar: 'التحليل الآمن لمحتوى الصفحة' },
  { id: 'brand_impersonation', order: 6, en: 'Brand Impersonation Analysis', ar: 'تحليل انتحال العلامات التجارية' },
  { id: 'correlation', order: 7, en: 'Evidence Correlation Engine', ar: 'محرك ربط الأدلة وسلاسل التصيّد' },
  { id: 'risk_scoring', order: 8, en: 'Final Intelligent Risk Assessment', ar: 'التقييم الذكي النهائي للخطورة (0–100)' }
];

const TIER_STYLES = {
  critical: {
    badge: 'bg-rose-600/25 text-rose-200 border-rose-400/60',
    stroke: '#f43f5e',
    glow: 'shadow-[0_0_25px_rgba(244,63,94,0.3)]'
  },
  high: {
    badge: 'bg-orange-500/25 text-orange-200 border-orange-400/55',
    stroke: '#fb923c',
    glow: 'shadow-[0_0_22px_rgba(251,146,60,0.25)]'
  },
  medium: {
    badge: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
    stroke: '#fbbf24',
    glow: 'shadow-[0_0_20px_rgba(251,191,36,0.2)]'
  },
  low: {
    badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45',
    stroke: '#38d9ff',
    glow: 'shadow-[0_0_20px_rgba(56,217,255,0.2)]'
  },
  very_low: {
    badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45',
    stroke: '#10b981',
    glow: 'shadow-[0_0_20px_rgba(16,185,129,0.2)]'
  }
};

function RiskGauge({ score = 0, tier = 'very_low', label }) {
  const style = TIER_STYLES[tier] || TIER_STYLES.very_low;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, Number(score || 0)));
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <div className={`relative w-24 h-24 shrink-0 rounded-2xl bg-[#040817] border border-white/10 flex items-center justify-center ${style.glow}`}>
      <svg className="w-20 h-20 -rotate-90" viewBox="0 0 92 92">
        <circle cx="46" cy="46" r={radius} fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="7" />
        <circle
          cx="46"
          cy="46"
          r={radius}
          fill="none"
          stroke={style.stroke}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-xl font-extrabold text-white leading-none">{pct}</span>
        <span className="text-[9px] text-slate-300 mt-0.5 uppercase tracking-wider">{label}</span>
      </div>
    </div>
  );
}

export function PhishingAnalyzerPage() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [pageMode, setPageMode] = useState('url'); // 'url' | 'brand'
  const [brandDomain, setBrandDomain] = useState('');
  const [brandLoading, setBrandLoading] = useState(false);
  const [brandError, setBrandError] = useState('');
  const [brandResult, setBrandResult] = useState(null);

  const [url, setUrl] = useState('');
  const [forceRefresh, setForceRefresh] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('correlation');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [expandedInds, setExpandedInds] = useState({});
  const [stageStates, setStageStates] = useState({});
  const [history, setHistory] = useState([]);

  const loadHistory = async () => {
    try {
      const data = await apiGet('/tools/phishing-url/history?limit=12');
      if (Array.isArray(data?.history)) setHistory(data.history);
    } catch {
      // Non-fatal
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const toggleIndicator = (id) => {
    setExpandedInds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleBrandHunt = async (e) => {
    e?.preventDefault();
    setBrandError('');
    if (!brandDomain.trim()) {
      setBrandError(isAr ? 'يرجى إدخال اسم النطاق (مثلاً uomus.edu.iq).' : 'Enter a target domain (e.g., uomus.edu.iq).');
      return;
    }
    setBrandLoading(true);
    setBrandResult(null);
    try {
      const res = await apiPost('/tools/brand-hunter', { domain: brandDomain.trim() });
      setBrandResult(res);
    } catch (err) {
      setBrandError(err.message || 'Brand domain hunt failed.');
    } finally {
      setBrandLoading(false);
    }
  };

  const handleAnalyze = async (e, overrideUrl = null) => {
    e?.preventDefault();
    const target = String(overrideUrl ?? url).trim();
    setError('');
    if (!target) {
      setError(isAr ? 'يرجى إدخال الرابط المراد فحصه.' : 'Please enter a URL to inspect.');
      return;
    }

    setLoading(true);
    setResult(null);
    setExpandedInds({});
    const initialStages = {};
    DEFAULT_STAGES.forEach((s) => {
      initialStages[s.id] = { status: 'pending', durationMs: null };
    });
    setStageStates(initialStages);

    try {
      const res = await fetch('/api/tools/phishing-url/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target, forceRefresh })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Request failed (${res.status})`);
      }

      if (!res.body || !res.headers.get('content-type')?.includes('text/event-stream')) {
        const fallback = await apiPost('/tools/phishing-url', { url: target, forceRefresh });
        setResult(fallback);
        setActiveTab('correlation');
        loadHistory();
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalPayload = null;
      let streamError = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const chunk of events) {
          let evName = 'message';
          let dataStr = '';
          for (const line of chunk.split('\n')) {
            if (line.startsWith('event:')) evName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;
          let parsedData;
          try {
            parsedData = JSON.parse(dataStr);
          } catch {
            continue;
          }

          if (evName === 'stage' && parsedData.stageId) {
            setStageStates((prev) => ({
              ...prev,
              [parsedData.stageId]: {
                status: parsedData.status,
                durationMs: parsedData.durationMs ?? null,
                cached: Boolean(parsedData.cached)
              }
            }));
          } else if (evName === 'complete') {
            finalPayload = parsedData;
          } else if (evName === 'scan_error') {
            streamError = parsedData.error || 'Phishing URL analysis failed.';
          }
        }
      }

      if (streamError) throw new Error(streamError);
      if (!finalPayload) {
        const fallback = await apiPost('/tools/phishing-url', { url: target, forceRefresh });
        finalPayload = fallback;
      }

      setResult(finalPayload);
      setActiveTab('correlation');
      loadHistory();
    } catch (err) {
      setError(err.message || 'Phishing URL analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyDefanged = async () => {
    if (!result?.defangedUrl) return;
    try {
      await navigator.clipboard.writeText(result.defangedUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const exportText = () => {
    if (!result) return;
    const sources = result.threatIntelligence?.sources || result.externalFeeds || [];
    const chains = result.correlation?.chains || [];
    const brands = result.brandImpersonation || [];
    const recs = result.recommendations || [];
    const hops = result.redirects?.hops || [];

    const lines = [
      '======================================================================',
      'CYBER SHIELD AI — ADVANCED PHISHING INTELLIGENCE REPORT (10 SECTIONS)',
      '======================================================================',
      `Scan ID: ${result.scanId || 'N/A'}`,
      `Analyzed At: ${result.analyzedAt}`,
      '',
      '1. ORIGINAL URL (DEFANGED):',
      `   ${result.defangedUrl}`,
      '',
      '2. FINAL DOMAIN AFTER REDIRECTS:',
      `   Final URL (Defanged): ${result.defangedFinalUrl || result.defangedUrl}`,
      `   Final Hostname: ${result.finalHostname || result.hostname}`,
      `   Redirect Hops: ${result.redirects?.redirectCount || 0} (Cross-Domain: ${Boolean(result.redirects?.crossDomainRedirect)})`,
      ...(hops.length ? hops.map((h, i) => `   Hop ${i + 1}: [HTTP ${h.status}] ${h.hostname} -> ${h.location || 'final'}`) : []),
      '',
      '3. SECURITY VERDICT:',
      `   Tier: ${String(result.riskTier || result.riskLevel).toUpperCase()} (${result.riskTierLabel?.en || ''} / ${result.riskTierLabel?.ar || ''})`,
      '',
      '4. RISK SCORE (0-100):',
      `   ${result.riskScore ?? 0} / 100`,
      '',
      '5. CONFIDENCE LEVEL:',
      `   ${result.confidenceLevel || 'Medium'} (${result.confidenceScore ?? 0}%)`,
      '',
      '6. DETECTED PHISHING INDICATORS:',
      ...(result.indicators?.length
        ? result.indicators.map(
            (i, idx) =>
              `   ${idx + 1}. [${i.severity}] (+${i.points || 0} pts) ${i.title?.en || i.id}\n      Reason: ${i.reason?.en || ''}\n      Evidence: ${i.evidence || 'N/A'}`
          )
        : ['   None detected.']),
      '',
      '7. SUSPECTED BRAND IMPERSONATION:',
      ...(brands.length
        ? brands.map(
            (b) =>
              `   - ${b.brand} (${b.brandAr}) | Official: ${b.officialDomains.join(', ')} | Method: ${b.method}\n     Evidence: ${b.evidence.join(' ; ')}`
          )
        : ['   No brand impersonation detected.']),
      '',
      '8. MULTI-SOURCE THREAT INTELLIGENCE (6 FEEDS):',
      ...sources.map(
        (s) =>
          `   - ${s.name}: ${(s.rawStatus || s.status || '').toUpperCase()} | Matched: ${Boolean(s.matched)} | Checked: ${s.checkedAt || result.analyzedAt} | Detail: ${s.detail || s.error || ''}`
      ),
      '',
      '9. CORRELATED EVIDENCE & TECHNICAL ANALYSIS:',
      ...(chains.length
        ? chains.map((c) => `   * [${c.severity}] ${c.titleEn}\n     ${c.narrativeEn}`)
        : ['   No multi-layer phishing campaign chain correlated.']),
      `   DNS Resolvable: ${Boolean(result.domainIntelligence?.resolvable)} | TLS: ${result.domainIntelligence?.tls?.protocol || 'N/A'} | RDAP Age: ${result.domainIntelligence?.rdap?.domainAgeDays ?? 'Unavailable'} days`,
      `   Webpage Inspected (Zero-JS): ${Boolean(result.contentAnalysis?.inspected)} | Title: "${result.contentAnalysis?.title || 'N/A'}" | Login Form: ${Boolean(result.contentAnalysis?.hasLoginForm)}`,
      '',
      '10. SECURITY RECOMMENDATIONS:',
      ...(recs.length ? recs.map((r, i) => `   ${i + 1}. ${r.en}`) : ['   Verify domain carefully before submitting sensitive credentials.']),
      '======================================================================'
    ].join('\n');

    downloadTextReport(`phishing-intelligence-${result.hostname}.txt`, lines);
  };

  const tierStyle = TIER_STYLES[result?.riskTier] || TIER_STYLES.very_low;
  const tiSources = result?.threatIntelligence?.sources || [];
  const chains = result?.correlation?.chains || [];
  const reasons = result?.correlation?.reasonsForClassification || [];

  const feedStatusStyle = (status) => {
    switch (status) {
      case 'matched':
        return { cls: 'bg-rose-500/20 text-rose-200 border-rose-400/50', label: isAr ? 'تطابق خبيث' : 'MATCHED' };
      case 'clean':
        return { cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40', label: isAr ? 'سليم (لا تطابق)' : 'CLEAN' };
      case 'not_configured':
        return { cls: 'bg-slate-500/20 text-slate-300 border-slate-400/35', label: isAr ? 'بحاجة لمفتاح API' : 'NOT CONFIGURED' };
      case 'rate_limited':
        return { cls: 'bg-amber-500/20 text-amber-200 border-amber-400/45', label: isAr ? 'حد الطلبات (429)' : 'RATE LIMITED' };
      default:
        return { cls: 'bg-rose-500/15 text-rose-300 border-rose-400/35', label: isAr ? 'تعذّر الاتصال' : 'UNAVAILABLE' };
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Dual-Mode Switcher: URL Phishing Intelligence vs Brand & Lookalike Domain Hunter */}
      <div className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-[#060B1E] border border-slate-200 dark:border-cyan-400/25">
        <button
          type="button"
          onClick={() => setPageMode('url')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            pageMode === 'url'
              ? 'bg-gradient-to-r from-cyan-500 to-purple-600 text-white shadow'
              : 'text-slate-600 dark:text-slate-300 hover:text-cyan-400'
          }`}
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>{isAr ? 'فحص رابط مشبوه (8 مراحل)' : 'Phishing URL Analyzer'}</span>
        </button>
        <button
          type="button"
          onClick={() => setPageMode('brand')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            pageMode === 'brand'
              ? 'bg-gradient-to-r from-amber-400 via-purple-600 to-cyan-500 text-white shadow'
              : 'text-slate-600 dark:text-slate-300 hover:text-amber-300'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>{isAr ? 'رادار النطاقات المنتحلة وحماية المؤسسات' : 'Brand & Lookalike Domain Hunter'}</span>
        </button>
      </div>

      {pageMode === 'brand' ? (
        <div className="space-y-5">
          <form
            onSubmit={handleBrandHunt}
            className="rounded-3xl border border-amber-400/30 bg-white/95 dark:bg-[#060A1D] dark:bg-gradient-to-b dark:from-[#0C102B] dark:to-[#050816] p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="space-y-1">
              <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
                <Globe className="w-6 h-6 text-amber-400" />
                <span>{isAr ? 'رادار النطاقات المنتحلة وحماية العلامة التجارية' : 'Brand & Lookalike Domain Hunter'}</span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {isAr
                  ? 'فحص DNS حقيقي لأكثر من 30 نطاقاً متشابهاً ومنتحلاً (Typosquatting / Homoglyphs) + مراقبة شهادات SSL (`crt.sh`) + تدقيق حماية البريد المؤسسي (SPF / DMARC / BIMI / MTA-STS).'
                  : 'Live DNS hunt across 30+ typosquatting/homoglyph lookalike domains + Certificate Transparency (crt.sh) + full institutional email anti-spoofing audit (SPF/DMARC/BIMI/MTA-STS).'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={brandDomain}
                onChange={(e) => setBrandDomain(e.target.value)}
                placeholder="uomus.edu.iq"
                dir="ltr"
                className="flex-1 px-4 py-3.5 rounded-xl bg-slate-100 dark:bg-[#0B122B] border border-slate-200 dark:border-amber-400/30 font-mono text-sm text-slate-900 dark:text-cyan-50"
              />
              <button
                type="submit"
                disabled={brandLoading}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-amber-400 via-purple-600 to-cyan-500 text-white font-extrabold text-sm hover:brightness-110 disabled:opacity-60"
              >
                {brandLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>{brandLoading ? (isAr ? 'جاري فحص DNS...' : 'Hunting DNS...') : isAr ? 'بدء صيد النطاقات المنتحلة' : 'Hunt Lookalike Domains'}</span>
              </button>
            </div>
            {brandError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-400 font-medium">{brandError}</div>
            )}
          </form>

          {brandResult && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-3 text-center font-mono">
                <div className="rounded-2xl border border-cyan-400/25 bg-[#070B1E] p-4">
                  <div className="text-2xl font-extrabold text-cyan-300">{brandResult.candidatesChecked}</div>
                  <div className="text-xs text-slate-400">{isAr ? 'نطاقات مشابهة تم فحصها عبر DNS' : 'Lookalike Candidates Checked'}</div>
                </div>
                <div className="rounded-2xl border border-rose-400/35 bg-[#070B1E] p-4">
                  <div className="text-2xl font-extrabold text-rose-400">{brandResult.registeredLookalikesCount}</div>
                  <div className="text-xs text-slate-400">{isAr ? 'نطاقات مسجلة فعلياً على الإنترنت' : 'Live Registered Lookalikes'}</div>
                </div>
                <div className="rounded-2xl border border-amber-400/35 bg-[#070B1E] p-4">
                  <div className="text-2xl font-extrabold text-amber-300">{brandResult.emailAndDnsPosture?.readinessScore ?? 0}/100</div>
                  <div className="text-xs text-slate-400">{isAr ? 'جاهزية حماية البريد المؤسسي' : 'Email Anti-Spoofing Readiness'}</div>
                </div>
              </div>

              {/* Email Anti-Spoofing Checklist */}
              <div className="rounded-2xl border border-white/10 bg-[#070B1E] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold text-cyan-300 uppercase">
                    {isAr ? `تدقيق حماية البريد والشهادات لنطاق ${brandResult.rootDomain}` : `Email & Certificate Posture (${brandResult.rootDomain})`}
                  </h2>
                  <button
                    type="button"
                    onClick={() => downloadJsonReport(`brand-hunt-${brandResult.rootDomain}`, brandResult)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 text-cyan-200 font-bold"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>JSON</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono">
                  {[
                    { k: 'SPF', ok: brandResult.emailAndDnsPosture?.spf?.present, sub: brandResult.emailAndDnsPosture?.spf?.strict ? '-all' : 'soft' },
                    { k: 'DMARC', ok: brandResult.emailAndDnsPosture?.dmarc?.present, sub: brandResult.emailAndDnsPosture?.dmarc?.policy },
                    { k: 'BIMI', ok: brandResult.emailAndDnsPosture?.bimi?.present, sub: brandResult.emailAndDnsPosture?.bimi?.present ? 'Active' : 'Missing' },
                    { k: 'MTA-STS', ok: brandResult.emailAndDnsPosture?.mtaSts?.present, sub: brandResult.emailAndDnsPosture?.mtaSts?.present ? 'Active' : 'Missing' },
                    { k: 'CAA', ok: brandResult.emailAndDnsPosture?.caa?.present, sub: `${brandResult.emailAndDnsPosture?.caa?.count || 0} rec` }
                  ].map((item) => (
                    <div key={item.k} className={`rounded-xl border p-3 text-center ${item.ok ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200' : 'border-amber-400/30 bg-amber-500/10 text-amber-200'}`}>
                      <div className="font-extrabold">{item.k}</div>
                      <div className="text-[10px] mt-0.5">{item.sub}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Registered Lookalikes Table */}
              <div className="rounded-2xl border border-white/10 bg-[#070B1E] p-5 space-y-3">
                <h3 className="text-xs font-bold text-rose-300 uppercase">
                  {isAr ? `النطاقات المنتحلة المسجلة فعلياً (${brandResult.registeredLookalikesCount})` : `Live Registered Lookalike Domains (${brandResult.registeredLookalikesCount})`}
                </h3>
                {brandResult.registeredLookalikes.length === 0 ? (
                  <div className="text-xs text-emerald-300 py-3">{isAr ? 'لم تُرصد نطاقات منتحلة مسجّلة ضمن قائمة الفحص الحالية.' : 'No live registered lookalikes detected in current scan set.'}</div>
                ) : (
                  <div className="grid gap-2 font-mono text-xs" dir="ltr">
                    {brandResult.registeredLookalikes.map((lk) => (
                      <div key={lk.domain} className="rounded-xl bg-black/40 border border-rose-400/25 p-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-white">{lk.domain}</span>{' '}
                          <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 text-[10px]">{lk.technique}</span>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            IPs: {lk.ips.join(', ') || 'None'} {lk.canReceiveEmail ? `• MX: ${lk.mxHosts.slice(0, 2).join(', ')}` : ''}
                          </div>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${lk.riskLevel === 'High' ? 'bg-rose-500/25 text-rose-200' : 'bg-amber-500/20 text-amber-200'}`}>
                          {lk.riskLevel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Certificate Transparency Subdomains */}
              {brandResult.certificateTransparency?.subdomains?.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-[#070B1E] p-5 space-y-2.5">
                  <h3 className="text-xs font-bold text-cyan-300 uppercase">
                    {isAr ? `النطاقات الفرعية المرصودة في شهادات SSL (crt.sh: ${brandResult.certificateTransparency.subdomains.length})` : `SSL Certificate Transparency Subdomains (${brandResult.certificateTransparency.subdomains.length})`}
                  </h3>
                  <div className="flex flex-wrap gap-1.5 font-mono text-[11px]" dir="ltr">
                    {brandResult.certificateTransparency.subdomains.map((s) => (
                      <span key={s} className="px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-400/25 text-cyan-200">{s}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
      {/* Executive Header + Input Shell */}
      <form
        onSubmit={handleAnalyze}
        className="rounded-3xl border border-cyan-400/25 bg-white/95 dark:bg-[#060A1D] dark:bg-gradient-to-b dark:from-[#0A112A] dark:to-[#050816] backdrop-blur-2xl shadow-2xl overflow-hidden"
      >
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-cyan-400/15 space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-2 rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/25 border border-cyan-400/30">
              <Link2 className="w-5 h-5 text-cyan-400" />
            </div>
            <h1 className="font-display text-xl sm:text-3xl font-extrabold bg-gradient-to-r from-cyan-300 via-blue-300 to-purple-300 bg-clip-text text-transparent">
              {isAr ? 'محرك استخبارات التصيّد المتقدم' : 'Advanced Phishing Intelligence Engine'}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/40 bg-purple-500/15 px-3 py-0.5 text-[10px] font-bold text-purple-200">
              <Radio className="w-3 h-3 text-cyan-300 animate-pulse" />
              <span>{isAr ? '8 مراحل حية • 6 مصادر استخبارات • Zero-JS' : '8-STAGE LIVE • 6 TI FEEDS • ZERO-JS'}</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
            {isAr
              ? 'تحليل متعدد الطبقات يكشف انتحال العلامات التجارية، سلاسل التحويل، عمر النطاق، محتوى الصفحة بشكل معزول (دون تنفيذ JavaScript)، ويربط الأدلة مع 6 قواعد استخبارات تهديدات حقيقية.'
              : 'Multi-layer threat intelligence engine correlating URL structure, RDAP/DNS/TLS, brand impersonation, safe SSRF-protected redirects, zero-JS webpage analysis, and 6 real TI feeds.'}
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/login"
              className="flex-1 px-4 py-3.5 rounded-xl bg-slate-100 dark:bg-[#0B122B] border border-slate-200 dark:border-cyan-400/25 font-mono text-sm text-slate-900 dark:text-cyan-50 focus:outline-none focus:ring-2 focus:ring-cyan-400/50"
              dir="ltr"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 text-white font-bold text-sm shadow-[0_0_25px_rgba(56,217,255,0.25)] hover:brightness-110 disabled:opacity-60 transition"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{loading ? (isAr ? 'جاري التحليل الحي...' : 'Analyzing Live...') : isAr ? 'بدء التحليل الاستخباري' : 'Run Intelligence Scan'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">
                {isAr ? 'عينات اختبار سريعة:' : 'Quick test samples:'}
              </span>
              {[
                { label: 'uomus.edu.iq', val: 'https://uomus.edu.iq/' },
                { label: 'almarai.com', val: 'https://www.almarai.com/' },
                { label: 'abc.xyz', val: 'https://abc.xyz/' },
                { label: 'Microsoft Spoof Sample', val: 'http://login-verify.secure-update.xyz/microsoft-login' },
                { label: 'Almarai Prize Sample', val: 'https://almarai-gifts-promo.xyz/win-reward' }
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => setUrl(preset.val)}
                  className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.05] hover:border-cyan-400/50 border border-transparent font-mono text-[11px] text-slate-700 dark:text-cyan-200 transition"
                  dir="ltr"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={forceRefresh}
                onChange={(e) => setForceRefresh(e.target.checked)}
                className="rounded border-cyan-400/40 bg-transparent text-cyan-500 focus:ring-cyan-400/40"
              />
              <RefreshCw className="w-3.5 h-3.5 text-purple-400" />
              <span>{isAr ? 'تجاوز الذاكرة المؤقتة (فحص جديد)' : 'Bypass Cache (Fresh Scan)'}</span>
            </label>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-400 font-medium">
              {error}
            </div>
          )}
        </div>
      </form>

      {/* REAL 8-STAGE LIVE SCAN PROGRESS PANEL */}
      {(loading || Object.keys(stageStates).length > 0) && (
        <div className="rounded-3xl border border-cyan-400/20 bg-[#060B1E]/95 p-4 sm:p-5 shadow-xl">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-xs font-bold text-cyan-300 uppercase tracking-wider">
              <Layers className="w-4 h-4 text-purple-400" />
              <span>{isAr ? 'مراحل الفحص الحقيقية المباشرة (8 مراحل)' : 'Real-Time 8-Stage Intelligence Pipeline'}</span>
            </div>
            {result?.cached && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                {isAr ? 'نتيجة محفوظة مؤقتاً (Cache)' : 'CACHED RESULT'}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {DEFAULT_STAGES.map((stage) => {
              const st = stageStates[stage.id] || { status: result ? 'completed' : 'pending', durationMs: null };
              const isRunning = st.status === 'running';
              const isDone = st.status === 'completed';
              return (
                <div
                  key={stage.id}
                  className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition-all ${
                    isRunning
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-white'
                      : isDone
                        ? 'border-emerald-400/30 bg-emerald-500/[0.07] text-emerald-100'
                        : 'border-white/10 bg-white/[0.02] text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isRunning ? (
                      <Loader2 className="w-3.5 h-3.5 text-cyan-300 animate-spin shrink-0" />
                    ) : isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-slate-500/50 text-[10px] font-mono flex items-center justify-center shrink-0">
                        {stage.order}
                      </span>
                    )}
                    <span className="text-[11px] font-semibold truncate">{isAr ? stage.ar : stage.en}</span>
                  </div>
                  {st.durationMs !== null && (
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{st.durationMs}ms</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FULL INTELLIGENCE REPORT */}
      {result && (
        <div className="rounded-3xl border border-cyan-400/25 bg-white/90 dark:bg-[#060B1E]/95 backdrop-blur-2xl shadow-2xl overflow-hidden">
          {/* Executive Verdict Banner */}
          <div className="p-5 sm:p-6 bg-gradient-to-r from-[#04091B] via-[#0B1233] to-[#130C2E] text-white border-b border-cyan-400/20 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <RiskGauge
                  score={result.riskScore}
                  tier={result.riskTier}
                  label={isAr ? result.riskTierLabel?.ar : result.riskTierLabel?.en}
                />
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-3 py-1 rounded-full border text-xs font-extrabold uppercase ${tierStyle.badge}`}>
                      {isAr
                        ? `الخطورة: ${result.riskTierLabel?.ar} (${result.riskScore}/100)`
                        : `RISK: ${result.riskTierLabel?.en} (${result.riskScore}/100)`}
                    </span>
                    <span className="px-2.5 py-1 rounded-full border border-purple-400/40 bg-purple-500/15 text-[11px] font-bold text-purple-200">
                      {isAr
                        ? `الثقة: ${result.confidenceLevel} (${result.confidenceScore}%)`
                        : `Confidence: ${result.confidenceLevel} (${result.confidenceScore}%)`}
                    </span>
                    <span className="px-2.5 py-1 rounded-full border border-cyan-400/30 bg-cyan-500/10 text-[11px] font-mono text-cyan-200">
                      {result.protocol} • {result.indicatorCount} {isAr ? 'مؤشرات' : 'indicators'}
                    </span>
                  </div>

                  {/* Defanged Original + Final URL */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400 shrink-0">{isAr ? 'الرابط:' : 'URL:'}</span>
                      <span className="font-mono text-xs sm:text-sm text-cyan-100 break-all" dir="ltr">
                        {result.defangedUrl}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyDefanged}
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-300 shrink-0"
                        title={isAr ? 'نسخ الرابط المعقّم' : 'Copy defanged URL'}
                      >
                        {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {result.finalHostname && result.finalHostname !== result.hostname && (
                      <div className="flex items-center gap-2 text-xs text-amber-300 font-mono" dir="ltr">
                        <GitBranch className="w-3.5 h-3.5 shrink-0" />
                        <span className="break-all">
                          Final: {result.defangedFinalUrl || result.finalHostname} ({result.redirects?.redirectCount || 0} hops)
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={exportText}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 border border-cyan-400/35 text-xs font-bold text-white hover:bg-white/15 transition"
                >
                  <FileDown className="w-3.5 h-3.5 text-cyan-300" />
                  <span>{isAr ? 'تصدير TXT (10 أقسام)' : 'Export TXT Report'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadJsonReport(`phishing-intel-${result.hostname}`, result)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-xs font-bold text-white hover:brightness-110 transition"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>
              </div>
            </div>

            {/* Brand Impersonation Highlight Alert */}
            {result.brandImpersonation?.length > 0 && (
              <div className="rounded-2xl border border-rose-400/50 bg-gradient-to-r from-rose-500/20 via-purple-600/15 to-rose-500/10 p-4 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs sm:text-sm">
                  <div className="font-extrabold text-rose-200">
                    {isAr
                      ? `تنبيه انتحال علامة تجارية: ${result.brandImpersonation.map((b) => `${b.brandAr} (${b.brand})`).join(' ، ')}`
                      : `Brand Impersonation Alert: ${result.brandImpersonation.map((b) => b.brand).join(', ')}`}
                  </div>
                  {result.brandImpersonation.map((b) => (
                    <div key={b.brand} className="text-slate-200 text-xs space-y-0.5">
                      <div>
                        <span className="text-cyan-300 font-semibold">{isAr ? 'النطاق الرسمي المعتمد:' : 'Official domains:'}</span>{' '}
                        <span className="font-mono" dir="ltr">{b.officialDomains.join(', ')}</span>
                      </div>
                      <div className="text-rose-100/90 font-mono text-[11px]" dir="ltr">
                        {b.evidence.join(' | ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 4-Tab Explorer */}
          <div className="p-2.5 bg-slate-100/80 dark:bg-[#040715] border-b border-slate-200/70 dark:border-white/10 flex flex-wrap gap-1.5">
            {[
              {
                id: 'correlation',
                icon: Sparkles,
                label: isAr ? `الترابط والمؤشرات (${result.indicatorCount})` : `Correlation & Indicators (${result.indicatorCount})`
              },
              {
                id: 'feeds',
                icon: Database,
                label: isAr
                  ? `استخبارات التهديدات (${result.threatIntelligence?.matchedSources?.length || 0}/${tiSources.length})`
                  : `Threat Feeds (${result.threatIntelligence?.matchedSources?.length || 0}/${tiSources.length})`
              },
              {
                id: 'technical',
                icon: Globe,
                label: isAr ? 'النطاق والتحويلات والمحتوى' : 'Domain, Redirects & Content'
              },
              {
                id: 'history',
                icon: History,
                label: isAr ? 'التوصيات والسجل' : 'Recommendations & History'
              }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-cyan-500 to-purple-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-5 sm:p-6">
            {/* TAB 1: CORRELATION & EXPANDABLE INDICATORS */}
            {activeTab === 'correlation' && (
              <div className="space-y-5">
                {/* Correlated Campaign Chains */}
                {chains.length > 0 && (
                  <div className="space-y-2.5">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-purple-400 flex items-center gap-2">
                      <Sparkles className="w-4 h-4" />
                      <span>{isAr ? 'تحليل محرك الترابط (سلاسل التصيّد المكتشفة)' : 'Phishing Correlation Engine — Synthesized Campaign Analysis'}</span>
                    </h2>
                    <div className="grid gap-3">
                      {chains.map((chain) => (
                        <div
                          key={chain.id}
                          className="rounded-2xl border border-purple-400/40 bg-gradient-to-r from-purple-500/15 via-rose-500/10 to-cyan-500/10 p-4 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-bold text-sm text-white">{isAr ? chain.titleAr : chain.titleEn}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/25 text-rose-200 border border-rose-400/40">
                              {chain.severity}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                            {isAr ? chain.narrativeAr : chain.narrativeEn}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Reasons for Classification */}
                {reasons.length > 0 && (
                  <div className="rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.06] p-4 space-y-2">
                    <h3 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                      {isAr ? 'أسباب التصنيف النهائي' : 'Reasons for Classification'}
                    </h3>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                      {reasons.map((r, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-cyan-400 font-bold">•</span>
                          <span>{isAr ? r.ar : r.en}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Expandable Indicators List */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isAr ? 'المؤشرات والأدلة الفردية (اضغط لفتح الدليل التقني)' : 'Detected Indicators (Click any item to inspect supporting evidence)'}
                  </h3>
                  {result.indicators.length === 0 ? (
                    <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-5 flex items-center gap-3 text-emerald-600 dark:text-emerald-300 text-sm">
                      <ShieldCheck className="w-5 h-5 shrink-0" />
                      <span>
                        {isAr
                          ? 'لم تُرصد مؤشرات تصيّد أو انتحال أو تطابق في قواعد الاستخبارات المفحوصة لهذا الرابط.'
                          : 'No phishing indicators, brand spoofing, or threat intelligence matches were detected for this URL.'}
                      </span>
                    </div>
                  ) : (
                    <div className="grid gap-2.5">
                      {result.indicators.map((ind) => {
                        const open = Boolean(expandedInds[ind.id]);
                        const isHigh = ind.severity === 'Critical' || ind.severity === 'High';
                        return (
                          <div
                            key={ind.id}
                            className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() => toggleIndicator(ind.id)}
                              className="w-full p-4 flex items-center justify-between gap-3 text-start hover:bg-white/5 transition"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                {isHigh ? (
                                  <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                                ) : (
                                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0">
                                  <div className="font-bold text-sm text-slate-900 dark:text-white">
                                    {ind.title?.[lang] || ind.title?.en || ind.id}
                                  </div>
                                  <div className="flex items-center gap-2 mt-1 flex-wrap text-[11px] font-mono">
                                    <span
                                      className={`px-2 py-0.5 rounded uppercase font-bold ${
                                        ind.severity === 'Critical'
                                          ? 'bg-rose-500/20 text-rose-300'
                                          : ind.severity === 'High'
                                            ? 'bg-orange-500/20 text-orange-300'
                                            : ind.severity === 'Medium'
                                              ? 'bg-amber-500/20 text-amber-300'
                                              : 'bg-cyan-500/15 text-cyan-300'
                                      }`}
                                    >
                                      {ind.severity}
                                    </span>
                                    {ind.category && (
                                      <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-300">{ind.category}</span>
                                    )}
                                    {typeof ind.points === 'number' && (
                                      <span className="text-slate-400">+{ind.points} pts</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              {open ? (
                                <ChevronUp className="w-4 h-4 text-cyan-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                            </button>

                            {open && (
                              <div className="px-4 pb-4 pt-1 border-t border-white/10 space-y-2 text-xs sm:text-sm">
                                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                                  {ind.reason?.[lang] || ind.reason?.en}
                                </p>
                                {ind.evidence && (
                                  <div className="rounded-xl bg-[#040817] border border-cyan-400/20 p-3 font-mono text-[11px] text-cyan-200 break-all" dir="ltr">
                                    <span className="text-purple-300 font-bold">Evidence: </span>
                                    {ind.evidence}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: MULTI-SOURCE THREAT INTELLIGENCE (6 FEEDS) */}
            {activeTab === 'feeds' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-lg font-mono font-extrabold text-cyan-300">{result.threatIntelligence?.checkedCount || 0} / {tiSources.length}</div>
                    <div className="text-[11px] text-slate-400">{isAr ? 'مصادر تم فحصها فعلياً' : 'Live Feeds Checked'}</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-lg font-mono font-extrabold text-rose-400">{result.threatIntelligence?.matchedSources?.length || 0}</div>
                    <div className="text-[11px] text-slate-400">{isAr ? 'تطابقات مؤكدة' : 'Malicious Matches'}</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-lg font-mono font-extrabold text-slate-300">{result.threatIntelligence?.notConfiguredCount || 0}</div>
                    <div className="text-[11px] text-slate-400">{isAr ? 'بانتظار مفتاح API' : 'Needs API Key'}</div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-lg font-mono font-extrabold text-amber-300">{result.threatIntelligence?.errorCount || 0}</div>
                    <div className="text-[11px] text-slate-400">{isAr ? 'أخطاء اتصال / Rate Limit' : 'Errors / Rate Limit'}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {tiSources.map((src) => {
                    const st = feedStatusStyle(src.status);
                    return (
                      <div
                        key={src.id}
                        className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">{src.name}</span>
                          <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed" dir="ltr">
                          {src.detail}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 pt-1 border-t border-white/10">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {src.lastUpdatedAt ? `Updated: ${new Date(src.lastUpdatedAt).toLocaleTimeString()}` : `Checked: ${new Date(src.checkedAt).toLocaleTimeString()}`}
                          </span>
                          {src.envVarName && src.status === 'not_configured' && (
                            <span className="text-purple-300">ENV: {src.envVarName}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: DOMAIN INTELLIGENCE, REDIRECT CHAIN & SAFE CONTENT ANALYSIS */}
            {activeTab === 'technical' && (
              <div className="space-y-5">
                {/* Domain Intelligence Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {/* DNS */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-cyan-300 uppercase">
                      <Globe className="w-4 h-4" />
                      <span>{isAr ? 'سجلات DNS' : 'DNS Intelligence'}</span>
                    </div>
                    <div className="space-y-1.5 text-xs font-mono">
                      <div>
                        <span className="text-slate-400">Root Domain: </span>
                        <span className="text-white">{result.rootDomain}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">IPv4 (A): </span>
                        <span className="text-cyan-200">{result.domainIntelligence?.dns?.a?.join(', ') || 'None'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">MX: </span>
                        <span className="text-slate-200">{result.domainIntelligence?.dns?.mx?.slice(0, 2).join(', ') || 'None'}</span>
                      </div>
                      <div className="flex gap-2 pt-1">
                        <span className={`px-2 py-0.5 rounded text-[10px] ${result.domainIntelligence?.dns?.hasSpf ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-500/20 text-slate-400'}`}>
                          SPF: {result.domainIntelligence?.dns?.hasSpf ? 'YES' : 'NO'}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] ${result.domainIntelligence?.dns?.hasDmarc ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-500/20 text-slate-400'}`}>
                          DMARC: {result.domainIntelligence?.dns?.hasDmarc ? 'YES' : 'NO'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* TLS */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-purple-300 uppercase">
                      {result.domainIntelligence?.tls?.trusted ? <Lock className="w-4 h-4 text-emerald-400" /> : <Unlock className="w-4 h-4 text-amber-400" />}
                      <span>{isAr ? 'شهادة التشفير TLS' : 'TLS Certificate'}</span>
                    </div>
                    {result.domainIntelligence?.tls?.available ? (
                      <div className="space-y-1.5 text-xs font-mono">
                        <div>
                          <span className="text-slate-400">Protocol: </span>
                          <span className="text-emerald-300">{result.domainIntelligence.tls.protocol}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Issuer: </span>
                          <span className="text-white">{result.domainIntelligence.tls.issuer || 'Unknown'}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Trusted: </span>
                          <span className={result.domainIntelligence.tls.trusted ? 'text-emerald-300' : 'text-rose-400'}>
                            {result.domainIntelligence.tls.trusted ? 'Valid & Trusted' : result.domainIntelligence.tls.authError || 'Untrusted'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Expires In: </span>
                          <span className="text-cyan-200">{result.domainIntelligence.tls.daysRemaining ?? 'N/A'} days</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        {result.domainIntelligence?.tls?.error || (isAr ? 'لا تتوفر شهادة TLS (أو الاتصال عبر HTTP).' : 'No TLS certificate inspected (HTTP or unreachable).')}
                      </p>
                    )}
                  </div>

                  {/* RDAP Domain Age */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-cyan-300 uppercase">
                      <Clock className="w-4 h-4" />
                      <span>{isAr ? 'عمر النطاق (RDAP)' : 'Domain Age (RDAP)'}</span>
                    </div>
                    {result.domainIntelligence?.rdap?.status === 'available' ? (
                      <div className="space-y-1.5 text-xs font-mono">
                        <div>
                          <span className="text-slate-400">Age: </span>
                          <span className={result.domainIntelligence.rdap.domainAgeDays < 30 ? 'text-rose-400 font-bold' : 'text-emerald-300'}>
                            {result.domainIntelligence.rdap.domainAgeDays} days
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Registered: </span>
                          <span className="text-white">{result.domainIntelligence.rdap.registeredAt?.slice(0, 10)}</span>
                        </div>
                        {result.domainIntelligence.rdap.registrar && (
                          <div>
                            <span className="text-slate-400">Registrar: </span>
                            <span className="text-slate-200">{result.domainIntelligence.rdap.registrar}</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        {result.domainIntelligence?.rdap?.note || (isAr ? 'بيانات عمر النطاق عبر RDAP غير متوفرة لهذا الامتداد.' : 'RDAP domain age data unavailable for this TLD.')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Safe Redirect Chain */}
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-xs font-bold text-cyan-300 uppercase">
                      <GitBranch className="w-4 h-4" />
                      <span>{isAr ? 'سلسلة التحويلات الآمنة (SSRF Protected)' : 'Safe Redirect Chain (SSRF Protected)'}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      {result.redirects?.redirectCount || 0} {isAr ? 'تحويلات' : 'redirects'} • HTTP {result.redirects?.httpStatus || 'N/A'}
                    </span>
                  </div>

                  {result.redirects?.blockedReason && (
                    <div className="rounded-xl border border-rose-400/45 bg-rose-500/15 p-3 text-xs text-rose-200 font-mono">
                      SSRF Defense Blocked: {result.redirects.blockedReason}
                    </div>
                  )}
                  {result.redirects?.fetchError && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200 font-mono">
                      Network Fetch Status: {result.redirects.fetchError}
                    </div>
                  )}
                  {result.redirects?.hops?.length > 0 && (
                    <div className="space-y-1.5 font-mono text-xs" dir="ltr">
                      {result.redirects.hops.map((hop, idx) => (
                        <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-[#040817] border border-white/5">
                          <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold">#{idx + 1}</span>
                          <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-200">{hop.status}</span>
                          <span className="text-slate-200 truncate">{hop.hostname}</span>
                          {hop.location && <span className="text-amber-300 truncate">→ {hop.location}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Safe Zero-JS Webpage Content Analysis */}
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-xs font-bold text-purple-300 uppercase">
                      <FileCode2 className="w-4 h-4" />
                      <span>{isAr ? 'التحليل الآمن لمحتوى الصفحة (دون تنفيذ JavaScript)' : 'Safe Webpage Content Analysis (Zero-JS Static Inspector)'}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      {result.contentAnalysis?.inspected ? `${result.contentAnalysis.bytesInspected || 0} bytes inspected` : 'Not Inspected'}
                    </span>
                  </div>

                  {result.contentAnalysis?.inspected ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1.5 rounded-xl bg-[#040817] border border-white/10 p-3">
                        <div>
                          <span className="text-slate-400">{isAr ? 'عنوان الصفحة:' : 'Page Title:'} </span>
                          <span className="text-white font-semibold">{result.contentAnalysis.title || '—'}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Meta Description: </span>
                          <span className="text-slate-300">{result.contentAnalysis.metaDescription || '—'}</span>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1.5 font-mono">
                          <span className={`px-2 py-0.5 rounded ${result.contentAnalysis.hasLoginForm ? 'bg-amber-500/20 text-amber-200' : 'bg-white/5 text-slate-400'}`}>
                            Login Form: {result.contentAnalysis.hasLoginForm ? 'YES' : 'NO'}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white/5 text-slate-300">
                            Forms: {result.contentAnalysis.formCount || 0}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5 rounded-xl bg-[#040817] border border-white/10 p-3">
                        <div>
                          <span className="text-slate-400">{isAr ? 'مؤشرات الجوائز/الاستعجال:' : 'Prize / Urgency Lures:'} </span>
                          <span className="text-amber-300 font-mono">
                            {result.contentAnalysis.prizeLureSignals?.length ? result.contentAnalysis.prizeLureSignals.join(', ') : 'None'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">{isAr ? 'طلبات بيانات شخصية/مالية:' : 'Personal / Payment Requests:'} </span>
                          <span className="text-rose-300 font-mono">
                            {result.contentAnalysis.personalDataSignals?.length ? result.contentAnalysis.personalDataSignals.join(', ') : 'None'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">{isAr ? 'إرسال نماذج لنطاق خارجي:' : 'External Form Actions:'} </span>
                          <span className="text-rose-300 font-mono" dir="ltr">
                            {result.contentAnalysis.externalFormActions?.length ? result.contentAnalysis.externalFormActions.join(', ') : 'None'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">{isAr ? 'نطاقات الروابط الخارجية:' : 'Outbound Link Domains:'} </span>
                          <span className="text-cyan-200 font-mono" dir="ltr">
                            {result.contentAnalysis.externalLinkDomains?.length ? result.contentAnalysis.externalLinkDomains.slice(0, 6).join(', ') : 'None'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      {isAr
                        ? 'لم يتم فحص محتوى HTML (إما لأن الخادم لم يستجب، أو المحتوى ليس HTML، أو تم حظره بحماية SSRF).'
                        : 'HTML content was not inspected (host unreachable, non-HTML content type, or SSRF protection blocked access).'}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: RECOMMENDATIONS & HISTORY */}
            {activeTab === 'history' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-cyan-400/25 bg-cyan-500/[0.06] p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                    {isAr ? 'التوصيات الأمنية' : 'Actionable Security Recommendations'}
                  </h3>
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                    {(result.recommendations || []).map((rec, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                        <span>{isAr ? rec.ar : rec.en}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {isAr ? 'أحدث عمليات فحص استخبارات التصيّد' : 'Recent Phishing Intelligence Scans'}
                  </h3>
                  {history.length === 0 ? (
                    <p className="text-xs text-slate-400">{isAr ? 'لا توجد سجلات فحص سابقة بعد.' : 'No previous scans recorded yet.'}</p>
                  ) : (
                    <div className="grid gap-2">
                      {history.map((item) => {
                        const st = TIER_STYLES[item.riskTier] || TIER_STYLES.very_low;
                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-white/10 bg-white/[0.03] text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-cyan-200 truncate" dir="ltr">{item.defangedUrl}</div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {new Date(item.analyzedAt).toLocaleString()} • {item.indicatorCount} flags
                                {item.impersonatedBrand ? ` • Brand: ${item.impersonatedBrand}` : ''}
                              </div>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full border font-mono text-[11px] font-bold ${st.badge}`}>
                              {item.riskScore}/100 ({item.riskTier})
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

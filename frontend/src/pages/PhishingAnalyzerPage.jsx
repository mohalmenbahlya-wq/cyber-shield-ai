import React, { useState } from 'react';
import {
  Link2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Loader2,
  FileDown,
  Radio,
  Search,
  Database,
  Copy,
  Check
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import { downloadJsonReport, downloadTextReport } from '../utils/downloadReport';

export function PhishingAnalyzerPage() {
  const { lang, t } = useApp();
  const [url, setUrl] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('indicators'); // 'indicators' | 'feeds'
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleAnalyze = async (e) => {
    e?.preventDefault();
    setError('');
    if (!url.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال الرابط المراد فحصه.' : 'Please enter a URL to inspect.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiPost('/tools/phishing-url', { url: url.trim() });
      setResult(data);
      setActiveTab('indicators');
    } catch (err) {
      setError(err.message || 'Phishing URL analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const riskBadge = {
    high: 'bg-rose-500/20 text-rose-300 border-rose-400/45',
    medium: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
    low: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45'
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
    const lines = [
      'CYBER SHIELD AI — Phishing URL Analysis Report',
      `Analyzed At: ${result.analyzedAt}`,
      `Defanged URL: ${result.defangedUrl}`,
      `Hostname: ${result.hostname}`,
      `Risk Level: ${result.riskLevel.toUpperCase()}`,
      `Indicators Found: ${result.indicatorCount}`,
      '',
      'Detected Indicators:',
      ...(result.indicators.length
        ? result.indicators.map((i, idx) => `${idx + 1}. [${i.severity}] ${i.title.en} — ${i.reason.en}`)
        : ['None']),
      '',
      'External Threat Intelligence Feeds:',
      ...result.externalFeeds.map((f) => `- ${f.name}: ${f.status} (Matched: ${f.matched})`)
    ].join('\n');
    downloadTextReport(`phishing-analysis-${result.hostname}.txt`, lines);
  };

  return (
    <div className="space-y-5">
      {/* Unified Executive Header + Input Shell */}
      <form
        onSubmit={handleAnalyze}
        className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/95 dark:bg-[#070B1E] dark:bg-gradient-to-b dark:from-[#0A1128] dark:to-[#050816] backdrop-blur-2xl shadow-xl overflow-hidden"
      >
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-cyan-400/15 space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
              <Link2 className="w-6 h-6 text-cyan-400" />
              <span>{lang === 'ar' ? 'محلل روابط التصيد' : 'Phishing URL Analyzer'}</span>
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
              <Radio className="w-3 h-3 animate-pulse" />
              <span>{lang === 'ar' ? 'فحص بنيوي + OpenPhish مباشر' : 'HEURISTIC + LIVE OPENPHISH'}</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {lang === 'ar'
              ? 'فحص آمن للروابط المشبوهة وكشف مؤشرات التصيد وانتحال العلامات التجارية دون فتح الرابط.'
              : 'Safely inspect URLs for phishing indicators, domain spoofing, and OpenPhish feed matches without visiting the link.'}
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-3.5">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/login"
              className="flex-1 px-4 py-3 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/25 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
              dir="ltr"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold text-sm shadow-glow-blue hover:brightness-110 disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{loading ? t.common.loading : lang === 'ar' ? 'تحليل الرابط' : 'Analyze URL'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'أمثلة سريعة:' : 'Quick samples:'}
            </span>
            {[
              'https://uomus.edu.iq/',
              'http://login-verify.secure-update.xyz/account/signin',
              'http://198.51.100.42/microsoft-office365-login'
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setUrl(preset)}
                className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/5 hover:border-cyan-400/40 border border-transparent font-mono text-[11px] truncate max-w-[260px]"
                dir="ltr"
              >
                {preset}
              </button>
            ))}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-500 font-medium">
              {error}
            </div>
          )}
        </div>
      </form>

      {/* Organized Tabbed Verdict & Details Card */}
      {result && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/85 dark:bg-[#070B1E]/95 backdrop-blur-2xl shadow-2xl overflow-hidden">
          <div className="p-5 sm:p-6 bg-gradient-to-r from-[#040B1E] via-[#071535] to-[#0B1130] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-cyan-400/20">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-xs font-mono text-cyan-300">{result.hostname}</span>
                <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase ${riskBadge[result.riskLevel] || ''}`}>
                  {result.riskLevel === 'high'
                    ? lang === 'ar'
                      ? 'خطورة مرتفعة (HIGH)'
                      : 'HIGH RISK'
                    : result.riskLevel === 'medium'
                      ? lang === 'ar'
                        ? 'خطورة متوسطة (MEDIUM)'
                        : 'MEDIUM RISK'
                      : lang === 'ar'
                        ? 'خطورة منخفضة (LOW)'
                        : 'LOW RISK'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs sm:text-sm text-slate-200 break-all" dir="ltr">
                  {result.defangedUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyDefanged}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-300 shrink-0"
                  title={lang === 'ar' ? 'نسخ الرابط المعقّم' : 'Copy defanged URL'}
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={exportText}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 border border-cyan-400/30 text-xs font-semibold text-white hover:bg-white/15"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>TXT</span>
              </button>
              <button
                type="button"
                onClick={() => downloadJsonReport(`phishing-${result.hostname}`, result)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-xs font-bold text-white"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
            </div>
          </div>

          {/* Segmented 2-Tab Navigation */}
          <div className="p-2 bg-slate-100/80 dark:bg-[#040714] border-b border-slate-200/70 dark:border-white/10 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('indicators')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'indicators'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>
                {lang === 'ar' ? `المؤشرات المكتشفة (${result.indicatorCount})` : `Detected Indicators (${result.indicatorCount})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('feeds')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'feeds'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'مصادر التهديدات الخارجية' : 'External Threat Feeds'}</span>
            </button>
          </div>

          <div className="p-5 sm:p-6">
            {activeTab === 'indicators' ? (
              result.indicators.length === 0 ? (
                <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-5 flex items-center gap-3 text-emerald-600 dark:text-emerald-300 text-sm">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? 'لم تُرصد مؤشرات تصيد بنيوية أو تطابق في OpenPhish لهذا الرابط.'
                      : 'No structural phishing indicators or OpenPhish matches were detected for this URL.'}
                  </span>
                </div>
              ) : (
                <div className="grid gap-3">
                  {result.indicators.map((ind) => (
                    <div key={ind.id} className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 flex items-start gap-3">
                      {ind.severity === 'Critical' || ind.severity === 'High' ? (
                        <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-sm">{ind.title[lang]}</h3>
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-200/70 dark:bg-white/10">
                            {ind.severity}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{ind.reason[lang]}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="space-y-2.5 text-xs sm:text-sm">
                {result.externalFeeds.map((feed) => (
                  <div key={feed.name} className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03]">
                    <span className="font-semibold">{feed.name}</span>
                    <span className="font-mono text-xs text-cyan-500">
                      {feed.status === 'checked'
                        ? `${feed.matched ? 'MATCHED' : 'No match'} (${feed.feedSize} active URLs checked)`
                        : `Unavailable (${feed.error || 'network error'})`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

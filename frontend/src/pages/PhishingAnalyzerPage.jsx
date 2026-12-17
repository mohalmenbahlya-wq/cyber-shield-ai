import React, { useState } from 'react';
import {
  Link2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Loader2,
  FileDown,
  Radio,
  Search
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
    } catch (err) {
      setError(err.message || 'Phishing URL analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const riskBadge = {
    high: 'bg-rose-500/15 text-rose-500 border-rose-500/35',
    medium: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
    low: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35'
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
              <Link2 className="w-7 h-7 text-cyan-400" />
              <span>{lang === 'ar' ? 'محلل روابط التصيد' : 'Phishing URL Analyzer'}</span>
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
              <Radio className="w-3 h-3" />
              <span>{lang === 'ar' ? 'فحص بنيوي + OpenPhish مباشر' : 'HEURISTIC + LIVE OPENPHISH'}</span>
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            {lang === 'ar'
              ? 'تحليل الروابط المشبوهة وكشف مؤشرات التصيد والانتحال بأمان دون زيارة الرابط أو فتحه.'
              : 'Safely inspect URLs for phishing indicators, domain spoofing, and live OpenPhish feed matches without visiting the link.'}
          </p>
        </div>
      </div>

      <form onSubmit={handleAnalyze} className="glass-panel rounded-2xl p-6 space-y-4">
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
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold text-sm shadow-glow-blue hover:brightness-110 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{loading ? t.common.loading : lang === 'ar' ? 'تحليل الرابط' : 'Analyze URL'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 self-center">
            {lang === 'ar' ? 'أمثلة للفحص:' : 'Sample inputs:'}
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
              className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/5 hover:border-cyan-400/40 border border-transparent font-mono text-[11px]"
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
      </form>

      {result && (
        <div className="space-y-4">
          <div className="hybrid-navy-surface rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-xs font-mono text-cyan-300">{result.hostname}</span>
                <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase ${riskBadge[result.riskLevel] || ''}`}>
                  {result.riskLevel} RISK
                </span>
              </div>
              <div className="font-mono text-xs sm:text-sm text-slate-200 break-all" dir="ltr">
                {result.defangedUrl}
              </div>
              <div className="text-xs text-slate-400">
                {lang === 'ar'
                  ? `عدد المؤشرات المرصودة: ${result.indicatorCount}`
                  : `Detected indicators: ${result.indicatorCount}`}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={exportText}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 border border-cyan-400/30 text-xs font-semibold text-white hover:bg-white/15"
              >
                <FileDown className="w-4 h-4" />
                <span>TXT</span>
              </button>
              <button
                type="button"
                onClick={() => downloadJsonReport(`phishing-${result.hostname}`, result)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-xs font-semibold text-white"
              >
                <FileDown className="w-4 h-4" />
                <span>JSON</span>
              </button>
            </div>
          </div>

          <div className="grid gap-3">
            {result.indicators.length === 0 ? (
              <div className="glass-panel rounded-2xl p-5 flex items-center gap-3 text-emerald-500 text-sm">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'لم تُرصد مؤشرات تصيد بنيوية أو تطابق في OpenPhish لهذا الرابط.'
                    : 'No structural phishing indicators or OpenPhish matches were detected for this URL.'}
                </span>
              </div>
            ) : (
              result.indicators.map((ind) => (
                <div key={ind.id} className="glass-panel rounded-2xl p-4 flex items-start gap-3">
                  {ind.severity === 'Critical' || ind.severity === 'High' ? (
                    <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-sm sm:text-base">{ind.title[lang]}</h3>
                      <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-slate-200/70 dark:bg-white/10">
                        {ind.severity}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">{ind.reason[lang]}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-2 text-xs sm:text-sm">
            <h3 className="font-display font-bold">{lang === 'ar' ? 'حالة مصادر Threat Intelligence الخارجية' : 'External Threat Intelligence Sources'}</h3>
            {result.externalFeeds.map((feed) => (
              <div key={feed.name} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-100/70 dark:bg-white/5">
                <span className="font-semibold">{feed.name}</span>
                <span className="font-mono text-xs text-cyan-500">
                  {feed.status === 'checked'
                    ? `${feed.matched ? 'MATCHED' : 'No match'} (${feed.feedSize} active URLs checked)`
                    : `Unavailable (${feed.error || 'network error'})`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

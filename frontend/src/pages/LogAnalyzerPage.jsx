import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ScrollText,
  Upload,
  Play,
  Loader2,
  FileDown,
  AlertTriangle,
  Radio,
  ShieldAlert,
  ArrowUpRight,
  FileText
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import { downloadJsonReport, downloadTextReport } from '../utils/downloadReport';

const SAMPLE_LOG = `Dec 17 18:10:02 web-prod sshd[2411]: Failed password for invalid user admin from 198.51.100.42 port 51234 ssh2
Dec 17 18:10:05 web-prod sshd[2411]: Failed password for invalid user admin from 198.51.100.42 port 51238 ssh2
Dec 17 18:10:08 web-prod sshd[2411]: Failed password for root from 198.51.100.42 port 51240 ssh2
Dec 17 18:10:12 web-prod sshd[2411]: Failed password for root from 198.51.100.42 port 51244 ssh2
Dec 17 18:11:20 web-prod sshd[2480]: Accepted publickey for ops from 203.0.113.10 port 44120 ssh2
203.0.113.77 - - [17/Dec/2026:18:12:01 +0000] "GET /.env HTTP/1.1" 404 162 "-" "curl/8.0"
203.0.113.77 - - [17/Dec/2026:18:12:03 +0000] "POST /wp-login.php HTTP/1.1" 403 198 "-" "python-requests"`;

export function LogAnalyzerPage() {
  const { lang, t } = useApp();
  const [content, setContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('ips'); // 'ips' | 'evidence'
  const [flaggedOnly, setFlaggedOnly] = useState(false);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError(lang === 'ar' ? 'الحد الأقصى لحجم السجل هو 5 ميجابايت.' : 'Max log size is 5 MB.');
      return;
    }
    const text = await file.text();
    setFileName(file.name);
    setContent(text);
  };

  const analyzeLogs = async (e) => {
    e?.preventDefault();
    setError('');
    if (!content.trim()) {
      setError(lang === 'ar' ? 'يرجى رفع ملف سجل أو لصق الأسطر للتحليل.' : 'Upload a log file or paste log lines first.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiPost('/tools/log-analyzer', { content, fileName: fileName || 'pasted-log.txt' });
      setResult(res);
      setActiveTab('ips');
      setFlaggedOnly(false);
    } catch (err) {
      setError(err.message || 'Log analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const exportText = () => {
    if (!result) return;
    const lines = [
      'CYBER SHIELD AI — Security Log Analysis Report',
      `File: ${result.fileName} (${result.totalLines} lines)`,
      `Failed Logins: ${result.summary.failedAuthCount}`,
      `Successful Logins: ${result.summary.successAuthCount}`,
      `HTTP Errors (4xx/5xx): ${result.summary.httpErrorCount}`,
      `Suspicious Probes: ${result.summary.suspiciousPathCount}`,
      `Flagged IPs: ${result.summary.flaggedIpsCount}`,
      '',
      'Top Source IPs:',
      ...result.topIps.map((i) => `- ${i.ip}: total=${i.totalEvents}, failedAuth=${i.failedAuth}, probes=${i.suspiciousProbes}, flagged=${i.flagged}`)
    ].join('\n');
    downloadTextReport(`log-analysis-${result.fileName}.txt`, lines);
  };

  const visibleIps = (result?.topIps || []).filter((r) => (flaggedOnly ? r.flagged : true));

  return (
    <div className="space-y-5">
      {/* Unified Executive Header + Input Shell */}
      <form
        onSubmit={analyzeLogs}
        className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/95 dark:bg-[#070B1E] dark:bg-gradient-to-b dark:from-[#0A1128] dark:to-[#050816] backdrop-blur-2xl shadow-xl overflow-hidden"
      >
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-cyan-400/15 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
                <ScrollText className="w-6 h-6 text-cyan-400" />
                <span>{lang === 'ar' ? 'محلل السجلات الأمنية' : 'Security Log Analyzer'}</span>
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>SSH / AUTH / WEB LOGS</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {lang === 'ar'
                ? 'تحليل فوري لملفات السجلات لاكتشاف محاولات التخمين (Brute Force)، المسارات المشبوهة، وعناوين IP المهاجمة.'
                : 'Parse SSH, Auth, and Web logs to detect brute-force bursts, suspicious web probes, and flagged source IPs.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-xs font-bold cursor-pointer hover:bg-cyan-500/20 transition-colors">
              <Upload className="w-3.5 h-3.5 text-cyan-400" />
              <span>{fileName || (lang === 'ar' ? 'رفع ملف سجل' : 'Upload .log')}</span>
              <input type="file" accept=".log,.txt,.csv,.json" onChange={handleFileUpload} className="hidden" />
            </label>

            <button
              type="button"
              onClick={() => {
                setFileName('sample-auth-web.log');
                setContent(SAMPLE_LOG);
              }}
              className="text-xs px-3 py-2 rounded-xl border border-amber-400/35 bg-amber-500/10 text-amber-600 dark:text-amber-300 font-semibold hover:bg-amber-500/20 transition-colors"
            >
              {lang === 'ar' ? 'تحميل عينة جاهزة' : 'Load Sample'}
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-3.5">
          <textarea
            rows={5}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={lang === 'ar' ? 'الصق أسطر السجل الأمني هنا أو ارفع ملفاً من الأعلى...' : 'Paste raw authentication / web access log lines here or upload a file above...'}
            className="w-full p-3.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/25 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
            dir="ltr"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold text-sm hover:brightness-110 disabled:opacity-60 shadow-glow"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>{loading ? t.common.loading : lang === 'ar' ? 'بدء تحليل السجلات' : 'Analyze Logs'}</span>
            </button>
            {content && (
              <span className="text-[11px] font-mono text-slate-400">
                {content.split(/\r?\n/).filter(Boolean).length} {lang === 'ar' ? 'سطر جاهز للفحص' : 'lines ready'}
              </span>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-500">
              {error}
            </div>
          )}
        </div>
      </form>

      {/* Organized Tabbed Analysis Console */}
      {result && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/85 dark:bg-[#070B1E]/95 backdrop-blur-2xl shadow-2xl overflow-hidden">
          {/* Header + Export */}
          <div className="p-5 bg-gradient-to-r from-[#040B1E] via-[#071535] to-[#0B1130] text-white flex flex-wrap items-center justify-between gap-3 border-b border-cyan-400/20">
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg">
                {lang === 'ar' ? `تقرير تحليل: ${result.fileName}` : `Analysis Report: ${result.fileName}`}
              </h2>
              <div className="text-xs font-mono text-cyan-300 mt-0.5">
                {result.totalLines} {lang === 'ar' ? 'سطر' : 'lines'} • {result.summary.uniqueIps} {lang === 'ar' ? 'عنوان IP فريد' : 'unique IPs'}
              </div>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={exportText} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 border border-cyan-400/30 text-white text-xs font-semibold">
                <FileDown className="w-3.5 h-3.5" /> TXT
              </button>
              <button
                type="button"
                onClick={() => downloadJsonReport(`log-report-${result.fileName}`, result)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-bold"
              >
                <FileDown className="w-3.5 h-3.5" /> JSON
              </button>
            </div>
          </div>

          {/* Unified Single 5-Cell KPI Strip (Replaces 5 Separate Boxes) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 divide-x rtl:divide-x-reverse divide-slate-200/70 dark:divide-white/10 border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-[#050817]/90">
            {[
              { label: lang === 'ar' ? 'الأسطر' : 'Lines', val: result.totalLines, color: 'text-cyan-400' },
              { label: lang === 'ar' ? 'دخول فاشل' : 'Failed Auth', val: result.summary.failedAuthCount, color: 'text-rose-400' },
              { label: lang === 'ar' ? 'دخول ناجح' : 'Success Auth', val: result.summary.successAuthCount, color: 'text-emerald-400' },
              { label: lang === 'ar' ? 'محاولات مشبوهة' : 'Web Probes', val: result.summary.suspiciousPathCount, color: 'text-amber-400' },
              { label: lang === 'ar' ? 'IPs مشبوهة' : 'Flagged IPs', val: result.summary.flaggedIpsCount, color: 'text-orange-400' }
            ].map((s, idx) => (
              <div key={idx} className="py-3 px-2 text-center">
                <div className={`font-display text-xl sm:text-2xl font-extrabold ${s.color}`}>{s.val}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>

          {/* 2-Tab Navigation */}
          <div className="p-2 bg-slate-100/80 dark:bg-[#040714] border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('ips')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'ips'
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? `عناوين IP المرصودة (${result.topIps.length})` : `Source IPs (${result.topIps.length})`}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('evidence')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  activeTab === 'evidence'
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? `الأدلة والأسطر المشتبه بها (${result.sampleFlaggedLines?.length || 0})` : `Flagged Evidence (${result.sampleFlaggedLines?.length || 0})`}</span>
              </button>
            </div>

            {activeTab === 'ips' && (
              <div className="flex gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setFlaggedOnly(false)}
                  className={`px-2.5 py-1 rounded-lg font-semibold ${!flaggedOnly ? 'bg-cyan-500/20 text-cyan-400' : 'text-slate-500'}`}
                >
                  {lang === 'ar' ? 'الكل' : 'All'}
                </button>
                <button
                  type="button"
                  onClick={() => setFlaggedOnly(true)}
                  className={`px-2.5 py-1 rounded-lg font-semibold ${flaggedOnly ? 'bg-rose-500/20 text-rose-400' : 'text-slate-500'}`}
                >
                  {lang === 'ar' ? 'المشبوهة فقط' : 'Flagged Only'}
                </button>
              </div>
            )}
          </div>

          <div className="p-5">
            {activeTab === 'ips' ? (
              visibleIps.length === 0 ? (
                <div className="py-8 text-center text-xs sm:text-sm text-slate-400">
                  {lang === 'ar' ? 'لا توجد عناوين IP ضمن هذه التصفية.' : 'No IP addresses match this filter.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm">
                    <thead>
                      <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/10">
                        <th className="py-2 text-start">IP</th>
                        <th className="py-2 text-start">{lang === 'ar' ? 'الأحداث' : 'Events'}</th>
                        <th className="py-2 text-start">{lang === 'ar' ? 'دخول فاشل' : 'Failed Auth'}</th>
                        <th className="py-2 text-start">{lang === 'ar' ? 'مسارات مشبوهة' : 'Probes'}</th>
                        <th className="py-2 text-start">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                        <th className="py-2 text-start">{lang === 'ar' ? 'فحص سريع' : 'Inspect'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                      {visibleIps.map((row) => (
                        <tr key={row.ip} className="hover:bg-slate-100/50 dark:hover:bg-white/[0.03]">
                          <td className="py-2.5 font-mono font-semibold" dir="ltr">{row.ip}</td>
                          <td className="py-2.5 font-mono">{row.totalEvents}</td>
                          <td className="py-2.5 font-mono text-rose-400 font-semibold">{row.failedAuth}</td>
                          <td className="py-2.5 font-mono text-amber-400">{row.suspiciousProbes}</td>
                          <td className="py-2.5">
                            {row.flagged ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 text-[11px] font-bold">
                                <AlertTriangle className="w-3 h-3" /> {lang === 'ar' ? 'مشبوه' : 'Flagged'}
                              </span>
                            ) : (
                              <span className="text-emerald-400 text-xs">{lang === 'ar' ? 'طبيعي' : 'Normal'}</span>
                            )}
                          </td>
                          <td className="py-2.5">
                            <Link
                              to={`/app/ip-reputation?ip=${encodeURIComponent(row.ip)}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-500 hover:underline"
                            >
                              <span>{lang === 'ar' ? 'سمعة IP' : 'Check IP'}</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <div className="space-y-4">
                {result.sampleFlaggedLines?.length > 0 ? (
                  <div className="space-y-2">
                    {result.sampleFlaggedLines.slice(0, 12).map((line, i) => (
                      <div key={i} className="rounded-xl bg-[#040B1D] border border-rose-400/20 px-3.5 py-2 text-[11px] font-mono text-rose-200 break-all" dir="ltr">
                        {typeof line === 'string' ? line : `L${line.lineNumber}: ${line.text}`}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs sm:text-sm text-emerald-500">
                    {lang === 'ar' ? 'لم تُرصد أسطر مشبوهة في السجل.' : 'No suspicious log lines flagged.'}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

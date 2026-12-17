import React, { useState } from 'react';
import { ScrollText, Upload, Play, Loader2, FileDown, AlertTriangle } from 'lucide-react';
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
          <ScrollText className="w-7 h-7 text-cyan-400" />
          <span>{lang === 'ar' ? 'محلل السجلات الأمنية' : 'Security Log Analyzer'}</span>
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          {lang === 'ar'
            ? 'ارفع ملفات سجلات (Auth / SSH / Nginx / Apache) لتحليل محاولات الدخول الفاشلة والأنماط المتكررة والعناوين المشبوهة.'
            : 'Upload SSH, Auth, or Web server logs (.log, .txt, .csv) to detect failed logins, brute-force bursts, and suspicious source IPs.'}
        </p>
      </div>

      <form onSubmit={analyzeLogs} className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-xs sm:text-sm font-semibold cursor-pointer hover:bg-cyan-500/20">
            <Upload className="w-4 h-4 text-cyan-400" />
            <span>{fileName || (lang === 'ar' ? 'رفع ملف سجل (.log / .txt)' : 'Upload Log File (.log / .txt)')}</span>
            <input type="file" accept=".log,.txt,.csv,.json" onChange={handleFileUpload} className="hidden" />
          </label>

          <button
            type="button"
            onClick={() => {
              setFileName('sample-auth-web.log');
              setContent(SAMPLE_LOG);
            }}
            className="text-xs px-3 py-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 text-amber-600 dark:text-amber-300 font-semibold"
          >
            {lang === 'ar' ? 'تحميل سجل تجريبي للاختبار' : 'Load Sample Log (Demo)'}
          </button>
        </div>

        <textarea
          rows={6}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={lang === 'ar' ? 'أو الصق أسطر السجل الأمني هنا...' : 'Or paste raw authentication / access log lines here...'}
          className="w-full p-3.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/25 font-mono text-xs"
          dir="ltr"
        />

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold text-sm hover:brightness-110 disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          <span>{loading ? t.common.loading : lang === 'ar' ? 'تحليل السجلات' : 'Analyze Logs'}</span>
        </button>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-500">
            {error}
          </div>
        )}
      </form>

      {result && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display font-bold text-lg">
              {lang === 'ar' ? `ملخص تحليل ${result.fileName}` : `Analysis Summary: ${result.fileName}`}
            </h2>
            <div className="flex gap-2">
              <button type="button" onClick={exportText} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-panel text-xs font-semibold">
                <FileDown className="w-4 h-4" /> TXT
              </button>
              <button
                type="button"
                onClick={() => downloadJsonReport(`log-report-${result.fileName}`, result)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-semibold"
              >
                <FileDown className="w-4 h-4" /> JSON
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: lang === 'ar' ? 'إجمالي الأسطر' : 'Lines Parsed', val: result.totalLines, color: 'text-cyan-400' },
              { label: lang === 'ar' ? 'دخول فاشل' : 'Failed Logins', val: result.summary.failedAuthCount, color: 'text-rose-400' },
              { label: lang === 'ar' ? 'دخول ناجح' : 'Successful Logins', val: result.summary.successAuthCount, color: 'text-emerald-400' },
              { label: lang === 'ar' ? 'محاولات مشبوهة' : 'Suspicious Probes', val: result.summary.suspiciousPathCount, color: 'text-amber-400' },
              { label: lang === 'ar' ? 'عناوين IP مُعلّمة' : 'Flagged IPs', val: result.summary.flaggedIpsCount, color: 'text-orange-400' }
            ].map((s, idx) => (
              <div key={idx} className="glass-panel rounded-2xl p-4 text-center">
                <div className={`font-display text-2xl font-bold ${s.color}`}>{s.val}</div>
                <div className="text-xs text-slate-500 dark:text-slate-300 mt-1">{s.label}</div>
              </div>
            ))}
          </div>

          {result.topIps.length > 0 && (
            <div className="glass-panel rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-display font-bold text-base mb-3">
                {lang === 'ar' ? 'أبرز عناوين IP المرصودة' : 'Top Source IPs'}
              </h3>
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-200 dark:border-white/10">
                    <th className="py-2 text-start">IP</th>
                    <th className="py-2 text-start">Events</th>
                    <th className="py-2 text-start">Failed Auth</th>
                    <th className="py-2 text-start">Probes</th>
                    <th className="py-2 text-start">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                  {result.topIps.map((row) => (
                    <tr key={row.ip}>
                      <td className="py-2.5 font-mono" dir="ltr">{row.ip}</td>
                      <td className="py-2.5">{row.totalEvents}</td>
                      <td className="py-2.5 text-rose-400 font-semibold">{row.failedAuth}</td>
                      <td className="py-2.5 text-amber-400">{row.suspiciousProbes}</td>
                      <td className="py-2.5">
                        {row.flagged ? (
                          <span className="inline-flex items-center gap-1 text-rose-400 text-xs font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" /> Flagged
                          </span>
                        ) : (
                          <span className="text-emerald-400 text-xs">Normal</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

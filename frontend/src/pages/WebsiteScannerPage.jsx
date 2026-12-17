import React, { useEffect, useRef, useState } from 'react';
import {
  Globe,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  Play,
  Lock,
  ShieldCheck,
  Radio,
  History,
  Loader2,
  FileDown,
  ShieldAlert,
  SlidersHorizontal
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet } from '../utils/api';
import { ScanProgressModal } from '../components/ScanProgressModal';

const CONFIGURED_TARGET = 'https://uomus.edu.iq/';

const DEFAULT_STAGES = [
  { id: 'scope-dns', label: { en: 'Scope Validation & DNS Resolution', ar: 'التحقق من النطاق وحل DNS' } },
  { id: 'https-verify', label: { en: 'HTTPS Verification & Redirect Analysis', ar: 'التحقق من HTTPS وتحليل إعادة التوجيه' } },
  { id: 'tls-analysis', label: { en: 'TLS Certificate Analysis', ar: 'تحليل شهادة TLS' } },
  { id: 'headers-cookies', label: { en: 'Security Headers & Cookie Analysis', ar: 'تحليل ترويسات الأمان والكوكيز' } },
  { id: 'http-config', label: { en: 'HTTP Configuration & Findings Compilation', ar: 'تحليل إعدادات HTTP وتجميع النتائج' } },
  { id: 'report-prep', label: { en: 'Report Generation', ar: 'تجهيز التقرير' } }
];

const SEVERITY_BADGE = {
  Critical: 'bg-rose-500/15 text-rose-500 border-rose-500/35',
  High: 'bg-orange-500/15 text-orange-500 border-orange-500/35',
  Medium: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
  Low: 'bg-sky-500/15 text-sky-500 border-sky-500/35',
  Informational: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/35'
};

export function WebsiteScannerPage() {
  const { lang, t } = useApp();
  const [url, setUrl] = useState(CONFIGURED_TARGET);
  const [authorized, setAuthorized] = useState(false);
  const [scannerStatus, setScannerStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  // Scan Progress Window State
  const [modalOpen, setModalOpen] = useState(false);
  const [scanState, setScanState] = useState('idle'); // 'idle' | 'running' | 'completed' | 'error' | 'cancelled'
  const [stageStates, setStageStates] = useState(() => DEFAULT_STAGES.map((s) => ({ ...s, state: 'pending' })));
  const [percent, setPercent] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [currentOp, setCurrentOp] = useState('');
  const [modalError, setModalError] = useState('');
  const abortRef = useRef(null);
  const timerRef = useRef(null);

  // PDF Export State
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');

  // Admin-Gated Advanced Scan State
  const [advOpen, setAdvOpen] = useState(false);
  const [advEnabled, setAdvEnabled] = useState(false);
  const [adminAuthorized, setAdminAuthorized] = useState(false);
  const [approvedScope, setApprovedScope] = useState('');
  const [zapPassiveMethod, setZapPassiveMethod] = useState(false);

  const loadMetadata = () => {
    apiGet('/scanner/status')
      .then((res) => setScannerStatus(res))
      .catch(() => {});
    apiGet('/scanner/history')
      .then((res) => setHistory(res.scans || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadMetadata();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const validatePassiveScopeClient = (raw) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      return lang === 'ar' ? 'يرجى إدخال الرابط المسموح به.' : 'Please enter the configured target URL.';
    }
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.protocol !== 'https:' ||
        parsed.hostname.toLowerCase() !== 'uomus.edu.iq' ||
        (parsed.pathname !== '/' && parsed.pathname !== '')
      ) {
        return lang === 'ar'
          ? 'النطاق مقيد بالفحص السلبي الآمن للرابط https://uomus.edu.iq/ فقط (بدون نطاقات فرعية أو زحف).'
          : 'Scope is restricted to the safe passive baseline of https://uomus.edu.iq/ only (no subdomains or crawling).';
      }
      return '';
    } catch {
      return lang === 'ar' ? 'صيغة الرابط غير صالحة.' : 'Invalid URL format.';
    }
  };

  const adminUnlocked =
    adminAuthorized && approvedScope.trim() === CONFIGURED_TARGET && zapPassiveMethod;

  const startScan = async (e) => {
    e?.preventDefault();
    setError('');
    setPdfError('');

    const urlErr = validatePassiveScopeClient(url);
    if (urlErr) {
      setError(urlErr);
      return;
    }

    if (!authorized) {
      setError(
        lang === 'ar'
          ? 'يجب تأكيد التفويض قبل تشغيل الفحص السلبي.'
          : 'Please confirm authorization before starting the Passive Scan.'
      );
      return;
    }

    if (advEnabled && !adminUnlocked) {
      setError(
        lang === 'ar'
          ? 'خيار الفحص المتقدم يتطلب تأكيد المسؤول وتحديد النطاق والطرق المسموح بها.'
          : 'Advanced Scan requires administrator confirmation, matching approved scope, and permitted method selection.'
      );
      return;
    }

    // Initialize real-time Scan Progress Window
    const baseStages = (scannerStatus?.stages || DEFAULT_STAGES).map((s) => ({ ...s, state: 'pending' }));
    setStageStates(baseStages);
    setPercent(0);
    setElapsedMs(0);
    setCurrentOp(lang === 'ar' ? 'بدء الاتصال بالخادم...' : 'Initializing scan stream...');
    setModalError('');
    setScanState('running');
    setModalOpen(true);

    const startedAt = Date.now();
    stopTimer();
    timerRef.current = setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch('/api/scanner/website/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          url: url.trim(),
          authorized: true,
          advancedScan: advEnabled
            ? {
                enabled: true,
                adminAuthorized,
                approvedScope: approvedScope.trim(),
                permittedMethods: zapPassiveMethod ? ['zap-passive-alerts'] : []
              }
            : { enabled: false }
        })
      });

      if (!response.ok || !response.body) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(errPayload.error || `HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          let eventType = 'message';
          let dataStr = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;

          const payload = JSON.parse(dataStr);

          if (eventType === 'progress') {
            setPercent(payload.percent ?? 0);
            setCurrentOp(payload.operation?.[lang] || payload.operation?.en || '');
            setStageStates((prev) =>
              prev.map((st) => (st.id === payload.stageId ? { ...st, state: payload.status } : st))
            );
          } else if (eventType === 'complete') {
            stopTimer();
            setElapsedMs(Date.now() - startedAt);
            setPercent(100);
            setResult(payload);
            setScanState('completed');
            setCurrentOp(lang === 'ar' ? 'اكتمل الفحص السلبي بنجاح' : 'Passive Scan completed');
            loadMetadata();
          } else if (eventType === 'scan_error') {
            stopTimer();
            setElapsedMs(Date.now() - startedAt);
            setModalError(payload.error || 'Scan failed');
            setScanState(payload.cancelled ? 'cancelled' : 'error');
            setStageStates((prev) =>
              prev.map((st) => (st.state === 'running' ? { ...st, state: payload.cancelled ? 'cancelled' : 'error' } : st))
            );
          }
        }
      }
    } catch (err) {
      stopTimer();
      if (err.name === 'AbortError') {
        setScanState('cancelled');
        setModalError(lang === 'ar' ? 'تم إلغاء الفحص من قبل المستخدم.' : 'Scan cancelled by user.');
        setStageStates((prev) =>
          prev.map((st) => (st.state === 'running' ? { ...st, state: 'cancelled' } : st))
        );
      } else {
        setScanState('error');
        setModalError(err.message || 'Scan failed.');
        setError(err.message || 'Scan failed.');
      }
    }
  };

  const handleCancelScan = () => {
    abortRef.current?.abort();
  };

  const handleDownloadPdf = async () => {
    if (!result) return;
    setPdfLoading(true);
    setPdfError('');
    try {
      const res = await fetch('/api/scanner/report/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scan: result })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'PDF generation failed.');
      }
      const blob = await res.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `CyberShieldAI-Passive-Report-${result.hostname}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      setPdfError(err.message);
    } finally {
      setPdfLoading(false);
    }
  };

  const zapConfigured = Boolean(scannerStatus?.zap?.configured);
  const zapReachable = Boolean(scannerStatus?.zap?.reachable);
  const zapVersion = scannerStatus?.zap?.version;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
              <Globe className="w-7 h-7 text-cyan-400" />
              <span>{t.nav.websiteScanner}</span>
            </h1>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
              <Radio className="w-3 h-3 animate-pulse" />
              <span>{lang === 'ar' ? 'فحص سلبي مباشر (Passive Scan)' : 'PASSIVE SCAN (LIVE)'}</span>
            </span>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                zapConfigured && zapReachable
                  ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300'
                  : 'border-slate-300 dark:border-white/15 bg-slate-200/60 dark:bg-white/5 text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>
                {zapConfigured && zapReachable
                  ? lang === 'ar'
                    ? `OWASP ZAP v${zapVersion} (متصل وجاهز)`
                    : `OWASP ZAP v${zapVersion} (Ready)`
                  : zapConfigured
                  ? lang === 'ar'
                    ? 'OWASP ZAP: مهيأ (غير متصل حالياً)'
                    : 'OWASP ZAP: Configured (Unreachable)'
                  : lang === 'ar'
                  ? 'OWASP ZAP: غير مهيأ'
                  : 'OWASP ZAP: Not Configured'}
              </span>
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            {lang === 'ar'
              ? 'فحص سلبي مباشر وموثّق لجامعة المستقبل (https://uomus.edu.iq/) فقط — يعرض الأدلة الفعلية دون درجات عشوائية أو ثغرات مختلقة.'
              : 'Real-time authorized Passive Scan for https://uomus.edu.iq/ only — displaying verified evidence without arbitrary scores or fabricated findings.'}
          </p>
        </div>
      </div>

      {/* Target & Controls Form */}
      <form onSubmit={startScan} className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="rounded-xl border border-cyan-400/25 bg-cyan-500/5 px-4 py-3 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="font-semibold text-blue-600 dark:text-cyan-300">
              {lang === 'ar' ? 'نطاق التقييم المعتمد:' : 'Authorized Assessment Scope:'}
            </span>{' '}
            <span>
              {lang === 'ar'
                ? 'جامعة المستقبل، بابل، الحلة، العراق'
                : 'Al-Mustaqbal University, Babylon, Hilla, Iraq'}
            </span>
          </div>
          <a href={CONFIGURED_TARGET} target="_blank" rel="noreferrer" className="font-mono text-xs text-cyan-600 dark:text-cyan-300 underline" dir="ltr">
            {CONFIGURED_TARGET}
          </a>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={CONFIGURED_TARGET}
            className="flex-1 px-4 py-3 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/25 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
            dir="ltr"
          />
          <button
            type="submit"
            disabled={scanState === 'running'}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold text-sm shadow-glow-blue hover:brightness-110 disabled:opacity-60"
          >
            {scanState === 'running' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>{lang === 'ar' ? 'بدء الفحص (Start Scan)' : 'Start Scan'}</span>
          </button>
        </div>

        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-navy-900/50 cursor-pointer text-xs sm:text-sm">
          <input
            type="checkbox"
            checked={authorized}
            onChange={(e) => setAuthorized(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-cyan-500"
          />
          <span>
            {lang === 'ar'
              ? 'أؤكد أن الفحص مقتصر على الفحص السلبي الآمن للرابط https://uomus.edu.iq/ فقط (بدون زحف أو تخمين أو فحص نشط).'
              : 'I confirm running an authorized, passive-only baseline scan on https://uomus.edu.iq/ only (no crawling, fuzzing, brute force, or active exploitation).'}
          </span>
        </label>

        {/* Admin-Gated Advanced Scan Accordion */}
        <div className="rounded-xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
          <button
            type="button"
            onClick={() => setAdvOpen((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs sm:text-sm font-semibold bg-slate-100/70 dark:bg-white/[0.03] hover:bg-slate-200/50 dark:hover:bg-white/[0.06]"
          >
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
              <span>{lang === 'ar' ? 'خيارات الفحص المتقدم (مقفل افتراضياً)' : 'Advanced Scan Options (Admin-Gated)'}</span>
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-200 dark:bg-white/10">
              {advEnabled && adminUnlocked ? 'ADMIN UNLOCKED' : 'DISABLED'}
            </span>
          </button>

          {advOpen && (
            <div className="p-4 space-y-3 text-xs sm:text-sm border-t border-slate-200/80 dark:border-white/10">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'يبقى الفحص المتقدم معطلاً حتى يؤكد المسؤول المصرح له نطاق الاختبار المعتمد والطرق المسموح بها. لا يتم تفعيل OWASP ZAP إلا إذا كان مهيأً فعلياً على الخادم.'
                  : 'Advanced Scan remains disabled until an authorized administrator confirms the approved testing scope and permitted passive methods. OWASP ZAP only executes if configured on the backend.'}
              </p>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adminAuthorized}
                  onChange={(e) => setAdminAuthorized(e.target.checked)}
                  className="w-4 h-4 accent-cyan-500"
                />
                <span>{lang === 'ar' ? 'تأكيد صلاحية المسؤول المصرح له' : 'Authorized Administrator Confirmation'}</span>
              </label>

              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'النطاق المعتمد (يجب أن يطابق https://uomus.edu.iq/)' : 'Approved Testing Scope (must match https://uomus.edu.iq/)'}
                </label>
                <input
                  type="text"
                  value={approvedScope}
                  onChange={(e) => setApprovedScope(e.target.value)}
                  placeholder="https://uomus.edu.iq/"
                  className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 font-mono text-xs"
                  dir="ltr"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={zapPassiveMethod}
                  onChange={(e) => setZapPassiveMethod(e.target.checked)}
                  className="w-4 h-4 accent-cyan-500"
                />
                <span>
                  {lang === 'ar'
                    ? `استخدام تنبيهات OWASP ZAP السلبية فقط (${zapConfigured ? 'مهيأ' : 'غير مهيأ على الخادم'})`
                    : `Permitted Method: OWASP ZAP Passive Alerts Only (${zapConfigured ? 'Configured' : 'Not Configured on Server'})`}
                </span>
              </label>

              <label className="flex items-center gap-2.5 pt-1">
                <input
                  type="checkbox"
                  disabled={!adminUnlocked}
                  checked={advEnabled && adminUnlocked}
                  onChange={(e) => setAdvEnabled(e.target.checked)}
                  className="w-4 h-4 accent-cyan-500 disabled:opacity-40"
                />
                <span className={!adminUnlocked ? 'opacity-50' : 'font-semibold text-cyan-500'}>
                  {lang === 'ar' ? 'تفعيل الفحص المتقدم' : 'Enable Advanced Scan'}
                </span>
              </label>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-600 dark:text-rose-300 font-medium">
            {error}
          </div>
        )}
      </form>

      {/* Verified Scan Report View */}
      {result && (
        <div className="space-y-5">
          {/* Summary Banner + Download PDF Button */}
          <div className="hybrid-navy-surface rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-xs font-mono text-cyan-300">
                  {result.scanId} • {result.hostname}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-semibold">
                  {result.scanType}
                </span>
              </div>
              <h2 className="text-xl font-display font-bold text-white">
                {lang === 'ar'
                  ? 'التقرير الموثّق للفحص السلبي — جامعة المستقبل'
                  : 'Verified Passive Assessment Report — Al-Mustaqbal University'}
              </h2>
              <div className="text-xs text-slate-300 font-mono flex flex-wrap gap-3" dir="ltr">
                <span>HTTP {result.httpStatus}</span>
                <span>• {result.responseTimeMs}ms</span>
                <span>• IP: {result.resolvedIp}</span>
                <span>• Redirects: {result.redirects?.length || 0}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={pdfLoading}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs sm:text-sm font-semibold shadow-glow hover:brightness-110 disabled:opacity-60"
              >
                {pdfLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                <span>{lang === 'ar' ? 'تحميل تقرير PDF احترافي' : 'Download PDF Report'}</span>
              </button>
            </div>
          </div>

          {pdfError && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-500">
              {pdfError}
            </div>
          )}

          {/* Severity Classification Counts (No Arbitrary Score) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { key: 'critical', label: 'Critical', color: 'text-rose-500' },
              { key: 'high', label: 'High', color: 'text-orange-500' },
              { key: 'medium', label: 'Medium', color: 'text-amber-500' },
              { key: 'low', label: 'Low', color: 'text-sky-500' },
              { key: 'informational', label: 'Informational', color: 'text-cyan-400' },
              { key: 'passedControls', label: lang === 'ar' ? 'ضوابط متحققة' : 'Verified Pass', color: 'text-emerald-400' }
            ].map((box) => (
              <div key={box.key} className="glass-panel rounded-2xl p-4 text-center">
                <div className={`font-display text-2xl font-bold ${box.color}`}>
                  {result.summary?.[box.key] ?? 0}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">{box.label}</div>
              </div>
            ))}
          </div>

          {/* TLS & HTTP Response Metadata */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="glass-panel rounded-2xl p-5 space-y-2">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <Lock className="w-4 h-4 text-cyan-400" />
                <span>{lang === 'ar' ? 'معلومات شهادة HTTPS / TLS' : 'HTTPS / TLS Certificate Information'}</span>
              </h3>
              {result.tls?.available ? (
                <div className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300 font-mono" dir="ltr">
                  <div>Subject: {result.tls.subject}</div>
                  <div>Protocol: {result.tls.protocol}</div>
                  <div>Cipher: {result.tls.cipher}</div>
                  <div>Issuer: {result.tls.issuer}</div>
                  <div>Trusted Chain: {result.tls.trusted ? 'Yes' : `No (${result.tls.authorizationError || 'untrusted'})`}</div>
                  <div>Valid From: {result.tls.validFrom}</div>
                  <div>Valid To: {result.tls.validTo} ({result.tls.daysRemaining ?? '?'} days remaining)</div>
                </div>
              ) : (
                <div className="text-xs text-slate-500">{result.tls?.error || 'TLS info unavailable'}</div>
              )}
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-2">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-500 dark:text-cyan-400" />
                <span>{lang === 'ar' ? 'بيانات استجابة HTTP الأساسية' : 'Basic HTTP Response Metadata'}</span>
              </h3>
              <div className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300 font-mono" dir="ltr">
                <div>Target URL: {result.finalUrl}</div>
                <div>HTTP Status: {result.httpStatus}</div>
                <div>Content-Type: {result.contentType}</div>
                <div>Response Time: {result.responseTimeMs} ms</div>
                <div>Resolved IP: {result.resolvedIp}</div>
                <div>OWASP ZAP: {result.zap?.executed ? 'Executed' : 'Not Used'}</div>
              </div>
            </div>
          </div>

          {/* Section A: Confirmed Findings */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-amber-400" />
              <span>
                {lang === 'ar'
                  ? `النتائج المؤكدة (${result.findings?.length || 0})`
                  : `Confirmed Findings (${result.findings?.length || 0})`}
              </span>
            </h3>

            {(result.findings || []).map((f) => (
              <div key={f.id} className="glass-panel rounded-2xl p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {f.severity === 'Critical' || f.severity === 'High' ? (
                      <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                    )}
                    <h4 className="font-semibold text-sm sm:text-base">{f.title[lang]}</h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold uppercase ${SEVERITY_BADGE[f.severity] || ''}`}>
                      {f.severity}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-white/10 text-[11px] font-mono">
                      {f.confidence}
                    </span>
                  </div>
                </div>

                <div className="text-xs font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                  Affected URL: {f.affectedUrl}
                </div>

                <div className="rounded-xl bg-slate-100 dark:bg-navy-900/85 px-3.5 py-2 text-xs font-mono text-slate-700 dark:text-cyan-200 break-all" dir="ltr">
                  Evidence: {f.evidence}
                </div>

                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  <strong className="text-blue-600 dark:text-cyan-300">{lang === 'ar' ? 'المعالجة الموصى بها: ' : 'Remediation: '}</strong>
                  {f.remediation[lang]}
                </p>
              </div>
            ))}
          </div>

          {/* Section B: Informational Observations & Verified Controls */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold flex items-center gap-2">
              <Info className="w-5 h-5 text-cyan-400" />
              <span>
                {lang === 'ar'
                  ? 'الملاحظات المعلوماتية والضوابط المتحققة'
                  : 'Informational Observations & Verified Controls'}
              </span>
            </h3>

            <div className="grid md:grid-cols-2 gap-3">
              {[...(result.passedControls || []), ...(result.observations || [])].map((obs) => (
                <div key={obs.id} className="glass-panel rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {obs.kind === 'passed' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <Info className="w-4 h-4 text-cyan-400 shrink-0" />
                      )}
                      <span className="font-semibold text-xs sm:text-sm">{obs.title[lang]}</span>
                    </div>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-500">
                      {obs.kind === 'passed' ? 'Verified Pass' : 'Informational'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-100 dark:bg-navy-900/80 px-3 py-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300 break-all" dir="ltr">
                    {obs.evidence}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ZAP Status & Assessment Limitations */}
          <div className="glass-panel rounded-2xl p-5 space-y-3 text-xs sm:text-sm">
            <div className="font-display font-bold">
              {lang === 'ar' ? 'حدود التقييم وحالة OWASP ZAP' : 'Assessment Limitations & OWASP ZAP Status'}
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              {result.zap?.message?.[lang] ||
                (result.zap?.executed
                  ? lang === 'ar'
                    ? `تم تنفيذ الفحص السلبي عبر OWASP ZAP (${result.zap.alertCount ?? 0} تنبيه).`
                    : `OWASP ZAP passive inspection executed (${result.zap.alertCount ?? 0} alerts returned).`
                  : '')}
            </p>
            {result.zap?.executed && Array.isArray(result.zap.alerts) && result.zap.alerts.length > 0 && (
              <div className="space-y-2 pt-1">
                {result.zap.alerts.map((al, idx) => (
                  <div key={idx} className="rounded-xl border border-cyan-400/20 bg-slate-100/70 dark:bg-navy-900/60 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span>{al.name}</span>
                      <span className="uppercase text-amber-500 font-mono">{al.risk}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-cyan-300/80" dir="ltr">{al.url}</div>
                  </div>
                ))}
              </div>
            )}
            <ul className="list-disc ps-5 text-xs text-slate-500 dark:text-slate-400 space-y-1">
              {(result.limitations || []).map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Session Passive Scan History */}
      {history.length > 0 && (
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h3 className="font-display font-bold text-base flex items-center gap-2">
            <History className="w-4 h-4 text-cyan-400" />
            <span>{lang === 'ar' ? 'سجل الفحص السلبي للجلسة' : 'Session Passive Scan History'}</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/10">
                  <th className="py-2 text-start font-medium">ID</th>
                  <th className="py-2 text-start font-medium">Type</th>
                  <th className="py-2 text-start font-medium">Target</th>
                  <th className="py-2 text-start font-medium">HTTP</th>
                  <th className="py-2 text-start font-medium">Findings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                {history.map((item) => (
                  <tr key={item.scanId}>
                    <td className="py-2.5 font-mono text-xs">{item.scanId}</td>
                    <td className="py-2.5 text-xs text-emerald-500 font-semibold">{item.scanType}</td>
                    <td className="py-2.5 font-mono text-xs text-cyan-600 dark:text-cyan-300" dir="ltr">{item.target}</td>
                    <td className="py-2.5 font-mono text-xs">{item.httpStatus} ({item.responseTimeMs}ms)</td>
                    <td className="py-2.5 text-xs font-mono">
                      C:{item.summary?.critical ?? 0} H:{item.summary?.high ?? 0} M:{item.summary?.medium ?? 0} L:{item.summary?.low ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Real-Time Animated Scan Progress Modal */}
      <ScanProgressModal
        open={modalOpen}
        lang={lang}
        targetUrl={url}
        stages={stageStates}
        percent={percent}
        elapsedMs={elapsedMs}
        currentOperation={currentOp}
        status={scanState}
        errorMessage={modalError}
        onCancel={handleCancelScan}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}

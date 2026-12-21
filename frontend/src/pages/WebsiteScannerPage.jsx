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
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  FileJson
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet } from '../utils/api';
import { ScanProgressModal } from '../components/ScanProgressModal';
import { downloadJsonReport } from '../utils/downloadReport';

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

  // Clean Progressive Disclosure States
  const [activeReportTab, setActiveReportTab] = useState('findings'); // 'findings' | 'controls' | 'tls' | 'zap'
  const [severityFilter, setSeverityFilter] = useState('all');
  const [showHistory, setShowHistory] = useState(false);

  // Scan Progress Window State
  const [modalOpen, setModalOpen] = useState(false);
  const [scanState, setScanState] = useState('idle');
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
            setActiveReportTab('findings');
            setSeverityFilter('all');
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

  const filteredFindings = (result?.findings || []).filter((f) =>
    severityFilter === 'all' ? true : f.severity === severityFilter
  );
  const observationsAndControls = [...(result?.passedControls || []), ...(result?.observations || [])];

  return (
    <div className="space-y-5">
      {/* Compact Executive Header + Scan Console Card */}
      <form
        onSubmit={startScan}
        className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/85 dark:bg-gradient-to-b dark:from-[#070B1E]/95 dark:to-[#050816]/98 backdrop-blur-2xl shadow-xl overflow-hidden"
      >
        {/* Header Bar */}
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-cyan-400/15 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
                <Globe className="w-6 h-6 text-cyan-400" />
                <span>{t.nav.websiteScanner}</span>
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>{lang === 'ar' ? 'فحص سلبي مباشر' : 'PASSIVE LIVE'}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  zapConfigured && zapReachable
                    ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300'
                    : 'border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                }`}
              >
                {zapConfigured && zapReachable
                  ? `OWASP ZAP v${zapVersion}`
                  : lang === 'ar'
                    ? 'OWASP ZAP: اختياري'
                    : 'OWASP ZAP: Optional'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {lang === 'ar'
                ? 'تقييم سلبي آمن وموثّق لجامعة المستقبل (https://uomus.edu.iq/) — يعرض الأدلة الفعلية مع تقرير PDF رسمي.'
                : 'Authorized Passive Scan for Al-Mustaqbal University (https://uomus.edu.iq/) with real evidence & PDF reporting.'}
            </p>
          </div>

          <a
            href={CONFIGURED_TARGET}
            target="_blank"
            rel="noreferrer"
            className="self-start lg:self-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-xs font-mono text-cyan-600 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors"
            dir="ltr"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{CONFIGURED_TARGET}</span>
          </a>
        </div>

        {/* Clean Target Input + Authorization */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={CONFIGURED_TARGET}
              className="flex-1 px-4 py-3 rounded-xl bg-slate-100 dark:bg-navy-900/90 border border-slate-200 dark:border-cyan-400/25 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
              dir="ltr"
            />
            <button
              type="submit"
              disabled={scanState === 'running'}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold text-sm shadow-glow-blue hover:brightness-110 disabled:opacity-60 transition-all"
            >
              {scanState === 'running' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>{lang === 'ar' ? 'بدء الفحص السلبي' : 'Start Passive Scan'}</span>
            </button>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <label className="flex items-start gap-2.5 cursor-pointer text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={authorized}
                onChange={(e) => setAuthorized(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-cyan-500 shrink-0"
              />
              <span>
                {lang === 'ar'
                  ? 'أؤكد التفويض للفحص السلبي الآمن للرابط https://uomus.edu.iq/ فقط (بدون زحف أو فحص نشط).'
                  : 'I confirm authorized, passive-only inspection of https://uomus.edu.iq/ only (no crawling or active testing).'}
              </span>
            </label>

            <button
              type="button"
              onClick={() => setAdvOpen((v) => !v)}
              className="self-start md:self-auto shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/15 bg-slate-100/70 dark:bg-white/[0.04] hover:border-cyan-400/45 transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
              <span>{lang === 'ar' ? 'خيارات متقدمة (ZAP)' : 'Advanced (ZAP)'}</span>
              {advOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Admin-Gated Advanced Scan Panel (Hidden by Default) */}
          {advOpen && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">{lang === 'ar' ? 'تأكيد المسؤول لتفعيل الفحص المتقدم' : 'Administrator Scope Gate'}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200 dark:bg-white/10">
                  {advEnabled && adminUnlocked ? 'ADMIN UNLOCKED' : 'LOCKED'}
                </span>
              </div>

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
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 font-mono text-xs"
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

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-600 dark:text-rose-300 font-medium">
              {error}
            </div>
          )}
        </div>
      </form>

      {/* ORGANIZED TABBED REPORT CONSOLE (Replaces 7 Stacked Wall-of-Boxes Sections!) */}
      {result && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/85 dark:bg-[#070B1E]/95 backdrop-blur-2xl shadow-2xl overflow-hidden">
          {/* Executive Summary Banner + PDF/JSON Export */}
          <div className="p-5 sm:p-6 bg-gradient-to-r from-[#040B1E] via-[#071535] to-[#0B1130] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-cyan-400/20">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono text-cyan-300">
                  {result.scanId} • {result.hostname}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                  {result.scanType}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-display font-bold">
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

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={pdfLoading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold shadow-glow hover:brightness-110 disabled:opacity-60"
              >
                {pdfLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                <span>{lang === 'ar' ? 'تحميل تقرير PDF' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadJsonReport(`passive-scan-${result.hostname}`, result)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-white text-xs font-semibold"
              >
                <FileJson className="w-4 h-4 text-cyan-300" />
                <span>JSON</span>
              </button>
            </div>
          </div>

          {pdfError && (
            <div className="mx-5 mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-500">
              {pdfError}
            </div>
          )}

          {/* Unified Single 6-Cell Severity Strip (Replaces 6 Heavy Boxes) */}
          <div className="grid grid-cols-3 lg:grid-cols-6 divide-y lg:divide-y-0 divide-x rtl:divide-x-reverse divide-slate-200/70 dark:divide-white/10 border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-[#050817]/90">
            {[
              { key: 'critical', sev: 'Critical', label: 'Critical', color: 'text-rose-500' },
              { key: 'high', sev: 'High', label: 'High', color: 'text-orange-500' },
              { key: 'medium', sev: 'Medium', label: 'Medium', color: 'text-amber-500' },
              { key: 'low', sev: 'Low', label: 'Low', color: 'text-sky-500' },
              { key: 'informational', sev: 'Informational', label: 'Info', color: 'text-cyan-400' },
              { key: 'passedControls', sev: null, label: lang === 'ar' ? 'ضوابط متحققة' : 'Verified Pass', color: 'text-emerald-400' }
            ].map((box) => (
              <button
                key={box.key}
                type="button"
                onClick={() => {
                  if (box.sev) {
                    setActiveReportTab('findings');
                    setSeverityFilter((prev) => (prev === box.sev ? 'all' : box.sev));
                  } else {
                    setActiveReportTab('controls');
                  }
                }}
                className="py-3 px-2 text-center hover:bg-cyan-500/10 transition-colors"
              >
                <div className={`font-display text-xl sm:text-2xl font-extrabold ${box.color}`}>
                  {result.summary?.[box.key] ?? 0}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{box.label}</div>
              </button>
            ))}
          </div>

          {/* Segmented 4-Tab Report Navigation */}
          <div className="p-2 bg-slate-100/80 dark:bg-[#040714] border-b border-slate-200/70 dark:border-white/10 flex flex-wrap gap-1.5">
            {[
              { id: 'findings', icon: ShieldAlert, label: lang === 'ar' ? `النتائج المؤكدة (${result.findings?.length || 0})` : `Findings (${result.findings?.length || 0})` },
              { id: 'controls', icon: CheckCircle2, label: lang === 'ar' ? `الضوابط والملاحظات (${observationsAndControls.length})` : `Controls & Info (${observationsAndControls.length})` },
              { id: 'tls', icon: Lock, label: lang === 'ar' ? 'شهادة TLS وHTTP' : 'TLS & HTTP' },
              { id: 'zap', icon: Info, label: lang === 'ar' ? 'ZAP وحدود الفحص' : 'ZAP & Scope' }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeReportTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveReportTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Clean Active Tab Body */}
          <div className="p-5 sm:p-6">
            {/* TAB 1: Confirmed Findings */}
            {activeReportTab === 'findings' && (
              <div className="space-y-3">
                {severityFilter !== 'all' && (
                  <div className="flex items-center justify-between text-xs bg-cyan-500/10 border border-cyan-400/30 rounded-xl px-3.5 py-2">
                    <span>
                      {lang === 'ar' ? `التصفية المفعّلة: ${severityFilter}` : `Filtered by: ${severityFilter}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSeverityFilter('all')}
                      className="font-bold text-cyan-500 underline"
                    >
                      {lang === 'ar' ? 'عرض الكل' : 'Show All'}
                    </button>
                  </div>
                )}

                {filteredFindings.length === 0 ? (
                  <div className="py-8 text-center text-sm text-emerald-500 flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>
                      {lang === 'ar'
                        ? 'لا توجد نتائج ضمن هذا المستوى.'
                        : 'No confirmed findings under this severity filter.'}
                    </span>
                  </div>
                ) : (
                  filteredFindings.map((f) => (
                    <div key={f.id} className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {f.severity === 'Critical' || f.severity === 'High' ? (
                            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                          )}
                          <h4 className="font-semibold text-sm">{f.title[lang]}</h4>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${SEVERITY_BADGE[f.severity] || ''}`}>
                            {f.severity}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-white/10 text-[10px] font-mono">
                            {f.confidence}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-100 dark:bg-navy-900/85 px-3 py-2 text-[11px] font-mono text-slate-700 dark:text-cyan-200 break-all" dir="ltr">
                        {f.evidence}
                      </div>

                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        <strong className="text-blue-600 dark:text-cyan-300">{lang === 'ar' ? 'المعالجة الموصى بها: ' : 'Remediation: '}</strong>
                        {f.remediation[lang]}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 2: Verified Controls & Observations */}
            {activeReportTab === 'controls' && (
              <div className="grid md:grid-cols-2 gap-3">
                {observationsAndControls.map((obs) => (
                  <div key={obs.id} className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {obs.kind === 'passed' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Info className="w-4 h-4 text-cyan-400 shrink-0" />
                        )}
                        <span className="font-semibold text-xs sm:text-sm">{obs.title[lang]}</span>
                      </div>
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-500 shrink-0">
                        {obs.kind === 'passed' ? 'Verified Pass' : 'Info'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-100 dark:bg-navy-900/80 px-3 py-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300 break-all" dir="ltr">
                      {obs.evidence}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 3: TLS Certificate & HTTP Metadata */}
            {activeReportTab === 'tls' && (
              <div className="grid md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-5 space-y-2.5">
                  <h3 className="font-display font-bold text-sm sm:text-base flex items-center gap-2">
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

                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-5 space-y-2.5">
                  <h3 className="font-display font-bold text-sm sm:text-base flex items-center gap-2">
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
            )}

            {/* TAB 4: OWASP ZAP Status & Limitations */}
            {activeReportTab === 'zap' && (
              <div className="space-y-3 text-xs sm:text-sm">
                <p className="text-slate-600 dark:text-slate-300">
                  {result.zap?.message?.[lang] ||
                    (result.zap?.executed
                      ? lang === 'ar'
                        ? `تم تنفيذ الفحص السلبي عبر OWASP ZAP (${result.zap.alertCount ?? 0} تنبيه).`
                        : `OWASP ZAP passive inspection executed (${result.zap.alertCount ?? 0} alerts returned).`
                      : '')}
                </p>
                {result.zap?.executed && Array.isArray(result.zap.alerts) && result.zap.alerts.length > 0 && (
                  <div className="space-y-2">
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
                <ul className="list-disc ps-5 text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
                  {(result.limitations || []).map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Collapsible Session Passive Scan History (Zero Clutter by Default) */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-[#080C20]/85 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-xs sm:text-sm font-bold hover:bg-slate-100/60 dark:hover:bg-white/[0.03] transition-colors"
          >
            <span className="flex items-center gap-2">
              <History className="w-4 h-4 text-cyan-400" />
              <span>{lang === 'ar' ? `سجل الفحوصات السابقة في الجلسة (${history.length})` : `Session Passive Scan History (${history.length})`}</span>
            </span>
            {showHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showHistory && (
            <div className="px-5 pb-4 overflow-x-auto border-t border-slate-200/70 dark:border-white/10">
              <table className="w-full text-xs sm:text-sm mt-2">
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
          )}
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

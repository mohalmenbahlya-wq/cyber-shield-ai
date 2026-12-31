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
  ChevronDown,
  ChevronUp,
  FileJson,
  Zap,
  Layers,
  MailCheck,
  Radar,
  Code2,
  Award
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet } from '../utils/api';
import { ScanProgressModal } from '../components/ScanProgressModal';
import { EnterpriseAuditSuite } from '../components/EnterpriseAuditSuite';
import { downloadJsonReport } from '../utils/downloadReport';

const DEFAULT_SIMPLE_STAGES = [
  { id: 'scope-dns', label: { en: 'SSRF Validation & DNS Resolution', ar: 'التحقق الأمني (SSRF) وحل DNS' } },
  { id: 'https-verify', label: { en: 'HTTPS Enforcement & Redirect Analysis', ar: 'فحص HTTPS وتحويل HTTP وإعادة التوجيه' } },
  { id: 'tls-analysis', label: { en: 'TLS/SSL Certificate & Cipher Analysis', ar: 'تحليل شهادة TLS ومستوى التشفير' } },
  { id: 'headers-cookies', label: { en: 'OWASP Security Headers & Cookies', ar: 'تحليل ترويسات الأمان والكوكيز' } },
  { id: 'http-config', label: { en: 'Defensive Posture Compilation', ar: 'تصنيف النتائج وحساب تقييم الأمان' } },
  { id: 'report-prep', label: { en: 'Report & PDF Preparation', ar: 'تجهيز التقرير الموثق' } }
];

const DEFAULT_DEEP_STAGES = [
  ...DEFAULT_SIMPLE_STAGES.slice(0, 4),
  { id: 'dns-email', label: { en: 'DNS & Email Anti-Spoofing (SPF/DMARC/CAA)', ar: 'تدقيق DNS ومكافحة انتحال البريد (SPF/DMARC/CAA)' } },
  { id: 'html-standards', label: { en: 'Passive HTML Hygiene & RFC 9116 Disclosure', ar: 'فحص نظافة HTML السلبية وملف security.txt' } },
  { id: 'threat-intel', label: { en: 'Live Threat Intelligence Cross-Check', ar: 'فحص سمعة الخادم عبر مصادر التهديدات الحية' } },
  { id: 'http-config', label: { en: 'Defensive Posture Grade & Compilation', ar: 'حساب التقييم الدفاعي وتجميع الأدلة' } },
  { id: 'report-prep', label: { en: 'Executive Report & PDF Preparation', ar: 'تجهيز التقرير التنفيذي وPDF' } }
];

const SEVERITY_BADGE = {
  Critical: 'bg-rose-500/15 text-rose-500 border-rose-500/35',
  High: 'bg-orange-500/15 text-orange-500 border-orange-500/35',
  Medium: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
  Low: 'bg-sky-500/15 text-sky-500 border-sky-500/35',
  Informational: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/35'
};

const GRADE_STYLE = {
  'A+': 'from-emerald-400 to-cyan-400 border-emerald-400/50 text-emerald-300',
  A: 'from-emerald-400 to-teal-400 border-emerald-400/50 text-emerald-300',
  B: 'from-sky-400 to-cyan-400 border-sky-400/50 text-sky-300',
  C: 'from-amber-400 to-yellow-300 border-amber-400/50 text-amber-300',
  D: 'from-orange-500 to-amber-400 border-orange-400/50 text-orange-300',
  F: 'from-rose-500 to-red-400 border-rose-400/50 text-rose-300'
};

export function WebsiteScannerPage() {
  const { lang, t } = useApp();
  const [suiteTab, setSuiteTab] = useState('classic'); // 'classic' | 'pro-audit'
  const [url, setUrl] = useState('https://uomus.edu.iq/');
  const [scanMode, setScanMode] = useState('deep'); // 'simple' | 'deep'
  const [authorized, setAuthorized] = useState(false);
  const [scannerStatus, setScannerStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  // Clean Progressive Disclosure States
  const [activeReportTab, setActiveReportTab] = useState('findings'); // 'findings' | 'deep-audit' | 'controls' | 'tls' | 'zap'
  const [severityFilter, setSeverityFilter] = useState('all');
  const [showHistory, setShowHistory] = useState(false);

  // Scan Progress Window State
  const [modalOpen, setModalOpen] = useState(false);
  const [scanState, setScanState] = useState('idle');
  const [stageStates, setStageStates] = useState(() => DEFAULT_DEEP_STAGES.map((s) => ({ ...s, state: 'pending' })));
  const [percent, setPercent] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [currentOp, setCurrentOp] = useState('');
  const [modalError, setModalError] = useState('');
  const abortRef = useRef(null);
  const timerRef = useRef(null);

  // PDF Export State
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');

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

  const validatePublicUrlClient = (raw) => {
    let trimmed = raw.trim();
    if (!trimmed) {
      return lang === 'ar' ? 'يرجى إدخال رابط الموقع المراد فحصه.' : 'Please enter a website URL to inspect.';
    }
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
      trimmed = `https://${trimmed}`;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        return lang === 'ar'
          ? 'يُسمح فقط بروابط HTTPS العامة (مثال: https://example.com/).'
          : 'Only public HTTPS websites are allowed (e.g., https://example.com/).';
      }
      const h = parsed.hostname.toLowerCase();
      if (!h.includes('.') || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) {
        return lang === 'ar'
          ? 'العناوين الداخلية أو المحلية محظورة لحماية الخادم (SSRF Protection).'
          : 'Local or internal hostnames are blocked by SSRF protection.';
      }
      return '';
    } catch {
      return lang === 'ar' ? 'صيغة الرابط غير صالحة.' : 'Invalid URL format.';
    }
  };

  const startScan = async (e) => {
    e?.preventDefault();
    setError('');
    setPdfError('');

    const urlErr = validatePublicUrlClient(url);
    if (urlErr) {
      setError(urlErr);
      return;
    }

    if (!authorized) {
      setError(
        lang === 'ar'
          ? 'يرجى تفعيل خانة تأكيد التفويض قبل بدء الفحص السلبي.'
          : 'Please confirm authorization before starting the passive security audit.'
      );
      return;
    }

    const activeStagesTemplate =
      scanMode === 'deep'
        ? scannerStatus?.deepStages || DEFAULT_DEEP_STAGES
        : scannerStatus?.simpleStages || DEFAULT_SIMPLE_STAGES;

    setStageStates(activeStagesTemplate.map((s) => ({ ...s, state: 'pending' })));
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
          scanMode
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
            setCurrentOp(lang === 'ar' ? 'اكتمل التدقيق الأمني الدفاعي بنجاح' : 'Defensive audit completed');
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
      a.download = `CyberShieldAI-Security-Audit-${result.hostname}.pdf`;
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

  const filteredFindings = (result?.findings || []).filter((f) =>
    severityFilter === 'all' ? true : f.severity === severityFilter
  );
  const observationsAndControls = [...(result?.passedControls || []), ...(result?.observations || [])];
  const grade = result?.postureGrade?.grade || 'B';
  const gradeStyle = GRADE_STYLE[grade] || GRADE_STYLE.B;

  return (
    <div className="space-y-5">
      {/* Dual-Module Top Switcher inside Website Security Scanner */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl border border-slate-200/80 dark:border-cyan-400/20 bg-white/90 dark:bg-[#070d1e]/95 w-fit">
        <button
          type="button"
          onClick={() => setSuiteTab('classic')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            suiteTab === 'classic'
              ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-300 hover:text-cyan-400'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>{lang === 'ar' ? 'فاحص أمان المواقع' : 'Website Security Scanner'}</span>
        </button>

        <button
          type="button"
          onClick={() => setSuiteTab('pro-audit')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            suiteTab === 'pro-audit'
              ? 'bg-gradient-to-r from-[#00d2ff] to-indigo-500 text-slate-950 shadow-[0_0_20px_rgba(0,210,255,0.3)]'
              : 'text-slate-600 dark:text-slate-300 hover:text-cyan-400'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>{lang === 'ar' ? 'منظومة التدقيق الاحترافي (OWASP / SAST)' : 'Enterprise Audit Suite (OWASP / SAST)'}</span>
        </button>
      </div>

      {suiteTab === 'pro-audit' ? (
        <EnterpriseAuditSuite />
      ) : (
        <>
      {/* Unified Executive Header + Dual-Mode Defensive Scanner Shell */}
      <form
        onSubmit={startScan}
        className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/95 dark:bg-[#070B1E] dark:bg-gradient-to-b dark:from-[#0A1128] dark:to-[#050816] backdrop-blur-2xl shadow-xl overflow-hidden"
      >
        {/* Top Bar + Clean 2-Mode Switcher */}
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-cyan-400/15 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
                <Globe className="w-6 h-6 text-cyan-400" />
                <span>{t.nav.websiteScanner}</span>
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>{lang === 'ar' ? 'يدعم أي موقع HTTPS عام' : 'ANY PUBLIC HTTPS SITE'}</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {scanMode === 'deep'
                ? lang === 'ar'
                  ? 'الوضع المتقدم (دفاعي شامل): TLS + ترويسات OWASP + تدقيق DNS (SPF/DMARC/CAA) + نظافة HTML (SRI) + security.txt + فحص سمعة الخادم المباشر.'
                  : 'Deep Defensive Mode: TLS + OWASP Headers + DNS (SPF/DMARC/CAA) + Passive HTML SRI + RFC 9116 security.txt + Live CTI Reputation.'
                : lang === 'ar'
                  ? 'الوضع البسيط (فحص سريع): فحص شهادة SSL/TLS والتحويل لـ HTTPS وترويسات الأمان الأساسية والكوكيز في ثوانٍ.'
                  : 'Simple Mode: Fast passive baseline for HTTPS enforcement, TLS certificate, core OWASP security headers & cookies.'}
            </p>
          </div>

          {/* 2-Mode Segmented Switcher */}
          <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-[#040715] border border-slate-200 dark:border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setScanMode('simple')}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                scanMode === 'simple'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-cyan-400'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'الوضع البسيط' : 'Simple Mode'}</span>
            </button>
            <button
              type="button"
              onClick={() => setScanMode('deep')}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                scanMode === 'deep'
                  ? 'bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-purple-400'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'الوضع المتقدم الشامل' : 'Deep Audit Mode'}</span>
            </button>
          </div>
        </div>

        {/* Clean Input + Quick Targets + Authorization */}
        <div className="p-5 sm:p-6 space-y-3.5">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://uomus.edu.iq/"
              className="flex-1 px-4 py-3 rounded-xl bg-slate-100 dark:bg-navy-900/90 border border-slate-200 dark:border-cyan-400/25 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
              dir="ltr"
            />
            <button
              type="submit"
              disabled={scanState === 'running'}
              className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-white font-bold text-sm shadow-glow-blue hover:brightness-110 disabled:opacity-60 transition-all ${
                scanMode === 'deep'
                  ? 'bg-gradient-to-r from-purple-600 via-blue-600 to-cyan-500'
                  : 'bg-gradient-to-r from-blue-600 to-cyan-500'
              }`}
            >
              {scanState === 'running' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>
                {scanMode === 'deep'
                  ? lang === 'ar'
                    ? 'بدء التدقيق المتقدم الشامل'
                    : 'Start Deep Defensive Audit'
                  : lang === 'ar'
                    ? 'بدء الفحص السريع'
                    : 'Start Quick Scan'}
              </span>
            </button>
          </div>

          {/* Quick Demo Target Pills */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'مواقع جاهزة للتجربة:' : 'Quick test targets:'}
            </span>
            {[
              { url: 'https://uomus.edu.iq/', label: 'uomus.edu.iq' },
              { url: 'https://cyber-shield-ai-hdd0.onrender.com/', label: 'cyber-shield-ai (موقعك)' },
              { url: 'https://example.com/', label: 'example.com' }
            ].map((item) => (
              <button
                key={item.url}
                type="button"
                onClick={() => setUrl(item.url)}
                className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/5 hover:border-cyan-400/45 border border-transparent font-mono text-[11px] transition-colors"
                dir="ltr"
              >
                {item.label}
              </button>
            ))}
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer text-xs sm:text-sm text-slate-700 dark:text-slate-200 pt-0.5">
            <input
              type="checkbox"
              checked={authorized}
              onChange={(e) => setAuthorized(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-cyan-500 shrink-0"
            />
            <span>
              {lang === 'ar'
                ? 'أؤكد أنني مخوّل بفحص هذا الموقع العام فحصاً دفاعياً سلمياً وغير تطفلي (قراءة شهادات TLS وترويسات الأمان وDNS العام وسمعة التهديدات فقط بدون أي هجوم).'
                : 'I confirm authorization for a strictly passive, non-intrusive defensive posture audit (read-only HTTPS, TLS, public DNS & CTI checks only).'}
            </span>
          </label>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-600 dark:text-rose-300 font-medium">
              {error}
            </div>
          )}
        </div>
      </form>

      {/* ORGANIZED EXECUTIVE TABBED REPORT CONSOLE */}
      {result && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/85 dark:bg-[#070B1E]/95 backdrop-blur-2xl shadow-2xl overflow-hidden">
          {/* Executive Summary Banner + Transparent Grade Shield + PDF/JSON */}
          <div className="p-5 sm:p-6 bg-gradient-to-r from-[#040B1E] via-[#091233] to-[#120A2B] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-cyan-400/20">
            <div className="flex items-center gap-4 min-w-0">
              {/* Transparent Defensive Posture Grade Badge */}
              {result.postureGrade && (
                <div
                  className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl border-2 bg-white/5 flex flex-col items-center justify-center shrink-0 ${gradeStyle}`}
                  title={result.postureGrade.basis?.[lang]}
                >
                  <span className={`font-display text-2xl sm:text-3xl font-black bg-gradient-to-r bg-clip-text text-transparent ${gradeStyle}`}>
                    {result.postureGrade.grade}
                  </span>
                  <span className="font-mono text-[10px] text-slate-300">{result.postureGrade.score}/100</span>
                </div>
              )}

              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-mono text-cyan-300 truncate">{result.hostname}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                    {result.scanType}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">{result.scanId}</span>
                </div>
                <h2 className="text-base sm:text-lg font-display font-bold leading-snug">
                  {result.postureGrade?.label?.[lang] ||
                    (lang === 'ar' ? 'تقرير التدقيق الأمني الدفاعي الموثّق' : 'Verified Defensive Security Audit Report')}
                </h2>
                <div className="text-[11px] text-slate-300 font-mono flex flex-wrap gap-3" dir="ltr">
                  <span>HTTP {result.httpStatus}</span>
                  <span>• {result.responseTimeMs}ms</span>
                  <span>• IP: {result.resolvedIp}</span>
                  {result.tls?.protocol && <span>• {result.tls.protocol}</span>}
                </div>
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
                onClick={() => downloadJsonReport(`security-audit-${result.hostname}`, result)}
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

          {/* Unified Single 6-Cell Clickable Severity Bar */}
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

          {/* Segmented Report Tabs */}
          <div className="p-2 bg-slate-100/80 dark:bg-[#040714] border-b border-slate-200/70 dark:border-white/10 flex flex-wrap gap-1.5">
            {[
              { id: 'findings', icon: ShieldAlert, label: lang === 'ar' ? `النتائج المؤكدة (${result.findings?.length || 0})` : `Findings (${result.findings?.length || 0})` },
              ...(result.scanMode === 'deep'
                ? [{ id: 'deep-audit', icon: MailCheck, label: lang === 'ar' ? 'DNS والبريد والسمعة وHTML' : 'DNS, Email, TI & HTML' }]
                : []),
              { id: 'controls', icon: CheckCircle2, label: lang === 'ar' ? `الضوابط والملاحظات (${observationsAndControls.length})` : `Controls (${observationsAndControls.length})` },
              { id: 'tls', icon: Lock, label: lang === 'ar' ? 'شهادة TLS وHTTP' : 'TLS & HTTP' },
              { id: 'zap', icon: Award, label: lang === 'ar' ? 'معادلة التقييم والنطاق' : 'Scoring & Scope' }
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

          {/* Tab Panels */}
          <div className="p-5 sm:p-6">
            {/* TAB 1: Confirmed Findings */}
            {activeReportTab === 'findings' && (
              <div className="space-y-3">
                {severityFilter !== 'all' && (
                  <div className="flex items-center justify-between text-xs bg-cyan-500/10 border border-cyan-400/30 rounded-xl px-3.5 py-2">
                    <span>
                      {lang === 'ar' ? `التصفية المفعّلة: ${severityFilter}` : `Filtered by: ${severityFilter}`}
                    </span>
                    <button type="button" onClick={() => setSeverityFilter('all')} className="font-bold text-cyan-500 underline">
                      {lang === 'ar' ? 'عرض الكل' : 'Show All'}
                    </button>
                  </div>
                )}

                {filteredFindings.length === 0 ? (
                  <div className="py-8 text-center text-sm text-emerald-500 flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>
                      {lang === 'ar' ? 'ممتاز — لا توجد ثغرات إعدادات مؤكدة ضمن هذا التصنيف.' : 'Great — no confirmed configuration gaps under this filter.'}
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

            {/* TAB 2 (DEEP MODE): DNS/Email Anti-Spoofing + HTML Hygiene + RFC 9116 + Live Threat Intel */}
            {activeReportTab === 'deep-audit' && result.scanMode === 'deep' && (
              <div className="grid md:grid-cols-2 gap-4">
                {/* DNS & Email Auth Card */}
                {result.dnsEmailAudit && (
                  <div className="rounded-2xl border border-slate-200/80 dark:border-purple-400/25 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3">
                    <h3 className="font-display font-bold text-sm flex items-center gap-2">
                      <MailCheck className="w-4 h-4 text-purple-400" />
                      <span>{lang === 'ar' ? `تدقيق DNS ومكافحة انتحال البريد (${result.dnsEmailAudit.rootDomain})` : `DNS & Email Auth (${result.dnsEmailAudit.rootDomain})`}</span>
                    </h3>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/70 dark:bg-navy-900/70">
                        <span className="font-semibold">SPF</span>
                        <span className={`font-mono font-bold ${result.dnsEmailAudit.spf.present ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {result.dnsEmailAudit.spf.present ? result.dnsEmailAudit.spf.strength : 'Missing'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/70 dark:bg-navy-900/70">
                        <span className="font-semibold">DMARC</span>
                        <span className={`font-mono font-bold ${result.dnsEmailAudit.dmarc.present ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {result.dnsEmailAudit.dmarc.present ? `p=${result.dnsEmailAudit.dmarc.policy}` : 'Missing'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/70 dark:bg-navy-900/70">
                        <span className="font-semibold">CAA (SSL Issuers)</span>
                        <span className={`font-mono font-bold ${result.dnsEmailAudit.caa.present ? 'text-emerald-400' : 'text-slate-400'}`}>
                          {result.dnsEmailAudit.caa.present ? `${result.dnsEmailAudit.caa.count} Active` : 'None'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/70 dark:bg-navy-900/70">
                        <span className="font-semibold">MX / NS Infrastructure</span>
                        <span className="font-mono text-cyan-400">
                          {result.dnsEmailAudit.mxCount} MX • {result.dnsEmailAudit.nsCount} NS
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Live Threat Intel Reputation Card */}
                {result.threatIntel && (
                  <div className="rounded-2xl border border-slate-200/80 dark:border-cyan-400/25 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3">
                    <h3 className="font-display font-bold text-sm flex items-center gap-2">
                      <Radar className="w-4 h-4 text-cyan-400" />
                      <span>{lang === 'ar' ? `سمعة الخادم في مصادر التهديدات الحية (${result.resolvedIp})` : `Live Threat Intel Standing (${result.resolvedIp})`}</span>
                    </h3>
                    <div className="space-y-2 text-xs">
                      {(result.threatIntel.ipSources || []).map((src) => (
                        <div key={src.name} className="p-2.5 rounded-xl bg-white/70 dark:bg-navy-900/70 flex items-center justify-between gap-2">
                          <span className="font-semibold truncate">{src.name}</span>
                          <span className="font-mono text-[11px] text-cyan-400 shrink-0">{src.status}</span>
                        </div>
                      ))}
                      {(result.threatIntel.openPhishFeeds || []).map((feed) => (
                        <div key={feed.name} className="p-2.5 rounded-xl bg-white/70 dark:bg-navy-900/70 flex items-center justify-between gap-2">
                          <span className="font-semibold truncate">{feed.name}</span>
                          <span className={`font-mono text-[11px] shrink-0 ${feed.matched ? 'text-rose-400 font-bold' : 'text-emerald-400'}`}>
                            {feed.matched ? 'MATCHED' : 'Clean'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Passive HTML Hygiene & RFC 9116 Card */}
                <div className="md:col-span-2 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3">
                  <h3 className="font-display font-bold text-sm flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-amber-400" />
                    <span>{lang === 'ar' ? 'نظافة HTML السلبية (الصفحة الرئيسية فقط) ومعايير الإفصاح القياسية' : 'Passive HTML Hygiene & Standard Disclosure Files'}</span>
                  </h3>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-white/70 dark:bg-navy-900/70">
                      <div className="text-slate-400">Mixed Content (HTTP)</div>
                      <div className={`font-mono font-bold text-base mt-0.5 ${(result.htmlHygiene?.mixedContentCount || 0) > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                        {result.htmlHygiene?.inspected ? result.htmlHygiene.mixedContentCount : 'N/A'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-white/70 dark:bg-navy-900/70">
                      <div className="text-slate-400">Scripts Missing SRI</div>
                      <div className="font-mono font-bold text-base mt-0.5 text-sky-400">
                        {result.htmlHygiene?.inspected ? result.htmlHygiene.missingSriCount : 'N/A'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-white/70 dark:bg-navy-900/70">
                      <div className="text-slate-400">RFC 9116 security.txt</div>
                      <div className={`font-mono font-bold text-base mt-0.5 ${result.disclosureFiles?.securityTxt?.found ? 'text-emerald-400' : 'text-slate-400'}`}>
                        {result.disclosureFiles?.securityTxt?.found ? 'Published' : 'Not Found'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-white/70 dark:bg-navy-900/70">
                      <div className="text-slate-400">robots.txt</div>
                      <div className="font-mono font-bold text-base mt-0.5 text-cyan-400">
                        {result.disclosureFiles?.robotsTxt?.found
                          ? `Present (${result.disclosureFiles.robotsTxt.disallowRulesCount} rules)`
                          : 'Not Found'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: Verified Controls & Observations */}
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

            {/* TAB 4: TLS Certificate & HTTP Metadata */}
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
                    <div>HTTP→HTTPS Redirect: {result.httpUpgrade?.upgradesToHttps ? 'Yes (Enforced)' : result.httpUpgrade?.checked ? 'Not Enforced' : 'Not Checked'}</div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: Transparent Scoring Basis & Scope */}
            {activeReportTab === 'zap' && (
              <div className="space-y-3 text-xs sm:text-sm">
                {result.postureGrade && (
                  <div className="rounded-2xl border border-cyan-400/25 bg-cyan-500/5 p-4 space-y-1">
                    <div className="font-bold text-cyan-500 dark:text-cyan-300">
                      {lang === 'ar' ? 'منهجية التقييم الشفافة (بدون أرقام عشوائية)' : 'Transparent Audit Grade Methodology'}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{result.postureGrade.basis[lang]}</p>
                  </div>
                )}
                <p className="text-slate-600 dark:text-slate-300">{result.zap?.message?.[lang]}</p>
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

      {/* Collapsible Session Scan History */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/75 dark:bg-[#080C20]/85 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-xs sm:text-sm font-bold hover:bg-slate-100/60 dark:hover:bg-white/[0.03] transition-colors"
          >
            <span className="flex items-center gap-2">
              <History className="w-4 h-4 text-cyan-400" />
              <span>{lang === 'ar' ? `سجل الفحوصات السابقة في الجلسة (${history.length})` : `Session Scan History (${history.length})`}</span>
            </span>
            {showHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showHistory && (
            <div className="px-5 pb-4 overflow-x-auto border-t border-slate-200/70 dark:border-white/10">
              <table className="w-full text-xs sm:text-sm mt-2">
                <thead>
                  <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/10">
                    <th className="py-2 text-start font-medium">ID</th>
                    <th className="py-2 text-start font-medium">Mode</th>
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
        </>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Play,
  RefreshCw,
  FileDown,
  FileJson,
  Copy,
  Check,
  Globe,
  Layers,
  Cpu,
  Radar,
  Lock,
  Loader2,
  History,
  Link2,
  Ban,
  Filter
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { downloadJsonReport } from '../utils/downloadReport';

const GATE_STATE_BADGE = {
  Accessible: 'bg-emerald-500/15 text-emerald-400 border-emerald-400/40',
  Restricted: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  'Rate Limited': 'bg-rose-500/15 text-rose-300 border-rose-400/40',
  Protected: 'bg-orange-500/15 text-orange-300 border-orange-400/40',
  Unknown: 'bg-slate-500/15 text-slate-300 border-slate-400/35',
  'Requires Manual Review': 'bg-sky-500/15 text-sky-300 border-sky-400/40'
};

const CLASS_BADGE = {
  'Confirmed Vulnerability': 'bg-rose-500/15 text-rose-400 border-rose-500/40',
  'Potential Vulnerability': 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  Informational: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  'False Positive': 'bg-slate-500/15 text-slate-400 border-slate-500/35',
  Inconclusive: 'bg-orange-500/15 text-orange-300 border-orange-400/40'
};

const OWASP_STATUS_STYLE = {
  findings_detected: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
  tested_no_issues_observed: 'border-emerald-500/35 bg-emerald-500/[0.06] text-emerald-300',
  partially_tested: 'border-amber-500/35 bg-amber-500/[0.06] text-amber-300',
  inconclusive: 'border-orange-500/35 bg-orange-500/10 text-orange-300',
  not_tested: 'border-slate-500/30 bg-slate-500/[0.06] text-slate-400'
};

function downloadMarkdown(filename, content) {
  const blob = new Blob([content || ''], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function HunterXPipelineView() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [url, setUrl] = useState('https://uomus.edu.iq/');
  const [authorized, setAuthorized] = useState(false);
  const [respectRobotsTxt, setRespectRobotsTxt] = useState(true);
  const [strictHostOnly, setStrictHostOnly] = useState(true);
  const [maxRequests, setMaxRequests] = useState(24);
  const [enableAiNarrative, setEnableAiNarrative] = useState(true);

  const [running, setRunning] = useState(false);
  const [rerunningStage, setRerunningStage] = useState('');
  const [error, setError] = useState('');
  const [run, setRun] = useState(null);
  const [history, setHistory] = useState([]);
  const [activeTab, setActiveTab] = useState('overview'); // overview | assets | findings | dns | report
  const [classFilter, setClassFilter] = useState('ALL');
  const [copiedMd, setCopiedMd] = useState(false);

  const loadRuns = () => {
    apiGet('/hunter-x/runs?limit=12')
      .then((res) => setHistory(res.runs || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadRuns();
  }, []);

  const handleStartPipeline = async (e) => {
    e?.preventDefault();
    if (!authorized) {
      setError(isAr ? 'يرجى تأكيد وجود تصريح خطي رسمي بفحص هذا النطاق أولاً.' : 'Explicit written authorization is required first.');
      return;
    }
    setRunning(true);
    setError('');
    try {
      const res = await apiPost('/hunter-x/runs', {
        url: url.trim(),
        authorized: true,
        enableAiNarrative,
        policy: { respectRobotsTxt, strictHostOnly, maxRequests: Number(maxRequests) || 24 }
      });
      setRun(res.run);
      setActiveTab('overview');
      loadRuns();
    } catch (ex) {
      setError(ex.message || 'HUNTER X pipeline execution failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleLoadRun = async (runId) => {
    setError('');
    try {
      const res = await apiGet(`/hunter-x/runs/${encodeURIComponent(runId)}`);
      if (res.run) {
        setRun(res.run);
        setUrl(res.run.targetUrl || url);
      }
    } catch (ex) {
      setError(ex.message || 'Unable to load saved run.');
    }
  };

  const handleRerunStage = async (stageId) => {
    if (!run?.runId) return;
    setRerunningStage(stageId);
    setError('');
    try {
      const res = await apiPost(`/hunter-x/runs/${encodeURIComponent(run.runId)}/stages/${encodeURIComponent(stageId)}/rerun`, {
        cascadeDownstream: true
      });
      setRun(res.run);
      loadRuns();
    } catch (ex) {
      setError(ex.message || 'Stage re-execution failed.');
    } finally {
      setRerunningStage('');
    }
  };

  const allItems = run?.verification?.allItems || [];
  const filteredItems = classFilter === 'ALL' ? allItems : allItems.filter((i) => i.classification === classFilter);

  return (
    <div className="space-y-5">
      {/* Control & Authorization Bar */}
      <form
        onSubmit={handleStartPipeline}
        className="rounded-2xl border border-[#38D9FF]/25 bg-white/95 dark:bg-[#071019] p-5 space-y-4 shadow-lg"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#38D9FF]">
              HUNTER X • 9-STAGE AUTONOMOUS DEFENSIVE PIPELINE
            </div>
            <h3 className="font-display text-lg font-black text-slate-900 dark:text-[#C9D6DF]">
              {isAr ? 'خط التدقيق الأمني الآلي متعدد المراحل (HUNTER X)' : 'HUNTER X Autonomous Security Assessment Pipeline'}
            </h3>
          </div>
          <div className="font-mono text-[10px] px-2.5 py-1 rounded-lg border border-[#D97845]/35 bg-[#D97845]/10 text-[#D97845]">
            Accuracy → Verification → Evidence → Coverage
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Globe className="w-4 h-4 text-[#38D9FF] absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="text"
              dir="ltr"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.org/"
              className="w-full ps-10 pe-4 py-3 rounded-xl bg-slate-50 dark:bg-black/45 border border-slate-300 dark:border-white/15 font-mono text-sm text-slate-900 dark:text-white focus:border-[#38D9FF] outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#38D9FF] to-sky-400 text-slate-950 font-black text-sm shadow-[0_0_24px_rgba(56,217,255,0.28)] hover:brightness-110 disabled:opacity-60"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>{running ? (isAr ? 'جاري تشغيل الـ Pipeline...' : 'Running 9-Stage Pipeline...') : (isAr ? 'تشغيل HUNTER X' : 'Launch HUNTER X')}</span>
          </button>
        </div>

        {/* Governance & Resource Controls */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={authorized}
              onChange={(e) => setAuthorized(e.target.checked)}
              className="w-4 h-4 accent-[#38D9FF] rounded"
            />
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {isAr
                ? 'أؤكد وجود تصريح خطي رسمي بفحص هذا النطاق بشكل غير تدميري (بدون تجاوز مصادقة أو سحب بيانات).'
                : 'I confirm written authorization for non-destructive passive assessment within this scope.'}
            </span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={strictHostOnly}
              onChange={(e) => setStrictHostOnly(e.target.checked)}
              className="accent-[#38D9FF]"
            />
            <span>{isAr ? 'قفل النطاق الدقيق (منع التوسع للفرعية)' : 'Strict Exact-Host Lock'}</span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={respectRobotsTxt}
              onChange={(e) => setRespectRobotsTxt(e.target.checked)}
              className="accent-[#38D9FF]"
            />
            <span>{isAr ? 'احترام robots.txt' : 'Respect robots.txt'}</span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={enableAiNarrative}
              onChange={(e) => setEnableAiNarrative(e.target.checked)}
              className="accent-[#38D9FF]"
            />
            <span>{isAr ? 'الربط الذكي AI' : 'AI Correlation'}</span>
          </label>

          <label className="inline-flex items-center gap-1.5 font-mono text-[11px]">
            <span>{isAr ? 'سقف الطلبات:' : 'Max Req:'}</span>
            <input
              type="number"
              min={8}
              max={40}
              value={maxRequests}
              onChange={(e) => setMaxRequests(e.target.value)}
              className="w-16 px-2 py-1 rounded-lg bg-slate-100 dark:bg-black/40 border border-slate-300 dark:border-white/15 text-center"
            />
          </label>
        </div>

        {/* Enforced Safety Guardrails Banner */}
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200/70 dark:border-white/[0.07] font-mono text-[10px]">
          {[
            isAr ? 'قراءة فقط (GET/HEAD/OPTIONS)' : 'Read-Only Enforced',
            isAr ? 'إيقاف تلقائي عند تأثر الخدمة (Circuit Breaker)' : 'Service-Impact Circuit Breaker',
            isAr ? 'منع تخمين كلمات المرور وسحب البيانات' : 'No Credential Guessing / No PII',
            isAr ? 'تسجيل كل اختبار (Audit Trail)' : 'Full Per-Request Audit Trail',
            isAr ? 'لا Confirmed بدون دليل قابل للإعادة' : 'Reproducible-Evidence Gate'
          ].map((badge, i) => (
            <span
              key={i}
              className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300"
            >
              ✓ {badge}
            </span>
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-500 dark:text-rose-300 font-semibold">
            {error}
          </div>
        )}
      </form>

      {/* Active Pipeline Run Output */}
      {run && (
        <div className="space-y-4">
          {/* 9-Stage Interactive Pipeline Stepper */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-[#C9D6DF]">
                <Cpu className="w-4 h-4 text-[#38D9FF]" />
                <span>{isAr ? `مراحل التنفيذ التسع (${run.runId})` : `9-Stage Pipeline Orchestration (${run.runId})`}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                <span className={`px-2.5 py-0.5 rounded-full border font-bold ${GATE_STATE_BADGE[run.gateState] || GATE_STATE_BADGE.Unknown}`}>
                  Gate: {run.gateState || 'Unknown'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full border border-[#38D9FF]/35 bg-[#38D9FF]/10 text-[#38D9FF] font-bold">
                  Grade: {run.grade || 'N/A'} {run.score !== null && run.score !== undefined ? `(${run.score}/100)` : ''}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(run.stages || []).map((st) => {
                const isDone = st.status === 'completed';
                const isBlocked = st.status === 'blocked';
                const isFailed = st.status === 'failed';
                return (
                  <div
                    key={st.id}
                    className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                      isFailed
                        ? 'border-rose-500/40 bg-rose-500/10'
                        : isBlocked
                          ? 'border-amber-500/40 bg-amber-500/10'
                          : isDone
                            ? 'border-emerald-500/30 bg-emerald-500/[0.05]'
                            : 'border-white/10 bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {st.order}. {isAr ? st.nameAr : st.nameEn}
                      </span>
                      <button
                        type="button"
                        disabled={Boolean(rerunningStage)}
                        onClick={() => handleRerunStage(st.id)}
                        title={isAr ? 'إعادة تشغيل هذه المرحلة وما بعدها' : 'Re-run this stage'}
                        className="p-1 rounded-lg border border-white/10 hover:border-[#38D9FF]/60 text-slate-500 dark:text-slate-300 hover:text-[#38D9FF]"
                      >
                        <RefreshCw className={`w-3 h-3 ${rerunningStage === st.id ? 'animate-spin text-[#38D9FF]' : ''}`} />
                      </button>
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {st.error || st.summary || st.status}
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                      <span className={isDone ? 'text-emerald-400' : isBlocked ? 'text-amber-400' : isFailed ? 'text-rose-400' : ''}>
                        {st.status.toUpperCase()}
                      </span>
                      <span>{st.durationMs || 0}ms</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sub-Navigation & Export Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'overview', labelAr: 'الملخص وسلاسل المخاطر', labelEn: 'Overview & Chains' },
                { id: 'assets', labelAr: `الأصول وسطح الهجوم (${run.surface?.endpoints?.length || 0})`, labelEn: `Assets & Surface (${run.surface?.endpoints?.length || 0})` },
                { id: 'findings', labelAr: `النتائج والتحقق (${allItems.length})`, labelEn: `Findings & Evidence (${allItems.length})` },
                { id: 'dns', labelAr: 'أدلة DNS', labelEn: 'DNS Forensics' },
                { id: 'audit', labelAr: `سجل الاختبارات (${(run.auditTrail || []).length})`, labelEn: `Audit Trail (${(run.auditTrail || []).length})` },
                { id: 'report', labelAr: 'التقرير الآلي الشامل', labelEn: 'Full 11-Section Report' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    activeTab === t.id
                      ? 'bg-[#38D9FF] text-slate-950'
                      : 'bg-white/90 dark:bg-[#071019] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-[#38D9FF]/50'
                  }`}
                >
                  {isAr ? t.labelAr : t.labelEn}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadMarkdown(`HunterX-Report-${run.hostname}.md`, run.report?.markdownReport)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-600 dark:text-emerald-300 text-xs font-bold"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Markdown</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(run.report?.markdownReport || '');
                  setCopiedMd(true);
                  setTimeout(() => setCopiedMd(false), 1500);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                {copiedMd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedMd ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadJsonReport(`HunterX-Report-${run.hostname}.json`, run)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <FileJson className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
            </div>
          </div>

          {/* TAB 1: OVERVIEW & AI RISK CHAINS */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              {/* 5-Tier Canonical KPI Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { label: isAr ? 'ثغرة مؤكدة (Confirmed)' : 'Confirmed Vulnerability', val: run.verification?.counts?.confirmed || 0, cls: 'text-rose-400 border-rose-500/30 bg-rose-500/10' },
                  { label: isAr ? 'ثغرة محتملة (Potential)' : 'Potential Vulnerability', val: run.verification?.counts?.potential || 0, cls: 'text-amber-300 border-amber-500/30 bg-amber-500/10' },
                  { label: isAr ? 'معلوماتية (Informational)' : 'Informational', val: run.verification?.counts?.informational || 0, cls: 'text-sky-300 border-sky-500/30 bg-sky-500/10' },
                  { label: isAr ? 'غير حاسم (Inconclusive)' : 'Inconclusive', val: run.verification?.counts?.inconclusive || 0, cls: 'text-orange-300 border-orange-500/30 bg-orange-500/10' },
                  { label: isAr ? 'إيجابية كاذبة (FP)' : 'False Positive', val: run.verification?.counts?.falsePositive || 0, cls: 'text-slate-400 border-slate-500/30 bg-slate-500/10' }
                ].map((k, idx) => (
                  <div key={idx} className={`rounded-2xl border p-3.5 text-center ${k.cls}`}>
                    <div className="font-display text-2xl font-black">{k.val}</div>
                    <div className="text-[11px] font-semibold mt-0.5">{k.label}</div>
                  </div>
                ))}
              </div>

              {/* Honest OWASP Top 10 (2021) Coverage Transparency Matrix */}
              {(run.verification?.owaspMatrix || []).length > 0 && (
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#38D9FF] flex items-center gap-1.5">
                      <Layers className="w-4 h-4" />
                      <span>{isAr ? 'شفافية تغطية OWASP Top 10 (المختبَر مقابل غير المختبَر)' : 'OWASP Top 10 Coverage Transparency (Tested vs Not Tested)'}</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {isAr ? 'عدم ظهور نتيجة لا يثبت خلو الفئات غير المختبرة' : 'No finding ≠ vulnerability-free in untested categories'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                    {run.verification.owaspMatrix.map((o) => (
                      <div key={o.id} className={`rounded-xl border p-2.5 text-[11px] space-y-1 ${OWASP_STATUS_STYLE[o.status] || OWASP_STATUS_STYLE.not_tested}`}>
                        <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                          <span>{o.id}</span>
                          <span>{o.status.replace(/_/g, ' ')}</span>
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white truncate">{isAr ? o.nameAr : o.nameEn}</div>
                        <div className="text-[10px] text-slate-600 dark:text-slate-300">
                          {isAr ? `مُنفّذ: ${o.testsExecuted?.length || 0} • غير منفّذ: ${o.testsNotExecuted?.length || 0}` : `Tested: ${o.testsExecuted?.length || 0} • Untested: ${o.testsNotExecuted?.length || 0}`}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AI Executive Narrative + Risk Chains */}
              <div className="rounded-2xl border border-[#38D9FF]/25 bg-white/95 dark:bg-[#071019] p-5 space-y-3">
                <div className="text-xs font-bold text-[#38D9FF] flex items-center gap-1.5">
                  <Link2 className="w-4 h-4" />
                  <span>{isAr ? 'تحليل الربط الذكي وسلاسل المخاطر (AI Correlation Engine)' : 'AI Correlation & Risk Chains'}</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {isAr ? run.correlation?.executiveNarrative?.ar : run.correlation?.executiveNarrative?.en}
                </p>

                {(run.correlation?.riskChains || []).length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    {run.correlation.riskChains.map((c) => (
                      <div key={c.id} className="rounded-xl border border-[#D97845]/35 bg-[#D97845]/[0.06] p-3.5 space-y-1.5 text-xs">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between gap-2">
                          <span>{isAr ? c.titleAr : c.titleEn}</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#D97845]/20 text-[#D97845]">{c.severity}</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{isAr ? c.explanationAr : c.explanationEn}</p>
                        <div className="text-emerald-600 dark:text-emerald-300 font-semibold pt-1">
                          {isAr ? `الحل: ${c.developerActionAr}` : `Fix: ${c.developerActionEn}`}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Limitations & Blocked Assets */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-4 space-y-2 text-xs">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Ban className="w-4 h-4 text-amber-400" />
                  <span>{isAr ? 'القيود والأصول المحجوبة / المستثناة' : 'Scope Limitations & Blocked Assets'}</span>
                </div>
                <ul className="list-disc list-inside text-slate-600 dark:text-slate-300 space-y-1">
                  {(run.report?.sections?.limitations || []).map((l, idx) => (
                    <li key={idx}>{l}</li>
                  ))}
                </ul>
                {(run.surface?.blockedAssets || []).length > 0 && (
                  <div className="pt-2 space-y-1 font-mono text-[11px]" dir="ltr">
                    {run.surface.blockedAssets.map((b, i) => (
                      <div key={i} className="px-2.5 py-1 rounded bg-amber-500/10 border border-amber-400/25 text-amber-300">
                        [{b.state}] {b.url} — {b.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ASSETS, TECH/WAF & ATTACK SURFACE MAP */}
          {activeTab === 'assets' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-4 space-y-2">
                  <div className="text-xs font-bold text-[#38D9FF]">{isAr ? 'جرد الأصول المكتشفة' : 'Discovered Asset Inventory'}</div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {(run.discovery?.assets || []).map((a, idx) => (
                      <div key={idx} className="rounded-xl border border-white/10 bg-slate-50 dark:bg-white/[0.03] p-2.5 text-xs flex items-center justify-between gap-2" dir="ltr">
                        <div>
                          <div className="font-mono font-bold text-slate-900 dark:text-white">{a.hostname}</div>
                          <div className="text-[10px] text-slate-500">{a.assetType} • {a.source}</div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full border font-mono text-[10px] ${GATE_STATE_BADGE[a.status] || GATE_STATE_BADGE.Unknown}`}>
                          {a.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-4 space-y-2">
                  <div className="text-xs font-bold text-[#38D9FF]">{isAr ? 'التقنيات وWAF وCDN المرصودة' : 'Detected Tech Stack, WAF & CDN'}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(run.tech?.technologies || []).length === 0 ? (
                      <span className="text-xs text-slate-500">{isAr ? 'لم تُرصد ترويسات تقنية مكشوفة.' : 'No explicit banners disclosed.'}</span>
                    ) : (
                      run.tech.technologies.map((t, i) => (
                        <div key={i} className="px-2.5 py-1.5 rounded-xl border border-white/10 bg-slate-100 dark:bg-white/[0.04] text-[11px] font-mono">
                          <span className="text-[#38D9FF] font-bold">{t.category}:</span> {t.name}
                        </div>
                      ))
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 pt-2" dir="ltr">
                    Requests: {run.httpStats?.requestsSent}/{run.httpStats?.maxRequests} • robots.txt: {run.surface?.robotsTxt?.found ? 'Found & Respected' : 'Not found'} • Soft-404 SPA: {run.statusGate?.soft404Baseline?.isSpaFallback ? 'Yes' : 'No'}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-4 space-y-2.5">
                <div className="text-xs font-bold text-[#38D9FF]">{isAr ? 'خريطة سطح الهجوم المصرح به' : 'Authorized Attack Surface Map'}</div>
                <div className="overflow-x-auto" dir="ltr">
                  <table className="w-full text-left font-mono text-[11px]">
                    <thead>
                      <tr className="text-slate-500 border-b border-white/10">
                        <th className="py-1.5 pe-3">Path</th>
                        <th className="py-1.5 pe-3">Category</th>
                        <th className="py-1.5 pe-3">Method</th>
                        <th className="py-1.5 pe-3">HTTP</th>
                        <th className="py-1.5 pe-3">Gate State</th>
                        <th className="py-1.5">Soft-404</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {(run.surface?.endpoints || []).map((ep, idx) => (
                        <tr key={idx} className="text-slate-700 dark:text-slate-300">
                          <td className="py-1.5 pe-3 font-bold text-slate-900 dark:text-white">{ep.path}</td>
                          <td className="py-1.5 pe-3">{ep.category}</td>
                          <td className="py-1.5 pe-3">{ep.method}</td>
                          <td className="py-1.5 pe-3">{ep.httpStatus ?? '—'}</td>
                          <td className="py-1.5 pe-3">{ep.gateState}</td>
                          <td className="py-1.5">{ep.soft404 ? 'Filtered (SPA)' : 'No'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: VERIFIED / POTENTIAL / INFORMATIONAL / FALSE POSITIVE FINDINGS */}
          {activeTab === 'findings' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <Filter className="w-3.5 h-3.5 text-[#38D9FF]" />
                {['ALL', 'Confirmed Vulnerability', 'Potential Vulnerability', 'Informational', 'Inconclusive', 'False Positive'].map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setClassFilter(cls)}
                    className={`px-3 py-1 rounded-lg font-mono text-[11px] border ${
                      classFilter === cls
                        ? 'bg-[#38D9FF] text-slate-950 border-[#38D9FF] font-bold'
                        : 'border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cls}
                  </button>
                ))}
              </div>

              {filteredItems.length === 0 ? (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center text-xs font-bold text-emerald-400">
                  {isAr ? 'لا توجد عناصر ضمن هذا التصنيف.' : 'No items match this classification filter.'}
                </div>
              ) : (
                filteredItems.map((f) => (
                  <div key={f.id} className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-4 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-slate-900 dark:text-white">{isAr ? f.titleAr : f.titleEn}</div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5" dir="ltr">
                          {f.url} • Module: {f.moduleId}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <span className={`px-2.5 py-0.5 rounded-full border font-bold ${CLASS_BADGE[f.classification] || CLASS_BADGE.Informational}`}>
                          {f.classification} ({f.confidenceScore}%)
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-white/10 font-bold">CVSS {f.cvssScore}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-white/10">{f.cweId}</span>
                        <span className="px-2 py-0.5 rounded bg-[#38D9FF]/15 text-[#38D9FF]">{f.owaspId}</span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-950 border border-white/10 p-3 font-mono text-[11px] text-cyan-200 overflow-x-auto whitespace-pre-wrap space-y-1.5" dir="ltr">
                      <div className="text-[10px] text-slate-400">
                        Source: {f.evidenceSource} • Collected At (UTC): {f.collectedAt}
                        {f.structuredEvidence?.request ? ` • ${f.structuredEvidence.request.method} ${f.structuredEvidence.request.url}` : ''}
                        {f.structuredEvidence?.response?.status ? ` → HTTP ${f.structuredEvidence.response.status}` : ''}
                      </div>
                      {f.detectionReason && (
                        <div className="text-[10px] text-amber-300">Reason: {f.detectionReason}</div>
                      )}
                      <div>{f.evidence}</div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-white/10 p-2.5">
                        <div className="text-[10px] font-bold text-amber-400 mb-1">{isAr ? 'الأثر والتحليل' : 'Impact & Verification'}</div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{isAr ? f.impactAr : f.impactEn}</p>
                      </div>
                      <div className="rounded-xl bg-emerald-500/[0.05] border border-emerald-500/20 p-2.5">
                        <div className="text-[10px] font-bold text-emerald-400 mb-1">{isAr ? 'التوصية / المعالجة' : 'Remediation'}</div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{isAr ? f.remediationAr : f.remediationEn}</p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: INDEPENDENT DNS FORENSICS */}
          {activeTab === 'dns' && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#38D9FF]">{isAr ? 'الأدلة المستقلة لسجلات DNS' : 'Independent DNS Forensics'}</span>
                <span className="font-mono text-[11px] text-slate-500" dir="ltr">
                  {run.dns?.dnsEmailAudit?.dataSource?.resolver} • {run.dns?.dnsEmailAudit?.checkedAt}
                </span>
              </div>
              <pre className="p-3.5 rounded-xl bg-slate-950 text-cyan-200 font-mono text-[11px] overflow-x-auto max-h-96" dir="ltr">
                {JSON.stringify(run.dns, null, 2)}
              </pre>
            </div>
          )}

          {/* TAB 5: IMMUTABLE PER-REQUEST AUDIT TRAIL */}
          {activeTab === 'audit' && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#38D9FF]">
                  {isAr ? 'سجل التدقيق الكامل لكل طلب واختبار (Immutable Audit Trail)' : 'Per-Request & Guardrail Audit Trail'}
                </span>
                <span className="font-mono text-[10px] text-slate-500" dir="ltr">
                  Baseline RTT: {run.httpStats?.baselineRttMs ?? '—'}ms • Circuit Breaker: {run.httpStats?.circuitTripped ? 'TRIPPED' : 'ARMED'} • Blocked Writes: {run.httpStats?.blockedWriteAttempts || 0}
                </span>
              </div>
              <div className="overflow-x-auto max-h-96" dir="ltr">
                <table className="w-full text-left font-mono text-[11px]">
                  <thead>
                    <tr className="text-slate-500 border-b border-white/10">
                      <th className="py-1.5 pe-2">#</th>
                      <th className="py-1.5 pe-2">Time (UTC)</th>
                      <th className="py-1.5 pe-2">Method</th>
                      <th className="py-1.5 pe-2">URL</th>
                      <th className="py-1.5 pe-2">HTTP</th>
                      <th className="py-1.5 pe-2">RTT</th>
                      <th className="py-1.5">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {(run.auditTrail || []).map((ev) => (
                      <tr key={ev.seq} className="text-slate-700 dark:text-slate-300">
                        <td className="py-1.5 pe-2">{ev.seq}</td>
                        <td className="py-1.5 pe-2">{ev.timestamp}</td>
                        <td className="py-1.5 pe-2 font-bold">{ev.method}</td>
                        <td className="py-1.5 pe-2 break-all">{ev.url}</td>
                        <td className="py-1.5 pe-2">{ev.status || '—'}</td>
                        <td className="py-1.5 pe-2">{ev.latencyMs}ms</td>
                        <td className="py-1.5">{ev.outcome}{ev.reason ? ` (${ev.reason})` : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: FULL 11-SECTION AUTOMATED REPORT */}
          {activeTab === 'report' && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-5 space-y-3">
              <div className="text-xs font-bold text-[#38D9FF]">
                {isAr ? 'التقرير التنفيذي والتقني الكامل (Markdown)' : 'Automated Executive & Technical Report (Markdown)'}
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap max-h-[32rem]" dir="ltr">
                {run.report?.markdownReport || ''}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Saved Pipeline Runs */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-4 space-y-2">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <History className="w-4 h-4 text-[#38D9FF]" />
            <span>{isAr ? 'سجل عمليات HUNTER X المحفوظة' : 'Saved HUNTER X Pipeline Runs'}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {history.slice(0, 8).map((h) => (
              <button
                key={h.runId}
                type="button"
                onClick={() => handleLoadRun(h.runId)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-700 dark:text-slate-300 hover:border-[#38D9FF]/50"
              >
                {h.hostname} • <strong className="text-[#38D9FF]">{h.grade || 'N/A'}</strong> • {h.gateState || h.status}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

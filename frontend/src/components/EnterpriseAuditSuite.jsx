import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Code2,
  Globe,
  Play,
  RefreshCw,
  FileDown,
  FileJson,
  Copy,
  Check,
  Bot,
  Loader2,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  History,
  Terminal,
  Layers
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { downloadJsonReport } from '../utils/downloadReport';
import { HunterXPipelineView } from './HunterXPipelineView';

const DEMO_SAST_SNIPPET = `const express = require('express');
const app = express();
const dbPassword = "HardcodedPassword123!";

app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const query = \`SELECT * FROM users WHERE username = '\${username}' AND password = '\${password}'\`;
  const result = await client.query(query);
  res.send(\`<h1>Welcome \${username}</h1>\`);
});`;

const SEV_STYLE = {
  CRITICAL: 'bg-rose-500/15 text-rose-400 border-rose-500/40',
  HIGH: 'bg-orange-500/15 text-orange-400 border-orange-500/40',
  MEDIUM: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  LOW: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  INFO: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
};

function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function ExpertFindingCard({ finding, isAr, onAskAi, aiAdvice, aiLoading }) {
  const [copiedFix, setCopiedFix] = useState(false);

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#080f1d] p-4 sm:p-5 space-y-3.5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${SEV_STYLE[finding.severity] || SEV_STYLE.LOW}`}>
              {finding.severity}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-400/30 font-mono text-[10px] font-bold text-cyan-600 dark:text-cyan-300">
              CVSS {finding.cvssScore}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-purple-500/10 border border-purple-400/30 font-mono text-[10px] font-bold text-purple-600 dark:text-purple-300">
              {finding.cweId}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/5 border border-slate-300/60 dark:border-white/15 font-mono text-[10px] text-slate-600 dark:text-slate-300">
              {finding.owaspId}
            </span>
          </div>
          <h4 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
            {isAr ? finding.nameAr : finding.nameEn}
          </h4>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all" dir="ltr">
            {finding.type} • {finding.location}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onAskAi(finding)}
          disabled={aiLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/35 text-cyan-700 dark:text-cyan-300 text-xs font-bold shrink-0"
        >
          {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
          <span>{isAr ? 'اسأل الخبير AI' : 'Ask AI Expert'}</span>
        </button>
      </div>

      {/* 14-Field Structured Technical Metadata */}
      <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-xl bg-slate-100/80 dark:bg-[#050912] border border-slate-200/70 dark:border-white/[0.06] p-3">
          <div className="text-[10px] font-mono uppercase text-slate-500 mb-1">
            {isAr ? 'التأثير المحتمل • OWASP' : 'Potential Impact • OWASP'}
          </div>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
            {isAr ? finding.impactAr : finding.impactEn}
          </p>
          <div className="mt-1.5 text-[10px] font-mono text-cyan-600 dark:text-cyan-400">
            {isAr ? finding.owaspLabelAr : finding.owaspLabelEn} • {finding.cweName}
          </div>
        </div>

        <div className="rounded-xl bg-slate-100/80 dark:bg-[#050912] border border-slate-200/70 dark:border-white/[0.06] p-3">
          <div className="text-[10px] font-mono uppercase text-slate-500 mb-1">
            {isAr ? 'التحقق الآمن وCVSS Vector' : 'Safe Verification & CVSS Vector'}
          </div>
          <pre className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 whitespace-pre-wrap break-all" dir="ltr">
            {finding.safeVerification}
          </pre>
          <div className="mt-1.5 text-[10px] font-mono text-slate-500 truncate" dir="ltr">
            {finding.cvssVector}
          </div>
        </div>
      </div>

      {/* Real Technical Evidence */}
      <div className="rounded-xl bg-slate-950 text-slate-200 p-3 border border-white/10">
        <div className="text-[10px] font-mono uppercase text-rose-400 mb-1 flex items-center gap-1.5">
          <Terminal className="w-3 h-3" />
          <span>{isAr ? 'الدليل التقني الفعلي' : 'Real Technical Evidence'}</span>
        </div>
        <pre className="text-[11px] font-mono whitespace-pre-wrap break-all text-slate-200" dir="ltr">
          {finding.evidence}
        </pre>
      </div>

      {/* Remediation + Ready-to-Copy Secure Code Fix */}
      <div className="rounded-xl bg-emerald-500/[0.06] border border-emerald-500/25 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
            {isAr ? 'الحل المقترح وكود الإصلاح الآمن' : 'Remediation & Secure Code Fix'}
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(finding.secureCodeFix || '');
              setCopiedFix(true);
              setTimeout(() => setCopiedFix(false), 1600);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold"
          >
            {copiedFix ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copiedFix ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ الكود الآمن' : 'Copy Fix')}</span>
          </button>
        </div>
        <p className="text-xs text-slate-700 dark:text-slate-300">{isAr ? finding.remediationAr : finding.remediationEn}</p>
        <pre className="rounded-lg bg-slate-950 text-emerald-300 p-3 text-[11px] font-mono overflow-x-auto" dir="ltr">
          {finding.secureCodeFix}
        </pre>
      </div>

      {/* Inline AI Expert Advice Drawer */}
      {aiAdvice && (
        <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/[0.06] p-3.5 space-y-1.5">
          <div className="text-xs font-bold text-cyan-600 dark:text-cyan-300 flex items-center gap-1.5">
            <Bot className="w-4 h-4" />
            <span>{isAr ? 'توجيه خبير الأمن السيبراني (AI)' : 'AI Security Expert Remediation Guide'}</span>
          </div>
          <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
            {aiAdvice}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500 pt-1 border-t border-slate-200/60 dark:border-white/[0.06]">
        <span>{isAr ? `الحالة: ${finding.status}` : `Status: ${finding.status}`}</span>
        <span>{new Date(finding.scannedAt).toLocaleString()}</span>
      </div>
    </div>
  );
}

export function EnterpriseAuditSuite() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [subMode, setSubMode] = useState('hunterx'); // 'hunterx' | 'site' | 'sast'

  // Passive Enterprise Website Audit state
  const [url, setUrl] = useState('https://uomus.edu.iq/');
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [audit, setAudit] = useState(null);
  const [history, setHistory] = useState([]);
  const [copiedMd, setCopiedMd] = useState(false);
  const [adviceMap, setAdviceMap] = useState({});
  const [adviceLoadingId, setAdviceLoadingId] = useState('');

  // SAST Code Auditor state
  const [code, setCode] = useState('');
  const [fileName, setFileName] = useState('login.js');
  const [codeLang, setCodeLang] = useState('javascript');
  const [sastLoading, setSastLoading] = useState(false);
  const [sastErr, setSastErr] = useState('');
  const [sastReport, setSastReport] = useState(null);
  const [patchLoading, setPatchLoading] = useState(false);
  const [patchedReply, setPatchedReply] = useState('');

  const loadHistory = () => {
    apiGet('/scanner/enterprise-history')
      .then((res) => setHistory(res.history || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleRunEnterpriseAudit = async (e) => {
    if (e) e.preventDefault();
    if (!authorized) {
      setErr(isAr ? 'يرجى تأكيد وجود تصريح رسمي بفحص هذا الموقع أولاً.' : 'Please confirm official authorization first.');
      return;
    }
    setLoading(true);
    setErr('');
    try {
      const res = await apiPost('/scanner/enterprise-audit', { url: url.trim(), authorized: true });
      setAudit(res);
      setAdviceMap({});
      loadHistory();
    } catch (ex) {
      setErr(ex.message || 'Enterprise audit failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAskAi = async (finding) => {
    setAdviceLoadingId(finding.id);
    try {
      const res = await apiPost('/scanner/ai-advisor', { finding, lang });
      setAdviceMap((prev) => ({ ...prev, [finding.id]: res.advice || '' }));
    } catch (ex) {
      setAdviceMap((prev) => ({ ...prev, [finding.id]: `⚠️ ${ex.message}` }));
    } finally {
      setAdviceLoadingId('');
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'py') setCodeLang('python');
    else if (ext === 'php') setCodeLang('php');
    else if (ext === 'sql') setCodeLang('sql');
    else if (ext === 'html') setCodeLang('html');
    else setCodeLang('javascript');

    const reader = new FileReader();
    reader.onload = () => setCode(String(reader.result || '').slice(0, 110000));
    reader.readAsText(file);
  };

  const handleRunSast = async (e) => {
    if (e) e.preventDefault();
    if (!code.trim()) {
      setSastErr(isAr ? 'يرجى لصق الكود أو رفع ملف كود أولاً.' : 'Please paste or upload source code first.');
      return;
    }
    setSastLoading(true);
    setSastErr('');
    setPatchedReply('');
    try {
      const res = await apiPost('/scanner/sast-code', { code, fileName, language: codeLang });
      setSastReport(res);
    } catch (ex) {
      setSastErr(ex.message || 'SAST analysis failed.');
    } finally {
      setSastLoading(false);
    }
  };

  const handleAiAutoPatch = async () => {
    if (!code.trim() || !sastReport) return;
    setPatchLoading(true);
    try {
      const res = await apiPost('/scanner/sast-autopatch', {
        code,
        findings: sastReport.findings || [],
        language: codeLang,
        lang
      });
      setPatchedReply(res.patchedReply || '');
    } catch (ex) {
      setPatchedReply(`⚠️ ${ex.message}`);
    } finally {
      setPatchLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Executive Banner + Sub-mode Switcher */}
      <div className="rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-[#071122] via-[#081326] to-[#0a0f1c] p-5 sm:p-6 text-white space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#00d2ff]">
              HUNTER X • AUTONOMOUS 9-STAGE PIPELINE • OWASP TOP 10 • CVSS v3.1 • CWE • SAST
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-black text-white">
              {isAr ? 'HUNTER X — منظومة التدقيق الأمني الآلي المتقدم' : 'HUNTER X — Autonomous Security Assessment & SAST Suite'}
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl">
              {isAr
                ? 'محرك تدقيق دفاعي متعدد المراحل (9 مراحل مستقلة وقابلة لإعادة التشغيل مع بوابة WAF/Status والتحقق المركزي وربط AI)، مع الإبقاء الكامل على التدقيق السريع وفاحص الكود SAST.'
                : '9-stage autonomous defensive pipeline with Status/WAF Gate, Soft-404 filtering, evidence verification, AI correlation, plus Quick Pro Audit and SAST Code Auditor.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSubMode('hunterx')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                subMode === 'hunterx'
                  ? 'bg-[#38D9FF] text-slate-950 shadow-[0_0_20px_rgba(56,217,255,0.35)]'
                  : 'bg-white/[0.05] border border-white/15 text-slate-200 hover:border-cyan-400/50'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{isAr ? 'HUNTER X Pipeline (9 مراحل)' : 'HUNTER X Pipeline (9 Stages)'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSubMode('site')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                subMode === 'site'
                  ? 'bg-[#00d2ff] text-slate-950 shadow-[0_0_20px_rgba(0,210,255,0.3)]'
                  : 'bg-white/[0.05] border border-white/15 text-slate-200 hover:border-cyan-400/50'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>{isAr ? 'التدقيق السريع (OWASP)' : 'Quick Pro Audit'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSubMode('sast')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                subMode === 'sast'
                  ? 'bg-[#00d2ff] text-slate-950 shadow-[0_0_20px_rgba(0,210,255,0.3)]'
                  : 'bg-white/[0.05] border border-white/15 text-slate-200 hover:border-cyan-400/50'
              }`}
            >
              <Code2 className="w-4 h-4" />
              <span>{isAr ? 'فاحص الكود المصدري (SAST + AI)' : 'Source Code SAST + AI Patch'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ==================== SUB-MODE 0: HUNTER X 9-STAGE AUTONOMOUS PIPELINE ==================== */}
      {subMode === 'hunterx' && <HunterXPipelineView />}

      {/* ==================== SUB-MODE 1: AUTHORIZED PASSIVE ENTERPRISE WEBSITE AUDIT ==================== */}
      {subMode === 'site' && (
        <div className="space-y-5">
          <form
            onSubmit={handleRunEnterpriseAudit}
            className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#081020] p-5 space-y-3.5"
          >
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com"
                dir="ltr"
                className="flex-1 rounded-xl bg-slate-100 dark:bg-[#050811] border border-slate-300 dark:border-white/15 px-4 py-3 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#00d2ff]"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#00d2ff] to-blue-600 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 shrink-0"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>{loading ? (isAr ? 'جاري التدقيق الاحترافي...' : 'Auditing...') : isAr ? 'بدء التدقيق الاحترافي' : 'Run Pro Audit'}</span>
              </button>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={authorized}
                onChange={(e) => setAuthorized(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#00d2ff]"
              />
              <span>
                {isAr
                  ? 'أؤكد أنني أملك هذا الموقع أو لدي تصريح رسمي مكتوب لإجراء فحص دفاعي سلبي غير تخريبي عليه.'
                  : 'I confirm I own this website or hold explicit written authorization to perform a passive defensive audit.'}
              </span>
            </label>

            {err && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-500 dark:text-rose-300">
                {err}
              </div>
            )}
          </form>

          {audit && (
            <div className="space-y-5">
              {/* Executive KPI + Export Bar */}
              <div className="rounded-2xl border border-cyan-400/25 bg-white/95 dark:bg-[#081020] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#00d2ff]/20 to-blue-600/20 border border-[#00d2ff]/50 flex flex-col items-center justify-center">
                      <span className="font-display text-2xl font-black text-slate-900 dark:text-white leading-none">{audit.grade}</span>
                      <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-300">{audit.score}/100</span>
                    </div>
                    <div>
                      <div className="font-mono text-sm font-bold text-slate-900 dark:text-white" dir="ltr">
                        {audit.hostname}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        HTTP {audit.httpStatus} • {audit.responseTimeMs}ms • {new Date(audit.scannedAt).toLocaleString()}
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {(audit.techStack || []).map((t, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-white/[0.06] font-mono text-[10px] text-slate-700 dark:text-cyan-200">
                            {t.label}: {t.value}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRunEnterpriseAudit()}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-200 text-xs font-bold"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                      <span>{isAr ? 'إعادة الفحص' : 'Re-Scan'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadTextFile(`CyberShield-ProAudit-${audit.hostname}.md`, audit.markdownReport)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>Markdown</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(audit.markdownReport || '');
                        setCopiedMd(true);
                        setTimeout(() => setCopiedMd(false), 1600);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      {copiedMd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedMd ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ التقرير' : 'Copy')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadJsonReport(`CyberShield-ProAudit-${audit.hostname}.json`, audit)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      <FileJson className="w-3.5 h-3.5" />
                      <span>JSON</span>
                    </button>
                  </div>
                </div>

                {/* Regression Diff Banner vs Previous PostgreSQL Scan */}
                {audit.regressionDiff?.hasPrevious && (
                  <div className="rounded-xl border border-cyan-400/25 bg-cyan-500/[0.06] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                      <History className="w-4 h-4 text-[#00d2ff]" />
                      <span>
                        {isAr
                          ? `مقارنة مع آخر فحص (${new Date(audit.regressionDiff.previousScanAt).toLocaleString()}):`
                          : `Regression Diff vs Previous Scan:`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-bold">
                        ✅ {isAr ? 'تم إصلاحها' : 'FIXED'}: {audit.regressionDiff.fixed.length}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500 dark:text-rose-300 font-bold">
                        🆕 {isAr ? 'جديدة' : 'NEW'}: {audit.regressionDiff.newFindings.length}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 font-bold">
                        ⚠️ {isAr ? 'مستمرة' : 'PERSISTENT'}: {audit.regressionDiff.persistent.length}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-800 dark:text-white font-bold">
                        Δ Score: {audit.regressionDiff.scoreDelta >= 0 ? `+${audit.regressionDiff.scoreDelta}` : audit.regressionDiff.scoreDelta}
                      </span>
                    </div>
                  </div>
                )}

                {/* OWASP Top 10 (2021) Visual Coverage Matrix */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700 dark:text-cyan-300 flex items-center gap-1.5">
                    <Layers className="w-4 h-4" />
                    <span>{isAr ? 'مصفوفة تغطية معايير OWASP Top 10 (2021)' : 'OWASP Top 10 (2021) Compliance Matrix'}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(audit.owaspMatrix || []).map((o) => (
                      <div
                        key={o.id}
                        className={`rounded-xl border p-2.5 text-xs ${
                          o.status === 'fail'
                            ? 'border-rose-500/40 bg-rose-500/10'
                            : o.status === 'warning'
                              ? 'border-amber-500/40 bg-amber-500/10'
                              : 'border-emerald-500/30 bg-emerald-500/[0.06]'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                          <span className="text-slate-900 dark:text-white">{o.id}</span>
                          {o.status === 'pass' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <AlertTriangle className={`w-3.5 h-3.5 ${o.status === 'fail' ? 'text-rose-400' : 'text-amber-400'}`} />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-1">
                          {isAr ? o.nameAr : o.nameEn}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                          {o.findingsCount === 0 ? (isAr ? 'سليم' : 'Clean') : `${o.findingsCount} • CVSS ${o.maxCvss}`}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Independent DNS & Email Authenticity Forensics (Target vs Root) */}
                {audit.dnsEmailAudit?.domains?.target && (
                  <div className="space-y-2.5 pt-3 border-t border-slate-200/70 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-700 dark:text-cyan-300">
                        {isAr
                          ? 'الأدلة المستقلة لسجلات DNS والبريد (النطاق الفرعي مقابل الرئيسي)'
                          : 'Independent DNS & Email Authenticity Evidence (Subdomain vs Root)'}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500" dir="ltr">
                        {audit.dnsEmailAudit.dataSource?.resolver || 'Node.js DNS'} • {audit.dnsEmailAudit.checkedAt}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5" dir="ltr">
                      {[
                        { label: isAr ? 'النطاق المستهدف (Target)' : 'Target Domain', data: audit.dnsEmailAudit.domains.target },
                        audit.dnsEmailAudit.domains.root &&
                        audit.dnsEmailAudit.domains.root.domain !== audit.dnsEmailAudit.domains.target.domain
                          ? { label: isAr ? 'النطاق الرئيسي (Apex/Root)' : 'Apex / Root Domain', data: audit.dnsEmailAudit.domains.root }
                          : null
                      ]
                        .filter(Boolean)
                        .map(({ label, data }) => (
                          <div
                            key={data.domain}
                            className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-black/30 p-3 font-mono text-[11px] space-y-1 text-slate-700 dark:text-slate-300"
                          >
                            <div className="font-bold text-cyan-600 dark:text-cyan-300">
                              {label}: {data.domain}
                            </div>
                            <div>TXT ({data.txt?.status}): {data.txt?.records?.length ? data.txt.records.join(' | ') : 'None'}</div>
                            <div>SPF: {data.spf?.present ? `${data.spf.record} (${data.spf.strength})` : 'Not present'}</div>
                            <div>
                              MX ({data.mx?.status}):{' '}
                              {data.mx?.records?.length ? data.mx.records.map((m) => `${m.priority} ${m.exchange}`).join(', ') : 'None'}
                            </div>
                            <div>DMARC ({data.dmarc?.status}): {data.dmarc?.record || 'Not present'}</div>
                            <div>
                              DKIM ({data.dkim?.checkedSelectors?.length || 0} selectors):{' '}
                              {data.dkim?.observed?.length
                                ? data.dkim.observed.map((d) => d.fqdn).join(', ')
                                : 'None observed (non-exhaustive)'}
                            </div>
                          </div>
                        ))}
                    </div>
                    {audit.dnsEmailAudit.effectiveDmarc && (
                      <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/[0.04] rounded-lg px-3 py-1.5" dir="ltr">
                        Effective DMARC (RFC 7489):{' '}
                        {audit.dnsEmailAudit.effectiveDmarc.present
                          ? `${audit.dnsEmailAudit.effectiveDmarc.record} (from _dmarc.${audit.dnsEmailAudit.effectiveDmarc.sourceDomain}${
                              audit.dnsEmailAudit.effectiveDmarc.inherited ? ' — inherited' : ''
                            })`
                          : 'None'}
                      </div>
                    )}
                  </div>
                )}

                {/* Passive Certificate Transparency Subdomains (crt.sh) */}
                {audit.ctSubdomains?.subdomains?.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                    <div className="text-xs font-bold text-slate-700 dark:text-cyan-300">
                      {isAr
                        ? `النطاقات الفرعية المرصودة سلبياً من سجلات الشهادات العامة crt.sh (${audit.ctSubdomains.subdomains.length})`
                        : `Passive Certificate Transparency Subdomains (${audit.ctSubdomains.subdomains.length})`}
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto" dir="ltr">
                      {audit.ctSubdomains.subdomains.map((sub) => (
                        <span key={sub} className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                          {sub}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 14-Field Expert Finding Cards */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-[#00d2ff]" />
                    <span>
                      {isAr
                        ? `تقرير الملاحظات الاحترافي (${audit.findings.length})`
                        : `Expert Compliance Findings (${audit.findings.length})`}
                    </span>
                  </h3>
                </div>
                {audit.findings.length === 0 ? (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center text-sm font-bold text-emerald-600 dark:text-emerald-300">
                    {isAr ? 'ممتاز! لم يتم رصد أي ثغرات إعدادات في الفحص الدفاعي.' : 'Excellent! Zero misconfigurations detected.'}
                  </div>
                ) : (
                  audit.findings.map((f) => (
                    <ExpertFindingCard
                      key={f.id}
                      finding={f}
                      isAr={isAr}
                      onAskAi={handleAskAi}
                      aiAdvice={adviceMap[f.id]}
                      aiLoading={adviceLoadingId === f.id}
                    />
                  ))
                )}
              </div>

              {/* Informational / Advisory Observations (Separated from Confirmed Vulnerabilities) */}
              {Array.isArray(audit.observations) && audit.observations.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="font-display font-bold text-sm text-slate-700 dark:text-slate-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-sky-400" />
                    <span>
                      {isAr
                        ? `ملاحظات معلوماتية واستشارية (${audit.observations.length} — ليست ثغرات مؤكدة)`
                        : `Informational & Advisory Observations (${audit.observations.length} — Not Confirmed Vulnerabilities)`}
                    </span>
                  </h3>
                  {audit.observations.map((obs) => (
                    <div
                      key={obs.id}
                      className="rounded-2xl border border-sky-400/25 bg-sky-500/[0.05] p-4 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {isAr ? obs.title?.ar || obs.title?.en : obs.title?.en || obs.title?.ar}
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-600 dark:text-sky-300 font-mono text-[10px] font-bold">
                          {obs.confidence || 'Informational'} • CVSS {obs.cvssScore ?? '0.0'}
                        </span>
                      </div>
                      {obs.evidence && (
                        <pre className="p-2.5 rounded-xl bg-slate-900 text-cyan-200 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap" dir="ltr">
                          {obs.evidence}
                        </pre>
                      )}
                      {obs.remediation && (
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {isAr ? obs.remediation.ar || obs.remediation.en : obs.remediation.en || obs.remediation.ar}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Compact PostgreSQL Audit History Strip */}
          {history.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#081020] p-4 space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <History className="w-4 h-4 text-[#00d2ff]" />
                <span>{isAr ? 'سجل التدقيقات الاحترافية المحفوظة' : 'Saved Enterprise Audit History'}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {history.slice(0, 8).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setUrl(h.url)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-700 dark:text-slate-300 hover:border-cyan-400/50"
                  >
                    {h.hostname} • <strong className="text-cyan-500">{h.grade}</strong> ({h.findingsCount})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-MODE 2: 12-CLASS SAST SOURCE-CODE AUDITOR + AI AUTO-PATCH ==================== */}
      {subMode === 'sast' && (
        <div className="space-y-5">
          <form
            onSubmit={handleRunSast}
            className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#081020] p-5 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  className="w-40 rounded-xl bg-slate-100 dark:bg-[#050811] border border-slate-300 dark:border-white/15 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                  dir="ltr"
                />
                <select
                  value={codeLang}
                  onChange={(e) => setCodeLang(e.target.value)}
                  className="rounded-xl bg-slate-100 dark:bg-[#050811] border border-slate-300 dark:border-white/15 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                >
                  <option value="javascript">JavaScript / Node.js</option>
                  <option value="php">PHP</option>
                  <option value="python">Python</option>
                  <option value="sql">SQL</option>
                  <option value="html">HTML / Frontend</option>
                </select>

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 text-xs font-bold cursor-pointer hover:bg-cyan-500/20">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isAr ? 'رفع ملف كود' : 'Upload Code File'}</span>
                  <input type="file" accept=".js,.jsx,.ts,.tsx,.php,.py,.sql,.html,.env,.txt" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>

              <button
                type="button"
                onClick={() => {
                  setFileName('login.js');
                  setCodeLang('javascript');
                  setCode(DEMO_SAST_SNIPPET);
                }}
                className="px-3 py-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold hover:bg-amber-500/20"
              >
                {isAr ? 'تحميل مثال كود مصاب (SQLi + XSS)' : 'Load Demo Vulnerable Code'}
              </button>
            </div>

            <textarea
              rows={10}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              dir="ltr"
              placeholder={isAr ? '// الصق كود Node.js / PHP / Python / SQL هنا لفحصه واكتشاف الثغرات برقم السطر...' : '// Paste Node.js / PHP / Python / SQL code here...'}
              className="w-full rounded-xl bg-slate-950 border border-white/15 p-4 text-xs font-mono text-emerald-200 focus:outline-none focus:border-[#00d2ff]"
            />

            {sastErr && <div className="text-xs text-rose-400">{sastErr}</div>}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={sastLoading}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00d2ff] to-blue-600 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center gap-2 hover:brightness-110"
              >
                {sastLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{isAr ? 'فحص الكود واكتشاف الثغرات (12 فئة)' : 'Audit Code (12 Vulnerability Classes)'}</span>
              </button>

              {sastReport && sastReport.findings.length > 0 && (
                <button
                  type="button"
                  onClick={handleAiAutoPatch}
                  disabled={patchLoading}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center gap-2 hover:brightness-110"
                >
                  {patchLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>{isAr ? 'إعادة كتابة الكود بشكل آمن بالذكاء الاصطناعي (AI Auto-Patch)' : 'AI Auto-Patch Secure Code'}</span>
                </button>
              )}

              {sastReport && (
                <button
                  type="button"
                  onClick={() => downloadTextFile(`CyberShield-SAST-${sastReport.fileName}.md`, sastReport.markdownReport)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تصدير تقرير Markdown' : 'Export Markdown'}</span>
                </button>
              )}
            </div>
          </form>

          {patchedReply && (
            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/[0.06] p-5 space-y-2">
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-300 flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                <span>{isAr ? 'النسخة الآمنة المُصلَّحة بالذكاء الاصطناعي (AI Auto-Patch)' : 'AI Auto-Patched Secure Code'}</span>
              </div>
              <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed font-mono">
                {patchedReply}
              </div>
            </div>
          )}

          {sastReport && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-cyan-400/25 bg-white/95 dark:bg-[#081020] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex flex-col items-center justify-center">
                    <span className="font-display text-lg font-black text-slate-900 dark:text-white leading-none">{sastReport.grade}</span>
                    <span className="font-mono text-[9px] text-cyan-500">{sastReport.score}/100</span>
                  </div>
                  <div className="text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">{sastReport.fileName}</div>
                    <div className="text-slate-500 font-mono">
                      {sastReport.linesAnalyzed} lines • CRITICAL: {sastReport.counts.critical} • HIGH: {sastReport.counts.high} • MEDIUM: {sastReport.counts.medium}
                    </div>
                  </div>
                </div>
              </div>

              {sastReport.findings.length === 0 ? (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center text-sm font-bold text-emerald-600 dark:text-emerald-300">
                  {isAr ? 'ممتاز! لم يرصد فاحص SAST أي أنماط ثغرات برمجية خطرة في هذا الكود.' : 'Clean! Zero vulnerable patterns detected in this code.'}
                </div>
              ) : (
                sastReport.findings.map((f) => (
                  <ExpertFindingCard
                    key={f.id}
                    finding={f}
                    isAr={isAr}
                    onAskAi={handleAskAi}
                    aiAdvice={adviceMap[f.id]}
                    aiLoading={adviceLoadingId === f.id}
                  />
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

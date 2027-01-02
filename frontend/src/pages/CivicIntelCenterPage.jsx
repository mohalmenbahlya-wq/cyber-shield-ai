import React, { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  ShieldCheck,
  AlertTriangle,
  Database,
  RefreshCw,
  Play,
  Loader2,
  ExternalLink,
  Clock,
  CheckCircle2,
  FileCheck2,
  ChevronDown,
  ChevronUp,
  History,
  Radar
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const AGENT_BADGE = {
  ACTIVE: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45',
  CONNECTED: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45',
  IDLE: 'bg-slate-500/20 text-slate-300 border-slate-400/35',
  'WAITING FOR API': 'bg-amber-500/20 text-amber-200 border-amber-400/45',
  'RATE LIMITED': 'bg-amber-500/20 text-amber-200 border-amber-400/45',
  'SOURCE UNAVAILABLE': 'bg-orange-500/20 text-orange-200 border-orange-400/45',
  UNAVAILABLE: 'bg-orange-500/20 text-orange-200 border-orange-400/45',
  ERROR: 'bg-rose-500/20 text-rose-200 border-rose-400/45'
};

const INTEL_BADGE = {
  'OFFICIALLY CONFIRMED': 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
  'MULTI-SOURCE VERIFIED': 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50',
  DEVELOPING: 'bg-purple-500/20 text-purple-200 border-purple-400/45',
  UNVERIFIED: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
  'FALSE / CORRECTED': 'bg-rose-500/20 text-rose-200 border-rose-400/50'
};

function getAdminToken() {
  try {
    return sessionStorage.getItem('cs_admin_token') || '';
  } catch {
    return '';
  }
}

export function CivicIntelCenterPage() {
  const { lang, isAdmin } = useApp();
  const isAr = lang === 'ar';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [runningAll, setRunningAll] = useState(false);
  const [runningAgentId, setRunningAgentId] = useState('');
  const [syncingSourceId, setSyncingSourceId] = useState('');
  const [activeTab, setActiveTab] = useState('sources'); // sources | agents | warnings | vault | audit
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [expandedVaultId, setExpandedVaultId] = useState('');
  const [notice, setNotice] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/civic-intel/overview');
      const json = await res.json();
      if (json?.ok) setData(json);
    } catch {
      // non-fatal
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleRunFullCycle = async () => {
    const tok = getAdminToken();
    if (!tok) {
      setNotice(isAr ? 'يتطلب تشغيل الدورة الكاملة تسجيل دخول المدير/المالك.' : 'Admin/Owner authentication required to trigger orchestration.');
      return;
    }
    setRunningAll(true);
    setNotice('');
    try {
      const res = await fetch('/api/civic-intel/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ bypassCache: true })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setNotice(
        isAr
          ? `اكتملت دورة الوكلاء الـ 12: أُرشف ${json.result?.archivedCount ?? 0} سجلاً ورُصد ${json.result?.warningsCount ?? 0} تنبيه.`
          : `12-Agent Cycle Complete: ${json.result?.archivedCount ?? 0} records archived, ${json.result?.warningsCount ?? 0} warnings.`
      );
      await loadOverview();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setRunningAll(false);
    }
  };

  const handleRunSingleAgent = async (agentId) => {
    const tok = getAdminToken();
    if (!tok) return;
    setRunningAgentId(agentId);
    try {
      await fetch(`/api/civic-intel/agents/${encodeURIComponent(agentId)}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ bypassCache: true })
      });
      await loadOverview();
    } finally {
      setRunningAgentId('');
    }
  };

  const handleSyncSingleSource = async (sourceId) => {
    const tok = getAdminToken();
    if (!tok) return;
    setSyncingSourceId(sourceId);
    try {
      await fetch(`/api/civic-intel/sources/${encodeURIComponent(sourceId)}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ bypassCache: true })
      });
      await loadOverview();
    } finally {
      setSyncingSourceId('');
    }
  };

  const agents = data?.agents || [];
  const globalSources = data?.globalSources || data?.meta?.globalSources || [];
  const warnings = data?.warnings || [];
  const records = data?.records || [];
  const auditLogs = data?.auditLogs || [];
  const meta = data?.meta || {};
  const counts = meta.agentCounts || {};

  const filteredRecords = statusFilter === 'ALL' ? records : records.filter((r) => r.status === statusFilter);

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-[#060A1D] via-[#0C1130] to-[#120A28] p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 text-[10px] font-extrabold text-cyan-200 uppercase">
                <Cpu className="w-3 h-3" />
                <span>12-AGENT ORCHESTRATION ENGINE</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full border border-amber-400/40 bg-amber-500/15 text-[10px] font-extrabold text-amber-200 uppercase">
                ANTI-HALLUCINATION • EVIDENCE VAULT
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              {isAr ? 'غرفة الاستخبارات والإنذار المبكر (12 وكيلاً)' : '12-Agent Civic Safety & Intelligence Orchestrator'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl">
              {isAr
                ? 'منظومة استخباراتية موثقة بالأدلة تعتمد على 12 وكيلاً مستقلاً، تمنع الهلوسة وتكشف الأخبار المنقولة وتعرض الحالة التشغيلية الحقيقية لكل وكيل.'
                : 'Evidence-backed 12-agent orchestration system with anti-hallucination provenance guards, syndication origin detection, 5-factor source reliability, and honest operational telemetry.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={loadOverview}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-white hover:bg-white/15"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={handleRunFullCycle}
                disabled={runningAll}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 text-xs font-extrabold text-white hover:brightness-110 disabled:opacity-60"
              >
                {runningAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>{isAr ? 'تشغيل دورة الـ 12 وكيلاً الآن' : 'Run Full 12-Agent Cycle'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Honest Operational Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center font-mono text-xs">
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2.5">
            <div className="text-lg font-extrabold text-emerald-300">{counts.active ?? 0}</div>
            <div className="text-[10px] text-emerald-200">ACTIVE</div>
          </div>
          <div className="rounded-xl border border-slate-400/25 bg-white/[0.04] p-2.5">
            <div className="text-lg font-extrabold text-slate-200">{counts.idle ?? 0}</div>
            <div className="text-[10px] text-slate-400">IDLE</div>
          </div>
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5">
            <div className="text-lg font-extrabold text-amber-300">{counts.waitingForApi ?? 0}</div>
            <div className="text-[10px] text-amber-200">WAITING FOR API</div>
          </div>
          <div className="rounded-xl border border-orange-400/30 bg-orange-500/10 p-2.5">
            <div className="text-lg font-extrabold text-orange-300">{counts.sourceUnavailable ?? 0}</div>
            <div className="text-[10px] text-orange-200">SOURCE UNAVAILABLE</div>
          </div>
          <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-2.5">
            <div className="text-lg font-extrabold text-rose-300">{counts.error ?? 0}</div>
            <div className="text-[10px] text-rose-200">ERROR</div>
          </div>
        </div>

        {meta.lastCycle?.briefing && (
          <div className="rounded-2xl border border-purple-400/30 bg-black/35 p-3.5 text-xs text-cyan-100 leading-relaxed">
            <span className="font-bold text-amber-300">{isAr ? 'الملخص الموثق: ' : 'Grounded Briefing: '}</span>
            {isAr ? meta.lastCycle.briefing.ar : meta.lastCycle.briefing.en}
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2.5 text-xs text-cyan-100 font-semibold">
            {notice}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'sources', icon: Radar, label: isAr ? `مصادر البيانات الحقيقية (${globalSources.length})` : `REAL DATA SOURCES (${globalSources.length})` },
          { id: 'agents', icon: Cpu, label: isAr ? `الوكلاء الـ 12 (${agents.length})` : `12 Agents (${agents.length})` },
          { id: 'warnings', icon: AlertTriangle, label: isAr ? `الإنذار المبكر (${warnings.length})` : `Early Warnings (${warnings.length})` },
          { id: 'vault', icon: Database, label: isAr ? `خزنة الأدلة (${records.length})` : `Evidence Vault (${records.length})` },
          { id: 'audit', icon: History, label: isAr ? `سجل التدقيق (${auditLogs.length})` : `Audit Log (${auditLogs.length})` }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition ${
                active
                  ? 'bg-gradient-to-r from-cyan-500 to-purple-600 text-white shadow'
                  : 'bg-white/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 0: REAL DATA SOURCES PANEL (NASA FIRMS, USGS, GDELT, ACLED, EASA, CISA) */}
      {activeTab === 'sources' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {globalSources.map((src) => (
            <div key={src.id} className="rounded-2xl border border-slate-200/80 dark:border-cyan-400/20 bg-white/95 dark:bg-[#070C1F] p-4 space-y-3 shadow-lg flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <a
                      href={src.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-sm text-slate-900 dark:text-white hover:text-cyan-400 inline-flex items-center gap-1"
                    >
                      <span>{src.name}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {(src.channels || []).map((ch) => (
                        <span key={ch} className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-400/30 text-[9px] font-mono text-purple-300">
                          {ch}
                        </span>
                      ))}
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full border text-[9px] font-extrabold whitespace-nowrap ${AGENT_BADGE[src.connectionStatus] || AGENT_BADGE.IDLE}`}>
                    {src.connectionStatus}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{src.purpose}</p>

                <div className="rounded-xl bg-slate-100 dark:bg-black/35 p-2.5 text-[11px] font-mono space-y-1" dir="ltr">
                  <div className="text-cyan-300">API: <span className="text-slate-300">{src.apiAvailability}</span></div>
                  <div className="text-slate-400">
                    Last Update: <span className="text-white">{src.lastSuccessfulUpdate ? new Date(src.lastSuccessfulUpdate).toLocaleString() : 'Not synced yet'}</span>
                  </div>
                  {src.latestCollectedRecord ? (
                    <a
                      href={src.latestCollectedRecord.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-emerald-300 hover:underline truncate"
                      title={src.latestCollectedRecord.title}
                    >
                      Latest: {src.latestCollectedRecord.title}
                    </a>
                  ) : (
                    <div className="text-slate-500">Latest: None collected yet</div>
                  )}
                  {src.errorStatus && (
                    <div className="text-rose-300 break-words">Error: {src.errorStatus}</div>
                  )}
                </div>

                <div className="text-[10px] text-amber-300/90 leading-relaxed">
                  {src.dataFreshnessNote}
                </div>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  disabled={syncingSourceId === src.id}
                  onClick={() => handleSyncSingleSource(src.id)}
                  className="w-full py-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-[11px] font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {syncingSourceId === src.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                  <span>{isAr ? 'فحص ومزامنة المصدر' : 'Sync Source Now'}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 1: 12-AGENT OPERATIONAL TRANSPARENCY MATRIX */}
      {activeTab === 'agents' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {agents.map((ag) => (
            <div key={ag.id} className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#070C1F] p-4 space-y-2.5 shadow-lg">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-mono text-purple-400 font-bold">AGENT #{String(ag.order).padStart(2, '0')} • {ag.scheduleMinutes}m</div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">{isAr ? ag.nameAr : ag.nameEn}</h3>
                </div>
                <span className={`px-2 py-0.5 rounded-full border text-[9px] font-extrabold whitespace-nowrap ${AGENT_BADGE[ag.status] || AGENT_BADGE.IDLE}`}>
                  {ag.status}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{isAr ? ag.responsibilityAr : ag.responsibilityEn}</p>
              <div className="rounded-xl bg-slate-100 dark:bg-black/35 p-2.5 text-[11px] font-mono text-slate-600 dark:text-cyan-200/90 space-y-1" dir="ltr">
                <div className="truncate">{ag.detail}</div>
                <div className="text-[10px] text-slate-400 flex justify-between">
                  <span>Processed: {ag.itemsProcessed}</span>
                  <span>{ag.lastDurationMs !== null ? `${ag.lastDurationMs}ms` : 'Never run'}</span>
                </div>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  disabled={runningAgentId === ag.id}
                  onClick={() => handleRunSingleAgent(ag.id)}
                  className="w-full py-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-[11px] font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {runningAgentId === ag.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                  <span>{isAr ? 'تشغيل هذا الوكيل' : 'Run Agent'}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: CIVILIAN SAFETY EARLY WARNING ENGINE */}
      {activeTab === 'warnings' && (
        <div className="space-y-3.5">
          {warnings.length === 0 ? (
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-6 text-center text-sm text-emerald-300">
              {isAr
                ? 'لا توجد تحذيرات إنذار مبكر نشطة حالياً بناءً على المصادر المفحوصة.'
                : 'No active civilian safety early warnings detected from currently verified sources.'}
            </div>
          ) : (
            warnings.map((w) => (
              <div key={w.id} className="rounded-2xl border border-amber-400/40 bg-[#080D22] p-5 space-y-3 text-xs sm:text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-amber-400" />
                    <span className="font-extrabold text-white">{w.id}</span>
                    <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${INTEL_BADGE[w.status] || ''}`}>{w.status}</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Last Checked: {new Date(w.lastCheckedAt).toLocaleString()}
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-black/35 p-3 space-y-1">
                    <div className="text-[11px] font-bold text-cyan-300 uppercase">{isAr ? 'ما تم رصده (What Was Detected)' : 'What Was Detected'}</div>
                    <p className="text-slate-200">{w.whatWasDetected}</p>
                  </div>
                  <div className="rounded-xl bg-black/35 p-3 space-y-1">
                    <div className="text-[11px] font-bold text-amber-300 uppercase">{isAr ? 'لماذا يهم السلامة المدنية (Why It Matters)' : 'Why It Matters'}</div>
                    <p className="text-slate-200">{w.whyItMatters}</p>
                  </div>
                  <div className="rounded-xl bg-black/35 p-3 space-y-1">
                    <div className="text-[11px] font-bold text-purple-300 uppercase">{isAr ? 'ما يزال غير مؤكد (What Remains Uncertain)' : 'What Remains Uncertain'}</div>
                    <p className="text-slate-300">{w.whatRemainsUncertain}</p>
                  </div>
                  <div className="rounded-xl bg-black/35 p-3 space-y-1">
                    <div className="text-[11px] font-bold text-emerald-300 uppercase">{isAr ? 'المصادر الداعمة (Supporting Sources)' : 'Supporting Sources'}</div>
                    <ul className="space-y-1 font-mono text-[11px]" dir="ltr">
                      {(w.supportingSources || []).map((s, idx) => (
                        <li key={idx}>
                          <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-cyan-300 hover:underline inline-flex items-center gap-1">
                            <span>{s.name}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: IMMUTABLE EVIDENCE VAULT */}
      {activeTab === 'vault' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {['ALL', 'OFFICIALLY CONFIRMED', 'MULTI-SOURCE VERIFIED', 'DEVELOPING', 'UNVERIFIED', 'FALSE / CORRECTED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl font-bold border text-[11px] ${
                  statusFilter === st ? 'bg-cyan-500 text-slate-950 border-cyan-400' : 'bg-white/[0.04] border-white/10 text-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredRecords.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-xs text-slate-400">
              {isAr ? 'لا توجد سجلات في خزنة الأدلة بهذا التصنيف بعد.' : 'No Evidence Vault records match this classification yet.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((rec) => {
                const open = expandedVaultId === rec.id;
                return (
                  <div key={rec.id} className="rounded-2xl border border-white/10 bg-[#070C1F] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedVaultId(open ? '' : rec.id)}
                      className="w-full p-4 flex items-start justify-between gap-3 text-start hover:bg-white/[0.02]"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${INTEL_BADGE[rec.status] || ''}`}>
                            {rec.status}
                          </span>
                          <span className="text-[11px] font-mono text-cyan-300">Reliability: {rec.reliabilityScore}/100</span>
                          <span className="text-[11px] font-mono text-slate-400">Independent Sources: {rec.independentSourceCount}</span>
                          {rec.syndicatedExcludedCount > 0 && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                              {rec.syndicatedExcludedCount} syndicated copy excluded
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-sm text-white">{rec.title}</div>
                        <div className="text-xs text-slate-400 line-clamp-2">{rec.extractedEvidence}</div>
                      </div>
                      {open ? <ChevronUp className="w-4 h-4 text-cyan-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
                    </button>

                    {open && (
                      <div className="px-4 pb-4 pt-2 border-t border-white/10 space-y-3 text-xs font-mono" dir="ltr">
                        <div className="grid sm:grid-cols-2 gap-2 text-[11px] text-slate-300">
                          <div>Vault ID: <span className="text-cyan-300">{rec.id}</span></div>
                          <div>SHA-256: <span className="text-purple-300">{rec.evidenceSha256?.slice(0, 24)}…</span></div>
                          <div>Published: <span className="text-white">{rec.publishedAt || 'Not provided'}</span></div>
                          <div>Retrieved: <span className="text-emerald-300">{rec.retrievedAt}</span></div>
                        </div>
                        {rec.originalUrl && (
                          <a href={rec.originalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-cyan-300 hover:underline break-all">
                            <span>Original URL: {rec.originalUrl}</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                        )}
                        <div className="rounded-xl bg-black/40 p-3 space-y-1">
                          <div className="text-amber-300 font-bold">Verification History ({rec.verificationHistory?.length || 0})</div>
                          {(rec.verificationHistory || []).map((v, i) => (
                            <div key={i} className="text-[11px] text-slate-300">
                              [{v.checkedAt}] {v.status} — {v.rationale}
                            </div>
                          ))}
                        </div>
                        <div className="rounded-xl bg-black/40 p-3 space-y-1">
                          <div className="text-purple-300 font-bold">Change History ({rec.changeHistory?.length || 0})</div>
                          {(rec.changeHistory || []).map((c, i) => (
                            <div key={i} className="text-[11px] text-slate-300">
                              [{c.changedAt}] {c.actor}: {c.field} ({String(c.previousValue)} → {String(c.newValue)}) — {c.note}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: AUDIT LOG */}
      {activeTab === 'audit' && (
        <div className="rounded-2xl border border-white/10 bg-[#070C1F] p-4 space-y-2 font-mono text-[11px]" dir="ltr">
          {auditLogs.length === 0 ? (
            <div className="text-slate-400 text-center py-6">No audit entries yet.</div>
          ) : (
            auditLogs.map((a) => (
              <div key={a.id} className="p-2.5 rounded-xl bg-black/35 border border-white/5 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="text-emerald-300 font-bold">[{a.action}]</span> <span className="text-amber-300">{a.actor}</span> → <span className="text-cyan-200">{a.targetId}</span>
                  <div className="text-slate-400">{a.details}</div>
                </div>
                <div className="text-slate-400 text-[10px]">{new Date(a.createdAt).toLocaleString()}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

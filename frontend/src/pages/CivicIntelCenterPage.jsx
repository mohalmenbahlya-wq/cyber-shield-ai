import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Database,
  RefreshCw,
  Play,
  Loader2,
  ExternalLink,
  Clock,
  ChevronDown,
  ChevronUp,
  History,
  Radar,
  X,
  Sparkles
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SwarmAgentIcon, IraqiEagleCrest } from '../components/swarm/SwarmAgentIcons';

// =========================================================================
// غرفة الاستخبارات والإنذار المبكر — GLOBAL INTELLIGENCE SWARM X (عربي بالكامل RTL)
// جميع البطاقات الـ 12 مربوطة بالوكلاء الحقيقيين الـ 12 والمصادر الستة دون أي تزييف
// =========================================================================

const SWARM_12_AR_PROFILES = [
  {
    key: 'world_watch',
    order: 1,
    name: 'مراقب العالم',
    shortDesc: 'رصد الزلازل والأحداث العالمية',
    backendAgentId: 'agent-02-seismic-weather',
    sourceIds: ['usgs', 'gdelt'],
    categories: ['seismic_hazard', 'global_event_news'],
    mission: 'يراقب النشاط الزلزالي العالمي والتحذيرات الدولية الكبرى ذات الأثر المباشر على السلامة العامة.',
    monitors: 'بيانات الزلازل الرسمية من USGS وتدفق الأخبار والأحداث العالمية من GDELT.'
  },
  {
    key: 'middle_east',
    order: 2,
    name: 'استخبارات الشرق الأوسط',
    shortDesc: 'متابعة الاستقرار والتقارير الإقليمية',
    backendAgentId: 'agent-01-official-feeds',
    sourceIds: ['gdelt', 'acled'],
    categories: ['global_event_news', 'documented_conflict', 'humanitarian_advisory'],
    mission: 'يتابع التطورات الإقليمية الموثقة والأحداث العابرة للحدود والتقارير الإنسانية في الشرق الأوسط.',
    monitors: 'قاعدة ACLED للأحداث الموثقة، وتقارير GDELT الإقليمية، ونشرات الأمم المتحدة.'
  },
  {
    key: 'iraq_intel',
    order: 3,
    name: 'استخبارات العراق',
    shortDesc: 'رصد المحافظات والسلامة المدنية',
    backendAgentId: 'agent-01-official-feeds',
    sourceIds: ['acled', 'gdelt', 'usgs'],
    categories: ['humanitarian_advisory', 'documented_conflict', 'seismic_hazard'],
    mission: 'يوفر وعياً استخباراتياً وطنياً مركزاً حول المحافظات العراقية والبنية التحتية والسلامة المدنية.',
    monitors: 'تقارير UN OCHA ReliefWeb عن العراق، وبيانات ACLED وGDELT والنشاط الزلزالي الإقليمي.'
  },
  {
    key: 'aviation',
    order: 4,
    name: 'مراقب الطيران',
    shortDesc: 'نشرات سلامة الطيران والمجال الجوي',
    backendAgentId: 'agent-02-seismic-weather',
    sourceIds: ['easa'],
    categories: ['aviation_safety'],
    mission: 'يتتبع نشرات سلامة الطيران المدني الرسمية وتحذيرات مناطق النزاع الجوي (CZIB).',
    monitors: 'التغذية الرسمية لمنشورات السلامة لوكالة سلامة الطيران الأوروبية EASA.'
  },
  {
    key: 'official_sources',
    order: 5,
    name: 'مراقب المصادر الرسمية',
    shortDesc: 'البيانات الأممية والحكومية الموثقة',
    backendAgentId: 'agent-01-official-feeds',
    sourceIds: ['usgs', 'easa', 'cisa'],
    categories: ['humanitarian_advisory', 'cyber_infrastructure', 'aviation_safety'],
    mission: 'يجمع البيانات الأولية الصادرة مباشرة من الوكالات الرسمية والأممية عالية الموثوقية.',
    monitors: 'مصادر UN OCHA ReliefWeb وUSGS وEASA وCISA الرسمية.'
  },
  {
    key: 'satellite',
    order: 6,
    name: 'استخبارات الأقمار الصناعية',
    shortDesc: 'رصد الحرارة والحرائق عبر الأقمار',
    backendAgentId: 'agent-02-seismic-weather',
    sourceIds: ['nasa_firms'],
    categories: ['satellite_thermal'],
    mission: 'يرصد البؤر الحرارية الشاذة ومؤشرات الحرائق فوق العراق والمنطقة عبر الأقمار الصناعية.',
    monitors: 'بيانات NASA FIRMS لأقمار VIIRS شبه اللحظية (تتطلب مفتاح NASA_FIRMS_MAP_KEY).'
  },
  {
    key: 'social_signal',
    order: 7,
    name: 'مراقب الإشارات الاجتماعية',
    shortDesc: 'متابعة الأخبار والإشارات الرقمية',
    backendAgentId: 'agent-04-news-wire',
    sourceIds: ['gdelt'],
    categories: ['public_news', 'global_event_news'],
    mission: 'يرصد الإشارات الرقمية ووكالات الأخبار العامة المفتوحة دون تمرير أي ادعاءات غير موثقة.',
    monitors: 'واجهة الأخبار المربوطة (GNews / NewsAPI) وفهرس التغطية الرقمية العالمي GDELT.'
  },
  {
    key: 'threat_intel',
    order: 8,
    name: 'استخبارات التهديدات',
    shortDesc: 'تحذيرات الثغرات والبنية التحتية',
    backendAgentId: 'agent-03-cyber-advisories',
    sourceIds: ['cisa'],
    categories: ['cyber_infrastructure'],
    mission: 'يرصد الثغرات السيبرانية المستغلة فعلياً والتي قد تهدد المستشفيات والاتصالات والبنية التحتية.',
    monitors: 'كتالوج CISA KEV الرسمي للثغرات المستغلة فعلياً.'
  },
  {
    key: 'early_signal',
    order: 9,
    name: 'كاشف الإشارات المبكرة',
    shortDesc: 'رصد بوادر مخاطر السلامة المدنية',
    backendAgentId: 'agent-10-early-warning',
    sourceIds: ['usgs', 'nasa_firms', 'easa'],
    categories: ['multi_source_early_signal', 'seismic_hazard', 'aviation_safety'],
    mission: 'يدمج المؤشرات من عدة مصادر مستقلة لكشف بوادر المخاطر المبكرة، ولا يعرض أي إشارة مبكرة كحدث مؤكد.',
    monitors: 'تزامن بيانات الأقمار الصناعية والزلازل والطيران والنشرات الرسمية.'
  },
  {
    key: 'verification',
    order: 10,
    name: 'محرك التحقق من المعلومات',
    shortDesc: 'التصنيف الخماسي ومنع الهلوسة',
    backendAgentId: 'agent-07-fact-verification',
    sourceIds: [],
    categories: [],
    mission: 'يطبق التصنيفات الخمسة الصارمة، ويمنع الهلوسة أو اختلاق المصادر، ويحفظ السجل في خزنة الأدلة.',
    monitors: 'وكلاء التحقق ومنع الهلوسة وخزنة الأدلة (07 و08 و09) وتاريخ التعديلات الكامل.'
  },
  {
    key: 'ai_correlation',
    order: 11,
    name: 'محرك الربط والتحليل الذكي',
    shortDesc: 'كشف النسخ المنقولة وتقييم الموثوقية',
    backendAgentId: 'agent-05-dedup-syndication',
    sourceIds: [],
    categories: [],
    mission: 'يزيل التكرار ويمنع احتساب الأخبار المنقولة عن نفس الوكالة كتأكيد مستقل، ويقيّم المصادر بـ 5 معايير.',
    monitors: 'وكلاء إزالة التكرار وكشف النقل وتقييم موثوقية المصادر (05 و06).'
  },
  {
    key: 'reporter',
    order: 12,
    name: 'محرر التقارير الاستخباراتية',
    shortDesc: 'صياغة الملخصات الموثقة بالأدلة',
    backendAgentId: 'agent-11-synthesis-briefing',
    sourceIds: [],
    categories: [],
    mission: 'ينتج ملخصات استخباراتية مرتبطة حصراً بمعرفات خزنة الأدلة، ويراقب صحة تشغيل جميع الوكلاء الـ 12.',
    monitors: 'وكلاء الصياغة الموثقة والمراقبة التشغيلية والجدولة (11 و12).'
  }
];

// تحويل حالات التشغيل التقنية إلى التسميات العربية الست المطلوبة بدقة
function toArabicOperationalState(rawState, isUpdating = false) {
  if (isUpdating) {
    return {
      label: 'جارٍ تحديث البيانات',
      dot: 'bg-cyan-400 animate-ping',
      pill: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
    };
  }
  switch (rawState) {
    case 'ACTIVE':
    case 'CONNECTED':
      return {
        label: 'يعمل الآن',
        dot: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
        pill: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45'
      };
    case 'WAITING FOR API':
      return {
        label: 'بانتظار مفتاح API',
        dot: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]',
        pill: 'bg-amber-500/20 text-amber-200 border-amber-400/45'
      };
    case 'SOURCE UNAVAILABLE':
    case 'UNAVAILABLE':
    case 'RATE LIMITED':
      return {
        label: 'المصدر غير متاح',
        dot: 'bg-orange-400',
        pill: 'bg-orange-500/20 text-orange-200 border-orange-400/45'
      };
    case 'ERROR':
      return {
        label: 'خطأ في الاتصال',
        dot: 'bg-rose-500 shadow-[0_0_8px_#f43f5e]',
        pill: 'bg-rose-500/20 text-rose-200 border-rose-400/45'
      };
    default:
      return {
        label: 'متوقف',
        dot: 'bg-slate-400',
        pill: 'bg-slate-500/20 text-slate-300 border-slate-400/35'
      };
  }
}

const INTEL_STATUS_AR = {
  'OFFICIALLY CONFIRMED': { label: 'مؤكد رسمياً', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50' },
  'MULTI-SOURCE VERIFIED': { label: 'موثق من عدة مصادر', cls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50' },
  DEVELOPING: { label: 'قيد التطور', cls: 'bg-purple-500/20 text-purple-200 border-purple-400/45' },
  UNVERIFIED: { label: 'غير مؤكد', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/45' },
  'FALSE / CORRECTED': { label: 'خاطئ / تم تصحيحه', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/50' }
};

function getAdminToken() {
  try {
    return sessionStorage.getItem('cs_admin_token') || '';
  } catch {
    return '';
  }
}

export function CivicIntelCenterPage() {
  const { isAdmin } = useApp();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [runningAll, setRunningAll] = useState(false);
  const [runningAgentId, setRunningAgentId] = useState('');
  const [syncingSourceId, setSyncingSourceId] = useState('');
  const [activeTab, setActiveTab] = useState('swarm'); // swarm | sources | warnings | vault | audit
  const [selectedProfile, setSelectedProfile] = useState(null);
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
      setNotice('يتطلب تشغيل دورة الوكلاء تسجيل دخول المدير أو المالك.');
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
        `اكتملت دورة الوكلاء الـ 12 بنجاح: تمت أرشفة ${json.result?.archivedCount ?? 0} سجلاً موثقاً ورصد ${json.result?.warningsCount ?? 0} إشارة/تحذير.`
      );
      await loadOverview();
    } catch (err) {
      setNotice(`تعذر تشغيل الدورة: ${err.message}`);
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

  const agentsById = useMemo(() => Object.fromEntries(agents.map((a) => [a.id, a])), [agents]);
  const sourcesById = useMemo(() => Object.fromEntries(globalSources.map((s) => [s.id, s])), [globalSources]);

  const resolveRawStatus = (profile) => {
    if (profile.key === 'satellite' && sourcesById.nasa_firms) {
      return sourcesById.nasa_firms.connectionStatus;
    }
    if (profile.key === 'aviation' && sourcesById.easa) {
      return sourcesById.easa.connectionStatus;
    }
    return agentsById[profile.backendAgentId]?.status || 'IDLE';
  };

  const isProfileUpdating = (profile) =>
    runningAll ||
    runningAgentId === profile.backendAgentId ||
    profile.sourceIds.some((sid) => syncingSourceId === sid);

  const filteredRecords = statusFilter === 'ALL' ? records : records.filter((r) => r.status === statusFilter);

  const selectedAgentRuntime = selectedProfile ? agentsById[selectedProfile.backendAgentId] : null;
  const selectedSources = selectedProfile ? selectedProfile.sourceIds.map((id) => sourcesById[id]).filter(Boolean) : [];
  const selectedResults = useMemo(() => {
    if (!selectedProfile) return [];
    if (selectedProfile.categories.length === 0) return records.slice(0, 5);
    return records.filter((r) => selectedProfile.categories.includes(r.category)).slice(0, 5);
  }, [selectedProfile, records]);

  return (
    <div dir="rtl" className="space-y-6">
      {/* الترويسة السيادية لغرفة الاستخبارات مع هوية النسر العراقي */}
      <div className="relative rounded-3xl border border-amber-400/35 bg-[#040717] bg-gradient-to-br from-[#060B22] via-[#0B0E2C] to-[#140929] p-5 sm:p-6 shadow-[0_24px_70px_-20px_rgba(0,210,255,0.28)] overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_50%_60%_at_85%_20%,rgba(0,210,255,0.15),transparent_70%),radial-gradient(ellipse_45%_55%_at_15%_30%,rgba(168,85,247,0.2),transparent_70%)]"
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-1 rounded-2xl bg-gradient-to-br from-amber-400/25 via-purple-500/20 to-cyan-500/20 border border-amber-400/50 shadow-[0_0_24px_rgba(245,158,11,0.3)] shrink-0">
              <IraqiEagleCrest className="w-12 h-12 sm:w-14 sm:h-14" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-extrabold text-amber-300 tracking-wide">
                  غرفة القيادة الاستخباراتية العالمية • SWARM X
                </span>
                <span className="px-2.5 py-0.5 rounded-full border border-cyan-400/35 bg-cyan-500/15 text-[10px] font-bold text-cyan-200">
                  12 وكيلاً ذكياً • 6 مصادر حقيقية
                </span>
              </div>
              <h1 className="font-display text-xl sm:text-3xl font-black bg-gradient-to-l from-white via-cyan-200 to-amber-200 bg-clip-text text-transparent mt-0.5">
                غرفة الاستخبارات والإنذار المبكر
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* مؤشرات حالة سريعة ومختصرة */}
            <div className="hidden sm:flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-black/45 border border-white/10 text-xs font-bold">
              <span className="text-emerald-300">{counts.active ?? 0} يعمل الآن</span>
              <span className="text-slate-600">|</span>
              <span className="text-amber-300">{counts.waitingForApi ?? 0} بانتظار API</span>
              <span className="text-slate-600">|</span>
              <span className="text-cyan-300">{records.length} دليل محفوظ</span>
            </div>

            <button
              type="button"
              onClick={loadOverview}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-cyan-200 hover:border-cyan-400/50 text-xs font-bold transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={handleRunFullCycle}
                disabled={runningAll}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 text-slate-950 font-extrabold text-xs shadow-[0_0_24px_rgba(245,158,11,0.35)] hover:brightness-110 disabled:opacity-60 transition"
              >
                {runningAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>{runningAll ? 'جارٍ تحديث البيانات...' : 'تشغيل الوكلاء الـ 12 الآن'}</span>
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div className="relative z-10 mt-4 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2.5 text-xs text-cyan-100 font-bold">
            {notice}
          </div>
        )}
      </div>

      {/* شريط التبويبات العربي النظيف */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'swarm', icon: Sparkles, label: 'الوكلاء الاثنا عشر (12)' },
          { id: 'sources', icon: Radar, label: `مصادر البيانات الحقيقية (${globalSources.length})` },
          { id: 'warnings', icon: AlertTriangle, label: `الإشارات المبكرة والتحذيرات (${warnings.length})` },
          { id: 'vault', icon: Database, label: `خزنة الأدلة الموثقة (${records.length})` },
          { id: 'audit', icon: History, label: `سجل التدقيق (${auditLogs.length})` }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                active
                  ? 'bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 text-white shadow-[0_0_20px_rgba(0,210,255,0.28)]'
                  : 'bg-[#070C1F]/85 border border-white/10 text-slate-300 hover:border-amber-400/45 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== الشبكة الرئيسية: 12 أيقونة ثلاثية الأبعاد فخمة بدون ازدحام نصوص ==================== */}
      {activeTab === 'swarm' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {SWARM_12_AR_PROFILES.map((profile) => {
            const rawStatus = resolveRawStatus(profile);
            const updating = isProfileUpdating(profile);
            const st = toArabicOperationalState(rawStatus, updating);
            return (
              <button
                key={profile.key}
                type="button"
                onClick={() => setSelectedProfile(profile)}
                className="group relative rounded-3xl border border-cyan-400/20 hover:border-amber-400/65 bg-gradient-to-b from-[#0A102B]/90 via-[#070B1E]/95 to-[#040614]/95 backdrop-blur-2xl p-4 sm:p-5 flex flex-col items-center text-center gap-2.5 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.85)] hover:shadow-[0_20px_55px_-14px_rgba(168,85,247,0.45)] hover:-translate-y-1.5 active:scale-[0.98] transition-all duration-300 overflow-hidden"
              >
                {/* إضاءة هولوغرافية ناعمة عند المرور */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-[radial-gradient(circle_at_50%_20%,rgba(0,210,255,0.18),transparent_65%),radial-gradient(circle_at_80%_90%,rgba(245,158,11,0.15),transparent_55%)]"
                />

                {/* شريط علوي: رقم الوكيل + مؤشر الحالة الحقيقية */}
                <div className="relative z-10 w-full flex items-center justify-between gap-1 text-[10px]">
                  <span className="font-mono text-amber-300/85 font-bold">#{String(profile.order).padStart(2, '0')}</span>
                  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-bold ${st.pill}`}>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
                    <span className="truncate max-w-[110px]">{st.label}</span>
                  </span>
                </div>

                {/* الأيقونة ثلاثية الأبعاد الفخمة */}
                <div className="relative z-10 my-1 transform group-hover:scale-110 transition-transform duration-300 drop-shadow-[0_12px_24px_rgba(0,210,255,0.3)]">
                  <SwarmAgentIcon type={profile.key} className="w-20 h-20 sm:w-24 sm:h-24" />
                </div>

                {/* اسم الوكيل بالعربية + وصف قصير جداً فقط */}
                <div className="relative z-10 space-y-1">
                  <h2 className="font-display text-sm sm:text-base font-extrabold text-white group-hover:text-amber-200 transition-colors leading-snug">
                    {profile.name}
                  </h2>
                  <p className="text-[11px] text-cyan-200/80 leading-snug line-clamp-1">
                    {profile.shortDesc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* ==================== لوحة مصادر البيانات الحقيقية (6 مصادر) ==================== */}
      {activeTab === 'sources' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {globalSources.map((src) => {
            const st = toArabicOperationalState(src.connectionStatus, syncingSourceId === src.id);
            return (
              <div key={src.id} className="rounded-2xl border border-cyan-400/20 bg-[#070C1F]/95 backdrop-blur-xl p-4 space-y-3 shadow-xl flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <a href={src.website} target="_blank" rel="noopener noreferrer" className="font-bold text-sm text-white hover:text-cyan-300 inline-flex items-center gap-1.5">
                      <span>{src.name}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${st.pill}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                      <span>{st.label}</span>
                    </span>
                  </div>

                  <div className="rounded-xl bg-black/40 p-3 text-xs space-y-1.5">
                    <div className="text-slate-300">
                      <span className="text-cyan-300 font-bold">توفر الواجهة: </span>
                      <span>{src.apiAvailability}</span>
                    </div>
                    <div className="text-slate-300">
                      <span className="text-amber-300 font-bold">آخر تحديث ناجح: </span>
                      <span dir="ltr" className="font-mono text-[11px]">
                        {src.lastSuccessfulUpdate ? new Date(src.lastSuccessfulUpdate).toLocaleString('ar-IQ') : 'لم يُحدّث بعد'}
                      </span>
                    </div>
                    <div className="text-slate-300">
                      <span className="text-emerald-300 font-bold">أحدث سجل: </span>
                      {src.latestCollectedRecord ? (
                        <a href={src.latestCollectedRecord.url} target="_blank" rel="noopener noreferrer" className="text-cyan-200 hover:underline break-words">
                          {src.latestCollectedRecord.title}
                        </a>
                      ) : (
                        <span className="text-slate-500">لا توجد سجلات بعد</span>
                      )}
                    </div>
                    {src.errorStatus && (
                      <div className="text-rose-300 text-[11px]">
                        <span className="font-bold">تنبيه/خطأ: </span>
                        {src.errorStatus}
                      </div>
                    )}
                  </div>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    disabled={syncingSourceId === src.id}
                    onClick={() => handleSyncSingleSource(src.id)}
                    className="w-full py-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    {syncingSourceId === src.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    <span>فحص ومزامنة المصدر الآن</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== الإشارات المبكرة والتحذيرات ==================== */}
      {activeTab === 'warnings' && (
        <div className="space-y-3.5">
          {warnings.length === 0 ? (
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-6 text-center text-sm text-emerald-300">
              لا توجد إشارات مبكرة أو تحذيرات سلامة مدنية نشطة حالياً بناءً على المصادر المفحوصة.
            </div>
          ) : (
            warnings.map((w) => {
              const stInfo = INTEL_STATUS_AR[w.status] || { label: w.status, cls: 'bg-white/10 text-white' };
              return (
                <div key={w.id} className="rounded-2xl border border-amber-400/40 bg-[#070C1F] p-5 space-y-3 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <AlertTriangle className="w-5 h-5 text-amber-400" />
                      <span className="font-mono font-extrabold text-white">{w.id}</span>
                      {w.isEarlySignal && (
                        <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/45 text-purple-200 text-[10px] font-bold">
                          إشارة مبكرة (غير مؤكدة كحدث)
                        </span>
                      )}
                      <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${stInfo.cls}`}>{stInfo.label}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>آخر فحص: {new Date(w.lastCheckedAt).toLocaleString('ar-IQ')}</span>
                    </span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-black/40 p-3 space-y-1">
                      <div className="text-[11px] font-bold text-cyan-300">ما تم رصده</div>
                      <p className="text-slate-200">{w.whatWasDetected}</p>
                    </div>
                    <div className="rounded-xl bg-black/40 p-3 space-y-1">
                      <div className="text-[11px] font-bold text-amber-300">لماذا يهم السلامة المدنية</div>
                      <p className="text-slate-200">{w.whyItMatters}</p>
                    </div>
                    <div className="rounded-xl bg-black/40 p-3 space-y-1">
                      <div className="text-[11px] font-bold text-purple-300">ما يزال غير مؤكد</div>
                      <p className="text-slate-300">{w.whatRemainsUncertain}</p>
                    </div>
                    <div className="rounded-xl bg-black/40 p-3 space-y-1">
                      <div className="text-[11px] font-bold text-emerald-300">المصادر الداعمة</div>
                      <ul className="space-y-1 text-xs">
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
              );
            })
          )}
        </div>
      )}

      {/* ==================== خزنة الأدلة الموثقة ==================== */}
      {activeTab === 'vault' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              { id: 'ALL', label: 'الكل' },
              { id: 'OFFICIALLY CONFIRMED', label: 'مؤكد رسمياً' },
              { id: 'MULTI-SOURCE VERIFIED', label: 'موثق من عدة مصادر' },
              { id: 'DEVELOPING', label: 'قيد التطور' },
              { id: 'UNVERIFIED', label: 'غير مؤكد' },
              { id: 'FALSE / CORRECTED', label: 'خاطئ / تم تصحيحه' }
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-3 py-1.5 rounded-xl font-bold border text-[11px] ${
                  statusFilter === st.id ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-white/[0.04] border-white/10 text-slate-300'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {filteredRecords.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#070C1F] p-6 text-center text-xs text-slate-400">
              لا توجد سجلات في خزنة الأدلة بهذا التصنيف حالياً.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((rec) => {
                const open = expandedVaultId === rec.id;
                const stInfo = INTEL_STATUS_AR[rec.status] || { label: rec.status, cls: '' };
                return (
                  <div key={rec.id} className="rounded-2xl border border-white/10 bg-[#070C1F] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedVaultId(open ? '' : rec.id)}
                      className="w-full p-4 flex items-start justify-between gap-3 text-start hover:bg-white/[0.02]"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${stInfo.cls}`}>{stInfo.label}</span>
                          <span className="text-[11px] text-cyan-300 font-bold">الموثوقية: {rec.reliabilityScore}/100</span>
                          <span className="text-[11px] text-slate-400">المصادر المستقلة: {rec.independentSourceCount}</span>
                          {rec.syndicatedExcludedCount > 0 && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                              تم استبعاد {rec.syndicatedExcludedCount} نسخة منقولة
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-sm text-white">{rec.title}</div>
                        <div className="text-xs text-slate-400 line-clamp-2">{rec.extractedEvidence}</div>
                      </div>
                      {open ? <ChevronUp className="w-4 h-4 text-cyan-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
                    </button>

                    {open && (
                      <div className="px-4 pb-4 pt-2 border-t border-white/10 space-y-3 text-xs">
                        <div className="grid sm:grid-cols-2 gap-2 text-slate-300">
                          <div>معرّف الخزنة: <span className="font-mono text-cyan-300">{rec.id}</span></div>
                          <div>بصمة SHA-256: <span className="font-mono text-purple-300">{rec.evidenceSha256?.slice(0, 22)}…</span></div>
                          <div>تاريخ النشر: <span className="text-white">{rec.publishedAt ? new Date(rec.publishedAt).toLocaleString('ar-IQ') : 'غير مذكور'}</span></div>
                          <div>تاريخ الجلب: <span className="text-emerald-300">{new Date(rec.retrievedAt).toLocaleString('ar-IQ')}</span></div>
                        </div>
                        {rec.originalUrl && (
                          <a href={rec.originalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-cyan-300 hover:underline break-all font-mono text-[11px]" dir="ltr">
                            <span>{rec.originalUrl}</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                        )}
                        <div className="rounded-xl bg-black/40 p-3 space-y-1">
                          <div className="text-amber-300 font-bold">سجل التحقق ({rec.verificationHistory?.length || 0})</div>
                          {(rec.verificationHistory || []).map((v, i) => (
                            <div key={i} className="text-[11px] text-slate-300">
                              • [{new Date(v.checkedAt).toLocaleString('ar-IQ')}] {(INTEL_STATUS_AR[v.status]?.label) || v.status} — {v.rationale}
                            </div>
                          ))}
                        </div>
                        <div className="rounded-xl bg-black/40 p-3 space-y-1">
                          <div className="text-purple-300 font-bold">سجل التعديلات ({rec.changeHistory?.length || 0})</div>
                          {(rec.changeHistory || []).map((c, i) => (
                            <div key={i} className="text-[11px] text-slate-300">
                              • [{new Date(c.changedAt).toLocaleString('ar-IQ')}] {c.actor}: {c.note}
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

      {/* ==================== سجل التدقيق ==================== */}
      {activeTab === 'audit' && (
        <div className="rounded-2xl border border-white/10 bg-[#070C1F] p-4 space-y-2 text-xs">
          {auditLogs.length === 0 ? (
            <div className="text-slate-400 text-center py-6">لا توجد عمليات مسجلة في سجل التدقيق بعد.</div>
          ) : (
            auditLogs.map((a) => (
              <div key={a.id} className="p-3 rounded-xl bg-black/35 border border-white/5 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="text-emerald-300 font-bold font-mono">[{a.action}]</span>{' '}
                  <span className="text-amber-300 font-bold">{a.actor}</span> — <span className="text-slate-300">{a.details}</span>
                </div>
                <div className="text-slate-400 text-[11px] font-mono">{new Date(a.createdAt).toLocaleString('ar-IQ')}</div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ==================== نافذة تفاصيل الوكيل الأنيقة بالعربية (عند الضغط على أي أيقونة) ==================== */}
      {selectedProfile &&
        createPortal(
          <div
            dir="rtl"
            onClick={() => setSelectedProfile(null)}
            className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden rounded-3xl border border-amber-400/45 bg-gradient-to-b from-[#0A102B] via-[#06091B] to-[#040614] text-white shadow-[0_30px_100px_-15px_rgba(0,210,255,0.42)]"
            >
              {/* رأس النافذة */}
              {(() => {
                const st = toArabicOperationalState(resolveRawStatus(selectedProfile), isProfileUpdating(selectedProfile));
                return (
                  <div className="p-5 border-b border-purple-400/25 bg-gradient-to-l from-[#09122E] via-[#140B2E] to-[#08152B] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <SwarmAgentIcon type={selectedProfile.key} className="w-16 h-16 shrink-0" />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[11px] text-amber-300 font-bold">الوكيل #{String(selectedProfile.order).padStart(2, '0')}</span>
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${st.pill}`}>
                            <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                            <span>{st.label}</span>
                          </span>
                        </div>
                        <h2 className="font-display text-lg sm:text-xl font-black text-white truncate">{selectedProfile.name}</h2>
                        <div className="text-xs text-cyan-200/85">{selectedProfile.shortDesc}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedProfile(null)}
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 shrink-0"
                      aria-label="إغلاق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                );
              })()}

              {/* جسم النافذة */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs sm:text-sm">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 space-y-1">
                    <div className="text-[11px] font-bold text-amber-300">مهمة الوكيل</div>
                    <p className="text-slate-200 leading-relaxed">{selectedProfile.mission}</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5 space-y-1">
                    <div className="text-[11px] font-bold text-cyan-300">ماذا يراقب؟</div>
                    <p className="text-slate-200 leading-relaxed">{selectedProfile.monitors}</p>
                  </div>
                </div>

                {/* حالة التشغيل وآخر وقت تحديث والأخطاء */}
                <div className="rounded-2xl border border-cyan-400/20 bg-black/40 p-3.5 space-y-2 text-xs">
                  <div className="font-bold text-purple-300">حالة التشغيل الفعلية</div>
                  <div className="grid grid-cols-2 gap-2 text-slate-300">
                    <div>الحالة الآن: <span className="text-white font-bold">{toArabicOperationalState(resolveRawStatus(selectedProfile), isProfileUpdating(selectedProfile)).label}</span></div>
                    <div>العناصر المعالجة: <span className="text-emerald-300 font-bold">{selectedAgentRuntime?.itemsProcessed ?? 0}</span></div>
                    <div>آخر وقت للتحديث: <span className="text-cyan-200">{selectedAgentRuntime?.lastRunAt ? new Date(selectedAgentRuntime.lastRunAt).toLocaleString('ar-IQ') : 'لم يتم التشغيل بعد'}</span></div>
                    <div>مدة التنفيذ: <span className="text-amber-200 font-mono">{selectedAgentRuntime?.lastDurationMs !== null && selectedAgentRuntime?.lastDurationMs !== undefined ? `${selectedAgentRuntime.lastDurationMs}ms` : '—'}</span></div>
                  </div>
                  {selectedAgentRuntime?.lastError && (
                    <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 p-2.5 text-rose-200">
                      <span className="font-bold">الأخطاء والمشكلات: </span>
                      {selectedAgentRuntime.lastError}
                    </div>
                  )}
                </div>

                {/* المصادر المرتبطة به */}
                {selectedSources.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-amber-300">المصادر المرتبطة بهذا الوكيل</div>
                    <div className="grid gap-2">
                      {selectedSources.map((src) => {
                        const sst = toArabicOperationalState(src.connectionStatus, syncingSourceId === src.id);
                        return (
                          <div key={src.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-bold text-white">{src.name}</div>
                              <div className="text-[11px] text-slate-400">{src.apiAvailability}</div>
                              {src.errorStatus && <div className="text-[11px] text-rose-300 mt-0.5">{src.errorStatus}</div>}
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${sst.pill}`}>{sst.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* آخر النتائج الحقيقية */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-cyan-300">آخر النتائج الحقيقية ({selectedResults.length})</div>
                  {selectedResults.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/15 p-3.5 text-xs text-slate-400 text-center">
                      لا توجد نتائج مؤرشفة لهذا الوكيل بعد.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedResults.map((rec) => {
                        const stInfo = INTEL_STATUS_AR[rec.status] || { label: rec.status, cls: '' };
                        return (
                          <div key={rec.id} className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-1 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${stInfo.cls}`}>{stInfo.label}</span>
                              <span className="text-[10px] text-slate-400">{new Date(rec.retrievedAt).toLocaleString('ar-IQ')}</span>
                            </div>
                            <div className="font-bold text-white">{rec.title}</div>
                            {rec.originalUrl && (
                              <a href={rec.originalUrl} target="_blank" rel="noopener noreferrer" className="text-[11px] font-mono text-cyan-300 hover:underline inline-flex items-center gap-1 break-all" dir="ltr">
                                <span>{rec.originalUrl}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* أزرار التشغيل للمدير/المالك */}
              {isAdmin && (
                <div className="p-4 border-t border-white/10 bg-[#050816] flex flex-wrap items-center justify-end gap-2">
                  {selectedSources.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      disabled={syncingSourceId === src.id}
                      onClick={() => handleSyncSingleSource(src.id)}
                      className="px-3 py-2 rounded-xl border border-purple-400/40 bg-purple-500/15 text-purple-200 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {syncingSourceId === src.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      <span>مزامنة {src.name}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={runningAgentId === selectedProfile.backendAgentId}
                    onClick={() => handleRunSingleAgent(selectedProfile.backendAgentId)}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    {runningAgentId === selectedProfile.backendAgentId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    <span>تشغيل الوكيل الآن</span>
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowLeft,
  Activity,
  ShieldAlert,
  Bot,
  Send,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Layers,
  Sparkles
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { ServiceIcon } from '../components/ServiceIcon';
import { GlowingServiceCard } from '../components/GlowingServiceCard';
import { OmegaFlagshipCard } from '../components/OmegaFlagshipCard';
import { ModuleCardArtwork } from '../components/ModuleCardArtwork';
import { SimulatedBadge } from '../components/SimulatedBadge';
import { CyberCommand3DGlobe } from '../components/CyberCommand3DGlobe';

const MODULE_GROUPS = {
  all: { ar: 'جميع الوحدات', en: 'All Modules' },
  analysis: { ar: 'الفحص والتحليل', en: 'Scan & Analysis' },
  intel: { ar: 'الاستخبارات والأجهزة', en: 'Intel & Devices' },
  response: { ar: 'الاستجابة والتدريب', en: 'Response & Lab' }
};

function getModuleCategory(svc) {
  const id = String(svc?.id || svc?.route || '').toLowerCase();
  if (/website|password|phishing|hash|log/.test(id)) return 'analysis';
  if (/iraq|ip|target|usb|osint/.test(id)) return 'intel';
  return 'response';
}

let cachedDashboardData = null;

export function DashboardPage() {
  const { lang, t, isRTL, controlPlane, isModuleHiddenForVisitor } = useApp();
  const dashboardPlugins = (controlPlane?.plugins || []).filter(
    (p) => p.enabled !== false && p.placement === 'dashboard'
  );
  const [data, setData] = useState(() => cachedDashboardData);
  const [moduleFilter, setModuleFilter] = useState(() => {
    try {
      return sessionStorage.getItem('cs_dashboard_module_filter') || 'all';
    } catch {
      return 'all';
    }
  });

  const handleSelectModuleFilter = (nextFilter) => {
    setModuleFilter(nextFilter);
    try {
      sessionStorage.setItem('cs_dashboard_module_filter', nextFilter);
    } catch {}
  };
  const [showActivityConsole, setShowActivityConsole] = useState(false);
  const [activeConsoleTab, setActiveConsoleTab] = useState('scans'); // 'scans' | 'threats' | 'ai'

  const [aiInput, setAiInput] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  useEffect(() => {
    apiGet('/dashboard')
      .then((res) => {
        cachedDashboardData = res;
        setData(res);
      })
      .catch(() => {});
  }, []);

  const handleQuickAi = async (e) => {
    e.preventDefault();
    if (!aiInput.trim()) return;
    setAiLoading(true);
    try {
      const res = await apiPost('/ai-analyst/chat', { message: aiInput, lang });
      setAiReply(res.reply);
    } catch (err) {
      setAiReply(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const services = (data?.services || []).filter((svc) => !isModuleHiddenForVisitor(svc.id));
  const filteredServices = useMemo(() => {
    if (moduleFilter === 'all') return services;
    return services.filter((svc) => getModuleCategory(svc) === moduleFilter);
  }, [services, moduleFilter]);

  const severityStyles = {
    critical: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
    high: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30',
    medium: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
    low: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
  };

  return (
    <div className="space-y-6">
      {/* Compact Executive Header + Unified KPI Bar */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-purple-500/25 bg-white/95 dark:bg-[#080716] dark:bg-gradient-to-b dark:from-[#0B0920] dark:to-[#06091A] backdrop-blur-2xl overflow-hidden shadow-xl">
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200/70 dark:border-purple-400/15">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                {t.dashboard.title}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>{lang === 'ar' ? 'بيانات حية ومباشرة' : 'LIVE SOC TELEMETRY'}</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">{t.dashboard.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowActivityConsole(true);
              setActiveConsoleTab('ai');
            }}
            className="self-start lg:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-bold shadow-glow hover:brightness-110 transition-all"
          >
            <Bot className="w-4 h-4" />
            <span>{lang === 'ar' ? 'المساعد الأمني السريع' : 'Quick AI Assistant'}</span>
          </button>
        </div>

        {/* Unified 4-Stat Strip (Replaces 4 noisy stacked cards) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x rtl:divide-x-reverse divide-slate-200/70 dark:divide-purple-500/15">
          {(data?.stats || []).map((stat) => (
            <div key={stat.id} className="p-4 sm:px-5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="truncate">{stat.label[lang]}</span>
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-600 dark:text-cyan-300 font-mono text-[10px] shrink-0">
                  {stat.delta}
                </span>
              </div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold mt-1.5 text-slate-900 dark:text-white">
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Signature Flagship Protocol Card */}
      <OmegaFlagshipCard lang={lang} compact />

      {/* Live 3D Cyber Command & Military Vault Showcase Banner */}
      <div className="rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-[#060b1d] via-[#0b1029] to-[#080d22] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center shadow-[0_20px_60px_rgba(0,0,0,0.45)] overflow-hidden">
        <div className="lg:col-span-7 space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 text-[11px] font-mono font-bold text-cyan-300">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
            <span>{lang === 'ar' ? 'غرفة القيادة 3D + الخزينة العسكرية' : '3D CYBER COMMAND + MILITARY VAULT'}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            {lang === 'ar'
              ? 'غرفة القيادة السيبرانية ثلاثية الأبعاد والخزينة العسكرية'
              : '3D Holographic Command Center & Zero-Knowledge Vault'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
            {lang === 'ar'
              ? 'استكشف الكرة الأرضية التفاعلية 3D لمسارات التهديدات نحو العراق وحالة الحارس 24/7 بوضع السينما، أو استخدم الخزينة العسكرية لتقسيم الأسرار بخوارزمية Shamir GF(256) ورسائل التدمير الذاتي.'
              : 'Explore the interactive 3D holographic globe with live Iraq threat corridors & 24/7 watch status in Cinema Mode, or enter the Military Vault for GF(256) Shamir Secret Sharing & Burn-After-Reading drops.'}
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to="/app/command-center-3d"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-cyan-500/20 transition"
            >
              <span>{lang === 'ar' ? 'فتح غرفة القيادة 3D' : 'Launch 3D Command Center'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/app/zero-knowledge-vault"
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-4 py-2.5 text-xs font-extrabold text-amber-200 transition"
            >
              <span>{lang === 'ar' ? 'الخزينة العسكرية (Shamir & Burn)' : 'Military Vault (Shamir & Burn)'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
        <div className="lg:col-span-5 rounded-2xl border border-cyan-400/20 bg-black/35 overflow-hidden">
          <CyberCommand3DGlobe height={240} autoRotate />
        </div>
      </div>

      {/* Organized Service Modules Grid with Clean Category Filter Pills */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold flex items-center gap-2">
              <Layers className="w-5 h-5 text-cyan-400" />
              <span>{t.dashboard.modulesTitle}</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-500 border border-cyan-400/30">
                {filteredServices.length}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.dashboard.modulesSubtitle}</p>
          </div>

          {/* Category Quick Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {Object.entries(MODULE_GROUPS).map(([key, label]) => {
              const active = moduleFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectModuleFilter(key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                    active
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-blue-700 dark:text-cyan-200'
                      : 'border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 hover:border-cyan-400/40'
                  }`}
                >
                  {label[lang]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredServices.map((svc, idx) => (
            <GlowingServiceCard
              key={svc.id}
              to={svc.route}
              moduleId={svc.id}
              index={idx}
              className="!p-0 overflow-hidden"
            >
              <ModuleCardArtwork id={svc.id} alt={svc.title[lang]} index={idx} />
              <div className="relative z-10 flex-1 flex flex-col justify-between p-5 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
                      {svc.id.replace(/-/g, ' ')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400/90 font-medium shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      <span>{lang === 'ar' ? 'مباشر' : 'Live'}</span>
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white tracking-tight leading-snug">
                    {svc.title[lang]}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-[1.65] line-clamp-2">
                    {svc.shortDesc[lang]}
                  </p>
                </div>
                <div className="pt-3.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-colors">
                  <span>{t.dashboard.openModule}</span>
                  <ArrowIcon className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                </div>
              </div>
            </GlowingServiceCard>
          ))}
        </div>
        {/* Dynamic Owner-Created Plugins & Custom Modules (Zero-Code Expansion) */}
        {dashboardPlugins.length > 0 && (
          <div className="mt-6 space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-400">
              <Sparkles className="w-4 h-4" />
              <span>{lang === 'ar' ? 'الإضافات والوحدات الديناميكية المفعّلة' : 'Active Sovereign Plugins & Dynamic Modules'}</span>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {dashboardPlugins.map((plg) => {
                const isExternal = /^https?:\/\//i.test(plg.targetUrl || '');
                const cardInner = (
                  <div className="h-full rounded-2xl border border-purple-400/35 bg-gradient-to-br from-[#090D24] via-[#100D2B] to-[#081226] p-5 flex flex-col justify-between gap-3 hover:border-amber-400/55 transition shadow-xl">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 font-bold">
                          {plg.badge || plg.type}
                        </span>
                        <span className="text-[10px] text-emerald-400 font-mono">ACTIVE</span>
                      </div>
                      <h3 className="font-display font-bold text-base text-white">
                        {lang === 'ar' ? plg.nameAr || plg.nameEn : plg.nameEn || plg.nameAr}
                      </h3>
                      {(plg.descriptionAr || plg.descriptionEn) && (
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {lang === 'ar' ? plg.descriptionAr || plg.descriptionEn : plg.descriptionEn || plg.descriptionAr}
                        </p>
                      )}
                    </div>
                    {plg.targetUrl && (
                      <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs font-bold text-cyan-300">
                        <span>{lang === 'ar' ? 'فتح الإضافة' : 'Launch Module'}</span>
                        <ArrowIcon className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>
                );
                if (!plg.targetUrl) return <div key={plg.id}>{cardInner}</div>;
                return isExternal ? (
                  <a key={plg.id} href={plg.targetUrl} target="_blank" rel="noopener noreferrer">
                    {cardInner}
                  </a>
                ) : (
                  <Link key={plg.id} to={plg.targetUrl}>
                    {cardInner}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Collapsible Unified Operations & Quick-AI Drawer (Eliminates 3 Stacked Noisy Panels!) */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-purple-500/25 bg-white/95 dark:bg-[#090B1E]/95 backdrop-blur-xl overflow-hidden">
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowActivityConsole((v) => !v)}
            className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600/85 to-purple-600/85 text-white text-xs sm:text-sm font-bold shadow-md hover:brightness-110 transition-all"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>
              {showActivityConsole
                ? lang === 'ar'
                  ? 'إخفاء مركز النشاط والمراقبة والمساعد'
                  : 'Hide Activity, Threat Feed & AI Console'
                : lang === 'ar'
                  ? 'عرض النشاط الأخير ومراقبة التهديدات والمساعد السريع'
                  : 'Show Recent Activity, Threat Feed & Quick AI'}
            </span>
            {showActivityConsole ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'scans', icon: Activity, label: t.dashboard.recentScansTitle },
              { id: 'threats', icon: ShieldAlert, label: t.dashboard.threatPanelTitle },
              { id: 'ai', icon: Bot, label: t.dashboard.aiPanelTitle }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = showActivityConsole && activeConsoleTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveConsoleTab(tab.id);
                    setShowActivityConsole(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-blue-700 dark:text-cyan-200'
                      : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-cyan-400/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {showActivityConsole && (
          <div className="border-t border-slate-200/70 dark:border-purple-400/20 p-5">
            {/* TAB 1: Recent Live Activity */}
            {activeConsoleTab === 'scans' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-display font-bold text-base">
                    <Activity className="w-4 h-4 text-cyan-400" />
                    <span>{lang === 'ar' ? 'سجل الفحوصات الحية في الجلسة' : 'Live Session Activity Log'}</span>
                  </div>
                  <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 text-emerald-500 dark:text-emerald-300">
                    LIVE ({(data?.recentScans || []).length})
                  </span>
                </div>

                {(data?.recentScans || []).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-purple-400/30 p-6 text-center space-y-3">
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {lang === 'ar'
                        ? 'لم تُجرَ فحوصات جديدة في هذه الجلسة بعد (لا نعرض أي فحوصات وهمية). ابدأ فحصاً حقيقياً الآن:'
                        : 'No live checks executed yet in this session (zero fabricated entries). Launch a live tool:'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Link to="/app/website-scanner" className="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-xs font-semibold text-cyan-600 dark:text-cyan-300">
                        {lang === 'ar' ? 'فاحص المواقع' : 'Website Scanner'}
                      </Link>
                      <Link to="/app/ip-reputation" className="px-3 py-1.5 rounded-lg bg-purple-500/15 border border-purple-400/35 text-xs font-semibold text-purple-600 dark:text-purple-200">
                        {lang === 'ar' ? 'فحص عنوان IP' : 'IP Analysis'}
                      </Link>
                      <Link to="/app/phishing-analyzer" className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/35 text-xs font-semibold text-amber-600 dark:text-amber-200">
                        {lang === 'ar' ? 'محلل روابط التصيد' : 'Phishing Analyzer'}
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200/70 dark:border-white/10">
                    <table className="w-full text-xs sm:text-sm">
                      <thead className="bg-slate-100/80 dark:bg-white/[0.03]">
                        <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/10 text-start">
                          <th className="py-2.5 px-3 text-start font-medium">{t.dashboard.tableTarget}</th>
                          <th className="py-2.5 px-3 text-start font-medium">{t.dashboard.tableModule}</th>
                          <th className="py-2.5 px-3 text-start font-medium">{lang === 'ar' ? 'النتيجة' : 'Result'}</th>
                          <th className="py-2.5 px-3 text-start font-medium">{t.dashboard.tableTime}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                        {(data?.recentScans || []).map((scan) => (
                          <tr key={scan.id} className="hover:bg-slate-100/60 dark:hover:bg-white/5 transition-colors">
                            <td className="py-3 px-3 font-mono text-xs text-slate-800 dark:text-cyan-200">{scan.target}</td>
                            <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                              <Link to={scan.route || '/app'} className="hover:underline">{scan.module?.[lang] || ''}</Link>
                            </td>
                            <td className="py-3 px-3">
                              <span className="inline-flex items-center gap-1 font-semibold text-xs">
                                {scan.severity === 'high' ? (
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                )}
                                {scan.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400 font-mono">
                              {new Date(scan.timestamp).toLocaleTimeString(lang === 'ar' ? 'ar-IQ' : 'en-GB')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Live Threat Monitoring Feed (Real CISA KEV + AlienVault OTX) */}
            {activeConsoleTab === 'threats' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-display font-bold text-base">
                    <ShieldAlert className="w-4 h-4 text-cyan-400" />
                    <span>{lang === 'ar' ? 'مراقبة التهديدات المباشرة (CISA KEV + OTX)' : 'Live Threat Feed (CISA KEV + OTX)'}</span>
                  </div>
                  <Link
                    to="/app/iraq-threat-map"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-500 hover:underline"
                  >
                    <span>{lang === 'ar' ? 'فتح خريطة العراق الكاملة' : 'Open Iraq CTI Map'}</span>
                    <ArrowIcon className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="grid md:grid-cols-2 gap-3">
                  {(data?.threatFeed || []).map((item) => (
                    <Link
                      key={item.id}
                      to={item.route || '/app/iraq-threat-map'}
                      className="block rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-navy-900/60 hover:border-cyan-400/50 p-3.5 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${severityStyles[item.severity] || severityStyles.low}`}>
                          {item.severity}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">{item.mitre} • {item.timeAgo[lang]}</span>
                      </div>
                      <div className="font-semibold text-xs sm:text-sm mt-1.5 text-slate-800 dark:text-slate-100 line-clamp-1">
                        {lang === 'ar' ? item.vectorAr : item.vector}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between gap-2">
                        <span className="font-mono truncate max-w-[60%]">{item.target}</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium shrink-0">{item.action[lang]}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: Quick AI Assistant */}
            {activeConsoleTab === 'ai' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center">
                      <Bot className="w-5 h-5 text-cyan-400" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-base">{t.dashboard.aiPanelTitle}</h3>
                      <p className="text-xs text-slate-500 dark:text-cyan-200/75">
                        {lang === 'ar'
                          ? 'استشر المساعد السريع أو انتقل إلى مساعد الاستجابة للحوادث الكامل'
                          : 'Query the quick SOC assistant or open the full Incident Response workspace'}
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/app/ai-analyst"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-cyan-300 hover:underline"
                  >
                    <span>{lang === 'ar' ? 'فتح العقل السيبراني الكامل (Gemini 4 + GPT-OSS)' : 'Open Full AI Brain'}</span>
                    <ArrowIcon className="w-4 h-4" />
                  </Link>
                </div>

                <form onSubmit={handleQuickAi} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                    placeholder={t.dashboard.aiPanelPlaceholder}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-cyan-400/25 text-slate-900 dark:text-white placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400/50"
                  />
                  <button
                    type="submit"
                    disabled={aiLoading}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-sm font-semibold hover:brightness-110 disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    <span>{aiLoading ? t.common.loading : t.dashboard.aiSend}</span>
                  </button>
                </form>

                {aiReply && (
                  <div className="rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-cyan-400/20 p-4 text-xs sm:text-sm text-slate-800 dark:text-cyan-100 leading-relaxed">
                    {aiReply}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

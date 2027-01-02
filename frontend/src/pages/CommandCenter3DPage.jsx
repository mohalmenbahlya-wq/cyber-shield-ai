import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Globe2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Crosshair,
  ShieldCheck,
  Radio,
  Lock,
  Radar,
  Bot,
  AlertTriangle,
  Activity
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CyberCommand3DGlobe } from '../components/CyberCommand3DGlobe';

export function CommandCenter3DPage() {
  const { lang } = useApp();
  const isAr = lang === 'ar';
  const containerRef = useRef(null);

  const [autoRotate, setAutoRotate] = useState(true);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [watchData, setWatchData] = useState({ targets: [], events: [], meta: {} });
  const [threatArcs, setThreatArcs] = useState([]);
  const [threatSummary, setThreatSummary] = useState({ totalThreats: 0, criticalCount: 0, sourcesOnline: 0 });
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString());

  useEffect(() => {
    const t = setInterval(() => setClock(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let mounted = true;
    // Fetch real 24/7 Security Watch telemetry
    fetch('/api/security-watch/overview')
      .then((r) => r.json())
      .then((d) => {
        if (mounted && d?.ok) {
          setWatchData({
            targets: Array.isArray(d.targets) ? d.targets : [],
            events: Array.isArray(d.events) ? d.events : [],
            meta: d.meta || {}
          });
        }
      })
      .catch(() => {});

    // Fetch real Iraq Threat Intel overview for live arcs
    fetch('/api/iraq-threats/overview')
      .then((r) => r.json())
      .then((d) => {
        if (!mounted || !d) return;
        const incidents = Array.isArray(d.threats) ? d.threats : Array.isArray(d.recentThreats) ? d.recentThreats : [];
        const arcs = incidents
          .filter((item) => item?.sourceCountry || item?.countryCode)
          .slice(0, 10)
          .map((item, idx) => ({
            id: item.id || `live-${idx}`,
            countryCode: item.sourceCountry || item.countryCode,
            label: item.title || item.indicator || 'Live Threat',
            severity: String(item.severity || 'medium').toLowerCase()
          }));
        setThreatArcs(arcs);
        setThreatSummary({
          totalThreats: incidents.length || Number(d.summary?.total || 0),
          criticalCount: incidents.filter((x) => String(x.severity || '').toLowerCase() === 'critical').length,
          sourcesOnline: Array.isArray(d.sources) ? d.sources.filter((s) => s.status === 'active' || s.ok).length : 3
        });
      })
      .catch(() => {});

    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const downOrWarn = watchData.targets.filter((t) => t.lastStatus === 'down' || t.lastStatus === 'warning').length;
  const readinessLevel = downOrWarn > 0 || threatSummary.criticalCount > 3 ? 'ELEVATED' : 'GUARDED';

  return (
    <div
      ref={containerRef}
      className={`space-y-5 pb-10 ${isFullscreen ? 'bg-[#040714] p-6 overflow-y-auto' : ''}`}
    >
      {/* Top Cinematic Tactical HUD Bar */}
      <div className="rounded-3xl border border-cyan-400/30 bg-gradient-to-r from-[#050a1c] via-[#0c102e] to-[#050a1c] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-[0_20px_70px_rgba(0,0,0,0.6)]">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 py-0.5 text-[11px] font-mono font-bold text-cyan-300">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
              CYBER SHIELD 3D COMMAND
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-bold ${
                readinessLevel === 'ELEVATED'
                  ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                  : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              DEFCON: {readinessLevel}
            </span>
            <span className="text-xs font-mono text-slate-400">{clock}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {isAr ? 'غرفة القيادة السيبرانية ثلاثية الأبعاد (3D Command Center)' : '3D Holographic Cyber Command Center'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-2 text-xs font-bold text-slate-200 transition"
          >
            {autoRotate ? <Pause className="w-3.5 h-3.5 text-cyan-400" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
            {autoRotate ? (isAr ? 'إيقاف الدوران' : 'Pause Orbit') : (isAr ? 'تشغيل الدوران' : 'Resume Orbit')}
          </button>
          <button
            type="button"
            onClick={() => setFocusTrigger((c) => c + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-2 text-xs font-bold text-amber-200 transition"
          >
            <Crosshair className="w-3.5 h-3.5" />
            {isAr ? 'التركيز على العراق' : 'Focus Iraq'}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/20 hover:bg-cyan-500/30 px-3.5 py-2 text-xs font-bold text-cyan-100 transition"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {isFullscreen ? (isAr ? 'تصغير' : 'Exit Fullscreen') : (isAr ? 'وضع السينما' : 'Cinema Mode')}
          </button>
        </div>
      </div>

      {/* Main 3-Column Holographic War Room Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left HUD Column: Live 24/7 Watch Status */}
        <div className="xl:col-span-3 rounded-3xl border border-white/10 bg-[#070d20]/90 p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                <Radio className="w-4 h-4 animate-pulse" />
                {isAr ? 'الحارس المستمر 24/7' : '24/7 Security Watch'}
              </h2>
              <Link to="/app/security-watch" className="text-[11px] text-amber-300 hover:underline">
                {isAr ? 'إدارة' : 'Manage'}
              </Link>
            </div>

            {watchData.targets.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5 text-xs text-slate-400 leading-relaxed">
                {isAr
                  ? 'لا توجد مواقع مضافة للمراقبة بعد. أضف موقعك من بطاقة الحارس المستمر لظهور نبضه الحي هنا.'
                  : 'No watched websites yet. Add a target in 24/7 Security Watch to stream live health telemetry here.'}
              </div>
            ) : (
              <div className="space-y-2">
                {watchData.targets.slice(0, 5).map((t) => (
                  <div key={t.id} className="rounded-xl border border-white/10 bg-black/35 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{t.label}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {t.lastHttpStatus ? `HTTP ${t.lastHttpStatus}` : 'Pending'}
                        {t.lastLatencyMs != null ? ` · ${t.lastLatencyMs}ms` : ''}
                      </div>
                    </div>
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        t.lastStatus === 'healthy'
                          ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                          : t.lastStatus === 'down'
                            ? 'bg-rose-500 shadow-[0_0_8px_#f43f5e]'
                            : 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                      }`}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-purple-400/25 bg-purple-950/20 p-3.5 space-y-1">
            <div className="text-[10px] font-mono uppercase text-purple-300">{isAr ? 'حالة المجدول الخلفي' : 'Scheduler Status'}</div>
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              {watchData.meta?.schedulerActive ? (isAr ? 'نشط — فحص كل 15 دقيقة' : 'Active — 15m interval') : (isAr ? 'جاهز' : 'Standby')}
            </div>
          </div>
        </div>

        {/* Centerpiece: Interactive 60 FPS 3D Holographic Globe */}
        <div className="xl:col-span-6 relative rounded-3xl border border-cyan-400/30 bg-[radial-gradient(circle_at_center,#0c1c3e_0%,#050918_70%)] p-3 overflow-hidden shadow-[inset_0_0_80px_rgba(0,210,255,0.12)]">
          <div className="absolute top-4 start-4 z-10 pointer-events-none flex items-center gap-2">
            <span className="rounded-lg bg-black/60 backdrop-blur-md border border-cyan-400/30 px-2.5 py-1 text-[10px] font-mono text-cyan-300">
              {isAr ? 'اسحب الكرة الأرضية للتدوير 360°' : 'DRAG GLOBE TO ORBIT 360°'}
            </span>
          </div>
          <div className="absolute bottom-4 end-4 z-10 pointer-events-none text-[10px] font-mono text-amber-300/90 bg-black/60 backdrop-blur-md border border-amber-400/30 rounded-lg px-2.5 py-1">
            HUB: BAGHDAD, IQ • 33.31°N 44.36°E
          </div>
          <CyberCommand3DGlobe
            arcs={threatArcs}
            autoRotate={autoRotate}
            focusTrigger={focusTrigger}
            height={isFullscreen ? 560 : 450}
          />
        </div>

        {/* Right HUD Column: Threat Telemetry & Tactical Quick Launch */}
        <div className="xl:col-span-3 rounded-3xl border border-white/10 bg-[#070d20]/90 p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
              <Globe2 className="w-4 h-4" />
              {isAr ? 'الاستخبارات الحية' : 'Live Threat Telemetry'}
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                <div className="text-[10px] text-slate-400">{isAr ? 'مؤشرات مرصودة' : 'Indicators'}</div>
                <div className="text-xl font-extrabold font-mono text-cyan-300 mt-0.5">{threatSummary.totalThreats}</div>
              </div>
              <div className="rounded-xl border border-rose-400/20 bg-rose-950/25 p-3">
                <div className="text-[10px] text-rose-300/80">{isAr ? 'تنبيهات حرجة' : 'Critical'}</div>
                <div className="text-xl font-extrabold font-mono text-rose-300 mt-0.5">{threatSummary.criticalCount}</div>
              </div>
            </div>

            {watchData.events.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  {isAr ? 'آخر أحداث الحارس:' : 'Latest Watch Events:'}
                </div>
                {watchData.events.slice(0, 3).map((ev) => (
                  <div key={ev.id} className="rounded-xl border border-white/10 bg-black/30 p-2.5 text-[11px] text-slate-200 truncate">
                    {isAr ? ev.titleAr : ev.titleEn}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tactical Quick-Launch Dock */}
          <div className="space-y-2 pt-3 border-t border-white/10">
            <div className="text-[10px] font-mono uppercase text-slate-400">{isAr ? 'وصول تكتيكي سريع' : 'Tactical Launch'}</div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/app/zero-knowledge-vault"
                className="flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-[11px] font-bold text-amber-200 transition"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isAr ? 'الخزينة العسكرية' : 'ZK Vault'}</span>
              </Link>
              <Link
                to="/app/website-scanner"
                className="flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 py-2 text-[11px] font-bold text-cyan-200 transition"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">HUNTER X</span>
              </Link>
              <Link
                to="/app/iraq-threat-map"
                className="flex items-center gap-1.5 rounded-xl border border-purple-400/30 bg-purple-500/10 hover:bg-purple-500/20 px-3 py-2 text-[11px] font-bold text-purple-200 transition"
              >
                <Radar className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isAr ? 'خريطة العراق' : 'Iraq Map'}</span>
              </Link>
              <Link
                to="/app/ai-analyst"
                className="flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-2 text-[11px] font-bold text-emerald-200 transition"
              >
                <Bot className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isAr ? 'المساعد AI' : 'AI Brain'}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

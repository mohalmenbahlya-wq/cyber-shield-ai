import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  ShieldCheck,
  Database,
  RefreshCw,
  Filter,
  Search,
  ExternalLink,
  AlertTriangle,
  Info,
  MapPin,
  Layers,
  Activity,
  Globe2,
  Radar,
  X,
  ArrowUpRight,
  KeyRound,
  CheckCircle2,
  Clock,
  Volume2,
  Square,
  BookOpen,
  Shield,
  Lightbulb,
  Users,
  AlertCircle,
  WifiOff
} from 'lucide-react';
import { IRAQ_GOVERNORATES, IRAQ_MAP_VIEWBOX } from '../data/iraqGovernorates';
import {
  getBeginnerThreatGuide,
  getThreatTypeDisplay,
  isValidOfficialRecordUrl
} from '../data/threatBeginnerGuides';
import { apiGet } from '../utils/api';

const CLASSIFICATION_STYLES = {
  'Verified Incident': {
    ar: 'حادث موثق',
    en: 'Verified Incident',
    badge: 'bg-rose-500/20 text-rose-200 border-rose-500/50',
    dot: 'bg-rose-500'
  },
  'Threat Intelligence': {
    ar: 'مؤشر تهديد',
    en: 'Threat Intelligence',
    badge: 'bg-purple-500/20 text-purple-200 border-purple-400/45',
    dot: 'bg-purple-400'
  },
  'Suspicious Activity': {
    ar: 'نشاط مشبوه',
    en: 'Suspicious Activity',
    badge: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
    dot: 'bg-amber-400'
  },
  Unverified: {
    ar: 'معلومات غير مؤكدة',
    en: 'Unverified',
    badge: 'bg-slate-500/20 text-slate-300 border-slate-400/35',
    dot: 'bg-slate-400'
  }
};

const ATTRIBUTION_STYLES = {
  iraq_targeted_incident: {
    ar: 'حادث يستهدف العراق',
    en: 'Iraq-Targeted Incident',
    cls: 'bg-rose-500/15 text-rose-300 border-rose-400/40'
  },
  iraq_targeted_indicator: {
    ar: 'مؤشر مرتبط باستهداف العراق',
    en: 'Iraq-Targeted Indicator',
    cls: 'bg-fuchsia-500/15 text-fuchsia-200 border-fuchsia-400/40'
  },
  iraq_origin_ip: {
    ar: 'IP مصدره العراق (موقع الأصل فقط)',
    en: 'Iraq-Origin IP (Origin Only)',
    cls: 'bg-amber-500/15 text-amber-200 border-amber-400/40'
  },
  malicious_ip: {
    ar: 'IP مرتبط بنشاط ضار',
    en: 'Malicious IP',
    cls: 'bg-orange-500/15 text-orange-200 border-orange-400/40'
  },
  global_threat: {
    ar: 'تهديد عالمي (CISA KEV)',
    en: 'Global Threat (CISA KEV)',
    cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40'
  }
};

// Reference cyber-defense backbone telemetry corridors (visual SOC grid only — NOT attack trajectories)
const SOC_MONITORING_ARCS = [
  { from: 'baghdad', to: 'basra' },
  { from: 'baghdad', to: 'erbil' },
  { from: 'baghdad', to: 'nineveh' },
  { from: 'baghdad', to: 'babil' },
  { from: 'baghdad', to: 'anbar' },
  { from: 'erbil', to: 'kirkuk' },
  { from: 'babil', to: 'najaf' }
];

// Key governorate labels positioned cleanly to avoid visual clutter
const LABELED_GOV_IDS = new Set([
  'baghdad',
  'basra',
  'nineveh',
  'erbil',
  'sulaymaniyah',
  'dohuk',
  'kirkuk',
  'anbar',
  'babil',
  'najaf',
  'karbala',
  'dhi-qar',
  'maysan',
  'wasit',
  'diyala',
  'saladin',
  'muthanna',
  'qadisiyyah'
]);

const SEVERITY_STYLES = {
  Critical: {
    ar: 'حرجة (Critical)',
    en: 'Critical',
    badge: 'bg-rose-600/25 text-rose-200 border-rose-400/60',
    dot: 'bg-rose-400'
  },
  High: {
    ar: 'عالية (High)',
    en: 'High',
    badge: 'bg-orange-500/20 text-orange-200 border-orange-400/55',
    dot: 'bg-orange-400'
  },
  Medium: {
    ar: 'متوسطة (Medium)',
    en: 'Medium',
    badge: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
    dot: 'bg-amber-400'
  },
  Low: {
    ar: 'منخفضة (Low)',
    en: 'Low',
    badge: 'bg-sky-500/20 text-sky-200 border-sky-400/45',
    dot: 'bg-sky-400'
  },
  Unknown: {
    ar: 'غير متوفر',
    en: 'Not Available',
    badge: 'bg-slate-600/25 text-slate-300 border-slate-400/35',
    dot: 'bg-slate-400'
  }
};

function formatShortDate(iso, lang) {
  if (!iso) return lang === 'ar' ? 'غير متوفر' : 'Not Available';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return lang === 'ar' ? 'غير متوفر' : 'Not Available';
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function formatDateTime(iso, lang) {
  if (!iso) return lang === 'ar' ? 'غير متوفر' : 'Not Available';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return lang === 'ar' ? 'غير متوفر' : 'Not Available';
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function formatAudioTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function IraqThreatMapSection({ lang = 'ar', standalone = false }) {
  const isAr = lang === 'ar';

  const sectionRef = useRef(null);
  const anthemAudioRef = useRef(null);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [view3D, setView3D] = useState(true);
  const [hoveredGovId, setHoveredGovId] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);

  // Official Iraqi National Anthem (Mawtini) — User-initiated playback only (no autoplay, plays once)
  const [isAnthemPlaying, setIsAnthemPlaying] = useState(false);
  const [anthemCurrentTime, setAnthemCurrentTime] = useState(0);
  const [anthemDuration, setAnthemDuration] = useState(0);
  const [anthemError, setAnthemError] = useState('');

  const stopAnthem = useCallback(() => {
    const audio = anthemAudioRef.current;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore if metadata not loaded yet
      }
    }
    setIsAnthemPlaying(false);
    setAnthemCurrentTime(0);
  }, []);

  const handleToggleAnthem = useCallback(() => {
    const audio = anthemAudioRef.current;
    if (!audio) return;
    setAnthemError('');

    if (isAnthemPlaying || !audio.paused) {
      stopAnthem();
      return;
    }

    // Play once from beginning strictly on explicit user gesture (mobile & desktop safe)
    audio.loop = false;
    try {
      audio.currentTime = 0;
    } catch {
      // Safe fallback before audio metadata loads
    }

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setIsAnthemPlaying(true);
        })
        .catch(() => {
          setIsAnthemPlaying(false);
          setAnthemError(
            isAr
              ? 'تعذر تشغيل الصوت. يرجى التأكد من تفعيل الصوت في الجهاز والمحاولة مجدداً.'
              : 'Unable to start audio playback. Please check device sound settings and try again.'
          );
        });
    } else {
      setIsAnthemPlaying(true);
    }
  }, [isAnthemPlaying, isAr, stopAnthem]);

  // Stop audio immediately when navigating away from the map page/component
  useEffect(() => {
    return () => {
      const audio = anthemAudioRef.current;
      if (audio) {
        audio.pause();
        try {
          audio.currentTime = 0;
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Stop audio automatically when scrolling away from the Iraq map section to another section
  useEffect(() => {
    const target = sectionRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry && !entry.isIntersecting) {
          stopAnthem();
        }
      },
      { threshold: 0.06 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [stopAnthem]);

  const [filters, setFilters] = useState({
    dateRange: 'all',
    threatType: 'all',
    classification: 'all',
    attributionScope: 'all',
    governorate: 'all',
    search: ''
  });
  const [searchDraft, setSearchDraft] = useState('');

  const govById = useMemo(() => {
    const map = {};
    for (const g of IRAQ_GOVERNORATES) map[g.id] = g;
    return map;
  }, []);

  const fetchOverview = useCallback(async (activeFilters, isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const qs = new URLSearchParams();
      if (activeFilters.dateRange !== 'all') qs.set('dateRange', activeFilters.dateRange);
      if (activeFilters.threatType !== 'all') qs.set('threatType', activeFilters.threatType);
      if (activeFilters.classification !== 'all') qs.set('classification', activeFilters.classification);
      if (activeFilters.attributionScope !== 'all') qs.set('attributionScope', activeFilters.attributionScope);
      if (activeFilters.governorate !== 'all') qs.set('governorate', activeFilters.governorate);
      if (activeFilters.search.trim()) qs.set('search', activeFilters.search.trim());

      const path = `/iraq-cti/overview${qs.toString() ? `?${qs.toString()}` : ''}`;
      const res = await apiGet(path);
      setData(res);
    } catch (err) {
      setError(
        err.message ||
          (isAr
            ? 'تعذر جلب بيانات خريطة التهديدات السيبرانية للعراق حالياً.'
            : 'Unable to load Iraq Cyber Threat Intelligence overview.')
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAr]);

  useEffect(() => {
    fetchOverview(filters, false);
  }, [filters, fetchOverview]);

  const handleGovernorateClick = (govId) => {
    setFilters((prev) => ({
      ...prev,
      governorate: prev.governorate === govId ? 'all' : govId
    }));
  };

  const handleResetFilters = () => {
    setSearchDraft('');
    setFilters({
      dateRange: 'all',
      threatType: 'all',
      classification: 'all',
      attributionScope: 'all',
      governorate: 'all',
      search: ''
    });
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchDraft }));
  };

  const metrics = data?.metrics || {
    verifiedIraqIncidents: 0,
    iraqThreatIndicators: 0,
    suspiciousIps: 0,
    globalAdvisories: 0,
    totalStoredRecords: 0,
    filteredTotal: 0,
    verifiedGovernoratePins: 0,
    attributedGovernorateRecords: 0
  };

  const sources = data?.sources || [];
  const govStats = data?.governorateStats || {};
  const mapPins = data?.mapPins || [];
  const threatTypes = data?.threatTypes || [];
  const latestUpdates = data?.latestUpdates || [];
  const records = data?.records || [];

  const hoveredGov = hoveredGovId ? govById[hoveredGovId] : null;
  const hoveredGovStat = hoveredGovId ? govStats[hoveredGovId] : null;
  const activeGov = filters.governorate !== 'all' && filters.governorate !== 'unattributed' ? govById[filters.governorate] : null;

  const liveSourceCount = sources.filter((s) => s.status === 'live').length;
  const missingKeySources = sources.filter((s) => s.status === 'api_key_required');

  const maxThreatCount = useMemo(
    () => Math.max(1, ...threatTypes.map((item) => item.count || 0)),
    [threatTypes]
  );

  return (
    <section
      ref={sectionRef}
      id="iraq-cyber-threat-map"
      dir={isAr ? 'rtl' : 'ltr'}
      className={standalone ? 'space-y-6' : 'py-12 px-4 sm:px-6 max-w-7xl mx-auto'}
    >
      {/* Licensed Public-Domain Recording of Mawtini (US Navy Band / Wikimedia Commons) — Never autoplays, never loops */}
      <audio
        ref={anthemAudioRef}
        src="/audio/mawtini-iraq-anthem.mp3"
        preload="none"
        loop={false}
        playsInline
        onLoadedMetadata={(e) => setAnthemDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setAnthemCurrentTime(e.currentTarget.currentTime || 0)}
        onEnded={() => {
          setIsAnthemPlaying(false);
          setAnthemCurrentTime(0);
        }}
        onPause={() => setIsAnthemPlaying(false)}
        onError={() => {
          setIsAnthemPlaying(false);
          setAnthemError(
            isAr ? 'تعذر تحميل ملف النشيد الوطني حالياً.' : 'Unable to load the anthem audio file.'
          );
        }}
      />
      {/* Main Royal Obsidian / Navy / Purple / Gold Glass Shell */}
      <div className="relative rounded-[28px] overflow-hidden border border-purple-500/30 bg-gradient-to-b from-[#080716]/95 via-[#070B1E]/95 to-[#050510]/98 shadow-[0_24px_80px_rgba(88,28,135,0.28)] backdrop-blur-2xl">
        {/* Ambient Royal Purple & Gold Corner Glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -end-24 w-80 h-80 rounded-full bg-purple-600/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -start-24 w-80 h-80 rounded-full bg-amber-500/12 blur-3xl"
        />

        <div className="relative z-10 p-5 sm:p-7 lg:p-8 space-y-6">
          {/* Header Row */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-purple-400/20 pb-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase border border-amber-400/40 bg-amber-500/10 text-amber-200">
                  <Radar className="w-3.5 h-3.5 text-amber-300" />
                  <span>IRAQ CYBER THREAT INTELLIGENCE MAP</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border border-emerald-400/35 bg-emerald-500/10 text-emerald-300">
                  <span className={`w-2 h-2 rounded-full ${liveSourceCount > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                  <span>
                    {isAr
                      ? `${liveSourceCount} من ${sources.length || 3} مصادر متصلة فعلياً`
                      : `${liveSourceCount}/${sources.length || 3} Live CTI Feeds`}
                  </span>
                </span>
                {data?.database && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border border-purple-400/35 bg-purple-500/15 text-purple-200">
                    <Database className="w-3 h-3 text-purple-300" />
                    <span>{data.database.engine === 'postgresql' ? 'PostgreSQL' : 'Local Store'}</span>
                  </span>
                )}
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {isAr ? (
                  <>
                    خريطة التهديدات السيبرانية في{' '}
                    <span className="bg-gradient-to-r from-amber-300 via-yellow-200 to-purple-300 bg-clip-text text-transparent">
                      العراق
                    </span>
                  </>
                ) : (
                  <>
                    Iraq Cyber Threat{' '}
                    <span className="bg-gradient-to-r from-amber-300 via-yellow-200 to-purple-300 bg-clip-text text-transparent">
                      Intelligence Map
                    </span>
                  </>
                )}
              </h2>
              <p className="text-xs sm:text-sm text-purple-100/80 max-w-3xl leading-relaxed">
                {isAr
                  ? 'نظام استخبارات تهديدات حقيقي يربط AlienVault OTX وAbuseIPDB v2 وCISA KEV مع تخزين PostgreSQL وتدقيق صارم للإسناد الجغرافي على مستوى المحافظات العراقية الـ 18 دون أي بيانات مختلقة.'
                  : 'Real cyber threat intelligence engine integrating AlienVault OTX, AbuseIPDB v2, and CISA KEV with PostgreSQL storage and strict evidence-based attribution across all 18 Iraqi governorates — zero fabricated data.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setView3D((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-purple-400/35 bg-purple-950/50 text-purple-100 hover:border-amber-400/50 transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-amber-300" />
                <span>{view3D ? (isAr ? 'عرض 3D مفعل' : '3D Tilt Active') : (isAr ? 'عرض 2D مسطح' : '2D Tactical View')}</span>
              </button>

              <button
                type="button"
                onClick={() => fetchOverview(filters, true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-amber-400/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'تحديث البيانات' : 'Refresh Feed'}</span>
              </button>

              {!standalone && (
                <Link
                  to="/app/iraq-threat-map"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-amber-500 text-white shadow-lg shadow-purple-900/40 hover:brightness-110 transition-all"
                >
                  <span>{isAr ? 'فتح مركز الخريطة الكامل' : 'Full CTI Console'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs sm:text-sm text-rose-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchOverview(filters, true)}
                className="px-3 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-xs font-semibold hover:bg-rose-500/30"
              >
                {isAr ? 'إعادة المحاولة' : 'Retry'}
              </button>
            </div>
          )}

          {/* 4 KPI Overview Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl p-4 border border-rose-500/30 bg-[#120816]/85 backdrop-blur-xl">
              <div className="flex items-center justify-between text-xs text-rose-200/80 mb-2">
                <span>{isAr ? 'الحوادث المؤكدة بالعراق' : 'Verified Iraq Incidents'}</span>
                <ShieldAlert className="w-4 h-4 text-rose-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold font-mono text-white">
                {loading ? '…' : metrics.verifiedIraqIncidents}
              </div>
              <div className="text-[11px] text-rose-300/75 mt-1">
                {isAr ? 'موثقة بدليل استهداف مباشر' : 'Verified Iraq target attribution'}
              </div>
            </div>

            <div className="rounded-2xl p-4 border border-purple-500/35 bg-[#120A24]/85 backdrop-blur-xl">
              <div className="flex items-center justify-between text-xs text-purple-200/85 mb-2">
                <span>{isAr ? 'مؤشرات التهديد للعراق' : 'Iraq Threat Indicators'}</span>
                <Activity className="w-4 h-4 text-purple-300" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold font-mono text-white">
                {loading ? '…' : metrics.iraqThreatIndicators}
              </div>
              <div className="text-[11px] text-purple-200/70 mt-1">
                {isAr ? 'من نبضات AlienVault OTX' : 'From AlienVault OTX pulses'}
              </div>
            </div>

            <div className="rounded-2xl p-4 border border-amber-500/35 bg-[#16100B]/85 backdrop-blur-xl">
              <div className="flex items-center justify-between text-xs text-amber-200/85 mb-2">
                <span>{isAr ? 'عناوين IP المشبوهة' : 'Suspicious IPs'}</span>
                <Globe2 className="w-4 h-4 text-amber-300" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold font-mono text-white">
                {loading ? '…' : metrics.suspiciousIps}
              </div>
              <div className="text-[11px] text-amber-200/75 mt-1">
                {isAr ? 'IP مصدره العراق / نشاط ضار' : 'Iraq-origin / malicious IPs'}
              </div>
            </div>

            <div className="rounded-2xl p-4 border border-indigo-400/35 bg-[#0A1026]/85 backdrop-blur-xl">
              <div className="flex items-center justify-between text-xs text-indigo-200/85 mb-2">
                <span>{isAr ? 'تنبيهات عالمية (CISA KEV)' : 'Global Advisories (KEV)'}</span>
                <ShieldCheck className="w-4 h-4 text-indigo-300" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold font-mono text-white">
                {loading ? '…' : metrics.globalAdvisories}
              </div>
              <div className="text-[11px] text-indigo-200/75 mt-1">
                {isAr
                  ? `${threatTypes.length} أنواع تهديدات مرصودة`
                  : `${threatTypes.length} detected threat types`}
              </div>
            </div>
          </div>

          {/* Real Data Sources Health Strip */}
          <div className="grid sm:grid-cols-3 gap-3">
            {sources.map((src) => {
              const isLive = src.status === 'live';
              const needsKey = src.status === 'api_key_required';
              const isRateLimited = src.status === 'rate_limited';
              const isAuthError = src.status === 'auth_error';
              const badgeLabel =
                src.statusLabel?.[isAr ? 'ar' : 'en'] ||
                (isLive
                  ? isAr
                    ? 'متصل'
                    : 'Connected'
                  : needsKey
                    ? isAr
                      ? 'يحتاج مفتاح API'
                      : 'API Key Required'
                    : isAr
                      ? 'غير متصل'
                      : 'Disconnected');

              return (
                <div
                  key={src.sourceKey}
                  className="rounded-2xl px-4 py-3 border border-purple-400/20 bg-[#0A0C1D]/90 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isLive
                            ? 'bg-emerald-400'
                            : needsKey || isRateLimited
                              ? 'bg-amber-400'
                              : 'bg-rose-400'
                        }`}
                      />
                      <a
                        href={src.docsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-white hover:text-amber-300 truncate transition-colors"
                      >
                        {src.sourceName}
                      </a>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 truncate">
                      {isLive
                        ? isAr
                          ? `مباشر • ${src.recordsCount} سجل`
                          : `Live • ${src.recordsCount} records`
                        : needsKey
                          ? isAr
                            ? 'يتطلب إضافة مفتاح API في متغيرات الخادم'
                            : 'API key required in backend environment'
                          : isAuthError
                            ? isAr
                              ? 'مفتاح API غير صالح أو منتهي الصلاحية'
                              : 'Invalid or expired API key'
                            : isRateLimited
                              ? isAr
                                ? 'تم بلوغ حد الطلبات المؤقت للمصدر'
                                : 'Upstream API rate limit reached'
                              : isAr
                                ? 'غير متصل — تعذر الوصول للمصدر حالياً'
                                : 'Disconnected — source currently unreachable'}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                      {isAr ? 'آخر تحديث: ' : 'Last update: '}
                      <span className="text-slate-300/80">{formatDateTime(src.lastSyncedAt, lang)}</span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      isLive
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                        : needsKey || isRateLimited
                          ? 'bg-amber-500/15 text-amber-200 border-amber-400/40'
                          : 'bg-rose-500/15 text-rose-200 border-rose-400/40'
                    }`}
                  >
                    {isLive ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : needsKey || isAuthError ? (
                      <KeyRound className="w-3 h-3" />
                    ) : (
                      <WifiOff className="w-3 h-3" />
                    )}
                    <span>{badgeLabel}</span>
                  </span>
                </div>
              );
            })}
          </div>

          {/* Interactive 3D Iraq Map + Side Intelligence Panels */}
          <div className="grid lg:grid-cols-12 gap-5 items-stretch">
            {/* Interactive 18-Governorate 3D Iraq Map (7 cols) */}
            <div
              className={`lg:col-span-7 rounded-2xl border border-purple-500/30 bg-gradient-to-br from-[#060614] via-[#0B0920] to-[#060918] p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden transition-all duration-500 ${
                isAnthemPlaying ? 'iraq-map-anthem-active' : ''
              }`}
            >
              {/* Subtle Cyber Grid Background */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-35"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 50% 45%, rgba(168,85,247,0.22), transparent 62%), linear-gradient(to right, rgba(245,158,11,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(168,85,247,0.07) 1px, transparent 1px)',
                  backgroundSize: '100% 100%, 36px 36px, 36px 36px'
                }}
              />

              {/* Top Map HUD (Includes Integrated Patriotic Anthem Audio Control) */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 mb-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-200 min-w-0">
                  <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">
                    {activeGov
                      ? isAr
                        ? `التصفية المفعّلة: محافظة ${activeGov.nameAr}`
                        : `Filtered Governorate: ${activeGov.nameEn}`
                      : isAr
                        ? 'اضغط على أي محافظة لتصفية السجلات المنسوبة لها'
                        : 'Click any governorate to filter attributed records'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeGov && (
                    <button
                      type="button"
                      onClick={() => setFilters((prev) => ({ ...prev, governorate: 'all' }))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-purple-500/20 border border-purple-400/40 text-[11px] text-purple-100 hover:bg-purple-500/30 transition-colors"
                    >
                      <X className="w-3 h-3" />
                      <span>{isAr ? 'إلغاء التحديد' : 'Clear'}</span>
                    </button>
                  )}

                  {/* Official Iraqi National Anthem (Mawtini) Audio Control — Inside Map Canvas Only */}
                  <button
                    type="button"
                    onClick={handleToggleAnthem}
                    aria-pressed={isAnthemPlaying}
                    title={
                      isAr
                        ? 'النشيد الوطني العراقي الرسمي (موطني) — تشغيل مرة واحدة عند التفعيل'
                        : 'Official Iraqi National Anthem (Mawtini) — Plays once on user activation'
                    }
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold border transition-all duration-300 ${
                      isAnthemPlaying
                        ? 'border-amber-400/75 bg-gradient-to-r from-purple-700/90 via-fuchsia-700/80 to-amber-600/80 text-white shadow-[0_0_20px_rgba(168,85,247,0.5)]'
                        : 'border-purple-400/45 bg-purple-950/75 text-purple-100 hover:border-amber-400/60 hover:bg-purple-900/75'
                    }`}
                  >
                    {isAnthemPlaying ? (
                      <>
                        <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
                          <span className="iraq-eq-bar" style={{ animationDelay: '0s' }} />
                          <span className="iraq-eq-bar" style={{ animationDelay: '0.22s' }} />
                          <span className="iraq-eq-bar" style={{ animationDelay: '0.44s' }} />
                        </span>
                        <span>{isAr ? 'إيقاف النشيد' : 'Stop Anthem'}</span>
                        {anthemDuration > 0 && (
                          <span className="font-mono text-[10px] text-amber-200/95" dir="ltr">
                            {formatAudioTime(anthemCurrentTime)}/{formatAudioTime(anthemDuration)}
                          </span>
                        )}
                        <Square className="w-3 h-3 fill-current text-amber-200" />
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                        <span>{isAr ? 'النشيد الوطني (موطني)' : 'National Anthem (Mawtini)'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {anthemError && (
                <div className="relative z-10 mb-2 text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-400/30 rounded-lg px-3 py-1.5">
                  {anthemError}
                </div>
              )}

              {/* 3D SVG Map Canvas */}
              <div className="relative z-10 iraq-map-stage flex items-center justify-center py-2 min-h-[370px] sm:min-h-[450px]">
                {/* Subtle Royal Purple & Gold Luminous Pulse Rings While National Anthem Plays */}
                {isAnthemPlaying && (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                    <span className="iraq-anthem-ring" />
                    <span className="iraq-anthem-ring iraq-anthem-ring-gold" />
                    <span className="iraq-anthem-ring iraq-anthem-ring-deep" />
                  </div>
                )}

                <svg
                  viewBox={IRAQ_MAP_VIEWBOX}
                  role="img"
                  aria-label={isAr ? 'خريطة محافظات العراق الـ 18 للتهديدات السيبرانية' : 'Interactive 18-Governorate Iraq Cyber Threat Map'}
                  className={`relative z-10 w-full max-w-[510px] h-auto select-none ${view3D ? 'iraq-map-3d' : 'iraq-map-2d'} ${
                    isAnthemPlaying ? 'iraq-map-anthem-svg' : ''
                  }`}
                >
                  <defs>
                    <linearGradient id="iraqGovFill" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#1A1138" stopOpacity="0.96" />
                      <stop offset="55%" stopColor="#0E1230" stopOpacity="0.96" />
                      <stop offset="100%" stopColor="#140A29" stopOpacity="0.98" />
                    </linearGradient>
                    <linearGradient id="iraqGovSelected" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#4C1D95" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#7C2D12" stopOpacity="0.85" />
                    </linearGradient>
                    <linearGradient id="iraqGovVerified" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#7F1D1D" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#4C0519" stopOpacity="0.95" />
                    </linearGradient>
                    <linearGradient id="iraqArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.65" />
                      <stop offset="50%" stopColor="#A855F7" stopOpacity="0.85" />
                      <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.55" />
                    </linearGradient>
                  </defs>

                  {/* 3D Extruded Depth Base Silhouette (Creates True 3D Relief) */}
                  <g transform="translate(0, 12)" opacity={view3D ? '0.88' : '0.3'}>
                    {IRAQ_GOVERNORATES.map((gov) => (
                      <path
                        key={`extrude-${gov.id}`}
                        d={gov.d}
                        fill="#1E103C"
                        stroke="#6B21A8"
                        strokeOpacity="0.45"
                        strokeWidth="1.4"
                      />
                    ))}
                  </g>

                  {/* Primary Interactive 18 Iraqi Governorates Layer */}
                  <g>
                    {IRAQ_GOVERNORATES.map((gov) => {
                      const stat = govStats[gov.id];
                      const hasVerified = (stat?.verifiedIncidents || 0) > 0;
                      const isSelected = filters.governorate === gov.id;
                      const isHovered = hoveredGovId === gov.id;

                      let fill = 'url(#iraqGovFill)';
                      if (hasVerified) fill = 'url(#iraqGovVerified)';
                      else if (isSelected) fill = 'url(#iraqGovSelected)';

                      const stroke = hasVerified
                        ? '#FB7185'
                        : isSelected || isHovered
                          ? '#FBBF24'
                          : '#A855F7';

                      return (
                        <path
                          key={gov.id}
                          d={gov.d}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth={isSelected || isHovered || hasVerified ? '2.1' : '1.15'}
                          strokeOpacity={isSelected || isHovered || hasVerified ? '0.98' : '0.68'}
                          className="iraq-gov-path"
                          onMouseEnter={() => setHoveredGovId(gov.id)}
                          onMouseLeave={() => setHoveredGovId(null)}
                          onClick={() => handleGovernorateClick(gov.id)}
                        >
                          <title>{`${gov.nameAr} (${gov.nameEn})`}</title>
                        </path>
                      );
                    })}
                  </g>

                  {/* Subtle Luminous SOC Telemetry Backbone Lines (National Monitoring Grid) */}
                  <g pointerEvents="none" opacity="0.5">
                    {SOC_MONITORING_ARCS.map((arc) => {
                      const a = govById[arc.from];
                      const b = govById[arc.to];
                      if (!a || !b) return null;
                      const mx = (a.cx + b.cx) / 2;
                      const my = (a.cy + b.cy) / 2 - 22;
                      return (
                        <path
                          key={`${arc.from}-${arc.to}`}
                          d={`M ${a.cx} ${a.cy} Q ${mx} ${my} ${b.cx} ${b.cy}`}
                          fill="none"
                          stroke="url(#iraqArcGrad)"
                          strokeWidth="1.25"
                          className="iraq-arc-flow"
                        />
                      );
                    })}
                  </g>

                  {/* Governorate Center Nodes & Names */}
                  <g pointerEvents="none">
                    {IRAQ_GOVERNORATES.map((gov) => {
                      const stat = govStats[gov.id];
                      const hasVerified = (stat?.verifiedIncidents || 0) > 0;
                      const hasAnyAttributed = (stat?.total || 0) > 0;
                      const isSelected = filters.governorate === gov.id;
                      const isHovered = hoveredGovId === gov.id;

                      return (
                        <g key={`node-${gov.id}`}>
                          {/* Pulsing Red Beacon STRICTLY for Verified Governorate-Attributed Incidents */}
                          {hasVerified ? (
                            <>
                              <circle
                                cx={gov.cx}
                                cy={gov.cy}
                                r="11"
                                fill="none"
                                stroke="#EF4444"
                                strokeWidth="2.2"
                                className="iraq-incident-ping"
                              />
                              <circle cx={gov.cx} cy={gov.cy} r="5.5" fill="#EF4444" stroke="#FFE4E6" strokeWidth="1.4" />
                            </>
                          ) : hasAnyAttributed ? (
                            <circle cx={gov.cx} cy={gov.cy} r="4.2" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.2" />
                          ) : (
                            <circle
                              cx={gov.cx}
                              cy={gov.cy}
                              r={isSelected || isHovered ? '3.4' : '2.1'}
                              fill={isSelected || isHovered ? '#FBBF24' : '#C084FC'}
                              fillOpacity={isSelected || isHovered ? '1' : '0.7'}
                            />
                          )}

                          {LABELED_GOV_IDS.has(gov.id) && (
                            <text
                              x={gov.cx}
                              y={gov.cy + (gov.id === 'baghdad' ? -8 : 13)}
                              textAnchor="middle"
                              fill={isSelected || isHovered ? '#FDE68A' : hasVerified ? '#FECDD3' : '#E9D5FF'}
                              fontSize={gov.id === 'baghdad' ? '10.5' : '9'}
                              fontWeight={gov.id === 'baghdad' || isSelected || hasVerified ? '700' : '500'}
                              style={{ paintOrder: 'stroke', stroke: '#050510', strokeWidth: '2.6px' }}
                            >
                              {isAr ? gov.nameAr : gov.nameEn}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                </svg>

                {/* Hover Governorate Telemetry Tooltip */}
                {hoveredGov && (
                  <div className="pointer-events-none absolute top-3 end-3 rounded-xl border border-amber-400/45 bg-[#080716]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-xl text-xs max-w-[230px]">
                    <div className="font-bold text-amber-200">
                      {hoveredGov.nameAr} • <span className="text-purple-200 font-normal">{hoveredGov.nameEn}</span>
                    </div>
                    <div className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                      <div className="flex items-center justify-between gap-4">
                        <span>{isAr ? 'حوادث مؤكدة:' : 'Verified Incidents:'}</span>
                        <span className="font-mono font-bold text-rose-300">{hoveredGovStat?.verifiedIncidents || 0}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span>{isAr ? 'مؤشرات منسوبة:' : 'Attributed Indicators:'}</span>
                        <span className="font-mono font-bold text-purple-200">{hoveredGovStat?.threatIndicators || 0}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Map Legend & Zero-Fabrication Notice */}
              <div className="relative z-10 mt-2 pt-3 border-t border-purple-400/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-[11px]">
                <div className="flex flex-wrap items-center gap-3 text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_#EF4444]" />
                    <span>{isAr ? 'حادث موثق بدليل محافظة' : 'Verified Incident (Evidence)'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span>{isAr ? 'مؤشر منسوب لمحافظة' : 'Attributed Indicator'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-400" />
                    <span>{isAr ? 'محافظة بلا حوادث موثقة' : 'No Verified Incidents'}</span>
                  </span>
                </div>

                {mapPins.length === 0 && (
                  <span className="inline-flex items-center gap-1.5 text-amber-200/90 font-medium">
                    <Info className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>
                      {isAr
                        ? 'لا توجد حوادث موثقة بدليل محافظة حالياً (صفر نقاط مختلقة)'
                        : '0 verified governorate pins currently (no fabricated markers)'}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* Right Column: Threat Types + Latest Security Updates (5 cols) */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {/* Detected Threat Types */}
              <div className="rounded-2xl border border-purple-500/30 bg-[#0A0A1C]/90 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Activity className="w-4 h-4 text-amber-300" />
                    <span>{isAr ? 'أنواع التهديدات المكتشفة' : 'Detected Threat Types'}</span>
                  </h3>
                  <span className="text-[11px] font-mono text-purple-200/75">
                    {metrics.totalStoredRecords} {isAr ? 'سجل' : 'records'}
                  </span>
                </div>

                {threatTypes.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    {isAr
                      ? 'لا توجد بيانات تهديدات مخزنة بعد.'
                      : 'No threat intelligence records stored yet.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {threatTypes.slice(0, 5).map((item) => {
                      const pct = Math.max(8, Math.round((item.count / maxThreatCount) * 100));
                      const ttDisplay = getThreatTypeDisplay(item.type, item.typeAr);
                      return (
                        <button
                          key={item.type}
                          type="button"
                          onClick={() =>
                            setFilters((prev) => ({
                              ...prev,
                              threatType: prev.threatType === item.type ? 'all' : item.type
                            }))
                          }
                          className="w-full text-start group"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs mb-1">
                            <span className="text-purple-100 group-hover:text-amber-300 transition-colors font-medium truncate">
                              {isAr ? `${ttDisplay.en} — ${ttDisplay.ar}` : ttDisplay.en}
                            </span>
                            <span className="font-mono text-amber-300 font-bold shrink-0">{item.count}</span>
                          </div>
                          <div className="h-2 rounded-full bg-purple-950/80 overflow-hidden border border-purple-500/20">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-purple-500 via-fuchsia-500 to-amber-400 transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Latest Security Updates Feed */}
              <div className="rounded-2xl border border-purple-500/30 bg-[#0A0A1C]/90 p-4 flex-1 flex flex-col min-h-[260px]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-purple-300" />
                    <span>{isAr ? 'آخر التحديثات الأمنية الموثوقة' : 'Latest Verified Security Updates'}</span>
                  </h3>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-200 border border-purple-400/30">
                    {isAr ? 'مباشر' : 'LIVE'}
                  </span>
                </div>

                <div className="space-y-2.5 overflow-y-auto max-h-[300px] pe-1">
                  {loading ? (
                    <div className="text-xs text-slate-400 py-6 text-center">
                      {isAr ? 'جاري مزامنة المصادر الأمنية...' : 'Synchronizing CTI feeds...'}
                    </div>
                  ) : latestUpdates.length === 0 ? (
                    <div className="text-xs text-slate-400 py-6 text-center">
                      {isAr ? 'لا توجد تحديثات حالياً.' : 'No security updates available yet.'}
                    </div>
                  ) : (
                    latestUpdates.map((item) => {
                      const clsMeta = CLASSIFICATION_STYLES[item.classification] || CLASSIFICATION_STYLES.Unverified;
                      const attrMeta = ATTRIBUTION_STYLES[item.attributionScope] || ATTRIBUTION_STYLES.global_threat;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedRecord(item)}
                          className="w-full text-start rounded-xl p-3 border border-purple-400/20 bg-[#0E1027]/85 hover:border-amber-400/50 transition-colors space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${clsMeta.badge}`}>
                              {isAr ? clsMeta.ar : clsMeta.en}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${attrMeta.cls}`}>
                              {isAr ? attrMeta.ar : attrMeta.en}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-white line-clamp-1">{item.title}</div>
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span className="font-mono text-amber-300/90 truncate max-w-[55%]">{item.indicatorValue}</span>
                            <span>
                              {item.source} • {formatShortDate(item.observedAt, lang)}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* API Key Guidance Banner (Shown only when OTX or AbuseIPDB keys are not yet configured) */}
          {missingKeySources.length > 0 && (
            <div className="rounded-2xl border border-amber-400/35 bg-amber-500/8 px-4 py-3.5 text-xs text-amber-100/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1 leading-relaxed">
                  <div className="font-bold text-amber-200">
                    {isAr
                      ? 'مصدر CISA KEV يعمل مباشرة الآن — لتفعيل AlienVault OTX وAbuseIPDB v2 بالكامل:'
                      : 'CISA KEV is live now — to activate AlienVault OTX & AbuseIPDB v2 live ingestion:'}
                  </div>
                  <p className="text-amber-100/80">
                    {isAr
                      ? 'أضف مفتاحَي OTX_API_KEY وABUSEIPDB_API_KEY المجانيين داخل متغيرات البيئة (Environment Variables) في الخادم فقط؛ ولا يتم كشف أي مفتاح في الواجهة الأمامية مطلقاً، ولا تُعرض بيانات وهمية كبديل.'
                      : 'Add your free OTX_API_KEY and ABUSEIPDB_API_KEY in backend Environment Variables only. API keys are never exposed to the frontend, and no simulated incidents are substituted.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Strict Attribution Policy Card */}
          <div className="rounded-2xl border border-purple-400/25 bg-purple-950/25 px-4 py-3.5 text-xs text-purple-100/85 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-white">
                {isAr ? 'منهجية التحقق والفصل الصارم في الإسناد (العراق فقط)' : 'Strict Evidence & Iraq Attribution Policy'}
              </div>
              <p className="leading-relaxed text-purple-100/75">
                {isAr ? data?.attributionPolicy?.ar : data?.attributionPolicy?.en}
              </p>
            </div>
          </div>

          {/* Interactive Filters Bar */}
          <div className="rounded-2xl border border-purple-500/30 bg-[#090A1C]/90 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Filter className="w-4 h-4 text-amber-300" />
                <span>{isAr ? 'سجل الحوادث ومؤشرات التهديد والتصفية' : 'Incident & Threat Indicator Ledger'}</span>
                <span className="text-xs font-mono text-purple-300">({metrics.filteredTotal})</span>
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4"
              >
                {isAr ? 'إعادة ضبط الفلاتر' : 'Reset Filters'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              {/* Date Filter */}
              <select
                aria-label={isAr ? 'تصفية حسب التاريخ' : 'Filter by Date'}
                value={filters.dateRange}
                onChange={(e) => setFilters((p) => ({ ...p, dateRange: e.target.value }))}
                className="rounded-xl bg-[#0F112A] border border-purple-400/30 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="all">{isAr ? 'كل التواريخ' : 'All Dates'}</option>
                <option value="7d">{isAr ? 'آخر 7 أيام' : 'Last 7 Days'}</option>
                <option value="30d">{isAr ? 'آخر 30 يوماً' : 'Last 30 Days'}</option>
                <option value="90d">{isAr ? 'آخر 90 يوماً' : 'Last 90 Days'}</option>
                <option value="365d">{isAr ? 'آخر سنة' : 'Last Year'}</option>
              </select>

              {/* Classification Filter */}
              <select
                aria-label={isAr ? 'تصفية حسب التصنيف' : 'Filter by Classification'}
                value={filters.classification}
                onChange={(e) => setFilters((p) => ({ ...p, classification: e.target.value }))}
                className="rounded-xl bg-[#0F112A] border border-purple-400/30 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="all">{isAr ? 'جميع التصنيفات' : 'All Classifications'}</option>
                <option value="Verified Incident">{isAr ? 'حادث موثق (Verified Incident)' : 'Verified Incident'}</option>
                <option value="Threat Intelligence">{isAr ? 'مؤشر تهديد (Threat Intelligence)' : 'Threat Intelligence'}</option>
                <option value="Suspicious Activity">{isAr ? 'نشاط مشبوه (Suspicious Activity)' : 'Suspicious Activity'}</option>
                <option value="Unverified">{isAr ? 'غير مؤكد (Unverified)' : 'Unverified'}</option>
              </select>

              {/* Attribution Scope Filter */}
              <select
                aria-label={isAr ? 'تصفية حسب نطاق الإسناد' : 'Filter by Attribution Scope'}
                value={filters.attributionScope}
                onChange={(e) => setFilters((p) => ({ ...p, attributionScope: e.target.value }))}
                className="rounded-xl bg-[#0F112A] border border-purple-400/30 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="all">{isAr ? 'كل نطاقات الإسناد' : 'All Attribution Scopes'}</option>
                <option value="iraq_targeted_incident">{isAr ? 'حادث يستهدف العراق' : 'Iraq-Targeted Incident'}</option>
                <option value="iraq_targeted_indicator">{isAr ? 'مؤشر مرتبط بالعراق' : 'Iraq-Targeted Indicator'}</option>
                <option value="iraq_origin_ip">{isAr ? 'IP مصدره العراق' : 'Iraq-Origin IP'}</option>
                <option value="malicious_ip">{isAr ? 'IP ضار' : 'Malicious IP'}</option>
                <option value="global_threat">{isAr ? 'تهديد عالمي (KEV)' : 'Global Threat (KEV)'}</option>
              </select>

              {/* Threat Type Filter */}
              <select
                aria-label={isAr ? 'تصفية حسب نوع التهديد' : 'Filter by Threat Type'}
                value={filters.threatType}
                onChange={(e) => setFilters((p) => ({ ...p, threatType: e.target.value }))}
                className="rounded-xl bg-[#0F112A] border border-purple-400/30 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="all">{isAr ? 'كل أنواع التهديدات' : 'All Threat Types'}</option>
                {threatTypes.map((tt) => {
                  const ttDisplay = getThreatTypeDisplay(tt.type, tt.typeAr);
                  return (
                    <option key={tt.type} value={tt.type}>
                      {isAr ? `${ttDisplay.en} — ${ttDisplay.ar} (${tt.count})` : `${ttDisplay.en} (${tt.count})`}
                    </option>
                  );
                })}
              </select>

              {/* Governorate Filter */}
              <select
                aria-label={isAr ? 'تصفية حسب المحافظة' : 'Filter by Governorate'}
                value={filters.governorate}
                onChange={(e) => setFilters((p) => ({ ...p, governorate: e.target.value }))}
                className="rounded-xl bg-[#0F112A] border border-purple-400/30 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="all">{isAr ? 'كل المحافظات' : 'All Governorates'}</option>
                <option value="unattributed">{isAr ? 'بدون محافظة مؤكدة' : 'No Governorate Evidence'}</option>
                {IRAQ_GOVERNORATES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {isAr ? g.nameAr : g.nameEn}
                  </option>
                ))}
              </select>

              {/* Search Input */}
              <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-purple-300 absolute start-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchDraft}
                  onChange={(e) => setSearchDraft(e.target.value)}
                  placeholder={isAr ? 'بحث (CVE / IP / عنوان)...' : 'Search CVE / IP / title...'}
                  className="w-full rounded-xl bg-[#0F112A] border border-purple-400/30 ps-8 pe-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                />
              </form>
            </div>

            {/* Records Table (Desktop) & Stacked Cards (Mobile) */}
            {loading ? (
              <div className="py-10 text-center text-xs text-purple-200/75">
                {isAr ? 'جاري تحميل سجل استخبارات التهديدات...' : 'Loading threat intelligence ledger...'}
              </div>
            ) : records.length === 0 ? (
              <div className="py-10 text-center space-y-2 rounded-xl border border-dashed border-purple-400/25 bg-[#0C0D22]/60 px-4">
                <div className="text-sm font-bold text-white">
                  {isAr ? 'لا توجد سجلات مطابقة لمعايير التصفية الحالية' : 'No records match the selected filters'}
                </div>
                <p className="text-xs text-slate-400 max-w-lg mx-auto">
                  {isAr
                    ? 'لا يقوم النظام باختلاق حوادث أو مواقع غير موثقة. جرّب توسيع الفلاتر أو إضافة مفاتيح OTX / AbuseIPDB في الخادم.'
                    : 'This platform never fabricates unverified incidents or governorate locations. Try broadening filters or configuring OTX / AbuseIPDB keys on the backend.'}
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto rounded-xl border border-purple-500/25">
                  <table className="w-full text-xs">
                    <thead className="bg-purple-950/60 text-purple-100 border-b border-purple-400/25">
                      <tr>
                        <th className="text-start py-3 px-3.5 font-semibold">{isAr ? 'المؤشر / الحدث' : 'Indicator / Title'}</th>
                        <th className="text-start py-3 px-3 font-semibold">{isAr ? 'التصنيف' : 'Classification'}</th>
                        <th className="text-start py-3 px-3 font-semibold">{isAr ? 'نطاق الإسناد' : 'Attribution'}</th>
                        <th className="text-start py-3 px-3 font-semibold">{isAr ? 'المحافظة' : 'Governorate'}</th>
                        <th className="text-start py-3 px-3 font-semibold">{isAr ? 'المصدر والتاريخ' : 'Source & Date'}</th>
                        <th className="text-start py-3 px-3 font-semibold">{isAr ? 'الثقة' : 'Confidence'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-purple-500/15 bg-[#080918]/80">
                      {records.slice(0, 20).map((rec) => {
                        const clsMeta = CLASSIFICATION_STYLES[rec.classification] || CLASSIFICATION_STYLES.Unverified;
                        const attrMeta = ATTRIBUTION_STYLES[rec.attributionScope] || ATTRIBUTION_STYLES.global_threat;
                        const govObj = rec.governorate ? govById[rec.governorate] : null;

                        return (
                          <tr
                            key={rec.id}
                            onClick={() => setSelectedRecord(rec)}
                            className="hover:bg-purple-500/10 cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-3.5 max-w-[290px]">
                              <div className="font-mono text-[11px] text-amber-300 font-semibold truncate">
                                {rec.indicatorValue}
                              </div>
                              <div className="text-white font-medium line-clamp-1 mt-0.5">{rec.title}</div>
                              <div className="text-[11px] text-slate-400">
                                {(() => {
                                  const tt = getThreatTypeDisplay(rec.threatType, rec.threatTypeAr);
                                  return isAr ? `${tt.en} — ${tt.ar}` : tt.en;
                                })()}
                              </div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${clsMeta.badge}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${clsMeta.dot}`} />
                                <span>{isAr ? clsMeta.ar : clsMeta.en}</span>
                              </span>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-semibold border ${attrMeta.cls}`}>
                                {isAr ? attrMeta.ar : attrMeta.en}
                              </span>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap text-slate-300">
                              {govObj ? (
                                <span className="font-semibold text-amber-200">{isAr ? govObj.nameAr : govObj.nameEn}</span>
                              ) : (
                                <span className="text-slate-500">{isAr ? 'غير محدد بدليل' : 'Unattributed'}</span>
                              )}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <div className="text-purple-100 font-medium">{rec.source}</div>
                              <div className="text-[11px] text-slate-400">{formatShortDate(rec.observedAt, lang)}</div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <div className="font-mono font-bold text-amber-300">{rec.confidenceScore}%</div>
                              <div className="text-[10px] text-slate-400">{rec.confidenceLabel}</div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden space-y-2.5">
                  {records.slice(0, 15).map((rec) => {
                    const clsMeta = CLASSIFICATION_STYLES[rec.classification] || CLASSIFICATION_STYLES.Unverified;
                    const attrMeta = ATTRIBUTION_STYLES[rec.attributionScope] || ATTRIBUTION_STYLES.global_threat;
                    const govObj = rec.governorate ? govById[rec.governorate] : null;
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => setSelectedRecord(rec)}
                        className="w-full text-start rounded-xl border border-purple-500/25 bg-[#0C0D22]/90 p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${clsMeta.badge}`}>
                            {isAr ? clsMeta.ar : clsMeta.en}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${attrMeta.cls}`}>
                            {isAr ? attrMeta.ar : attrMeta.en}
                          </span>
                        </div>
                        <div className="font-mono text-xs text-amber-300 font-semibold break-all">{rec.indicatorValue}</div>
                        <div className="text-xs font-semibold text-white">{rec.title}</div>
                        <div className="text-[11px] text-purple-200/80">
                          {(() => {
                            const tt = getThreatTypeDisplay(rec.threatType, rec.threatTypeAr);
                            return isAr ? `${tt.en} — ${tt.ar}` : tt.en;
                          })()}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-1 border-t border-purple-500/15">
                          <span>{rec.source} • {formatShortDate(rec.observedAt, lang)}</span>
                          <span className="font-mono text-amber-300">{rec.confidenceScore}%</span>
                        </div>
                        {govObj && (
                          <div className="text-[11px] text-amber-200">
                            {isAr ? `المحافظة الموثقة: ${govObj.nameAr}` : `Verified Governorate: ${govObj.nameEn}`}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Record Inspection Modal (Preserves Exact Dark Purple Design + Ordered Beginner Friendly Explanation) */}
      {selectedRecord && (() => {
        const clsMeta = CLASSIFICATION_STYLES[selectedRecord.classification] || CLASSIFICATION_STYLES.Unverified;
        const attrMeta = ATTRIBUTION_STYLES[selectedRecord.attributionScope] || ATTRIBUTION_STYLES.global_threat;
        const sevMeta = SEVERITY_STYLES[selectedRecord.severity] || SEVERITY_STYLES.Unknown;
        const ttDisplay = getThreatTypeDisplay(selectedRecord.threatType, selectedRecord.threatTypeAr);
        const guide = getBeginnerThreatGuide(selectedRecord.threatType, lang);
        const hasValidRef = isValidOfficialRecordUrl(selectedRecord.referenceUrl);
        const govObj = selectedRecord.governorate ? govById[selectedRecord.governorate] : null;
        const notAvailableLabel = isAr ? 'غير متوفر' : 'Not Available';

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md"
            onClick={() => setSelectedRecord(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              dir={isAr ? 'rtl' : 'ltr'}
              data-testid="iraq-cti-detail-modal"
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-purple-400/40 bg-[#0A091B] p-5 sm:p-6 shadow-2xl space-y-4 text-slate-100"
            >
              {/* 1. Threat Name & ID + 2. Severity Badge (Strictly Separated from Confidence) */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Severity Badge */}
                    <span
                      data-testid="modal-severity-badge"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${sevMeta.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${sevMeta.dot}`} />
                      <span>
                        {isAr ? `الخطورة: ${sevMeta.ar}` : `Severity: ${sevMeta.en}`}
                      </span>
                    </span>

                    {/* Classification Badge */}
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${clsMeta.badge}`}>
                      {isAr ? clsMeta.ar : selectedRecord.classification}
                    </span>

                    {/* Attribution Scope Badge */}
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${attrMeta.cls}`}>
                      {isAr ? attrMeta.ar : attrMeta.en}
                    </span>
                  </div>

                  <h4 className="font-display text-base sm:text-lg font-bold text-white leading-snug">
                    {selectedRecord.title || notAvailableLabel}
                  </h4>
                  <div className="text-[11px] font-mono text-amber-300/90 break-all" dir="ltr">
                    {selectedRecord.indicatorValue || notAvailableLabel}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="p-1.5 rounded-lg border border-white/10 text-slate-400 hover:text-white shrink-0"
                  aria-label={isAr ? 'إغلاق التفاصيل' : 'Close details'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 3. Core Verified Threat Information */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs rounded-xl bg-[#11122C] border border-purple-500/20 p-3.5">
                <div>
                  <div className="text-slate-400">
                    {isAr ? 'مؤشر التهديد (CVE / IP / Domain)' : 'Indicator (CVE / IP / Domain)'}
                  </div>
                  <div className="font-mono text-amber-300 font-semibold break-all mt-0.5" dir="ltr">
                    {selectedRecord.indicatorValue || notAvailableLabel}
                  </div>
                </div>

                <div>
                  <div className="text-slate-400">{isAr ? 'مصدر المعلومة' : 'Intelligence Source'}</div>
                  <div className="text-purple-200 font-semibold mt-0.5">
                    {Array.isArray(selectedRecord.corroboratingSources) && selectedRecord.corroboratingSources.length > 1
                      ? selectedRecord.corroboratingSources.join(' • ')
                      : selectedRecord.source || notAvailableLabel}
                  </div>
                </div>

                <div>
                  <div className="text-slate-400">{isAr ? 'تاريخ الرصد / التحديث' : 'Observed / Updated Date'}</div>
                  <div className="text-white font-mono mt-0.5">
                    {formatDateTime(selectedRecord.observedAt, lang)}
                  </div>
                </div>

                <div>
                  <div className="text-slate-400">
                    {isAr ? 'درجة الثقة في المصدر (منفصلة عن الخطورة)' : 'Source Confidence (Distinct from Severity)'}
                  </div>
                  <div className="text-white font-mono mt-0.5">
                    {Number.isFinite(Number(selectedRecord.confidenceScore))
                      ? `${selectedRecord.confidenceScore}% (${selectedRecord.confidenceLabel || notAvailableLabel})`
                      : notAvailableLabel}
                  </div>
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-purple-500/15 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-slate-400">{isAr ? 'المحافظة الموثّقة: ' : 'Verified Governorate: '}</span>
                    <span className="text-slate-200 font-medium">
                      {govObj ? (isAr ? govObj.nameAr : govObj.nameEn) : notAvailableLabel}
                    </span>
                  </div>
                  {selectedRecord.severityBasis && (
                    <span className="text-[11px] text-purple-200/80">
                      {isAr ? selectedRecord.severityBasis.ar : selectedRecord.severityBasis.en}
                    </span>
                  )}
                </div>
              </div>

              {/* 4. Bilingual Threat Type (English + Arabic) */}
              <div className="rounded-xl bg-[#11122C] border border-purple-400/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs text-slate-400">
                  {isAr ? 'نوع التهديد (بالإنجليزية والعربية)' : 'Threat Type (English & Arabic)'}
                </div>
                <div className="text-xs sm:text-sm font-bold text-white flex flex-wrap items-center gap-2">
                  <span dir="ltr" className="text-amber-300 font-mono">
                    {ttDisplay.en}
                  </span>
                  <span className="text-purple-400" aria-hidden="true">
                    —
                  </span>
                  <span className="text-purple-100">{ttDisplay.ar}</span>
                </div>
              </div>

              {/* Verified Source Summary (Clearly Labeled as Official Feed Data) */}
              <div className="rounded-xl border border-purple-500/20 bg-[#0D0E24] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-purple-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{isAr ? 'الملخص المؤكد من المصدر الرسمي' : 'Verified Official Source Summary'}</span>
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-emerald-300">
                    {selectedRecord.source || notAvailableLabel}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {selectedRecord.summary || notAvailableLabel}
                </p>
              </div>

              {selectedRecord.governorate && selectedRecord.governorateEvidence && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-100 space-y-1">
                  <div className="font-bold text-amber-300">
                    {isAr ? 'دليل الإسناد الجغرافي للمحافظة:' : 'Governorate Attribution Evidence:'}
                  </div>
                  <div>{selectedRecord.governorateEvidence}</div>
                </div>
              )}

              {/* 5–8. Beginner Friendly Explanation Section (Clearly Distinguished From Source Facts) */}
              <div
                data-testid="beginner-friendly-section"
                className="rounded-2xl border border-purple-400/35 bg-gradient-to-b from-[#13102F]/95 to-[#0D0B22]/95 p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-purple-400/20">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-purple-500/20 border border-purple-400/40 flex items-center justify-center text-amber-300 shrink-0">
                      <Info className="w-4 h-4" />
                    </span>
                    <div>
                      <h5 className="text-sm font-bold text-white">
                        {isAr
                          ? 'افهم التهديد ببساطة | Beginner Friendly Explanation'
                          : 'Beginner Friendly Explanation | افهم التهديد ببساطة'}
                      </h5>
                      <p className="text-[11px] text-purple-200/75">
                        {isAr
                          ? 'تفسير تعليمي مبسّط لغير المتخصصين (منفصل عن نص المصدر الرسمي أعلاه)'
                          : 'Simplified educational explanation for non-specialists (distinct from official source facts above)'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 5. ما معنى هذا التهديد؟ */}
                <div className="rounded-xl bg-[#0B0A1F]/80 border border-purple-500/20 p-3 space-y-1">
                  <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAr ? 'ما معنى هذا التهديد؟' : 'What does this threat mean?'}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{guide.whatIsIt}</p>
                </div>

                {/* 6. كيف يحدث؟ */}
                <div className="rounded-xl bg-[#0B0A1F]/80 border border-purple-500/20 p-3 space-y-1">
                  <div className="text-xs font-bold text-purple-200 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                    <span>{isAr ? 'كيف يحدث؟' : 'How does it happen?'}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{guide.howItWorks}</p>
                </div>

                {/* 7. ما الأضرار المحتملة؟ + مثال واقعي + من قد يتأثر به؟ */}
                <div className="rounded-xl bg-[#0B0A1F]/80 border border-purple-500/20 p-3 space-y-2.5">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'ما الأضرار المحتملة؟' : 'What are the potential harms?'}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{guide.potentialHarm}</p>
                  </div>

                  <div className="pt-2 border-t border-purple-500/15 space-y-1">
                    <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{isAr ? 'مثال من الحياة الواقعية:' : 'Real-Life Example:'}</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{guide.realLifeExample}</p>
                  </div>

                  <div className="pt-2 border-t border-purple-500/15 space-y-1">
                    <div className="text-xs font-bold text-sky-200 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span>{isAr ? 'من الأشخاص أو الجهات التي قد تتأثر به؟' : 'Who might be affected?'}</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{guide.whoIsAffected}</p>
                  </div>
                </div>

                {/* 8. كيف أحمي نفسي؟ */}
                <div className="rounded-xl bg-emerald-950/25 border border-emerald-400/30 p-3 space-y-1.5">
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAr ? 'كيف أحمي نفسي؟' : 'How can I protect myself?'}</span>
                  </div>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-emerald-50/90 leading-relaxed list-disc list-inside">
                    {guide.howToProtect.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* 9. Official Reference Button (Validated Record-Specific Link in New Tab) */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                {hasValidRef ? (
                  <a
                    href={selectedRecord.referenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="modal-official-ref-link"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-bold text-amber-200 transition-colors"
                  >
                    <span>{isAr ? 'فتح المرجع الرسمي' : 'Open Official Reference'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">
                    {isAr ? 'المرجع الرسمي: غير متوفر لهذا السجل' : 'Official Reference: Not Available'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="px-4 py-2 rounded-xl bg-purple-600/80 hover:bg-purple-500 text-xs font-semibold text-white transition-colors"
                >
                  {isAr ? 'إغلاق' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}

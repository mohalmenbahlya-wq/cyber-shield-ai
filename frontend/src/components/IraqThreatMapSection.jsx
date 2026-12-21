import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  ShieldCheck,
  Database,
  RefreshCw,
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
  WifiOff,
  ChevronDown,
  ChevronUp,
  FileDown,
  Download,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Copy,
  Check,
  Table2,
  Sparkles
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

function escapeCsvCell(val) {
  const str = String(val ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export function IraqThreatMapSection({ lang = 'ar', standalone = false }) {
  const isAr = lang === 'ar';

  const sectionRef = useRef(null);
  const resultsPanelRef = useRef(null);
  const sidePanelRef = useRef(null);
  const anthemAudioRef = useRef(null);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [view3D, setView3D] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [hoveredGovId, setHoveredGovId] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);

  // Clean Progressive Disclosure States (Zero Clutter Default — 100% Features Accessible in 1 Click)
  const [activeSideTab, setActiveSideTab] = useState('updates'); // 'updates' | 'threats' | 'sources'
  const [showResults, setShowResults] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(10);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);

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

  useEffect(() => {
    setVisibleCount(10);
  }, [filters]);

  const openResultsAndScroll = useCallback(() => {
    setShowResults(true);
    requestAnimationFrame(() => {
      setTimeout(() => {
        resultsPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    });
  }, []);

  const openSourcesTab = useCallback(() => {
    setFocusMode(false);
    setActiveSideTab('sources');
    requestAnimationFrame(() => {
      sidePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }, []);

  const handleGovernorateClick = (govId) => {
    setFilters((prev) => {
      const nextGov = prev.governorate === govId ? 'all' : govId;
      if (nextGov !== 'all') {
        openResultsAndScroll();
      }
      return { ...prev, governorate: nextGov };
    });
  };

  const handleKpiSelect = (scopeKey) => {
    setFilters((prev) => ({
      ...prev,
      attributionScope: prev.attributionScope === scopeKey ? 'all' : scopeKey
    }));
    openResultsAndScroll();
  };

  const handleThreatTypeSelect = (typeKey) => {
    setFilters((prev) => ({
      ...prev,
      threatType: prev.threatType === typeKey ? 'all' : typeKey
    }));
    openResultsAndScroll();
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
    setShowResults(true);
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    setExportError('');
    try {
      const res = await fetch('/api/iraq-cti/report/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters })
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.errorAr || errBody.error || `PDF export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CyberShieldAI-Iraq-CTI-Report-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(
        err.message ||
          (isAr ? 'تعذر إنشاء التقرير التنفيذي PDF حالياً.' : 'Unable to generate executive PDF report.')
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportJson = () => {
    if (!data) return;
    const payload = {
      platform: 'CYBER SHIELD AI — Iraq Cyber Threat Intelligence Map',
      exportedAt: new Date().toISOString(),
      filters,
      metrics: data.metrics,
      sources: data.sources,
      records: data.records
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CyberShieldAI-Iraq-CTI-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const rows = data?.records || [];
    const header = [
      'Indicator',
      'Title',
      'ThreatType_EN',
      'ThreatType_AR',
      'Classification',
      'AttributionScope',
      'Severity',
      'ConfidenceScore',
      'Governorate',
      'Source',
      'ObservedAt',
      'ReferenceURL'
    ];
    const lines = [header.map(escapeCsvCell).join(',')];
    for (const r of rows) {
      const tt = getThreatTypeDisplay(r.threatType, r.threatTypeAr);
      lines.push(
        [
          r.indicatorValue,
          r.title,
          tt.en,
          tt.ar,
          r.classification,
          r.attributionScope,
          r.severity || 'Not Available',
          r.confidenceScore ?? '',
          r.governorate || 'Unattributed',
          r.source,
          r.observedAt,
          r.referenceUrl || ''
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CyberShieldAI-Iraq-CTI-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyRecordSummary = async (record) => {
    if (!record) return;
    const tt = getThreatTypeDisplay(record.threatType, record.threatTypeAr);
    const text = isAr
      ? `CYBER SHIELD AI — ملخص مؤشر تهديد\nالعنوان: ${record.title}\nالمؤشر: ${record.indicatorValue}\nالنوع: ${tt.en} — ${tt.ar}\nالتصنيف: ${record.classification}\nالخطورة: ${record.severity || 'غير متوفر'} | الثقة: ${record.confidenceScore ?? 'غير متوفر'}%\nالمصدر: ${record.source}\nالمرجع الرسمي: ${record.referenceUrl || 'غير متوفر'}`
      : `CYBER SHIELD AI — Threat Indicator Brief\nTitle: ${record.title}\nIndicator: ${record.indicatorValue}\nType: ${tt.en}\nClassification: ${record.classification}\nSeverity: ${record.severity || 'Not Available'} | Confidence: ${record.confidenceScore ?? 'N/A'}%\nSource: ${record.source}\nOfficial Reference: ${record.referenceUrl || 'Not Available'}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      // Clipboard fallback unavailable
    }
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
  const activeFilterCount = [
    filters.dateRange !== 'all',
    filters.threatType !== 'all',
    filters.classification !== 'all',
    filters.attributionScope !== 'all',
    filters.governorate !== 'all',
    Boolean(filters.search.trim())
  ].filter(Boolean).length;

  const maxThreatCount = useMemo(
    () => Math.max(1, ...threatTypes.map((item) => item.count || 0)),
    [threatTypes]
  );

  // Honest, evidence-backed National Monitoring Readiness State (zero arbitrary scores)
  const nationalMonitoringState = useMemo(() => {
    if (metrics.verifiedIraqIncidents > 0) {
      return {
        dot: 'bg-rose-400 animate-pulse',
        cls: 'text-rose-200',
        label: isAr
          ? `تنبيه نشط: ${metrics.verifiedIraqIncidents} حادث موثق يستهدف العراق`
          : `Active Alert: ${metrics.verifiedIraqIncidents} verified Iraq-targeted incident(s)`
      };
    }
    if (metrics.iraqThreatIndicators > 0) {
      return {
        dot: 'bg-amber-400 animate-pulse',
        cls: 'text-amber-200',
        label: isAr
          ? `رصد نشط: 0 حوادث مؤكدة على المحافظات • ${metrics.iraqThreatIndicators} مؤشر تهديد مرتبط بالعراق قيد المتابعة`
          : `Active Watch: 0 verified governorate incidents • ${metrics.iraqThreatIndicators} Iraq-linked indicators monitored`
      };
    }
    return {
      dot: 'bg-emerald-400 animate-pulse',
      cls: 'text-emerald-200',
      label: isAr
        ? 'الوضع المستقر للرصد الوطني: 0 حوادث مؤكدة على المحافظات العراقية الـ 18'
        : 'Baseline Watch: 0 verified incidents attributed to Iraq’s 18 governorates'
    };
  }, [metrics.verifiedIraqIncidents, metrics.iraqThreatIndicators, isAr]);

  return (
    <section
      ref={sectionRef}
      id="iraq-cyber-threat-map"
      dir={isAr ? 'rtl' : 'ltr'}
      className={standalone ? 'space-y-4' : 'py-10 px-4 sm:px-6 max-w-7xl mx-auto'}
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

      {/* Main Executive Royal Obsidian / Navy / Purple / Gold Shell */}
      <div className="relative rounded-[26px] overflow-hidden border border-purple-500/30 bg-[#070B1E] bg-gradient-to-b from-[#080716]/95 via-[#070B1E]/95 to-[#050510] shadow-[0_24px_80px_rgba(88,28,135,0.28)] backdrop-blur-2xl">
        {/* Ambient Soft Glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -end-24 w-72 h-72 rounded-full bg-purple-600/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -start-24 w-72 h-72 rounded-full bg-amber-500/10 blur-3xl"
        />

        <div className="relative z-10 p-4 sm:p-6 space-y-4">
          {/* ================================================================
              ZONE 1: COMPACT EXECUTIVE HEADER (Zero Visual Bloat)
             ================================================================ */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-purple-400/15">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase border border-amber-400/40 bg-amber-500/10 text-amber-200">
                  <Radar className="w-3 h-3 text-amber-300" />
                  <span>IRAQ CTI COMMAND</span>
                </span>

                <button
                  type="button"
                  onClick={openSourcesTab}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                  title={isAr ? 'اضغط لعرض تفاصيل مصادر البيانات المتصلة' : 'Click to inspect connected feeds'}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${liveSourceCount > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                  <span>
                    {isAr
                      ? `${liveSourceCount}/${sources.length || 3} مصادر متصلة`
                      : `${liveSourceCount}/${sources.length || 3} Live Feeds`}
                  </span>
                </button>

                {data?.database && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border border-purple-400/30 bg-purple-500/10 text-purple-200">
                    <Database className="w-3 h-3 text-purple-300" />
                    <span>{data.database.engine === 'postgresql' ? 'PostgreSQL' : 'Local Store'}</span>
                  </span>
                )}
              </div>

              <h2 className="font-display text-xl sm:text-2xl lg:text-[26px] font-extrabold text-white tracking-tight leading-tight">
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
              <p className="text-xs text-purple-100/70 max-w-2xl">
                {isAr
                  ? 'رصد استخباراتي حقيقي وموثّق للمحافظات العراقية الـ 18 عبر AlienVault OTX وAbuseIPDB v2 وCISA KEV.'
                  : 'Verified, evidence-based cyber threat intelligence across all 18 Iraqi governorates via OTX, AbuseIPDB v2 & CISA KEV.'}
              </p>
            </div>

            {/* Cohesive Command Actions */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={exportingPdf || loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600/90 to-amber-500/90 text-white shadow-md shadow-purple-950/50 hover:brightness-110 disabled:opacity-50 transition-all"
                title={isAr ? 'تصدير تقرير تنفيذي رسمي بصيغة PDF' : 'Download Official Executive PDF Brief'}
              >
                <FileDown className={`w-3.5 h-3.5 ${exportingPdf ? 'animate-bounce' : ''}`} />
                <span>{exportingPdf ? (isAr ? 'جاري التصدير...' : 'Generating...') : isAr ? 'تقرير PDF رسمي' : 'Executive PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => setFocusMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  focusMode
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                    : 'border-purple-400/30 bg-purple-950/45 text-purple-100 hover:border-purple-300/50'
                }`}
                title={isAr ? 'توسيع الخريطة للعرض أمام لجنة التحكيم' : 'Toggle Presentation Focus Mode'}
              >
                {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5 text-purple-300" />}
                <span className="hidden sm:inline">{focusMode ? (isAr ? 'إنهاء التركيز' : 'Exit Focus') : isAr ? 'وضع العرض' : 'Focus Map'}</span>
              </button>

              <button
                type="button"
                onClick={() => setView3D((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-purple-400/30 bg-purple-950/45 text-purple-100 hover:border-amber-400/45 transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-amber-300" />
                <span>{view3D ? '3D' : '2D'}</span>
              </button>

              <button
                type="button"
                onClick={() => fetchOverview(filters, true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 disabled:opacity-50 transition-colors"
                aria-label={isAr ? 'تحديث البيانات' : 'Refresh Feed'}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isAr ? 'تحديث' : 'Refresh'}</span>
              </button>

              {!standalone && (
                <Link
                  to="/app/iraq-threat-map"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border border-purple-400/40 bg-purple-500/20 text-purple-100 hover:bg-purple-500/30 transition-all"
                >
                  <span>{isAr ? 'ملء الشاشة' : 'Full View'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>

          {/* Error Banners (Only shown if an error occurs) */}
          {(error || exportError) && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{error || exportError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setExportError('');
                  if (error) fetchOverview(filters, true);
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-[11px] font-semibold hover:bg-rose-500/30"
              >
                {error ? (isAr ? 'إعادة المحاولة' : 'Retry') : (isAr ? 'إغلاق' : 'Dismiss')}
              </button>
            </div>
          )}

          {/* ================================================================
              ZONE 2: UNIFIED GLASS KPI BAR (Replaces 7 noisy stacked cards!)
             ================================================================ */}
          <div className="rounded-2xl border border-purple-400/20 bg-[#0B0A1F]/80 backdrop-blur-xl overflow-hidden">
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x rtl:divide-x-reverse divide-purple-500/15">
              {/* KPI 1: Verified Iraq Incidents */}
              <button
                type="button"
                onClick={() => handleKpiSelect('iraq_targeted_incident')}
                className={`p-3.5 sm:px-4 text-start transition-colors hover:bg-rose-500/10 ${
                  filters.attributionScope === 'iraq_targeted_incident' ? 'bg-rose-500/15 ring-1 ring-inset ring-rose-400/50' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-rose-200/85">
                  <span className="truncate">{isAr ? 'الحوادث المؤكدة بالعراق' : 'Verified Iraq Incidents'}</span>
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="text-xl sm:text-2xl font-extrabold font-mono text-white">
                    {loading ? '…' : metrics.verifiedIraqIncidents}
                  </span>
                  <span className="text-[10px] text-rose-300/70 truncate">
                    {isAr ? 'بدليل استهداف' : 'Direct evidence'}
                  </span>
                </div>
              </button>

              {/* KPI 2: Iraq Threat Indicators */}
              <button
                type="button"
                onClick={() => handleKpiSelect('iraq_targeted_indicator')}
                className={`p-3.5 sm:px-4 text-start transition-colors hover:bg-purple-500/10 ${
                  filters.attributionScope === 'iraq_targeted_indicator' ? 'bg-purple-500/15 ring-1 ring-inset ring-purple-400/50' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-purple-200/85">
                  <span className="truncate">{isAr ? 'مؤشرات التهديد للعراق' : 'Iraq Threat Indicators'}</span>
                  <Activity className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="text-xl sm:text-2xl font-extrabold font-mono text-white">
                    {loading ? '…' : metrics.iraqThreatIndicators}
                  </span>
                  <span className="text-[10px] text-purple-200/65 truncate">AlienVault OTX</span>
                </div>
              </button>

              {/* KPI 3: Suspicious IPs */}
              <button
                type="button"
                onClick={() => handleKpiSelect('iraq_origin_ip')}
                className={`p-3.5 sm:px-4 text-start transition-colors hover:bg-amber-500/10 ${
                  filters.attributionScope === 'iraq_origin_ip' ? 'bg-amber-500/15 ring-1 ring-inset ring-amber-400/50' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-amber-200/85">
                  <span className="truncate">{isAr ? 'عناوين IP المشبوهة' : 'Suspicious IPs'}</span>
                  <Globe2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="text-xl sm:text-2xl font-extrabold font-mono text-white">
                    {loading ? '…' : metrics.suspiciousIps}
                  </span>
                  <span className="text-[10px] text-amber-200/65 truncate">AbuseIPDB v2</span>
                </div>
              </button>

              {/* KPI 4: Global Advisories */}
              <button
                type="button"
                onClick={() => handleKpiSelect('global_threat')}
                className={`p-3.5 sm:px-4 text-start transition-colors hover:bg-indigo-500/10 ${
                  filters.attributionScope === 'global_threat' ? 'bg-indigo-500/15 ring-1 ring-inset ring-indigo-400/50' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-indigo-200/85">
                  <span className="truncate">{isAr ? 'تنبيهات عالمية (KEV)' : 'Global Advisories (KEV)'}</span>
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="text-xl sm:text-2xl font-extrabold font-mono text-white">
                    {loading ? '…' : metrics.globalAdvisories}
                  </span>
                  <span className="text-[10px] text-indigo-200/65 truncate">
                    {isAr ? `${threatTypes.length} نوع تهديد` : `${threatTypes.length} classes`}
                  </span>
                </div>
              </button>
            </div>

            {/* Slim Integrated National Monitoring & Live Feed Status Strip */}
            <div className="px-4 py-2 border-t border-purple-500/15 bg-[#070817]/90 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className={`flex items-center gap-2 font-medium ${nationalMonitoringState.cls}`}>
                <span className={`w-2 h-2 rounded-full shrink-0 ${nationalMonitoringState.dot}`} />
                <span>{nationalMonitoringState.label}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {sources.map((src) => {
                  const isLive = src.status === 'live';
                  const needsKey = src.status === 'api_key_required';
                  return (
                    <button
                      key={src.sourceKey}
                      type="button"
                      onClick={openSourcesTab}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/[0.03] hover:bg-purple-500/15 border border-purple-400/20 text-[10px] text-slate-300 transition-colors"
                      title={
                        isLive
                          ? `${src.sourceName}: ${src.recordsCount} ${isAr ? 'سجل' : 'records'}`
                          : `${src.sourceName}: ${src.statusLabel?.[isAr ? 'ar' : 'en'] || src.status}`
                      }
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isLive ? 'bg-emerald-400' : needsKey ? 'bg-amber-400' : 'bg-rose-400'
                        }`}
                      />
                      <span className="font-medium">{src.sourceName}</span>
                      {isLive && <span className="font-mono text-emerald-300/90">({src.recordsCount})</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ================================================================
              ZONE 3: CLEAN COMMAND STAGE (Spacious Iraq 3D Map + Tabbed Console)
             ================================================================ */}
          <div className="grid lg:grid-cols-12 gap-4 items-stretch">
            {/* Interactive 18-Governorate 3D Iraq Map */}
            <div
              className={`${
                focusMode ? 'lg:col-span-12' : 'lg:col-span-7'
              } rounded-2xl border border-purple-500/30 bg-gradient-to-br from-[#060614] via-[#0B0920] to-[#060918] p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden transition-all duration-500 ${
                isAnthemPlaying ? 'iraq-map-anthem-active' : ''
              }`}
            >
              {/* Subtle Cyber Grid Background */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-30"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 50% 45%, rgba(168,85,247,0.22), transparent 62%), linear-gradient(to right, rgba(245,158,11,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(168,85,247,0.06) 1px, transparent 1px)',
                  backgroundSize: '100% 100%, 36px 36px, 36px 36px'
                }}
              />

              {/* Clean Map Top HUD */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-1">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                    <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">
                      {activeGov
                        ? isAr
                          ? `المحافظة المحددة: ${activeGov.nameAr}`
                          : `Selected: ${activeGov.nameEn}`
                        : isAr
                          ? 'خريطة العراق التفاعلية (18 محافظة)'
                          : 'Interactive Iraq Map (18 Governorates)'}
                    </span>
                  </div>

                  {/* Quick Governorate Jump Selector */}
                  <select
                    aria-label={isAr ? 'اختر محافظة عراقية' : 'Quick select Iraqi governorate'}
                    value={filters.governorate === 'unattributed' ? 'all' : filters.governorate}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFilters((prev) => ({ ...prev, governorate: v }));
                      if (v !== 'all') openResultsAndScroll();
                    }}
                    className="rounded-lg bg-[#0D0F26]/90 border border-purple-400/30 px-2.5 py-1 text-[11px] text-purple-100 focus:outline-none focus:border-amber-400"
                  >
                    <option value="all">{isAr ? 'كل المحافظات (18)' : 'All Governorates (18)'}</option>
                    {IRAQ_GOVERNORATES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {isAr ? g.nameAr : g.nameEn}
                      </option>
                    ))}
                  </select>

                  {activeGov && (
                    <button
                      type="button"
                      onClick={() => setFilters((prev) => ({ ...prev, governorate: 'all' }))}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-500/20 border border-purple-400/40 text-[11px] text-purple-100 hover:bg-purple-500/30 transition-colors"
                    >
                      <X className="w-3 h-3" />
                      <span>{isAr ? 'إلغاء' : 'Clear'}</span>
                    </button>
                  )}
                </div>

                {/* Official Iraqi National Anthem (Mawtini) Audio Control — Preserved Inside Map Canvas Only */}
                <button
                  type="button"
                  onClick={handleToggleAnthem}
                  aria-pressed={isAnthemPlaying}
                  title={
                    isAr
                      ? 'النشيد الوطني العراقي الرسمي (موطني) — تشغيل مرة واحدة عند التفعيل'
                      : 'Official Iraqi National Anthem (Mawtini) — Plays once on user activation'
                  }
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-all duration-300 shrink-0 ${
                    isAnthemPlaying
                      ? 'border-amber-400/75 bg-gradient-to-r from-purple-700/90 via-fuchsia-700/80 to-amber-600/80 text-white shadow-[0_0_20px_rgba(168,85,247,0.5)]'
                      : 'border-purple-400/40 bg-purple-950/75 text-purple-100 hover:border-amber-400/60 hover:bg-purple-900/75'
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
                      <span>{isAr ? 'النشيد الوطني (موطني)' : 'Anthem (Mawtini)'}</span>
                    </>
                  )}
                </button>
              </div>

              {anthemError && (
                <div className="relative z-10 mb-2 text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-400/30 rounded-lg px-3 py-1.5">
                  {anthemError}
                </div>
              )}

              {/* 3D SVG Map Canvas */}
              <div
                className={`relative z-10 iraq-map-stage flex items-center justify-center py-1 ${
                  focusMode ? 'min-h-[440px] sm:min-h-[540px]' : 'min-h-[350px] sm:min-h-[415px]'
                }`}
              >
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
                  className={`relative z-10 w-full ${focusMode ? 'max-w-[600px]' : 'max-w-[470px]'} h-auto select-none ${
                    view3D ? 'iraq-map-3d' : 'iraq-map-2d'
                  } ${isAnthemPlaying ? 'iraq-map-anthem-svg' : ''}`}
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

                  {/* 3D Extruded Depth Base Silhouette */}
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

                  {/* Subtle Luminous SOC Telemetry Backbone Lines */}
                  <g pointerEvents="none" opacity="0.45">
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
                          strokeWidth="1.2"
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
                  <div className="pointer-events-none absolute top-2 end-2 rounded-xl border border-amber-400/45 bg-[#080716]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-xl text-xs max-w-[230px]">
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

              {/* Compact Map Legend & Zero-Fabrication Verification Bar */}
              <div className="relative z-10 mt-1 pt-2.5 border-t border-purple-400/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-3 text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_#EF4444]" />
                    <span>{isAr ? 'حادث موثق' : 'Verified Incident'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span>{isAr ? 'مؤشر منسوب' : 'Attributed'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-400" />
                    <span>{isAr ? 'بلا حوادث' : 'Clear'}</span>
                  </span>
                </div>

                {mapPins.length === 0 && (
                  <span className="inline-flex items-center gap-1.5 text-amber-200/85 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>
                      {isAr ? '0 نقاط مختلقة (شفافية 100%)' : '0 fabricated pins (100% verified)'}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* Unified Tabbed Side Intelligence Console (Replaces 5 Stacked Cluttered Boxes!) */}
            {!focusMode && (
              <div
                ref={sidePanelRef}
                className="lg:col-span-5 rounded-2xl border border-purple-500/25 bg-[#0A0A1D]/90 flex flex-col overflow-hidden"
              >
                {/* Segmented 3-Tab Switcher */}
                <div
                  role="tablist"
                  aria-label={isAr ? 'لوحات الاستخبارات السيبرانية' : 'Threat Intelligence Panels'}
                  className="grid grid-cols-3 gap-1 p-1.5 bg-[#060613]/90 border-b border-purple-400/20"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeSideTab === 'updates'}
                    onClick={() => setActiveSideTab('updates')}
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-bold transition-all ${
                      activeSideTab === 'updates'
                        ? 'bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow-sm'
                        : 'text-slate-400 hover:text-purple-100 hover:bg-white/[0.03]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{isAr ? 'التحديثات' : 'Updates'}</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeSideTab === 'threats'}
                    onClick={() => setActiveSideTab('threats')}
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-bold transition-all ${
                      activeSideTab === 'threats'
                        ? 'bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow-sm'
                        : 'text-slate-400 hover:text-purple-100 hover:bg-white/[0.03]'
                    }`}
                  >
                    <Activity className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{isAr ? 'التهديدات' : 'Threats'}</span>
                    <span className="font-mono text-[10px] opacity-80">({threatTypes.length})</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeSideTab === 'sources'}
                    onClick={() => setActiveSideTab('sources')}
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-bold transition-all ${
                      activeSideTab === 'sources'
                        ? 'bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow-sm'
                        : 'text-slate-400 hover:text-purple-100 hover:bg-white/[0.03]'
                    }`}
                  >
                    <Database className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{isAr ? 'المصادر' : 'Sources'}</span>
                    <span className="font-mono text-[10px] text-emerald-300">{liveSourceCount}/{sources.length || 3}</span>
                  </button>
                </div>

                {/* Tab Panel Body */}
                <div className="p-4 flex-1 flex flex-col justify-between min-h-[380px]">
                  {/* TAB 1: LATEST VERIFIED UPDATES */}
                  {activeSideTab === 'updates' && (
                    <div className="flex flex-col flex-1 justify-between gap-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          <span>{isAr ? 'آخر التحديثات الأمنية الموثوقة' : 'Latest Verified Updates'}</span>
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                          {isAr ? 'مباشر' : 'LIVE'}
                        </span>
                      </div>

                      <div className="space-y-2 overflow-y-auto max-h-[330px] pe-1 flex-1">
                        {loading ? (
                          <div className="text-xs text-slate-400 py-10 text-center">
                            {isAr ? 'جاري مزامنة المصادر الأمنية...' : 'Synchronizing CTI feeds...'}
                          </div>
                        ) : latestUpdates.length === 0 ? (
                          <div className="text-xs text-slate-400 py-10 text-center">
                            {isAr ? 'لا توجد تحديثات حالياً.' : 'No security updates available yet.'}
                          </div>
                        ) : (
                          latestUpdates.slice(0, 6).map((item) => {
                            const clsMeta = CLASSIFICATION_STYLES[item.classification] || CLASSIFICATION_STYLES.Unverified;
                            const attrMeta = ATTRIBUTION_STYLES[item.attributionScope] || ATTRIBUTION_STYLES.global_threat;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setSelectedRecord(item)}
                                className="w-full text-start rounded-xl p-2.5 border border-purple-400/15 bg-[#0F112A]/80 hover:border-amber-400/45 hover:bg-[#141636] transition-all space-y-1"
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${clsMeta.badge}`}>
                                    {isAr ? clsMeta.ar : clsMeta.en}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border truncate max-w-[55%] ${attrMeta.cls}`}>
                                    {isAr ? attrMeta.ar : attrMeta.en}
                                  </span>
                                </div>
                                <div className="text-xs font-semibold text-white line-clamp-1">{item.title}</div>
                                <div className="flex items-center justify-between text-[10px] text-slate-400">
                                  <span className="font-mono text-amber-300/90 truncate max-w-[54%]">{item.indicatorValue}</span>
                                  <span>
                                    {item.source} • {formatShortDate(item.observedAt, lang)}
                                  </span>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={openResultsAndScroll}
                        className="w-full py-2 rounded-xl border border-purple-400/30 bg-purple-500/10 hover:bg-purple-500/20 text-xs font-bold text-purple-100 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Table2 className="w-3.5 h-3.5 text-amber-300" />
                        <span>
                          {isAr
                            ? `عرض جميع السجلات والنتائج (${metrics.filteredTotal})`
                            : `View Full Results Ledger (${metrics.filteredTotal})`}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* TAB 2: DETECTED THREAT TYPES */}
                  {activeSideTab === 'threats' && (
                    <div className="flex flex-col flex-1 justify-between gap-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-amber-300" />
                          <span>{isAr ? 'أنواع التهديدات المكتشفة' : 'Detected Threat Types'}</span>
                        </span>
                        <span className="text-[11px] font-mono text-purple-200/75">
                          {metrics.totalStoredRecords} {isAr ? 'سجل' : 'records'}
                        </span>
                      </div>

                      {threatTypes.length === 0 ? (
                        <div className="text-xs text-slate-400 py-10 text-center flex-1">
                          {isAr ? 'لا توجد بيانات تهديدات مخزنة بعد.' : 'No threat intelligence records stored yet.'}
                        </div>
                      ) : (
                        <div className="space-y-3 overflow-y-auto max-h-[330px] pe-1 flex-1">
                          {threatTypes.slice(0, 8).map((item) => {
                            const pct = Math.max(8, Math.round((item.count / maxThreatCount) * 100));
                            const ttDisplay = getThreatTypeDisplay(item.type, item.typeAr);
                            const isSelected = filters.threatType === item.type;
                            return (
                              <button
                                key={item.type}
                                type="button"
                                onClick={() => handleThreatTypeSelect(item.type)}
                                className={`w-full text-start group rounded-lg p-1.5 transition-colors ${
                                  isSelected ? 'bg-purple-500/20 ring-1 ring-amber-400/50' : 'hover:bg-white/[0.03]'
                                }`}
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

                      <p className="text-[11px] text-slate-400 text-center">
                        {isAr ? 'اضغط على أي نوع تهديد لتصفية سجل النتائج تلقائياً' : 'Click any threat class to filter and inspect records'}
                      </p>
                    </div>
                  )}

                  {/* TAB 3: DATA SOURCES HEALTH + STRICT ATTRIBUTION POLICY */}
                  {activeSideTab === 'sources' && (
                    <div className="space-y-3 overflow-y-auto max-h-[385px] pe-1">
                      <div className="space-y-2">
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
                              className="rounded-xl px-3.5 py-2.5 border border-purple-400/20 bg-[#0F112A]/85 flex items-center justify-between gap-2.5"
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
                                    className="text-xs font-bold text-white hover:text-amber-300 truncate transition-colors inline-flex items-center gap-1"
                                  >
                                    <span>{src.sourceName}</span>
                                    <ExternalLink className="w-3 h-3 opacity-60" />
                                  </a>
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                                  {isLive
                                    ? isAr
                                      ? `مباشر • ${src.recordsCount} سجل`
                                      : `Live • ${src.recordsCount} records`
                                    : needsKey
                                      ? isAr
                                        ? 'يتطلب مفتاح API في متغيرات الخادم فقط'
                                        : 'Requires backend API key'
                                      : isAuthError
                                        ? isAr
                                          ? 'مفتاح API غير صالح أو منتهي'
                                          : 'Invalid or expired API key'
                                        : isRateLimited
                                          ? isAr
                                            ? 'حد الطلبات المؤقت مكتمل'
                                            : 'Rate limit reached'
                                          : isAr
                                            ? 'غير متصل حالياً'
                                            : 'Currently unreachable'}
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {isAr ? 'آخر تحديث: ' : 'Updated: '}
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

                      {/* Dynamic API Key Hint — Mentions ONLY Actually Missing Sources */}
                      {missingKeySources.length > 0 && (
                        <div className="rounded-xl border border-amber-400/30 bg-amber-500/8 px-3.5 py-2.5 text-[11px] text-amber-100/90 space-y-1">
                          <div className="font-bold text-amber-200 flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            <span>
                              {isAr
                                ? `لتفعيل: ${missingKeySources.map((s) => s.sourceName).join(' و')}`
                                : `To enable: ${missingKeySources.map((s) => s.sourceName).join(' & ')}`}
                            </span>
                          </div>
                          <p className="text-amber-100/75 leading-relaxed">
                            {isAr
                              ? 'أضف المفتاح المجاني في Environment Variables على الخادم فقط — لا يتم كشف أي مفتاح في المتصفح ولا تُعرض بيانات وهمية.'
                              : 'Configure the free key in backend Environment Variables only. Keys are never exposed to the browser and no fake data is substituted.'}
                          </p>
                        </div>
                      )}

                      {/* Strict Evidence & Attribution Policy (Preserved Completely Inside This Clean Tab) */}
                      <div className="rounded-xl border border-purple-400/25 bg-purple-950/30 px-3.5 py-3 text-[11px] text-purple-100/85 space-y-1">
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <Info className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                          <span>{isAr ? 'منهجية التحقق والفصل الصارم (العراق فقط)' : 'Strict Evidence & Iraq Attribution Policy'}</span>
                        </div>
                        <p className="leading-relaxed text-purple-100/75">
                          {isAr ? data?.attributionPolicy?.ar : data?.attributionPolicy?.en}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ================================================================
              ZONE 4: ON-DEMAND RESULTS ACTION BAR + COLLAPSIBLE LEDGER
              (Clean toggle button keeps the main view calm & uncluttered!)
             ================================================================ */}
          <div
            ref={resultsPanelRef}
            className="rounded-2xl border border-purple-500/30 bg-[#090A1D]/95 overflow-hidden transition-all"
          >
            {/* Always-Visible Clean Results Command Bar */}
            <div className="p-3.5 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Primary Expand/Collapse Results Button */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="toggle-results-ledger-btn"
                  onClick={() => setShowResults((v) => !v)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                    showResults
                      ? 'border-amber-400/55 bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-lg shadow-purple-950/40'
                      : 'border-purple-400/45 bg-gradient-to-r from-purple-700/70 via-indigo-700/60 to-purple-700/70 text-white hover:border-amber-400/60 hover:brightness-110 shadow-md shadow-purple-950/30'
                  }`}
                >
                  <Table2 className="w-4 h-4 text-amber-300" />
                  <span>
                    {showResults
                      ? isAr
                        ? 'إخفاء سجل النتائج والتفاصيل'
                        : 'Hide Threat Ledger'
                      : isAr
                        ? 'عرض سجل النتائج والتحليل المفصّل'
                        : 'Show Threat Results & Ledger'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-black/30 text-amber-200 border border-amber-300/30">
                    {metrics.filteredTotal}
                  </span>
                  {showResults ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {/* Quick Filter Chips (1-Click Access Without Opening 6 Dropdowns!) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { key: 'all', ar: 'الكل', en: 'All', count: metrics.totalStoredRecords },
                    { key: 'iraq_targeted_indicator', ar: 'مؤشرات العراق', en: 'Iraq OTX', count: metrics.iraqThreatIndicators },
                    { key: 'global_threat', ar: 'عالمي KEV', en: 'Global KEV', count: metrics.globalAdvisories },
                    { key: 'iraq_targeted_incident', ar: 'حوادث مؤكدة', en: 'Verified', count: metrics.verifiedIraqIncidents }
                  ].map((chip) => {
                    const active = filters.attributionScope === chip.key;
                    return (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => {
                          setFilters((p) => ({ ...p, attributionScope: chip.key }));
                          setShowResults(true);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                          active
                            ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                            : 'border-purple-400/20 bg-white/[0.03] text-slate-300 hover:border-purple-400/45 hover:text-white'
                        }`}
                      >
                        {isAr ? chip.ar : chip.en}{' '}
                        <span className="font-mono opacity-80">({chip.count})</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Analyst Export Tools (JSON / CSV / Reset) */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-amber-400/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 transition-colors"
                  >
                    {isAr ? `إعادة ضبط (${activeFilterCount})` : `Reset (${activeFilterCount})`}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleExportJson}
                  disabled={!data || records.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-purple-400/25 bg-purple-950/40 text-purple-200 hover:border-amber-400/45 disabled:opacity-40 transition-colors"
                  title={isAr ? 'تصدير النتائج بصيغة JSON للتحليل' : 'Export filtered records as JSON'}
                >
                  <Download className="w-3 h-3 text-purple-300" />
                  <span>JSON</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={!data || records.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-purple-400/25 bg-purple-950/40 text-purple-200 hover:border-amber-400/45 disabled:opacity-40 transition-colors"
                  title={isAr ? 'تصدير النتائج بصيغة CSV لجدول Excel' : 'Export filtered records as CSV'}
                >
                  <Download className="w-3 h-3 text-amber-300" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Expandable Full Results & Filters Drawer */}
            {showResults && (
              <div className="border-t border-purple-400/20 p-4 space-y-3.5 bg-[#070816]/75">
                {/* Search Bar + Toggle Advanced Filters */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <form onSubmit={handleSearchSubmit} className="relative flex-1 flex items-center">
                    <Search className="w-4 h-4 text-purple-300 absolute start-3 pointer-events-none" />
                    <input
                      type="text"
                      value={searchDraft}
                      onChange={(e) => setSearchDraft(e.target.value)}
                      placeholder={
                        isAr
                          ? 'ابحث برقم CVE أو عنوان IP أو اسم التهديد ثم اضغط Enter...'
                          : 'Search by CVE, IP, domain, or title and press Enter...'
                      }
                      className="w-full rounded-xl bg-[#0F112A] border border-purple-400/30 ps-9 pe-20 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      className="absolute end-1.5 px-3 py-1 rounded-lg bg-purple-600/80 hover:bg-purple-500 text-[11px] font-bold text-white transition-colors"
                    >
                      {isAr ? 'بحث' : 'Search'}
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={() => setShowAdvancedFilters((v) => !v)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                      showAdvancedFilters || activeFilterCount > 0
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                        : 'border-purple-400/30 bg-[#0F112A] text-purple-100 hover:border-purple-300/50'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تصفية متقدمة' : 'Advanced Filters'}</span>
                    {activeFilterCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-amber-400/20 text-amber-200 font-mono text-[10px]">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                </div>

                {/* Collapsible 5-Dropdown Advanced Filters */}
                {showAdvancedFilters && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 p-3 rounded-xl border border-purple-400/20 bg-[#0B0C21]/90">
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
                  </div>
                )}

                {/* Records Table (Desktop) & Stacked Cards (Mobile) */}
                {loading ? (
                  <div className="py-10 text-center text-xs text-purple-200/75">
                    {isAr ? 'جاري تحميل سجل استخبارات التهديدات...' : 'Loading threat intelligence ledger...'}
                  </div>
                ) : records.length === 0 ? (
                  <div className="py-8 text-center space-y-2 rounded-xl border border-dashed border-purple-400/25 bg-[#0C0D22]/60 px-4">
                    <div className="text-sm font-bold text-white">
                      {isAr ? 'لا توجد سجلات مطابقة لمعايير التصفية الحالية' : 'No records match the selected filters'}
                    </div>
                    <p className="text-xs text-slate-400 max-w-lg mx-auto">
                      {isAr
                        ? 'لا يقوم النظام باختلاق حوادث أو مواقع غير موثقة. جرّب توسيع الفلاتر أو اختيار نطاق إسناد آخر.'
                        : 'This platform never fabricates unverified incidents or governorate locations. Try broadening filters.'}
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
                          {records.slice(0, visibleCount).map((rec) => {
                            const clsMeta = CLASSIFICATION_STYLES[rec.classification] || CLASSIFICATION_STYLES.Unverified;
                            const attrMeta = ATTRIBUTION_STYLES[rec.attributionScope] || ATTRIBUTION_STYLES.global_threat;
                            const govObj = rec.governorate ? govById[rec.governorate] : null;
                            const tt = getThreatTypeDisplay(rec.threatType, rec.threatTypeAr);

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
                                    {isAr ? `${tt.en} — ${tt.ar}` : tt.en}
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
                      {records.slice(0, visibleCount).map((rec) => {
                        const clsMeta = CLASSIFICATION_STYLES[rec.classification] || CLASSIFICATION_STYLES.Unverified;
                        const attrMeta = ATTRIBUTION_STYLES[rec.attributionScope] || ATTRIBUTION_STYLES.global_threat;
                        const govObj = rec.governorate ? govById[rec.governorate] : null;
                        const tt = getThreatTypeDisplay(rec.threatType, rec.threatTypeAr);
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
                              {isAr ? `${tt.en} — ${tt.ar}` : tt.en}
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

                    {/* Clean Pagination Footer */}
                    {records.length > visibleCount && (
                      <div className="flex items-center justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => setVisibleCount((n) => n + 15)}
                          className="px-5 py-2 rounded-xl border border-purple-400/35 bg-purple-500/10 hover:bg-purple-500/20 text-xs font-bold text-purple-100 transition-colors"
                        >
                          {isAr
                            ? `عرض المزيد (${records.length - visibleCount} سجل متبقٍ)`
                            : `Load More (${records.length - visibleCount} remaining)`}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Record Inspection Modal (Preserves Exact Dark Purple Design + Ordered Beginner Friendly Explanation + Copy & SOC Pivot) */}
      {selectedRecord && (() => {
        const clsMeta = CLASSIFICATION_STYLES[selectedRecord.classification] || CLASSIFICATION_STYLES.Unverified;
        const attrMeta = ATTRIBUTION_STYLES[selectedRecord.attributionScope] || ATTRIBUTION_STYLES.global_threat;
        const sevMeta = SEVERITY_STYLES[selectedRecord.severity] || SEVERITY_STYLES.Unknown;
        const ttDisplay = getThreatTypeDisplay(selectedRecord.threatType, selectedRecord.threatTypeAr);
        const guide = getBeginnerThreatGuide(selectedRecord.threatType, lang);
        const hasValidRef = isValidOfficialRecordUrl(selectedRecord.referenceUrl);
        const govObj = selectedRecord.governorate ? govById[selectedRecord.governorate] : null;
        const notAvailableLabel = isAr ? 'غير متوفر' : 'Not Available';
        const isIpIndicator = selectedRecord.indicatorType === 'ip' || /^\d{1,3}(\.\d{1,3}){3}$/.test(String(selectedRecord.indicatorValue || ''));
        const isUrlOrDomain = ['url', 'domain', 'hostname'].includes(selectedRecord.indicatorType);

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
                    <span
                      data-testid="modal-severity-badge"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${sevMeta.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${sevMeta.dot}`} />
                      <span>
                        {isAr ? `الخطورة: ${sevMeta.ar}` : `Severity: ${sevMeta.en}`}
                      </span>
                    </span>

                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${clsMeta.badge}`}>
                      {isAr ? clsMeta.ar : selectedRecord.classification}
                    </span>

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

              {/* Verified Source Summary */}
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

              {/* 5–8. Beginner Friendly Explanation Section */}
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

              {/* 9. Official Reference + Copy Summary + Cross-Module SOC Pivot */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  {hasValidRef ? (
                    <a
                      href={selectedRecord.referenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="modal-official-ref-link"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-bold text-amber-200 transition-colors"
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
                    onClick={() => handleCopyRecordSummary(selectedRecord)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-purple-400/35 bg-purple-500/10 hover:bg-purple-500/20 text-xs font-semibold text-purple-100 transition-colors"
                  >
                    {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-purple-300" />}
                    <span>{copiedSummary ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ الملخص' : 'Copy Brief'}</span>
                  </button>

                  {isIpIndicator && (
                    <Link
                      to="/app/ip-reputation"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-xs font-semibold text-sky-200 transition-colors"
                    >
                      <span>{isAr ? 'فحص في AI IP Analysis' : 'Inspect in IP Analysis'}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  )}

                  {isUrlOrDomain && (
                    <Link
                      to="/app/phishing-analyzer"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-xs font-semibold text-sky-200 transition-colors"
                    >
                      <span>{isAr ? 'تحليل في محلل التصيد' : 'Check in Phishing Analyzer'}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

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

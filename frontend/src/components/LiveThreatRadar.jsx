import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import {
  Radio,
  RefreshCw,
  ShieldAlert,
  Clock,
  Database,
  MapPin,
  FlaskConical,
  X,
  Activity
} from 'lucide-react';
import { apiGet } from '../utils/api';

// Red, Orange, and Electric Blue hotspot palette matching SOC command display
const TYPE_META = {
  Malware: {
    color: '#EF4444',
    glowId: 'hotspot-red',
    dotClass: 'bg-red-500 shadow-[0_0_10px_#EF4444]',
    badge: 'bg-red-500/20 text-red-300 border-red-400/45'
  },
  Phishing: {
    color: '#F97316',
    glowId: 'hotspot-orange',
    dotClass: 'bg-orange-500 shadow-[0_0_10px_#F97316]',
    badge: 'bg-orange-500/20 text-orange-300 border-orange-400/45'
  },
  DDoS: {
    color: '#38BDF8',
    glowId: 'hotspot-blue',
    dotClass: 'bg-sky-400 shadow-[0_0_10px_#38BDF8]',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-400/45'
  },
  'Brute Force': {
    color: '#F97316',
    glowId: 'hotspot-orange',
    dotClass: 'bg-orange-400 shadow-[0_0_10px_#FB923C]',
    badge: 'bg-orange-500/20 text-orange-200 border-orange-400/45'
  }
};

const SVG_WIDTH = 1400;
const SVG_HEIGHT = 720;

export function LiveThreatRadar({ lang = 'en' }) {
  const [radar, setRadar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState('All');
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(true);

  const { countryFeatures, projection, pathGenerator, graticuleLines } = useMemo(() => {
    const raw = feature(worldAtlas, worldAtlas.objects.countries);
    // Exclude Antarctica (ISO 010) for balanced SOC map framing
    const filtered = {
      type: 'FeatureCollection',
      features: raw.features.filter((f) => f.id !== '010')
    };

    const proj = geoNaturalEarth1().fitExtent(
      [
        [24, 52],
        [SVG_WIDTH - 24, SVG_HEIGHT - 24]
      ],
      filtered
    );
    const pGen = geoPath(proj);

    // Subtle lat/lon reference grid lines
    const lats = [-45, -15, 15, 45, 70].map((lat) => ({
      type: 'LineString',
      coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat])
    }));
    const lons = [-120, -60, 0, 60, 120].map((lon) => ({
      type: 'LineString',
      coordinates: Array.from({ length: 33 }, (_, i) => [lon, -60 + i * 4.5])
    }));

    return {
      countryFeatures: filtered.features,
      projection: proj,
      pathGenerator: pGen,
      graticuleLines: [...lats, ...lons].map((g) => pGen(g))
    };
  }, []);

  const fetchRadar = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const data = await apiGet('/threat-radar/live');
      setRadar(data);
      setSelectedEventId((prev) => {
        if (prev && data.events?.some((e) => e.id === prev)) return prev;
        return data.events?.[0]?.id || null;
      });
    } catch {
      // Preserve last loaded state on transient network failure
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchRadar(false);
    const interval = setInterval(() => fetchRadar(false), 60000);
    return () => clearInterval(interval);
  }, [fetchRadar]);

  const events = radar?.events || [];
  const visibleEvents =
    activeFilter === 'All' ? events : events.filter((ev) => ev.type === activeFilter);

  const selectedEvent =
    visibleEvents.find((ev) => ev.id === selectedEventId) ||
    visibleEvents[0] ||
    events[0] ||
    null;

  const isSimulated = Boolean(radar?.simulated);
  const filterTypes = ['All', 'DDoS', 'Malware', 'Phishing', 'Brute Force'];

  const handleSelectEvent = (id) => {
    setSelectedEventId(id);
    setDetailsOpen(true);
  };

  return (
    <div className="relative w-full min-h-[calc(100vh-4rem)] bg-[#020714] text-slate-100 overflow-hidden flex flex-col justify-between border-b border-cyan-400/20">
      {/* Subtle Atmospheric SOC Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(14, 116, 144, 0.14) 0%, rgba(2, 7, 20, 0.85) 68%, #01040D 100%)'
        }}
      />

      {/* TOP SOC COMMAND BAR */}
      <div className="relative z-20 px-4 sm:px-6 py-3 bg-[#030A1C]/85 backdrop-blur-xl border-b border-cyan-400/20 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  isSimulated ? 'bg-amber-400' : 'bg-red-500'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  isSimulated ? 'bg-amber-400' : 'bg-red-500'
                }`}
              />
            </span>
            <h1 className="font-display font-bold tracking-[0.14em] text-sm sm:text-base text-white">
              LIVE THREAT INTELLIGENCE
            </h1>
          </div>

          {isSimulated ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
              <FlaskConical className="w-3 h-3" />
              <span>{lang === 'ar' ? 'محاكاة احتياطية' : 'SIMULATED FALLBACK'}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <Radio className="w-3 h-3" />
              <span>{lang === 'ar' ? 'مصادر عامة موثوقة مباشرة' : 'LIVE PUBLIC CTI'}</span>
            </span>
          )}

          <span className="hidden md:inline-block text-[11px] font-mono text-cyan-300/75">
            {radar?.sources?.join(' • ') || 'Connecting...'}
          </span>
        </div>

        {/* Real Statistics + Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-4 text-xs font-mono">
            <div className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-cyan-400/20">
              <span className="text-slate-400">{lang === 'ar' ? 'الأحداث:' : 'Events:'} </span>
              <span className="font-bold text-cyan-300">{loading ? '...' : radar?.metrics?.trackedEvents ?? 0}</span>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-cyan-400/20">
              <span className="text-slate-400">CISA KEV: </span>
              <span className="font-bold text-sky-300">
                {loading ? '...' : (radar?.metrics?.cisaKevCatalogTotal || 0).toLocaleString('en-US')}
              </span>
            </div>
            <div className="hidden sm:block px-2.5 py-1 rounded-lg bg-white/[0.04] border border-cyan-400/20">
              <span className="text-slate-400">DShield: </span>
              <span className="font-bold text-orange-300">
                {loading
                  ? '...'
                  : radar?.metrics?.sensorReportsObserved
                  ? (radar.metrics.sensorReportsObserved).toLocaleString('en-US')
                  : '0'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {filterTypes.map((ft) => {
              const active = activeFilter === ft;
              const dotColor = TYPE_META[ft]?.color;
              const count = ft === 'All' ? events.length : radar?.typeCounts?.[ft] ?? 0;
              return (
                <button
                  key={ft}
                  type="button"
                  onClick={() => setActiveFilter(ft)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/20 text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-400/40'
                  }`}
                >
                  {dotColor && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: dotColor }} />}
                  <span>{ft}</span>
                  <span className="font-mono text-[10px] text-slate-400">{count}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => fetchRadar(true)}
              disabled={refreshing}
              className="p-1.5 rounded-lg border border-cyan-400/25 bg-white/5 text-cyan-300 hover:bg-white/10 disabled:opacity-50"
              title={lang === 'ar' ? 'تحديث البيانات' : 'Refresh Live Threat Radar'}
              aria-label="Refresh Live Threat Radar"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* FULL-SCREEN REALISTIC GEOGRAPHIC SOC WORLD MAP */}
      <div className="relative flex-1 flex items-center justify-center min-h-[360px] sm:min-h-[520px] lg:min-h-[calc(100vh-11rem)]">
        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="w-full h-full max-h-[calc(100vh-8.5rem)] select-none block"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Live Global Threat Intelligence Map"
        >
          <defs>
            {/* Digital Dot-Matrix Landmass Texture */}
            <pattern id="soc-dot-grid" width="6" height="6" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.85" fill="#60A5FA" fillOpacity="0.38" />
            </pattern>

            {/* Glowing Borders Filter */}
            <filter id="map-coast-glow" x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation="1.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            {/* Intense Hotspot Radial Blooms (Red / Orange / Blue) */}
            <radialGradient id="hotspot-red" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="22%" stopColor="#EF4444" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#DC2626" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="hotspot-orange" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="24%" stopColor="#F97316" stopOpacity="0.95" />
              <stop offset="58%" stopColor="#EA580C" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="hotspot-blue" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="24%" stopColor="#38BDF8" stopOpacity="0.95" />
              <stop offset="58%" stopColor="#2563EB" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Lat/Lon Graticule Lines */}
          <g>
            {graticuleLines.map((d, idx) => (
              <path key={idx} d={d} fill="none" stroke="#1E3A8A" strokeOpacity="0.22" strokeWidth="0.7" />
            ))}
          </g>

          {/* Real World Countries (Geographic Coastlines & Borders + Dot Matrix Fill) */}
          <g filter="url(#map-coast-glow)">
            {countryFeatures.map((country, idx) => {
              const d = pathGenerator(country);
              if (!d) return null;
              return (
                <g key={country.id || idx}>
                  <path
                    d={d}
                    fill="#071738"
                    fillOpacity="0.88"
                    stroke="#38BDF8"
                    strokeOpacity="0.45"
                    strokeWidth="0.7"
                  />
                  <path d={d} fill="url(#soc-dot-grid)" pointerEvents="none" />
                </g>
              );
            })}
          </g>

          {/* Intercontinental Animated Threat Trajectories */}
          <g>
            {visibleEvents.map((ev, idx) => {
              const meta = TYPE_META[ev.type] || TYPE_META.DDoS;
              const p1 = projection([ev.origin.lon, ev.origin.lat]);
              const p2 = projection([ev.target.lon, ev.target.lat]);
              if (!p1 || !p2) return null;

              const midX = (p1[0] + p2[0]) / 2;
              const dist = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
              const lift = Math.min(170, Math.max(35, dist * 0.28));
              const midY = Math.min(p1[1], p2[1]) - lift;
              const arcPath = `M ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
              const isSelected = selectedEvent?.id === ev.id;

              return (
                <g key={`arc-${ev.id}`}>
                  <path
                    d={arcPath}
                    fill="none"
                    stroke={meta.color}
                    strokeOpacity={isSelected ? 0.55 : 0.24}
                    strokeWidth={isSelected ? 1.8 : 1.1}
                  />
                  <path
                    d={arcPath}
                    fill="none"
                    stroke={meta.color}
                    strokeOpacity="0.85"
                    strokeWidth={isSelected ? 2.2 : 1.4}
                    strokeLinecap="round"
                    className="threat-arc-animated"
                  />
                  {/* Moving Glowing Packet Along the Trajectory */}
                  <circle r={isSelected ? 3.8 : 2.6} fill="#FFFFFF" opacity="0.95">
                    <animateMotion
                      dur={`${3.0 + (idx % 4) * 0.55}s`}
                      repeatCount="indefinite"
                      path={arcPath}
                    />
                  </circle>
                  <circle cx={p2[0]} cy={p2[1]} r="3.5" fill="#38BDF8" fillOpacity="0.65" />
                </g>
              );
            })}
          </g>

          {/* Red / Orange / Blue Glowing Threat Hotspots */}
          <g>
            {visibleEvents.map((ev) => {
              const meta = TYPE_META[ev.type] || TYPE_META.DDoS;
              const pt = projection([ev.origin.lon, ev.origin.lat]);
              if (!pt) return null;
              const isSelected = selectedEvent?.id === ev.id;

              return (
                <g
                  key={`node-${ev.id}`}
                  onClick={() => handleSelectEvent(ev.id)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') handleSelectEvent(ev.id);
                  }}
                >
                  {/* Large Radial Hotspot Flare */}
                  <circle
                    cx={pt[0]}
                    cy={pt[1]}
                    r={isSelected ? 30 : 22}
                    fill={`url(#${meta.glowId})`}
                  />
                  {/* Pulsing Ring */}
                  <circle
                    cx={pt[0]}
                    cy={pt[1]}
                    r="11"
                    fill="none"
                    stroke={meta.color}
                    strokeWidth="1.2"
                    strokeOpacity="0.7"
                  >
                    <animate attributeName="r" values="7;22;7" dur="2.8s" repeatCount="indefinite" />
                    <animate attributeName="stroke-opacity" values="0.85;0;0.85" dur="2.8s" repeatCount="indefinite" />
                  </circle>
                  {/* Crisp Core Point */}
                  <circle
                    cx={pt[0]}
                    cy={pt[1]}
                    r={isSelected ? 6.5 : 4.8}
                    fill={meta.color}
                    stroke="#FFFFFF"
                    strokeWidth={isSelected ? 1.8 : 1}
                  />
                </g>
              );
            })}
          </g>
        </svg>

        {/* FLOATING COMPACT SIDEBAR: RECENT SECURITY EVENTS */}
        <aside className="hidden lg:flex flex-col w-80 max-h-[calc(100%-2.5rem)] absolute top-4 end-4 z-20 rounded-2xl border border-cyan-400/25 bg-[#030B1E]/80 backdrop-blur-xl shadow-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-cyan-400/15 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-display font-bold tracking-wider text-cyan-200 uppercase">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>{lang === 'ar' ? 'الأحداث الأمنية الأخيرة' : 'Recent Security Events'}</span>
            </div>
            <span className="text-[11px] font-mono text-cyan-300">{visibleEvents.length}</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {visibleEvents.map((ev) => {
              const meta = TYPE_META[ev.type] || TYPE_META.DDoS;
              const isSelected = selectedEvent?.id === ev.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => handleSelectEvent(ev.id)}
                  className={`w-full text-start px-3.5 py-2.5 transition-colors hover:bg-white/[0.06] ${
                    isSelected ? 'bg-cyan-500/15 border-s-2 border-cyan-400' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                      <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                      {ev.type}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">{ev.country}</span>
                  </div>
                  <div className="text-xs text-slate-200 font-medium truncate mt-0.5">{ev.title[lang]}</div>
                  <div className="text-[10px] font-mono text-cyan-300/75 truncate mt-0.5">
                    {ev.source}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* FLOATING SELECTED THREAT DETAILS HUD (Desktop) */}
        {selectedEvent && detailsOpen && (
          <div className="hidden lg:block absolute bottom-4 start-4 z-20 w-[410px] max-w-[calc(100%-23rem)] rounded-2xl border border-cyan-400/30 bg-[#030B1E]/88 backdrop-blur-xl p-4 shadow-2xl space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert
                  className="w-4 h-4 shrink-0"
                  style={{ color: TYPE_META[selectedEvent.type]?.color || '#38BDF8' }}
                />
                <span className="font-display font-bold text-sm text-white truncate">
                  {selectedEvent.title[lang]}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${TYPE_META[selectedEvent.type]?.badge || ''}`}>
                  {selectedEvent.type}
                </span>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
                  aria-label="Close threat details"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="font-mono text-xs text-cyan-200 bg-[#020714] px-3 py-1.5 rounded-lg border border-white/10 truncate" dir="ltr">
              {selectedEvent.indicator}
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{selectedEvent.summary[lang]}</p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-300 border-t border-white/10">
              <span className="inline-flex items-center gap-1">
                <Database className="w-3 h-3 text-cyan-400" />
                {selectedEvent.source}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-cyan-400" />
                {selectedEvent.region}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
                <Clock className="w-3 h-3 text-cyan-400" />
                {new Date(selectedEvent.detectedAt).toISOString().replace('T', ' ').slice(0, 19)} UTC
              </span>
            </div>
          </div>
        )}
      </div>

      {/* MOBILE / TABLET EVENT DETAILS & RECENT EVENTS LIST */}
      <div className="lg:hidden relative z-20 px-4 pb-4 space-y-3 bg-[#030A1C]/90 border-t border-cyan-400/15 pt-3">
        {selectedEvent && (
          <div className="rounded-xl border border-cyan-400/25 bg-white/[0.04] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-white truncate">{selectedEvent.title[lang]}</span>
              <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${TYPE_META[selectedEvent.type]?.badge || ''}`}>
                {selectedEvent.type}
              </span>
            </div>
            <div className="font-mono text-[11px] text-cyan-200 bg-[#020714] px-2.5 py-1 rounded border border-white/10 truncate" dir="ltr">
              {selectedEvent.indicator}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
              <span>{selectedEvent.source}</span>
              <span>{selectedEvent.region}</span>
              <span className="font-mono">{new Date(selectedEvent.detectedAt).toISOString().replace('T', ' ').slice(0, 19)} UTC</span>
            </div>
          </div>
        )}

        <div className="flex gap-2 overflow-x-auto pb-1">
          {visibleEvents.map((ev) => {
            const meta = TYPE_META[ev.type] || TYPE_META.DDoS;
            const isSelected = selectedEvent?.id === ev.id;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => handleSelectEvent(ev.id)}
                className={`shrink-0 w-56 text-start rounded-xl border p-2.5 text-xs transition-colors ${
                  isSelected
                    ? 'border-cyan-400 bg-cyan-500/15'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-white">
                    <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                    {ev.type}
                  </span>
                  <span className="font-mono text-slate-400">{ev.country}</span>
                </div>
                <div className="text-slate-200 truncate mt-1 font-medium">{ev.title[lang]}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Transparency Footnote */}
      <div className="relative z-20 px-4 sm:px-6 py-2 bg-[#020817]/95 border-t border-cyan-400/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>{radar?.trajectoryNote?.[lang]}</span>
        <span className="font-mono text-cyan-300/80">
          {lang === 'ar' ? 'انقر على أي نقطة مضيئة لعرض تفاصيل التهديد' : 'Click any glowing threat hotspot to inspect details'}
        </span>
      </div>
    </div>
  );
}

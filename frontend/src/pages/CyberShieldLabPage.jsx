import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FlaskConical,
  Fingerprint,
  EyeOff,
  Radio,
  AudioWaveform,
  ImageOff,
  QrCode,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Layers,
  Sparkles
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CYBER_LAB_TOOLS } from '../data/cyberLabTools';

const ICON_MAP = {
  fingerprint: Fingerprint,
  'eye-off': EyeOff,
  radio: Radio,
  'audio-waveform': AudioWaveform,
  'image-off': ImageOff,
  'qr-code': QrCode
};

const ACCENT_STYLES = {
  amber: {
    border: 'border-amber-400/35 hover:border-amber-400/75',
    iconBg: 'bg-amber-500/15 border-amber-400/45 text-amber-300 shadow-[0_0_24px_-6px_rgba(251,191,36,0.55)]',
    btn: 'bg-gradient-to-r from-amber-500 to-yellow-400 text-[#070618] hover:brightness-110 shadow-[0_0_24px_-6px_rgba(245,158,11,0.6)]',
    glow: 'bg-amber-500/15'
  },
  purple: {
    border: 'border-purple-500/35 hover:border-purple-400/75',
    iconBg: 'bg-purple-500/15 border-purple-400/45 text-purple-300 shadow-[0_0_24px_-6px_rgba(168,85,247,0.55)]',
    btn: 'bg-gradient-to-r from-purple-600 to-fuchsia-500 text-white hover:brightness-110 shadow-[0_0_24px_-6px_rgba(168,85,247,0.6)]',
    glow: 'bg-purple-600/20'
  },
  emerald: {
    border: 'border-emerald-500/35 hover:border-emerald-400/75',
    iconBg: 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300 shadow-[0_0_24px_-6px_rgba(16,185,129,0.55)]',
    btn: 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-[#04131A] hover:brightness-110 shadow-[0_0_24px_-6px_rgba(16,185,129,0.6)]',
    glow: 'bg-emerald-500/15'
  },
  cyan: {
    border: 'border-cyan-500/30 hover:border-cyan-400/65',
    iconBg: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300',
    btn: 'bg-slate-900/80 dark:bg-white/5 hover:bg-cyan-500/15 text-slate-200 border border-cyan-400/35',
    glow: 'bg-cyan-500/15'
  },
  indigo: {
    border: 'border-indigo-500/30 hover:border-indigo-400/65',
    iconBg: 'bg-indigo-500/15 border-indigo-400/40 text-indigo-300',
    btn: 'bg-slate-900/80 dark:bg-white/5 hover:bg-indigo-500/15 text-slate-200 border border-indigo-400/35',
    glow: 'bg-indigo-500/15'
  },
  rose: {
    border: 'border-rose-500/30 hover:border-rose-400/65',
    iconBg: 'bg-rose-500/15 border-rose-400/40 text-rose-300',
    btn: 'bg-slate-900/80 dark:bg-white/5 hover:bg-rose-500/15 text-slate-200 border border-rose-400/35',
    glow: 'bg-rose-500/15'
  }
};

export function CyberShieldLabPage() {
  const { lang, isRTL } = useApp();
  const isAr = lang === 'ar';
  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'available' | 'in_development'

  const counts = useMemo(() => {
    const available = CYBER_LAB_TOOLS.filter((t) => t.status === 'available').length;
    const inDev = CYBER_LAB_TOOLS.filter((t) => t.status === 'in_development').length;
    return { all: CYBER_LAB_TOOLS.length, available, inDev };
  }, []);

  const visibleTools = useMemo(() => {
    if (statusFilter === 'all') return CYBER_LAB_TOOLS;
    return CYBER_LAB_TOOLS.filter((t) => t.status === statusFilter);
  }, [statusFilter]);

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 pb-8">
      {/* Cyber Shield Lab Executive Header */}
      <header className="relative overflow-hidden rounded-3xl border border-purple-500/35 bg-[#070618] bg-gradient-to-br from-[#120A2C] via-[#070618] to-[#08132B] p-6 sm:p-8 shadow-[0_20px_60px_-20px_rgba(168,85,247,0.45)]">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -end-24 w-72 h-72 rounded-full bg-amber-500/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -start-24 w-72 h-72 rounded-full bg-purple-600/20 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500/25 via-purple-600/25 to-cyan-500/20 border border-amber-400/50 flex items-center justify-center shrink-0 shadow-[0_0_28px_-6px_rgba(251,191,36,0.65)]">
              <FlaskConical className="w-8 h-8 text-amber-300" />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/45 text-[10px] sm:text-[11px] font-extrabold tracking-widest text-amber-300 uppercase">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>CYBER SHIELD LAB</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-bold text-emerald-300">
                  {isAr ? `${counts.available} أدوات متاحة` : `${counts.available} Available`}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/40 text-[10px] font-bold text-purple-200">
                  {isAr ? `${counts.inDev} قيد التطوير` : `${counts.inDev} In Development`}
                </span>
              </div>
              <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-white">
                {isAr ? 'قسم الأدوات المتقدمة — Cyber Shield Lab' : 'Cyber Shield Lab — Advanced Security Tools'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                {isAr
                  ? 'مختبر أمني منظّم وقابل للتوسع يضم أدوات متخصصة مستقلة؛ لكل أداة محركها الخاص وصفحة تشغيلها المنفصلة دون دمج أو تكرار.'
                  : 'An organized, extensible security laboratory where every specialized tool runs inside its own isolated page and dedicated engine.'}
              </p>
            </div>
          </div>

          {/* Clean Status Filter Bar */}
          <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
            {[
              { id: 'all', label: isAr ? `الكل (${counts.all})` : `All (${counts.all})` },
              { id: 'available', label: isAr ? `متاحة (${counts.available})` : `Available (${counts.available})` },
              { id: 'in_development', label: isAr ? `قيد التطوير (${counts.inDev})` : `In Dev (${counts.inDev})` }
            ].map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                    active
                      ? 'border-amber-300/70 bg-amber-400/20 text-amber-200 shadow-[0_0_20px_-8px_rgba(251,191,36,0.7)]'
                      : 'border-white/15 bg-[#050411] text-slate-300 hover:border-purple-400/50 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Independent Tool Cards Grid */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {visibleTools.map((tool) => {
          const Icon = ICON_MAP[tool.icon] || FlaskConical;
          const accent = ACCENT_STYLES[tool.accent] || ACCENT_STYLES.purple;
          const isAvailable = tool.status === 'available';

          return (
            <article
              key={tool.id}
              className={`group relative overflow-hidden rounded-3xl border bg-[#070618] bg-gradient-to-b from-[#0E0A24] to-[#060816] p-6 flex flex-col justify-between gap-5 transition-all duration-300 hover:-translate-y-1 shadow-xl ${accent.border}`}
            >
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -top-20 -end-20 w-44 h-44 rounded-full blur-3xl opacity-60 group-hover:opacity-90 transition-opacity ${accent.glow}`}
              />

              <div className="relative space-y-4">
                {/* Top Row: Icon + Status Badge */}
                <div className="flex items-start justify-between gap-3">
                  <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105 ${accent.iconBg}`}>
                    <Icon className="w-7 h-7" />
                  </div>

                  {isAvailable ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isAr ? 'متاحة' : 'Available'}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[11px] font-bold">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{isAr ? 'قيد التطوير' : 'In Development'}</span>
                    </span>
                  )}
                </div>

                {/* Tool Category + Name + Short Description */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-purple-300">{tool.category[lang]}</span>
                    <span dir="ltr" className="font-mono text-[10px] text-slate-400">{tool.techTag}</span>
                  </div>
                  <h2 className="font-display font-extrabold text-lg sm:text-xl text-white leading-snug">
                    {tool.name[lang]}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {tool.shortDesc[lang]}
                  </p>
                </div>
              </div>

              {/* Independent Launch Button */}
              <div className="relative pt-4 border-t border-white/10">
                <Link
                  to={tool.route}
                  className={`w-full py-3 px-4 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all ${accent.btn}`}
                >
                  <span>
                    {isAvailable
                      ? isAr ? 'فتح الأداة' : 'Open Tool'
                      : isAr ? 'عرض حالة التطوير' : 'View Development Status'}
                  </span>
                  <ArrowIcon className="w-4 h-4 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                </Link>
              </div>
            </article>
          );
        })}
      </section>

      {/* Modular Extensibility Footer Note */}
      <div className="rounded-2xl border border-purple-500/25 bg-[#0B0920] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-300">
        <div className="flex items-center gap-2.5">
          <Layers className="w-4 h-4 text-cyan-300 shrink-0" />
          <span>
            {isAr
              ? 'بنية معيارية مستقلة: كل أداة تعمل في صفحة ومحرك منفصل، ويمكن إضافة أدوات جديدة مستقبلاً دون التأثير على الأدوات الحالية.'
              : 'Modular isolated design: each tool operates on its own page and engine, ready for future lab additions without coupling.'}
          </span>
        </div>
        <span dir="ltr" className="font-mono text-[11px] text-amber-300 shrink-0">
          MODULAR LAB v2
        </span>
      </div>
    </div>
  );
}

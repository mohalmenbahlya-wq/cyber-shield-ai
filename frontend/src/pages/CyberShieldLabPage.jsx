import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CYBER_LAB_TOOLS } from '../data/cyberLabTools';
import { BorderBeamCard } from '../components/BorderBeamCard';

export function CyberShieldLabPage() {
  const { lang, isRTL } = useApp();
  const isAr = lang === 'ar';
  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  const [statusFilter, setStatusFilter] = useState(() => {
    try {
      return sessionStorage.getItem('cs_lab_status_filter') || 'all';
    } catch {
      return 'all';
    }
  });

  const handleStatusFilter = (next) => {
    setStatusFilter(next);
    try {
      sessionStorage.setItem('cs_lab_status_filter', next);
    } catch {}
  };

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
    <div dir={isAr ? 'rtl' : 'ltr'} className="max-w-[1280px] mx-auto space-y-10 pb-14 pt-2">
      {/* Ultra-Clean Editorial Header — Zero Noise, Maximum Calm & Prestige */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-200/70 dark:border-white/[0.08] pb-8">
        <div className="space-y-3 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>CYBER SHIELD LAB</span>
          </div>

          <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-[42px] tracking-tight text-slate-900 dark:text-white leading-[1.15]">
            {isAr ? 'الأدوات المتقدمة المستقلة' : 'Independent Security Lab'}
          </h1>

          <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed font-normal">
            {isAr
              ? 'مجموعة مختارة من الأدوات الأمنية المتخصصة، تعمل كل واحدة منها في صفحة مستقلة وبمحرك مخصّص بدون تعقيد.'
              : 'A curated suite of specialized security instruments, each operating cleanly inside its own dedicated workspace.'}
          </p>
        </div>

        {/* Minimal filter shown only if there are mixed statuses */}
        {counts.inDev > 0 ? (
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-200/70 dark:bg-white/[0.04] border border-slate-300/60 dark:border-white/[0.08] self-start md:self-auto">
            {[
              { id: 'all', label: isAr ? `الكل (${counts.all})` : `All (${counts.all})` },
              { id: 'available', label: isAr ? `متاحة (${counts.available})` : `Live (${counts.available})` },
              { id: 'in_development', label: isAr ? `قيد التطوير (${counts.inDev})` : `Soon (${counts.inDev})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleStatusFilter(tab.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tracking-wider self-start md:self-end">
            {isAr ? `${counts.available} أدوات جاهزة` : `${counts.available} INSTRUMENTS READY`}
          </div>
        )}
      </header>

      {/* Flagship Gallery Grid — Luxury Obsidian Cards with Cohesive 3D Editorial Photography */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7">
        {visibleTools.map((tool, index) => {
          const isAvailable = tool.status === 'available';
          const num = String(index + 1).padStart(2, '0');

          return (
            <BorderBeamCard
              key={tool.id}
              to={tool.route}
              moduleId={tool.id}
              index={index}
              duration={8}
              radius="md"
              className="shadow-[0_8px_30px_-18px_rgba(0,0,0,0.25)] dark:shadow-[0_24px_60px_-28px_rgba(0,0,0,0.85)]"
              surfaceClassName="flex flex-col bg-white dark:bg-[#0B0E17]"
            >
              {/* Full-Bleed Real 3D Artwork — Clean, Sharp, Zero Overlay Clutter */}
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#070910]">
                <img
                  src={tool.image}
                  alt={tool.name[lang]}
                  width={820}
                  height={461}
                  loading="eager"
                  decoding="async"
                  className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.045]"
                />
                {/* Subtle seamless fade into card surface */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#070910]/65 via-[#070910]/20 to-transparent dark:from-[#0B0E17] dark:via-[#0B0E17]/40"
                />
                {/* Single discreet index marker */}
                <span
                  dir="ltr"
                  className="absolute top-3.5 start-3.5 font-mono text-[10px] tracking-[0.2em] text-white/75 bg-[#070910]/65 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10"
                >
                  {num}
                </span>
              </div>

              {/* Generous, Quiet Typography Area */}
              <div className="relative z-10 flex-1 flex flex-col justify-between p-6 pt-5 gap-6">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      {tool.category[lang]}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                        isAvailable ? 'text-emerald-600 dark:text-emerald-400/90' : 'text-amber-500 dark:text-amber-300/90'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isAvailable ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                      {isAvailable ? (isAr ? 'متاحة' : 'Live') : isAr ? 'قريباً' : 'Soon'}
                    </span>
                  </div>

                  <h2 className="font-display font-bold text-[19px] sm:text-[20px] text-slate-900 dark:text-white tracking-tight leading-snug">
                    {tool.name[lang]}
                  </h2>

                  <p className="text-[13px] sm:text-[13.5px] text-slate-600 dark:text-slate-400 leading-[1.7] line-clamp-2">
                    {tool.shortDesc[lang]}
                  </p>
                </div>

                {/* Minimal Hairline Action Footer */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-200/70 dark:border-white/[0.07]">
                  <span dir="ltr" className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                    {tool.techTag}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-colors">
                    <span>{isAvailable ? (isAr ? 'فتح الأداة' : 'Open') : isAr ? 'التفاصيل' : 'Details'}</span>
                    <ArrowIcon className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                  </span>
                </div>
              </div>
            </BorderBeamCard>
          );
        })}
      </section>
    </div>
  );
}

import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { CYBER_LAB_TOOLS } from '../data/cyberLabTools';

export function OmegaFlagshipCard({ lang = 'ar', compact = false }) {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const availableCount = CYBER_LAB_TOOLS.filter((t) => t.status === 'available').length;

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <Link
      to="/app/cyber-shield-lab"
      dir={isAr ? 'rtl' : 'ltr'}
      onMouseMove={handleMouseMove}
      className="luxury-hover-card luxury-hover-card-lg group block shadow-[0_12px_40px_-24px_rgba(0,0,0,0.22)] dark:shadow-[0_30px_80px_-34px_rgba(0,0,0,0.9)]"
    >
      <div
        className={`luxury-hover-inner bg-white dark:bg-[#0B0E17] grid lg:grid-cols-12 items-center gap-8 ${
          compact ? 'p-6 sm:p-7' : 'p-7 sm:p-10 lg:p-12'
        }`}
      >
        {/* Left: Calm, Prestigious Editorial Copy */}
        <div className="lg:col-span-6 space-y-5 min-w-0">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>
              {isAr
                ? `CYBER SHIELD LAB • ${availableCount} أدوات جاهزة`
                : `CYBER SHIELD LAB • ${availableCount} LIVE TOOLS`}
            </span>
          </div>

          <h3
            className={`font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.15] ${
              compact ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
            }`}
          >
            {isAr ? 'الأدوات المتقدمة المستقلة' : 'Independent Security Lab'}
          </h3>

          <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 leading-[1.75] max-w-xl">
            {isAr
              ? 'ست أدوات أمنية متخصصة بواجهات هادئة ومحركات مستقلة: البصمة الحركية، خزنة إخفاء البيانات، المفتاح الصوتي، كشف التزييف الصوتي، تنظيف بيانات الصور، وفاحص QR الآمن.'
              : 'Six precision security tools in isolated workspaces: Keystroke DNA, AES-256 Stego Vault, Air-Gap Sonic Key, Voice Deepfake Lab, Local EXIF Stripper, and Safe QR Decoder.'}
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-slate-950 text-white dark:bg-white dark:text-slate-950 text-xs sm:text-sm font-semibold transition-transform duration-300 group-hover:scale-[1.02]">
              <span>{isAr ? 'استكشاف المختبر' : 'Explore the Lab'}</span>
              <ArrowIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
            </span>

            <span className="text-xs font-mono text-slate-400 dark:text-slate-500">
              {isAr ? 'معالجة محلية وآمنة' : 'Isolated • Privacy-first'}
            </span>
          </div>
        </div>

        {/* Right: Cohesive 3x2 Real 3D Artwork Gallery Strip */}
        <div className="lg:col-span-6">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {CYBER_LAB_TOOLS.slice(0, 6).map((tool) => (
              <div
                key={tool.id}
                className="relative aspect-[16/10] overflow-hidden rounded-xl bg-[#070910] border border-slate-200/40 dark:border-white/[0.08]"
              >
                <img
                  src={tool.image}
                  alt={tool.name[lang]}
                  width={820}
                  height={461}
                  loading="eager"
                  decoding="async"
                  className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070910]/45 via-transparent to-transparent"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Link>
  );
}

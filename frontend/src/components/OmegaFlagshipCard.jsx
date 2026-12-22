import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Fingerprint, EyeOff, Radio, FlaskConical, QrCode, ImageOff, AudioWaveform, Sparkles } from 'lucide-react';
import { CYBER_LAB_TOOLS } from '../data/cyberLabTools';

export function OmegaFlagshipCard({ lang = 'ar', compact = false }) {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  const availableCount = CYBER_LAB_TOOLS.filter((t) => t.status === 'available').length;

  const highlights = [
    {
      icon: QrCode,
      label: isAr ? 'فاحص QR الآمن' : 'Safe QR Decoder',
      tone: 'border-rose-400/35 bg-rose-500/10 text-rose-200'
    },
    {
      icon: ImageOff,
      label: isAr ? 'منظّف EXIF المحلي' : 'Local EXIF Stripper',
      tone: 'border-indigo-400/35 bg-indigo-500/10 text-indigo-200'
    },
    {
      icon: AudioWaveform,
      label: isAr ? 'مختبر التزييف الصوتي' : 'Voice Deepfake Lab',
      tone: 'border-cyan-400/35 bg-cyan-500/10 text-cyan-200'
    },
    {
      icon: Fingerprint,
      label: isAr ? 'بصمة الأصابع DNA' : 'Keystroke DNA',
      tone: 'border-amber-400/35 bg-amber-500/10 text-amber-200'
    },
    {
      icon: EyeOff,
      label: isAr ? 'خزنة الصور AES-256' : 'AES-256 Stego',
      tone: 'border-purple-400/35 bg-purple-500/10 text-purple-200'
    },
    {
      icon: Radio,
      label: isAr ? 'مفتاح صوتي 16-FSK' : 'Sonic 16-FSK',
      tone: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
    }
  ];

  return (
    <Link
      to="/app/cyber-shield-lab"
      className="group relative block rounded-3xl p-[2px] overflow-hidden transition-all duration-300 hover:-translate-y-1 shadow-[0_20px_60px_-20px_rgba(168,85,247,0.55)] hover:shadow-[0_25px_75px_-16px_rgba(245,158,11,0.55)]"
      style={{
        background: 'linear-gradient(125deg, #f59e0b 0%, #a855f7 48%, #22d3ee 100%)'
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 w-[180%] h-[320%] opacity-80 glow-card-beam"
        style={{
          '--beam-core': '#fbbf24',
          '--beam-tail': 'rgba(168, 85, 247, 0.28)',
          '--beam-peak': '#fef3c7',
          animationDuration: '8s'
        }}
      />

      <div
        className={`relative z-10 rounded-[22px] bg-[#070618] bg-gradient-to-br from-[#120A2C] via-[#070618] to-[#08132B] overflow-hidden ${
          compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8 lg:p-10'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/15 blur-3xl transition-opacity duration-500 group-hover:opacity-90"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-purple-600/20 blur-3xl transition-opacity duration-500 group-hover:opacity-90"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(251,191,36,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(168,85,247,0.6) 1px, transparent 1px)',
            backgroundSize: '36px 36px'
          }}
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 min-w-0 flex-1">
            {/* Cyber Shield Lab Crest */}
            <div className="relative shrink-0 w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gradient-to-br from-amber-500/20 via-purple-600/20 to-cyan-500/15 border border-amber-400/45 flex items-center justify-center shadow-[0_0_32px_-6px_rgba(251,191,36,0.55)] group-hover:scale-105 transition-transform duration-300">
              <FlaskConical className="w-11 h-11 sm:w-12 sm:h-12 text-amber-300" />
              <span className="absolute -top-2 -end-2 w-6 h-6 rounded-full bg-amber-400 text-[#070618] flex items-center justify-center shadow-lg">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="space-y-2.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/45 text-amber-300 text-[10px] sm:text-[11px] font-extrabold tracking-widest uppercase">
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>{isAr ? 'مختبر الأدوات المتقدمة • MODULAR LAB' : 'ADVANCED TOOLS LAB'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{isAr ? `${availableCount} متاحة الآن` : `${availableCount} AVAILABLE`}</span>
                </span>
              </div>

              <h3 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-white">
                <span className="bg-gradient-to-r from-amber-200 via-yellow-300 to-purple-300 bg-clip-text text-transparent">
                  CYBER SHIELD LAB
                </span>
                <span className="mx-2 text-amber-400/60 font-light">—</span>
                <span className="text-white text-xl sm:text-2xl">
                  {isAr ? 'قسم الأدوات المتقدمة المستقلة' : 'Independent Advanced Security Tools'}
                </span>
              </h3>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
                {isAr
                  ? 'مختبر منظّم وقابل للتوسع يعرض كل أداة متقدمة داخل بطاقة مستقلة وبصفحة تشغيل منفصلة تماماً: بصمة الأصابع الحركية، خزنة إخفاء الأسرار بالصور AES-256، والمفتاح الصوتي بالهواء 16-FSK، إلى جانب أدوات مستقبلية قيد التطوير.'
                  : 'An organized, extensible security lab where every specialized tool lives in its own card and standalone workspace: Keystroke DNA, AES-256 Stego Vault, and Air-Gap Sonic Key, plus upcoming tools in development.'}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {highlights.map((item) => {
                  const Icon = item.icon;
                  return (
                    <span
                      key={item.label}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${item.tone}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="shrink-0 flex flex-col items-stretch sm:items-end gap-2">
            <div className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-purple-500 text-[#070618] font-display font-black text-sm shadow-[0_0_28px_-4px_rgba(245,158,11,0.75)] group-hover:brightness-110 transition-all whitespace-nowrap">
              <FlaskConical className="w-4 h-4" />
              <span>{isAr ? 'فتح Cyber Shield Lab' : 'OPEN CYBER LAB'}</span>
              <ArrowIcon className="w-4 h-4 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
            </div>
            <span className="text-[11px] text-purple-200/80 text-center sm:text-end font-mono">
              {CYBER_LAB_TOOLS.length} Modular Tools
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

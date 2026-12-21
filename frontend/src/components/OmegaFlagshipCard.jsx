import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Fingerprint, Radio, Radar, ShieldCheck, Zap, Crown } from 'lucide-react';

export function OmegaFlagshipCard({ lang = 'ar', compact = false }) {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  const chapters = [
    {
      icon: Fingerprint,
      label: isAr ? 'بصمة الأصابع DNA' : 'Keystroke DNA',
      tone: 'border-amber-400/35 bg-amber-500/10 text-amber-200'
    },
    {
      icon: Radio,
      label: isAr ? 'مفتاح صوتي بالهواء' : 'Air-Gap Sonic Key',
      tone: 'border-purple-400/35 bg-purple-500/10 text-purple-200'
    },
    {
      icon: Radar,
      label: isAr ? 'رادار اللجنة + WebAuthn' : 'Live Radar + WebAuthn',
      tone: 'border-cyan-400/35 bg-cyan-500/10 text-cyan-200'
    },
    {
      icon: ShieldCheck,
      label: isAr ? 'سلسلة SHA-256 + عزل فوري' : 'SHA-256 Chain + Lockdown',
      tone: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
    }
  ];

  return (
    <Link
      to="/app/project-omega"
      className="group relative block rounded-3xl p-[2px] overflow-hidden transition-all duration-300 hover:-translate-y-1 shadow-[0_20px_60px_-20px_rgba(168,85,247,0.55)] hover:shadow-[0_25px_75px_-16px_rgba(245,158,11,0.55)]"
      style={{
        background: 'linear-gradient(125deg, #f59e0b 0%, #a855f7 48%, #22d3ee 100%)'
      }}
    >
      {/* Animated Sovereign Conic Halo */}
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

      {/* High-Contrast Royal Obsidian Inner Panel */}
      <div
        className={`relative z-10 rounded-[22px] bg-[#070618] bg-gradient-to-br from-[#120A2C] via-[#070618] to-[#08132B] overflow-hidden ${
          compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8 lg:p-10'
        }`}
      >
        {/* Ambient Luxury Glow Orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/15 blur-3xl transition-opacity duration-500 group-hover:opacity-90"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-purple-600/20 blur-3xl transition-opacity duration-500 group-hover:opacity-90"
        />

        {/* Subtle Circuit Grid Texture */}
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
          {/* Crest + Copy */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 min-w-0 flex-1">
            {/* Bespoke Sovereign Omega Crest */}
            <div className="relative shrink-0 w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gradient-to-br from-amber-500/20 via-purple-600/20 to-cyan-500/15 border border-amber-400/45 flex items-center justify-center shadow-[0_0_32px_-6px_rgba(251,191,36,0.55)] group-hover:scale-105 transition-transform duration-300">
              <svg viewBox="0 0 64 64" fill="none" className="w-14 h-14 sm:w-16 sm:h-16">
                <defs>
                  <linearGradient id="omegaGold" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#FEF08A" />
                    <stop offset="0.45" stopColor="#F59E0B" />
                    <stop offset="1" stopColor="#A855F7" />
                  </linearGradient>
                </defs>
                <circle cx="32" cy="32" r="27" stroke="url(#omegaGold)" strokeWidth="1.6" strokeDasharray="5 4" />
                <path
                  d="M32 6L52 14.5V31C52 44.2 43.4 54.4 32 58.5C20.6 54.4 12 44.2 12 31V14.5L32 6Z"
                  fill="#0B0920"
                  fillOpacity="0.88"
                  stroke="url(#omegaGold)"
                  strokeWidth="2.4"
                />
                <path
                  d="M21 43H27.2C23.8 40.3 21.8 36 21.8 31.1C21.8 24.4 26.3 19.8 32 19.8C37.7 19.8 42.2 24.4 42.2 31.1C42.2 36 40.2 40.3 36.8 43H43"
                  stroke="#FDE68A"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="32" cy="31" r="3" fill="#22D3EE" />
              </svg>
              <span className="absolute -top-2 -end-2 w-6 h-6 rounded-full bg-amber-400 text-[#070618] flex items-center justify-center shadow-lg">
                <Crown className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="space-y-2.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/45 text-amber-300 text-[10px] sm:text-[11px] font-extrabold tracking-widest uppercase">
                  <Crown className="w-3.5 h-3.5" />
                  <span>{isAr ? 'النظام السيادي الحصري • FLAGSHIP' : 'FLAGSHIP SOVEREIGN PROTOCOL'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{isAr ? 'حقيقي ومباشر' : 'LIVE REAL CRYPTO'}</span>
                </span>
              </div>

              <h3 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-white">
                <span className="bg-gradient-to-r from-amber-200 via-yellow-300 to-purple-300 bg-clip-text text-transparent">
                  PROJECT OMEGA
                </span>
                <span className="mx-2 text-amber-400/60 font-light">—</span>
                <span className="text-white text-xl sm:text-2xl">
                  {isAr ? 'بروتوكول السيادة الرقمية والبرهان الحي' : 'Live Sovereign Defense Protocol'}
                </span>
              </h3>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
                {isAr
                  ? 'غرفة عرض مسرحية حيّة تجمع 4 براهين حقيقية لا تُقهر: كشف المنتحل من إيقاع أصابعه (Keystroke DNA)، نقل مفتاح تشفير بالصوت عبر الهواء (FSK)، رادار هواتف اللجنة مع توقيع البصمة الفيزيائية (WebAuthn)، وسلسلة أدلة SHA-256 غير قابلة للتزوير مع عزل فوري وشهادة PDF موقّعة بـ HMAC.'
                  : 'An unforgettable live stage war-room unifying 4 genuine cryptographic proofs: Keystroke DNA impostor duels, Air-Gapped Sonic FSK key transfer, live Judge Phone Radar with hardware WebAuthn proofs, and a tamper-evident SHA-256 hash-chain with instant Lockdown & HMAC-signed PDF verification.'}
              </p>

              {/* Clean 4-Chapter Pill Strip */}
              <div className="flex flex-wrap gap-2 pt-1">
                {chapters.map((ch) => {
                  const Icon = ch.icon;
                  return (
                    <span
                      key={ch.label}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${ch.tone}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{ch.label}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* CTA */}
          <div className="shrink-0 flex flex-col items-stretch sm:items-end gap-2">
            <div className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-purple-500 text-[#070618] font-display font-black text-sm shadow-[0_0_28px_-4px_rgba(245,158,11,0.75)] group-hover:brightness-110 transition-all whitespace-nowrap">
              <Zap className="w-4 h-4 fill-current" />
              <span>{isAr ? 'تفعيل بروتوكول أوميغا' : 'ACTIVATE OMEGA'}</span>
              <ArrowIcon className="w-4 h-4 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
            </div>
            <span className="text-[11px] text-purple-200/80 text-center sm:text-end font-mono">
              HMAC-SHA256 • FSK • WebAuthn
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

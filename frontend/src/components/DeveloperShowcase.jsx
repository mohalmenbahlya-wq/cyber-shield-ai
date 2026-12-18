import React, { useState } from 'react';
import {
  ShieldCheck,
  Award,
  Phone,
  Copy,
  Check,
  Code2,
  Cpu,
  Copyright,
  GraduationCap,
  Sparkles
} from 'lucide-react';

const DEVELOPER_PHONE = '07866630360';

export function DeveloperShowcase({ lang = 'ar' }) {
  const [copiedPhone, setCopiedPhone] = useState(false);

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(DEVELOPER_PHONE);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Ignore clipboard fallback
    }
  };

  return (
    <section id="developer-rights" className="py-10 pb-14 px-4 sm:px-6 max-w-7xl mx-auto">
      <div className="relative overflow-hidden rounded-[2rem] border border-cyan-400/30 bg-gradient-to-br from-[#030818] via-[#071535] to-[#040B1F] shadow-[0_25px_80px_-15px_rgba(6,182,212,0.28)] ring-1 ring-amber-400/20">
        {/* Ambient Luxury Aurora Glows */}
        <div className="pointer-events-none absolute -top-32 -start-28 h-80 w-80 rounded-full bg-cyan-500/18 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-32 -end-24 h-80 w-80 rounded-full bg-amber-500/15 blur-[110px]" />
        <div className="pointer-events-none absolute top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2 h-64 w-96 rounded-full bg-blue-600/12 blur-[120px]" />

        {/* Subtle Top Accent Beam */}
        <div className="h-1 w-full bg-gradient-to-r from-transparent via-cyan-400 via-50% to-amber-400/80 opacity-85" />

        <div className="relative z-10 p-6 sm:p-10 lg:p-12">
          {/* Top Formal Ownership Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-6 mb-8 border-b border-white/10">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-cyan-500/15 to-amber-500/15 border border-cyan-400/35 text-xs font-bold tracking-wider text-cyan-200">
              <Award className="w-4 h-4 text-amber-300" />
              <span>
                {lang === 'ar'
                  ? 'المطوّر والمُعدّ الرسمي • حقوق الملكية الفكرية محفوظة'
                  : 'OFFICIAL CREATOR & ARCHITECT • ALL RIGHTS RESERVED'}
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-[11px] font-semibold text-emerald-300 font-mono">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>CYBER SHIELD AI © 2026</span>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Grand Portrait Studio Column */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="relative w-full max-w-[350px] group">
                {/* Outer Luminous Halo */}
                <div className="pointer-events-none absolute -inset-1.5 rounded-[1.75rem] bg-gradient-to-br from-cyan-400/55 via-blue-500/35 to-amber-400/55 blur-md opacity-75 group-hover:opacity-100 transition-opacity duration-500" />

                {/* Corner Tech Brackets */}
                <span className="pointer-events-none absolute -top-2 -start-2 w-7 h-7 border-t-2 border-s-2 border-cyan-300 rounded-tl-xl z-20" />
                <span className="pointer-events-none absolute -top-2 -end-2 w-7 h-7 border-t-2 border-e-2 border-amber-300/90 rounded-tr-xl z-20" />
                <span className="pointer-events-none absolute -bottom-2 -start-2 w-7 h-7 border-b-2 border-s-2 border-amber-300/90 rounded-bl-xl z-20" />
                <span className="pointer-events-none absolute -bottom-2 -end-2 w-7 h-7 border-b-2 border-e-2 border-cyan-300 rounded-br-xl z-20" />

                {/* Portrait Card */}
                <div className="relative rounded-3xl overflow-hidden border border-white/20 bg-[#050A14] shadow-2xl">
                  <img
                    src="/developer/muhaimin.jpg"
                    alt="Muhaimin Qasim Mohammed Salman — Developer & Creator of CYBER SHIELD AI"
                    className="w-full aspect-[487/535] object-cover object-top select-none"
                    loading="eager"
                  />

                  {/* Subtle Bottom Gradient Vignette */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#030816] via-[#030816]/75 to-transparent" />

                  {/* Top-End Verified Chip */}
                  <div className="absolute top-3.5 end-3.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#040B1E]/85 backdrop-blur-md border border-amber-400/45 text-[11px] font-bold text-amber-200 shadow-lg">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>{lang === 'ar' ? 'المُؤسّس والمُطوّر' : 'FOUNDER & DEV'}</span>
                  </div>

                  {/* Bottom Signature Plate */}
                  <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-[#040C20]/85 backdrop-blur-xl border border-cyan-400/25 px-4 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-[0.18em] text-cyan-300/90 font-semibold">
                        {lang === 'ar' ? 'تطوير وإعداد' : 'CREATED BY'}
                      </div>
                      <div className="font-display text-sm font-bold text-white truncate">
                        {lang === 'ar' ? 'مهيمن قاسم محمد سلمان' : 'Muhaimin Qasim Mohammed Salman'}
                      </div>
                    </div>
                    <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0" />
                  </div>
                </div>
              </div>
            </div>

            {/* Grand Executive Name, Credentials, Contact & Copyright Column */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-start">
              <div className="space-y-2.5">
                <div className="text-xs sm:text-sm font-bold uppercase tracking-[0.2em] text-amber-300/95">
                  {lang === 'ar' ? 'تطوير وإعداد وتصميم المنصة' : 'LEAD DEVELOPER & PLATFORM ARCHITECT'}
                </div>

                <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight bg-gradient-to-r from-white via-cyan-100 to-amber-200 bg-clip-text text-transparent">
                  {lang === 'ar' ? 'مهيمن قاسم محمد سلمان' : 'Muhaimin Qasim Mohammed Salman'}
                </h2>

                <div className="font-display text-base sm:text-xl font-semibold text-cyan-300/90 tracking-wide">
                  {lang === 'ar' ? 'Muhaimin Qasim Mohammed Salman' : 'مهيمن قاسم محمد سلمان'}
                </div>
              </div>

              {/* Academic Affiliation Strip */}
              <div className="inline-flex flex-wrap items-center justify-center lg:justify-start gap-2.5 px-4 py-2.5 rounded-2xl bg-white/[0.04] border border-cyan-400/20 text-xs sm:text-sm text-slate-200">
                <GraduationCap className="w-5 h-5 text-cyan-400 shrink-0" />
                <span className="font-semibold text-white">
                  {lang === 'ar' ? 'جامعة المستقبل' : 'Al-Mustaqbal University'}
                </span>
                <span className="text-cyan-400/70">&bull;</span>
                <span className="text-cyan-200">
                  {lang === 'ar' ? 'كلية الهندسة' : 'College of Engineering'}
                </span>
                <span className="text-cyan-400/70">&bull;</span>
                <span className="text-slate-300">
                  {lang === 'ar' ? 'هندسة تقنيات الأمن السيبراني' : 'Cybersecurity Techniques Engineering'}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl mx-auto lg:mx-0">
                {lang === 'ar'
                  ? 'صُمّمت وطُوّرت منصة CYBER SHIELD AI بالكامل من الفكرة والمعمارية البرمجية وحتى النشر السحابي لتكون منظومة أمن سيبراني متكاملة تجمع الفحص الحقيقي، رادار التهديدات العالمي، فحص الأجهزة عبر USB، وتحليل الروابط والسجلات بهوية احترافية عالية المستوى.'
                  : 'CYBER SHIELD AI was architected, engineered, and deployed end-to-end as an executive cybersecurity SaaS platform uniting real passive web scanning, global SOC threat intelligence, USB hardware security inspection, and consent-first diagnostics.'}
              </p>

              {/* Direct Contact Phone Showcase Card */}
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
                <a
                  href={`tel:${DEVELOPER_PHONE}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-blue-600/90 via-cyan-500/85 to-cyan-400/90 text-white shadow-[0_0_28px_rgba(34,211,238,0.35)] hover:brightness-110 transition-all"
                >
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                    <Phone className="w-4 h-4 text-white" />
                  </div>
                  <div className="text-start">
                    <div className="text-[10px] uppercase tracking-wider text-cyan-50/90 font-semibold">
                      {lang === 'ar' ? 'رقم التواصل المباشر مع المطوّر' : 'Direct Developer Phone'}
                    </div>
                    <div className="font-mono text-base sm:text-lg font-extrabold tracking-widest" dir="ltr">
                      {DEVELOPER_PHONE}
                    </div>
                  </div>
                </a>

                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl border border-cyan-400/35 bg-white/[0.06] hover:bg-white/[0.12] text-cyan-200 text-xs sm:text-sm font-semibold transition-colors"
                >
                  {copiedPhone ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>
                    {copiedPhone
                      ? lang === 'ar'
                        ? 'تم نسخ الرقم'
                        : 'Number Copied'
                      : lang === 'ar'
                        ? 'نسخ الرقم'
                        : 'Copy Number'}
                  </span>
                </button>
              </div>

              {/* 3 Executive Ownership Highlights */}
              <div className="grid sm:grid-cols-3 gap-3 pt-1">
                <div className="rounded-2xl border border-cyan-400/20 bg-white/[0.03] p-4 text-start space-y-1">
                  <Code2 className="w-5 h-5 text-cyan-400 mb-1" />
                  <div className="font-display text-sm font-bold text-white">
                    {lang === 'ar' ? 'تطوير متكامل' : 'Full-Stack Build'}
                  </div>
                  <div className="text-[11px] text-slate-400">React • Node.js • WebSocket • PostgreSQL</div>
                </div>
                <div className="rounded-2xl border border-blue-400/20 bg-white/[0.03] p-4 text-start space-y-1">
                  <Cpu className="w-5 h-5 text-blue-400 mb-1" />
                  <div className="font-display text-sm font-bold text-white">
                    {lang === 'ar' ? '10 وحدات أمنية' : '10 Security Modules'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {lang === 'ar' ? 'فحص مواقع، USB، IP، روابط، وسجلات' : 'Web, USB, IP, Phishing, Forensics'}
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.04] p-4 text-start space-y-1">
                  <Copyright className="w-5 h-5 text-amber-300 mb-1" />
                  <div className="font-display text-sm font-bold text-amber-100">
                    {lang === 'ar' ? 'حقوق محفوظة' : 'Copyright Protected'}
                  </div>
                  <div className="text-[11px] text-amber-200/80">
                    {lang === 'ar' ? 'ملكية فكرية حصرية © 2026' : 'Exclusive Authorship © 2026'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Formal Copyright Protection Seal Footer */}
          <div className="mt-9 pt-5 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-3 text-center md:text-start text-xs text-slate-300/90">
            <div className="flex items-center gap-2">
              <Copyright className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'جميع الحقوق الفكرية والبرمجية والتصميمية لمنصة CYBER SHIELD AI محفوظة حصرياً للمطوّر والمُعدّ: مهيمن قاسم محمد سلمان (Muhaimin Qasim Mohammed Salman) © 2026.'
                  : 'All intellectual property, architecture, design, and source rights of CYBER SHIELD AI are exclusively reserved to Muhaimin Qasim Mohammed Salman © 2026.'}
              </span>
            </div>
            <a
              href={`tel:${DEVELOPER_PHONE}`}
              className="font-mono text-cyan-300 hover:text-cyan-200 font-bold shrink-0"
              dir="ltr"
            >
              {DEVELOPER_PHONE}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

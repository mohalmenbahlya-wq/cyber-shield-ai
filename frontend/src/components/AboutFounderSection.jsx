import React, { useState } from 'react';
import {
  ShieldCheck,
  Phone,
  Copy,
  Check,
  Code2,
  Layers,
  Copyright,
  GraduationCap,
  Cpu
} from 'lucide-react';

const DEVELOPER_PHONE = '07866630360';

const TECH_STACK = ['React', 'Tailwind CSS', 'Node.js', 'Express', 'WebSocket', 'WebUSB / ADB', 'PostgreSQL', 'HTTPS / TLS'];

export function AboutFounderSection({ lang = 'ar' }) {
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
    <section id="about-project" className="py-10 pb-14 px-4 sm:px-6 max-w-7xl mx-auto">
      <div className="relative overflow-hidden rounded-[2rem] border border-cyan-400/25 bg-gradient-to-br from-[#030A1C] via-[#071636] to-[#040D22] shadow-[0_24px_75px_-20px_rgba(6,182,212,0.28)] backdrop-blur-2xl">
        {/* Subtle Ambient Cyan & Electric Blue Glows */}
        <div className="pointer-events-none absolute -top-28 -start-24 h-72 w-72 rounded-full bg-blue-600/18 blur-[95px]" />
        <div className="pointer-events-none absolute -bottom-28 -end-24 h-72 w-72 rounded-full bg-cyan-500/16 blur-[95px]" />

        {/* Subtle Top Luminous Horizon Line */}
        <div className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/75 to-transparent" />

        <div className="relative z-10 p-6 sm:p-10 lg:p-12 space-y-8">
          {/* 1 & 2. Unified Main Title + Concise Platform Overview */}
          <div className="max-w-3xl mx-auto text-center space-y-3 pb-7 border-b border-cyan-400/15">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/30 text-[11px] font-bold tracking-wider text-cyan-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>CYBER SHIELD AI</span>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl font-extrabold bg-gradient-to-r from-white via-cyan-100 to-sky-300 bg-clip-text text-transparent">
              {lang === 'ar' ? 'عن المنصة والمؤسس' : 'About the Platform & Founder'}
            </h2>

            <p className="text-xs sm:text-sm lg:text-base text-slate-300 leading-relaxed">
              {lang === 'ar'
                ? 'منصة أمن سيبراني متكاملة تجمع بين مركز قيادة شبكات ISP (مراقبة MikroTik وUBNT وتشخيص السكترات الذكي)، محرك استخبارات OSINT، المختبر الجنائي المستقل، المساعد الأمني الذكي AI، فحص المواقع وأجهزة USB، وخريطة التهديدات السيبرانية في العراق.'
                : 'An integrated cybersecurity platform uniting ISP Command Center (live MikroTik & UBNT NOC + sector self-healing), Advanced OSINT Intelligence, Independent Forensics Lab, AI Security Brain, Website & USB inspection, and Iraq Cyber Threat Map.'}
            </p>
          </div>

          {/* 3, 4 & 5. Balanced Horizontal Split (Desktop) / Clean Vertical Stack (Mobile) */}
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Founder Portrait Column (Original Photo, Crisp & Prominent, Zero Overlaid Duplicates) */}
            <div className="lg:col-span-4 flex justify-center">
              <div className="relative w-full max-w-[300px] group">
                <div className="pointer-events-none absolute -inset-1.5 rounded-[1.7rem] bg-gradient-to-br from-cyan-400/45 via-blue-500/30 to-sky-400/40 blur-md opacity-70 group-hover:opacity-100 transition-opacity duration-500" />
                <span className="pointer-events-none absolute -top-2 -start-2 w-6 h-6 border-t-2 border-s-2 border-cyan-300/80 rounded-tl-xl z-20" />
                <span className="pointer-events-none absolute -bottom-2 -end-2 w-6 h-6 border-b-2 border-e-2 border-blue-400/80 rounded-br-xl z-20" />

                <div className="relative rounded-3xl overflow-hidden border border-cyan-300/25 bg-[#050A14] shadow-2xl">
                  <img
                    src="/developer/muhaimin.jpg"
                    alt="مهيمن قاسم محمد سلمان — Muhaimin Qasim Mohammed Salman"
                    width={487}
                    height={535}
                    loading="eager"
                    className="w-full aspect-[487/535] object-cover object-top block select-none transition-transform duration-500 group-hover:scale-[1.02]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#030A1C]/75 to-transparent" />
                </div>
              </div>
            </div>

            {/* Unified Founder Identity, Role, Contact & Academic Column */}
            <div className="lg:col-span-8 space-y-6 text-center lg:text-start">
              {/* 3. Founder Name (Arabic & English — Once Only) */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300/90">
                  {lang === 'ar' ? 'المؤسس والمطوّر الرئيسي' : 'Founder & Lead Developer'}
                </div>
                <h3 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold bg-gradient-to-r from-white via-cyan-100 to-sky-300 bg-clip-text text-transparent">
                  {lang === 'ar' ? 'مهيمن قاسم محمد سلمان' : 'Muhaimin Qasim Mohammed Salman'}
                </h3>
                <div className="font-display text-sm sm:text-lg font-semibold text-cyan-300/85 tracking-wide">
                  {lang === 'ar' ? 'Muhaimin Qasim Mohammed Salman' : 'مهيمن قاسم محمد سلمان'}
                </div>
              </div>

              {/* 4. Development, Creation, Design Role & Direct Contact */}
              <div className="space-y-3.5">
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed flex items-start justify-center lg:justify-start gap-2">
                  <Code2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5 hidden sm:block" />
                  <span>
                    {lang === 'ar'
                      ? 'التطوير والإعداد والتصميم الكامل للمنصة — من بناء الواجهة التفاعلية وتجربة المستخدم وحتى هندسة الخادم الخلفي وقاعدة البيانات والنشر السحابي.'
                      : 'Complete end-to-end architecture, UI/UX design, full-stack engineering, database integration, and cloud deployment.'}
                  </span>
                </p>

                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
                  <a
                    href={`tel:${DEVELOPER_PHONE}`}
                    className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600/90 to-cyan-500/90 text-white text-xs sm:text-sm font-bold shadow-[0_0_22px_rgba(34,211,238,0.28)] hover:brightness-110 transition-all"
                  >
                    <Phone className="w-4 h-4" />
                    <span className="font-mono tracking-wider" dir="ltr">
                      {DEVELOPER_PHONE}
                    </span>
                  </a>

                  <button
                    type="button"
                    onClick={handleCopyPhone}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-cyan-400/30 bg-white/[0.05] hover:bg-white/[0.1] text-cyan-200 text-xs font-semibold transition-colors"
                  >
                    {copiedPhone ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>
                      {copiedPhone
                        ? lang === 'ar'
                          ? 'تم النسخ'
                          : 'Copied'
                        : lang === 'ar'
                          ? 'نسخ الرقم'
                          : 'Copy'}
                    </span>
                  </button>
                </div>
              </div>

              {/* 5. Official University & College Logos + Academic Department (Once Only) */}
              <div className="pt-5 border-t border-cyan-400/15 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-5">
                <div className="emblem-3d-stage inline-flex items-center gap-4 shrink-0">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center">
                    <img
                      src="/logos/university-logo.png"
                      alt="Al-Mustaqbal University Logo"
                      decoding="async"
                      className="max-w-full max-h-full w-auto h-auto object-contain emblem-3d-left"
                    />
                  </div>
                  <span
                    aria-hidden="true"
                    className="w-px h-14 bg-gradient-to-b from-transparent via-cyan-300/40 to-transparent"
                  />
                  <div className="w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center">
                    <img
                      src="/logos/college-logo.png"
                      alt="College of Engineering Logo"
                      decoding="async"
                      className="max-w-full max-h-full w-auto h-auto object-contain emblem-3d-right"
                    />
                  </div>
                </div>

                <div className="space-y-0.5 text-center sm:text-start">
                  <div className="inline-flex items-center gap-1.5 text-sm sm:text-base font-bold text-white">
                    <GraduationCap className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>{lang === 'ar' ? 'جامعة المستقبل' : 'Al-Mustaqbal University'}</span>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-cyan-300">
                    {lang === 'ar' ? 'كلية الهندسة' : 'College of Engineering'}
                  </div>
                  <div className="text-xs text-slate-300/90">
                    {lang === 'ar' ? 'قسم هندسة تقنيات الأمن السيبراني' : 'Cybersecurity Techniques Engineering'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 6. Concise Security Modules & Tech Stack Summary Band (Clean, Zero Repetitive Boxes) */}
          <div className="pt-6 border-t border-cyan-400/15 grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-7 space-y-2 text-center md:text-start">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-cyan-300">
                <Layers className="w-4 h-4" />
                <span>{lang === 'ar' ? 'الوحدات والأنظمة المتكاملة (14+ محركاً حقيقياً)' : 'Integrated Security Systems (14+ Live Engines)'}</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed">
                {lang === 'ar'
                  ? 'مركز قيادة ISP وMikroTik/UBNT، محرك استخبارات OSINT المتقدم، المختبر الأمني المستقل، المساعد الذكي AI، خريطة تهديدات العراق، فاحص المواقع وUSB، محلل التصيد وسمعة IP وبصمات الملفات والسجلات، فاحص كلمات المرور، ومساعد الاستجابة للحوادث.'
                  : 'ISP Command Center (MikroTik & UBNT NOC), Advanced OSINT Engine, Independent Cyber Lab, AI Security Brain, Iraq Threat Map, Website & USB Inspector, Phishing/IP/File-Hash/Log Analyzers, Password Entropy Checker, and Incident Response Assistant.'}
              </p>
            </div>

            <div className="md:col-span-5 space-y-2 text-center md:text-start">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-sky-300">
                <Cpu className="w-4 h-4" />
                <span>{lang === 'ar' ? 'التقنيات المستخدمة' : 'Technology Stack'}</span>
              </div>
              <div className="flex flex-wrap justify-center md:justify-start gap-1.5" dir="ltr">
                {TECH_STACK.map((tech) => (
                  <span
                    key={tech}
                    className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-cyan-400/20 font-mono text-[11px] text-cyan-100"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 7. Single Unified Intellectual Property & Copyright Bar (Once Only) */}
          <div className="pt-5 border-t border-white/10 flex items-center justify-center gap-2 text-center text-xs text-slate-300/90">
            <Copyright className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              {lang === 'ar'
                ? '© 2026 — جميع الحقوق الفكرية والبرمجية والتصميمية لمنصة CYBER SHIELD AI محفوظة حصرياً.'
                : '© 2026 — All intellectual property, architecture, design, and source rights of CYBER SHIELD AI are exclusively reserved.'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

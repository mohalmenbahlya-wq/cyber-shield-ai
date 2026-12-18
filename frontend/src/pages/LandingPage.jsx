import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowLeft, ShieldCheck, Sun, Moon, Languages, Layers, Cpu } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { AcademicLogos } from '../components/AcademicLogos';
import { DeveloperShowcase } from '../components/DeveloperShowcase';
import { GlowingServiceCard } from '../components/GlowingServiceCard';
import { LiveThreatRadar } from '../components/LiveThreatRadar';
import { ServiceIcon } from '../components/ServiceIcon';
import { SimulatedBadge } from '../components/SimulatedBadge';
import { useApp } from '../context/AppContext';
import { apiGet } from '../utils/api';

const fallbackModules = [
  { id: 'website-scanner', route: '/app/website-scanner', icon: 'globe-shield', title: { en: 'Website Security Scanner', ar: 'فاحص أمان المواقع' }, shortDesc: { en: 'Authorized live passive assessment of HTTPS, TLS certificates, security headers, and PDF reporting.', ar: 'فحص سلبي مباشر لشهادات TLS وترويسات الأمان وإعدادات HTTPS مع تقارير PDF.' } },
  { id: 'password-security', route: '/app/password-security', icon: 'key-lock', title: { en: 'Password Security Checker', ar: 'فاحص أمان كلمات المرور' }, shortDesc: { en: 'Local cryptographic entropy & crack-time calculation with zero password storage.', ar: 'حساب محلي لقوة العشوائية وزمن التخمين دون حفظ أي كلمة مرور.' } },
  { id: 'phishing-analyzer', route: '/app/phishing-analyzer', icon: 'radar-pulse', title: { en: 'Phishing URL Analyzer', ar: 'محلل روابط التصيد' }, shortDesc: { en: 'Inspect suspicious URLs for phishing indicators and check against live OpenPhish intelligence.', ar: 'فحص الروابط المشبوهة وكشف مؤشرات التصيد والتحقق عبر قاعدة OpenPhish المباشرة.' } },
  { id: 'file-hash-analyzer', route: '/app/file-hash-analyzer', icon: 'fingerprint-search', title: { en: 'File Hash Analyzer', ar: 'محلل بصمة الملفات' }, shortDesc: { en: 'Upload files to compute SHA-256/SHA-1/MD5 and verify hashes via public Threat Intelligence.', ar: 'رفع الملفات لحساب بصمة SHA-256 والتحقق منها عبر مصادر استخبارات التهديدات.' } },
  { id: 'log-analyzer', route: '/app/log-analyzer', icon: 'network-nodes', title: { en: 'Security Log Analyzer', ar: 'محلل السجلات الأمنية' }, shortDesc: { en: 'Upload auth or web server logs to detect failed logins, brute-force bursts, and suspicious IPs.', ar: 'رفع ملفات السجلات لتحليل محاولات الدخول الفاشلة والأحداث المتكررة والعناوين المشبوهة.' } },
  { id: 'ip-reputation', route: '/app/ip-reputation', icon: 'router-wave', title: { en: 'IP Reputation Checker', ar: 'فاحص سمعة عناوين IP' }, shortDesc: { en: 'Query public ASN, geolocation, reverse DNS, SANS DShield, and Feodo blocklist reputation.', ar: 'فحص معلومات وسمعة عناوين IP عبر SANS DShield وFeodo Tracker وASN.' } },
  { id: 'incident-response', route: '/app/incident-response', icon: 'cpu-shield', title: { en: 'Incident Response Assistant', ar: 'مساعد الاستجابة للحوادث' }, shortDesc: { en: 'Interactive triage assistant generating NIST SP 800-61 playbooks and exportable incident reports.', ar: 'مساعد تفاعلي لتشخيص الحوادث الأمنية وتوليد خطوات الاستجابة وتقارير التوثيق.' } },
  { id: 'ethical-hacking', route: '/app/ethical-hacking', icon: 'terminal-shield', title: { en: 'Ethical Hacking Lab', ar: 'مختبر الاختراق الأخلاقي' }, shortDesc: { en: 'Interactive sandboxed security challenges with live vulnerable vs patched code simulation and XP.', ar: 'مختبر تعليمي معزول لمحاكاة الثغرات ومعالجتها برمجياً خطوة بخطوة.' } },
  { id: 'target-links', route: '/app/target-links', icon: 'device-link', status: 'live', title: { en: 'Device Link Generator', ar: 'مولّد روابط الأجهزة' }, shortDesc: { en: 'Create device diagnostic links and manage authorized sessions.', ar: 'إنشاء روابط تشخيص الأجهزة وإدارة الجلسات المصرح بها' } },
  { id: 'usb-inspector', route: '/app/usb-inspector', icon: 'usb-shield', status: 'live', title: { en: 'USB Device Inspector', ar: 'فاحص الأجهزة عبر USB' }, shortDesc: { en: 'Inspect connected Android & iPhone devices over USB cable for spyware indicators and risky permissions.', ar: 'فحص هواتف أندرويد وآيفون عبر كابل USB لكشف تطبيقات التجسس والصلاحيات الخطيرة' } }
];

export function LandingPage() {
  const { lang, toggleLang, theme, toggleTheme, t, isRTL } = useApp();
  const [modules, setModules] = useState(fallbackModules);
  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  useEffect(() => {
    apiGet('/dashboard')
      .then((data) => {
        if (Array.isArray(data.services) && data.services.length > 0) {
          setModules(data.services);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#030816] text-slate-900 dark:text-slate-100 cyber-grid-bg overflow-x-hidden">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 dark:border-cyan-400/15 bg-white/80 dark:bg-[#040B1D]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 shrink">
            <BrandLogo size={34} />
            <div className="hidden md:block h-7 w-px bg-slate-300/70 dark:bg-cyan-400/20" />
            <AcademicLogos size="sm" className="hidden md:inline-flex" />
          </div>
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div className="hidden xl:block">
              <SimulatedBadge />
            </div>
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-cyan-400/25 bg-white/70 dark:bg-navy-850/80 hover:border-blue-500 dark:hover:border-cyan-400 transition-colors"
            >
              <Languages className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-500 dark:text-cyan-400" />
              <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 sm:p-2 rounded-xl border border-slate-200 dark:border-cyan-400/25 bg-white/70 dark:bg-navy-850/80 text-slate-700 dark:text-cyan-300 hover:border-blue-500 transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-glow-blue hover:brightness-110 transition-all whitespace-nowrap"
            >
              <span className="hidden sm:inline">{t.nav.launchPlatform}</span>
              <span className="sm:hidden">{lang === 'ar' ? 'الدخول' : 'Open'}</span>
              <ArrowIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Full-Screen SOC Threat Intelligence Command Display */}
      <section className="relative w-full">
        <LiveThreatRadar lang={lang} />

        {/* Metrics Strip */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 mb-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {t.landing.trustMetrics.map((m, idx) => (
            <div key={idx} className="glass-panel rounded-2xl p-5 text-center">
              <div className="font-display text-2xl sm:text-3xl font-bold bg-gradient-to-r from-blue-600 to-cyan-500 dark:from-blue-400 dark:to-cyan-300 bg-clip-text text-transparent">
                {m.value}
              </div>
              <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">{m.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 8 Security Modules Grid */}
      <section id="modules-grid" className="py-12 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-12 space-y-3">
          <h2 className="font-display text-3xl sm:text-4xl font-bold">{t.landing.featuresHeading}</h2>
          <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base">{t.landing.featuresSubheading}</p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {modules.map((mod, idx) => (
            <GlowingServiceCard key={mod.id} to={mod.route} index={idx}>
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-navy-900 dark:bg-navy-800 border border-cyan-400/25 flex items-center justify-center group-hover:shadow-glow transition-shadow">
                    <ServiceIcon name={mod.icon} className="w-7 h-7" />
                  </div>
                  {(mod.id === 'target-links' || mod.id === 'usb-inspector') && mod.status === 'live' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-500 text-[10px] font-bold tracking-wider">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>LIVE</span>
                    </span>
                  )}
                </div>
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-cyan-300 transition-colors">
                  {mod.title[lang]}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                  {mod.shortDesc[lang]}
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-xs font-semibold text-blue-600 dark:text-cyan-400">
                <span>{t.dashboard.openModule}</span>
                <ArrowIcon className="w-4 h-4 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
              </div>
            </GlowingServiceCard>
          ))}
        </div>
      </section>

      {/* Hybrid Visual & Full-Stack Architecture Highlight */}
      <section className="py-12 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="glass-panel rounded-3xl p-8 sm:p-10 grid md:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-cyan-400">
              <Layers className="w-4 h-4" />
              <span>HYBRID SAAS ARCHITECTURE</span>
            </div>
            <h3 className="font-display text-2xl sm:text-3xl font-bold">{t.landing.hybridHeading}</h3>
            <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base leading-relaxed">
              {t.landing.hybridDesc}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{theme === 'dark' ? (lang === 'ar' ? 'معاينة الوضع الفاتح' : 'Preview Light Mode') : (lang === 'ar' ? 'معاينة الوضع الداكن' : 'Preview Dark Mode')}</span>
              </button>
              <button
                type="button"
                onClick={toggleLang}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-blue-500/30 text-blue-600 dark:text-cyan-300"
              >
                <Languages className="w-4 h-4" />
                <span>{lang === 'en' ? 'التبديل إلى العربية (RTL)' : 'Switch to English (LTR)'}</span>
              </button>
            </div>
          </div>

          <div className="hybrid-navy-surface rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <Cpu className="w-5 h-5 text-cyan-400" />
              <span className="font-mono text-sm text-cyan-200">Full-Stack Node.js + React Demo</span>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-300">
              <li className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-cyan-400" />
                <span>Express REST API (`/api/dashboard`, `/api/scanner/website`, `/api/ai-analyst/chat`, ...)</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-400" />
                <span>Real mathematical password entropy + simulated breach notice</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Zero fabricated live exploits — every demo output clearly labeled</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* University Branding & About Project Section */}
      <section id="about-project" className="py-8 pb-12 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="relative overflow-hidden rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-[#040B1E] via-[#081533] to-[#091D42] p-6 sm:p-8 lg:p-10 shadow-2xl shadow-blue-950/40 backdrop-blur-2xl">
          <div className="pointer-events-none absolute -top-24 -start-24 h-64 w-64 rounded-full bg-blue-600/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -end-24 h-64 w-64 rounded-full bg-cyan-500/15 blur-3xl" />

          <div className="relative z-10 grid lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            {/* University Identity Column */}
            <div className="lg:col-span-6 flex flex-col items-center text-center pb-6 lg:pb-0 border-b lg:border-b-0 lg:border-e border-cyan-400/15 lg:pe-8">
              <AcademicLogos size="lg" />

              <div className="w-28 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent my-4" />

              <div className="space-y-1">
                <h3 className="font-display text-lg sm:text-xl font-bold text-white tracking-wide">
                  Al-Mustaqbal University
                </h3>
                <p className="text-xs sm:text-sm font-semibold text-cyan-300">
                  College of Engineering
                </p>
                <p className="text-xs text-slate-300/90">
                  Cybersecurity Techniques Engineering
                </p>
              </div>
            </div>

            {/* Project & Developer Information Column */}
            <div className="lg:col-span-6 space-y-4 text-center lg:text-start">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/25 text-[11px] font-semibold uppercase tracking-[0.16em] text-cyan-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'حول المشروع' : 'About Project'}</span>
              </div>

              <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                CYBER SHIELD <span className="text-cyan-400">AI</span>
              </h3>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {lang === 'ar'
                  ? 'منصة أمن سيبراني متكاملة تضم فحص أمان المواقع، محلل الذكاء الاصطناعي، مختبر الاختراق الأخلاقي، أمن الشبكات والراوتر، التحقيق الرقمي، أمان كلمات المرور، واستخبارات التهديدات.'
                  : 'An integrated cybersecurity SaaS platform combining authorized website security scanning, AI security analysis, ethical hacking labs, network & router diagnostics, digital forensics, password entropy analysis, and threat intelligence.'}
              </p>

              <div className="pt-3 border-t border-cyan-400/15 space-y-1">
                <div className="text-[11px] uppercase tracking-[0.16em] text-cyan-300/80 font-medium">
                  {lang === 'ar' ? 'تطوير وإعداد' : 'Developed By'}
                </div>
                <div className="font-display text-base sm:text-xl font-bold bg-gradient-to-r from-white via-cyan-100 to-cyan-300 bg-clip-text text-transparent">
                  Muhaimin Qasim Mohammed Salman
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Grand Developer Identity, Contact & Copyright Showcase */}
      <DeveloperShowcase lang={lang} />

      <footer className="border-t border-slate-200/80 dark:border-cyan-400/15 py-8 px-4 sm:px-6 bg-white/40 dark:bg-[#040B1D]/60">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-start">
          <div className="space-y-1">
            <div className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
              Developed &amp; Created by Muhaimin Qasim Mohammed Salman &bull;{' '}
              <a href="tel:07866630360" className="font-mono text-blue-600 dark:text-cyan-300 hover:underline" dir="ltr">
                07866630360
              </a>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Al-Mustaqbal University &bull; College of Engineering &bull; Cybersecurity Techniques Engineering &bull; &copy; 2026 All Rights Reserved
            </div>
          </div>
          <div className="flex items-center gap-3">
            <AcademicLogos size="sm" />
            <span className="text-xs text-slate-500 dark:text-slate-400">{t.landing.footerText}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

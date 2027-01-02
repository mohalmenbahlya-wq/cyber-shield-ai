import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowLeft, Sun, Moon, Languages, Layers, Cpu, Bot } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { AcademicLogos } from '../components/AcademicLogos';
import { AboutFounderSection } from '../components/AboutFounderSection';
import { SecurityPillarsSection } from '../components/SecurityPillarsSection';
import { AuroraCyberBackground } from '../components/AuroraCyberBackground';
import { GlowingServiceCard } from '../components/GlowingServiceCard';
import { OmegaFlagshipCard } from '../components/OmegaFlagshipCard';
import { ModuleCardArtwork } from '../components/ModuleCardArtwork';
import { ScrollProgressAndTop, UiSoundToggleButton } from '../components/LuxuryChrome';
import { playLuxuryToggleTone } from '../utils/luxuryUiSound';
import { FloatingAiChatWidget } from '../components/FloatingAiChatWidget';
import { CameraModal } from '../components/CameraModal';
import { LiveThreatRadar } from '../components/LiveThreatRadar';
import { LiquidChromeHero } from '../components/LiquidChromeHero';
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
  { id: 'target-links', route: '/app/target-links', icon: 'device-link', status: 'live', title: { en: 'Device Link Generator', ar: 'مولّد روابط الأجهزة' }, shortDesc: { en: 'Create device diagnostic links and manage authorized sessions.', ar: 'إنشاء روابط تشخيص الأجهزة وإدارة الجلسات المصرح بها' } },
  { id: 'usb-inspector', route: '/app/usb-inspector', icon: 'usb-shield', status: 'live', title: { en: 'USB Device Inspector', ar: 'فاحص الأجهزة عبر USB' }, shortDesc: { en: 'Inspect connected Android & iPhone devices over USB cable for spyware indicators and risky permissions.', ar: 'فحص هواتف أندرويد وآيفون عبر كابل USB لكشف تطبيقات التجسس والصلاحيات الخطيرة' } },
  { id: 'iraq-threat-map', route: '/app/iraq-threat-map', icon: 'iraq-map-shield', status: 'live', title: { en: 'Iraq Cyber Threat Map', ar: 'خريطة التهديدات في العراق' }, shortDesc: { en: 'Real Iraq cyber threat intelligence map powered by AlienVault OTX, AbuseIPDB v2, CISA KEV & PostgreSQL.', ar: 'خريطة تفاعلية حقيقية لاستخبارات التهديدات السيبرانية في العراق عبر OTX وAbuseIPDB وCISA KEV.' } },
  { id: 'osint-engine', route: '/app/osint-engine', icon: 'osint-radar', status: 'live', title: { en: 'Advanced OSINT Engine', ar: 'محرك استخبارات OSINT المتقدم' }, shortDesc: { en: 'Multi-source Username, Image (EXIF/dHash, no face recognition), Email (DNS/SPF/DMARC/breach names), AI briefing & PDF dossier.', ar: 'استخبارات اسم المستخدم والصور (بدون تعرف على الوجوه) والبريد الإلكتروني وبحث متعدد المصادر مع تحليل AI وتقارير PDF.' } },
  { id: 'security-watch', route: '/app/security-watch', icon: 'radar-pulse', status: 'live', title: { en: '24/7 Continuous Security Watch', ar: 'الحارس المستمر 24/7' }, shortDesc: { en: 'Automated 15-min uptime, TLS/SSL expiry, security header regression, and homepage defacement watch with instant Telegram alerts.', ar: 'مراقبة آلية كل 15 دقيقة للتوفر وشهادة SSL وتراجع ترويسات الأمان وكشف اختراق الواجهة مع إنذار تلغرام فوري.' } },
  { id: 'zero-knowledge-vault', route: '/app/zero-knowledge-vault', icon: 'key-lock', status: 'live', title: { en: 'Military Zero-Knowledge Vault & Shamir', ar: 'الخزينة العسكرية وتقسيم المفاتيح' }, shortDesc: { en: 'Client-side GF(256) Shamir Secret Sharing, Burn-After-Reading encrypted drops, and local AES-256-GCM .cshield file encryption.', ar: 'تقسيم المفاتيح السرية بخوارزمية شامير GF(256) بين عدة حراس، رسائل التدمير الذاتي المشفّرة، وتشفير الملفات محلياً بـ AES-256-GCM.' } },
  { id: 'command-center-3d', route: '/app/command-center-3d', icon: 'globe-shield', status: 'live', title: { en: '3D Holographic Cyber Command Center', ar: 'غرفة القيادة السيبرانية 3D' }, shortDesc: { en: 'Interactive 60 FPS 3D holographic Earth globe with live threat arcs converging on Iraq, 24/7 watch telemetry, and Cinema Mode HUD.', ar: 'كرة أرضية هولوغرافية ثلاثية الأبعاد تفاعلية مع أقواس التهديدات الحية نحو العراق ومراقبة 24/7 ووضع السينما الكامل.' } },
  { id: 'edr-agent', route: '/app/edr-agent', icon: 'cpu-shield', status: 'live', title: { en: 'Live EDR Host Agent (Windows & Linux)', ar: 'وكيل الحماية الحي EDR للأجهزة' }, shortDesc: { en: '1-line Windows PowerShell & Linux Bash agent streaming live processes, foreign TCP connections, failed logins, and Telegram threat alerts.', ar: 'وكيل حماية حي بسطر واحد للويندوز ولينكس يبث العمليات والاتصالات الخارجية ومحاولات الاختراق مع إنذار تلغرام فوري.' } }
];

export function LandingPage() {
  const { lang, toggleLang, theme, toggleTheme, t, isRTL, isModuleHiddenForVisitor, openSecretGateway } = useApp();
  const stealthTapRef = React.useRef({ count: 0, ts: 0 });
  const handleUltraStealthTap = () => {
    const now = Date.now();
    if (now - stealthTapRef.current.ts > 2000) stealthTapRef.current.count = 0;
    stealthTapRef.current.ts = now;
    stealthTapRef.current.count += 1;
    if (stealthTapRef.current.count >= 5) {
      stealthTapRef.current.count = 0;
      openSecretGateway();
    }
  };
  const [modules, setModules] = useState(fallbackModules);
  const visibleModules = modules.filter((m) => !isModuleHiddenForVisitor(m.id));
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
    <div className="relative min-h-screen bg-slate-50 dark:bg-[#060608] text-slate-900 dark:text-slate-100 overflow-x-clip page-enter-luxury">
      <ScrollProgressAndTop />
      <AuroraCyberBackground />
      <div className="relative z-10">
        {/* Top Architectural Monolith Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 dark:border-white/[0.08] bg-white/85 dark:bg-[#060608]/85 backdrop-blur-xl">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-10 min-h-16 py-2 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 shrink">
            <BrandLogo size={44} />
            <div className="hidden md:block h-7 w-px bg-slate-300/70 dark:bg-white/15" />
            <AcademicLogos size="sm" className="hidden md:inline-flex" />
          </div>

          {/* Center Minimal Monolith Nav Links */}
          <nav className="hidden xl:flex items-center gap-6 font-mono text-[11px] uppercase tracking-[0.16em] text-slate-400 whitespace-nowrap">
            <a href="#modules-grid" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              {lang === 'ar' ? 'الوحدات' : 'MESH'}
            </a>
            <Link to="/app/isp-command-center" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              {lang === 'ar' ? 'قيادة ISP' : 'TELEMETRY'}
            </Link>
            <Link to="/app/cyber-shield-lab" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              {lang === 'ar' ? 'المختبر' : 'PROTOCOL 04'}
            </Link>
            <Link to="/app/osint-engine" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              OSINT
            </Link>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <Link
              to="/app/ai-analyst"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-slate-300 dark:border-white/15 bg-slate-100/80 dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 hover:border-cyan-400/60 transition-colors whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-300" />
              <span>{lang === 'ar' ? 'شات AI' : 'AI Chat'}</span>
            </Link>
            <button
              type="button"
              onClick={() => { playLuxuryToggleTone(); toggleLang(); }}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold border border-slate-200 dark:border-white/12 bg-white/70 dark:bg-white/[0.04] hover:border-cyan-400/50 transition-colors"
            >
              <Languages className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-500 dark:text-cyan-300" />
              <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
            </button>
            <UiSoundToggleButton className="hidden sm:inline-flex" />
            <button
              type="button"
              onClick={() => { playLuxuryToggleTone(); toggleTheme(); }}
              className="p-1.5 sm:p-2 rounded-full border border-slate-200 dark:border-white/12 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:border-cyan-400/50 transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-bold bg-slate-950 text-white dark:bg-white/[0.08] dark:text-white border border-slate-800 dark:border-white/20 hover:border-cyan-400/70 hover:bg-slate-900 dark:hover:bg-white/[0.14] transition-all whitespace-nowrap"
            >
              <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_10px_#00E5FF]" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'دخول المنظومة' : 'Enter Platform'}</span>
              <span className="sm:hidden">{lang === 'ar' ? 'دخول' : 'Open'}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Architecture #2 Showstopper: Liquid Chrome & Molten Titanium Monolith Hero */}
      <LiquidChromeHero lang={lang} moduleCount={modules.length} />

      {/* Futuristic Digital Safety Pillars Showcase */}
      <SecurityPillarsSection lang={lang} />

      {/* Security Modules Grid */}
      <section id="modules-grid" className="py-10 px-4 sm:px-6 max-w-7xl mx-auto space-y-8">
        <OmegaFlagshipCard lang={lang} />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleModules.map((mod, idx) => (
            <GlowingServiceCard
              key={mod.id}
              to={mod.route}
              moduleId={mod.id}
              index={idx}
              className="!p-0 overflow-hidden"
            >
              <ModuleCardArtwork id={mod.id} alt={mod.title[lang]} index={idx} />
              <div className="relative z-10 flex-1 flex flex-col justify-between p-5 sm:p-6 gap-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      {mod.id.replace(/-/g, ' ')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400/90 font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      <span>{lang === 'ar' ? 'مباشر' : 'Live'}</span>
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-lg sm:text-[19px] text-slate-900 dark:text-white tracking-tight leading-snug">
                    {mod.title[lang]}
                  </h3>
                  <p className="text-xs sm:text-[13.5px] text-slate-600 dark:text-slate-400 leading-[1.7] line-clamp-2">
                    {mod.shortDesc[lang]}
                  </p>
                </div>
                <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-colors">
                  <span>{t.dashboard.openModule}</span>
                  <ArrowIcon className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                </div>
              </div>
            </GlowingServiceCard>
          ))}
        </div>
      </section>

      {/* Live SOC Threat Intelligence Command Display (Preserved Full-Width Showcase) */}
      <section className="relative w-full border-y border-slate-200/70 dark:border-white/[0.08]">
        <LiveThreatRadar lang={lang} />
      </section>

      {/* Compact Platform Defense Protocols Highlight */}
      <section className="py-10 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="glass-panel rounded-3xl p-6 sm:p-8 grid md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-cyan-400">
              <Layers className="w-4 h-4" />
              <span>{lang === 'ar' ? 'هندسة الحماية المتكاملة' : 'HARDENED FULL-STACK ARCHITECTURE'}</span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold">{t.landing.hybridHeading}</h3>
            <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm leading-relaxed">
              {t.landing.hybridDesc}
            </p>
          </div>

          <div className="md:col-span-7 rounded-2xl bg-white dark:bg-[#0B0E17] border border-slate-200/80 dark:border-white/[0.09] p-5 sm:p-6 space-y-3.5">
            <div className="flex items-center gap-3">
              <Cpu className="w-5 h-5 text-cyan-500 dark:text-cyan-400" />
              <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'بروتوكولات حماية المنصة المفعّلة' : 'Active Platform Defense Protocols'}
              </span>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span>{lang === 'ar' ? 'ترويسات CSP صارمة + HSTS + X-Frame-Options: DENY + Permissions-Policy' : 'Strict CSP, HSTS, X-Frame-Options: DENY & Permissions-Policy'}</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
                <span>{lang === 'ar' ? 'تقييد CORS + حدود Rate Limit عامة ولمسارات PDF وAI + إلغاء جلسات المدير (Token Revocation)' : 'Locked CORS, Global/PDF/AI Rate Limiting & Server-Side Token Revocation'}</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
                <span>{lang === 'ar' ? 'حماية SSRF كاملة + مصادقة HttpOnly آمنة لقسم ISP + تنقية السجلات من الأسرار' : 'SSRF Guards, Secure HttpOnly ISP Auth & Redacted Logging'}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Unified About Platform & Founder Section */}
      <AboutFounderSection lang={lang} />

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
              Al-Mustaqbal University &bull; College of Engineering &bull; Cybersecurity Techniques Engineering &bull;{' '}
              <span onClick={handleUltraStealthTap} className="select-none">
                &copy; 2026
              </span>{' '}
              All Rights Reserved
            </div>
          </div>
          <div className="flex items-center gap-3">
            <AcademicLogos size="sm" />
            <span className="text-xs text-slate-500 dark:text-slate-400">{t.landing.footerText}</span>
          </div>
        </div>
      </footer>
      </div>
      <FloatingAiChatWidget />
      <CameraModal />
    </div>
  );
}

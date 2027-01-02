import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Globe,
  KeyRound,
  Link2,
  FileCheck2,
  ScrollText,
  Globe2,
  ShieldCheck,
  Share2,
  Usb,
  Radar,
  FlaskConical,
  Bot,
  Server,
  Sun,
  Moon,
  Languages,
  Menu,
  X,
  Search,
  Home,
  LogOut,
  Sparkles,
  Puzzle,
  Crown,
  ShieldAlert,
  Radio,
  Lock,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { AcademicLogos } from './AcademicLogos';
import { AuroraCyberBackground } from './AuroraCyberBackground';
import { FloatingAiChatWidget } from './FloatingAiChatWidget';
import { CameraModal } from './CameraModal';
import { ScrollProgressAndTop, UiSoundToggleButton } from './LuxuryChrome';
import { playLuxuryToggleTone } from '../utils/luxuryUiSound';
import { useApp } from '../context/AppContext';
import { useSmartNavigation } from '../context/NavigationContext';
import { apiGet } from '../utils/api';

export function AppShell() {
  const {
    lang,
    toggleLang,
    theme,
    toggleTheme,
    t,
    controlPlane,
    isAdmin,
    draftPreview,
    clearDraftPreview,
    openSecretGateway,
    isModuleHiddenForVisitor,
    isToolDisabledForVisitor,
    getPageMeta
  } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [apiHealthy, setApiHealthy] = useState(true);
  const [quickFilter, setQuickFilter] = useState('');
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
  const [hasAdminSession, setHasAdminSession] = useState(() => {
    try {
      return Boolean(sessionStorage.getItem('cs_admin_token'));
    } catch {
      return false;
    }
  });
  const navigate = useNavigate();
  const location = useLocation();
  const { goBack, canGoBack, previousEntry, getRouteLabel } = useSmartNavigation();
  const BackArrowIcon = lang === 'ar' ? ArrowRight : ArrowLeft;
  const previousLabel = canGoBack && previousEntry
    ? getRouteLabel(previousEntry.pathname, lang)
    : location.pathname.startsWith('/app/lab/')
      ? (lang === 'ar' ? 'المختبر المستقل' : 'Security Lab')
      : location.pathname === '/app'
        ? (lang === 'ar' ? 'الرئيسية' : 'Home')
        : (lang === 'ar' ? 'لوحة القيادة' : 'Dashboard');
  const hideFloatingChat = location.pathname === '/app/ai-analyst';

  useEffect(() => {
    const syncAdminState = () => {
      try {
        setHasAdminSession(Boolean(sessionStorage.getItem('cs_admin_token')));
      } catch {
        setHasAdminSession(false);
      }
    };
    window.addEventListener('cs-admin-auth-change', syncAdminState);
    window.addEventListener('storage', syncAdminState);
    return () => {
      window.removeEventListener('cs-admin-auth-change', syncAdminState);
      window.removeEventListener('storage', syncAdminState);
    };
  }, []);

  const handleGlobalAdminLogout = () => {
    try {
      const tok = sessionStorage.getItem('cs_admin_token') || '';
      if (tok) {
        fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tok}` }
        }).catch(() => {});
      }
      sessionStorage.removeItem('cs_admin_token');
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event('cs-admin-auth-change'));
    setHasAdminSession(false);
    navigate('/');
  };

  useEffect(() => {
    apiGet('/health')
      .then(() => setApiHealthy(true))
      .catch(() => setApiHealthy(false));
  }, []);

  const builtinItems = [
    { id: 'dashboard', to: '/app', label: t.nav.dashboard, icon: LayoutDashboard, end: true, group: 'overview' },
    { id: 'cyber-shield-lab', to: '/app/cyber-shield-lab', label: t.nav.cyberShieldLab || 'Cyber Shield Lab', icon: FlaskConical, group: 'overview' },
    { id: 'osint-engine', to: '/app/osint-engine', label: t.nav.osintEngine || 'OSINT Engine', icon: Radar, group: 'overview' },
    { id: 'isp-command-center', to: '/app/isp-command-center', label: t.nav.ispCommandCenter || 'ISP Command Center', icon: Server, group: 'overview' },
    { id: 'security-watch', to: '/app/security-watch', label: lang === 'ar' ? 'الحارس المستمر 24/7' : '24/7 Security Watch', icon: Radio, group: 'overview' },
    { id: 'command-center-3d', to: '/app/command-center-3d', label: lang === 'ar' ? 'غرفة القيادة 3D' : '3D Command Center', icon: Globe2, group: 'overview' },
    { id: 'zero-knowledge-vault', to: '/app/zero-knowledge-vault', label: lang === 'ar' ? 'الخزينة العسكرية' : 'Zero-Knowledge Vault', icon: Lock, group: 'overview' },
    { id: 'edr-agent', to: '/app/edr-agent', label: lang === 'ar' ? 'وكيل الحماية الحي EDR' : 'Live EDR Agent', icon: ShieldAlert, group: 'overview' },
    { id: 'ai-analyst', to: '/app/ai-analyst', label: t.nav.aiAnalyst || 'AI Security Brain', icon: Bot, group: 'overview' },
    { id: 'website-scanner', to: '/app/website-scanner', label: t.nav.websiteScanner, icon: Globe, group: 'modules' },
    { id: 'password-security', to: '/app/password-security', label: t.nav.passwordSecurity, icon: KeyRound, group: 'modules' },
    { id: 'phishing-analyzer', to: '/app/phishing-analyzer', label: t.nav.phishingAnalyzer, icon: Link2, group: 'modules' },
    { id: 'file-hash-analyzer', to: '/app/file-hash-analyzer', label: t.nav.fileHashAnalyzer, icon: FileCheck2, group: 'modules' },
    { id: 'log-analyzer', to: '/app/log-analyzer', label: t.nav.logAnalyzer, icon: ScrollText, group: 'modules' },
    { id: 'ip-reputation', to: '/app/ip-reputation', label: t.nav.ipReputation, icon: Globe2, group: 'modules' },
    { id: 'incident-response', to: '/app/incident-response', label: t.nav.incidentResponse, icon: ShieldCheck, group: 'modules' },
    { id: 'target-links', to: '/app/target-links', label: t.nav.targetLinks, icon: Share2, group: 'modules' },
    { id: 'usb-inspector', to: '/app/usb-inspector', label: t.nav.usbInspector, icon: Usb, group: 'modules' },
    { id: 'iraq-threat-map', to: '/app/iraq-threat-map', label: t.nav.iraqThreatMap, icon: Radar, group: 'modules' }
  ]
    .map((item) => {
      const meta = getPageMeta(item.id);
      if (!meta) return item;
      const customLabel = lang === 'ar' ? meta.titleAr : meta.titleEn;
      return {
        ...item,
        label: customLabel || item.label,
        group: meta.group || item.group,
        order: meta.order ?? 99,
        disabled: meta.enabled === false
      };
    })
    .filter((item) => item.id === 'dashboard' || !isModuleHiddenForVisitor(item.id))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

  const dynamicCustomPageItems = (controlPlane?.customPages || [])
    .filter((p) => p.visible !== false || (isAdmin && !draftPreview.active))
    .map((p) => ({
      id: p.id,
      to: `/app/p/${p.slug}`,
      label: lang === 'ar' ? p.titleAr || p.titleEn : p.titleEn || p.titleAr,
      icon: Sparkles,
      group: p.group || 'modules',
      disabled: p.enabled === false
    }));

  const sidebarPluginItems = (controlPlane?.plugins || [])
    .filter((plg) => plg.enabled !== false && plg.placement === 'sidebar' && plg.targetUrl)
    .map((plg) => ({
      id: plg.id,
      to: plg.targetUrl.startsWith('/') ? plg.targetUrl : '/app',
      externalHref: /^https?:\/\//i.test(plg.targetUrl) ? plg.targetUrl : null,
      label: lang === 'ar' ? plg.nameAr || plg.nameEn : plg.nameEn || plg.nameAr,
      icon: Puzzle,
      group: 'modules'
    }));

  const navItems = [...builtinItems, ...dynamicCustomPageItems, ...sidebarPluginItems];

  const activeModuleId = location.pathname.replace(/^\/app\/?/, '').split('/')[0] || 'dashboard';
  const currentToolBlocked = activeModuleId !== 'dashboard' && activeModuleId !== 'p' && isToolDisabledForVisitor(activeModuleId);

  const filteredItems = quickFilter.trim()
    ? navItems.filter((item) => item.label.toLowerCase().includes(quickFilter.toLowerCase()))
    : navItems;

  const overviewLinks = filteredItems.filter((i) => i.group === 'overview');
  const moduleLinks = filteredItems.filter((i) => i.group === 'modules');

  const renderNavLink = (item) => {
    const Icon = item.icon;
    if (item.externalHref) {
      return (
        <a
          key={item.id}
          href={item.externalHref}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/5 hover:text-blue-600 dark:hover:text-cyan-300"
        >
          <Icon className="w-4 h-4 shrink-0 text-purple-400" />
          <span className="truncate">{item.label}</span>
        </a>
      );
    }
    return (
      <NavLink
        key={item.id || item.to}
        to={item.to}
        end={item.end}
        onClick={() => setSidebarOpen(false)}
        className={({ isActive }) =>
          `group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
            isActive
              ? 'bg-gradient-to-r from-blue-600/90 to-cyan-500/80 text-white shadow-glow-blue'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/5 hover:text-blue-600 dark:hover:text-cyan-300'
          }`
        }
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className="truncate flex-1">{item.label}</span>
        {item.disabled && (
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono">OFF</span>
        )}
      </NavLink>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-200/80 dark:border-cyan-400/15 flex items-center justify-between">
        <button type="button" onClick={() => navigate('/')} className="text-start">
          <BrandLogo size={44} />
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
        {overviewLinks.length > 0 && (
          <div>
            <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-cyan-300/60">
              {t.nav.overviewGroup}
            </div>
            <div className="space-y-1">{overviewLinks.map(renderNavLink)}</div>
          </div>
        )}

        {moduleLinks.length > 0 && (
          <div>
            <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-cyan-300/60">
              {t.nav.modulesGroup}
            </div>
            <div className="space-y-1">{moduleLinks.map(renderNavLink)}</div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-slate-200/80 dark:border-cyan-400/15 space-y-3">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border border-slate-300/80 dark:border-cyan-400/20 text-slate-700 dark:text-slate-200 hover:border-blue-500 dark:hover:border-cyan-400 transition-colors"
        >
          <Home className="w-3.5 h-3.5" />
          <span>{t.nav.backToLanding}</span>
        </button>
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
          <span className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${apiHealthy ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            {apiHealthy ? t.nav.systemStatus : (lang === 'ar' ? 'الخادم غير متصل' : 'API Offline')}
          </span>
          <span onClick={handleUltraStealthTap} className="font-mono select-none">
            v1.0
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen flex overflow-x-clip bg-slate-50 dark:bg-[#03030A]">
      <ScrollProgressAndTop />
      <AuroraCyberBackground />
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 z-30 bg-white/85 dark:bg-[#071126]/90 backdrop-blur-2xl border-e border-slate-200/80 dark:border-cyan-400/15">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#071126] h-full shadow-2xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 lg:ps-72">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 bg-white/80 dark:bg-[#071126]/80 backdrop-blur-xl border-b border-slate-200/80 dark:border-cyan-400/15">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Unified Sequential Back Button (Returns to exact previous page + saved scroll position) */}
            <button
              type="button"
              onClick={() => {
                playLuxuryToggleTone();
                goBack();
              }}
              title={
                lang === 'ar'
                  ? `رجوع إلى ${previousLabel}`
                  : `Back to ${previousLabel}`
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-cyan-500/40 dark:border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-blue-700 dark:text-cyan-200 shadow-sm transition-all shrink-0 whitespace-nowrap"
            >
              <BackArrowIcon className="w-4 h-4 shrink-0" />
              <span>{lang === 'ar' ? 'رجوع' : 'Back'}</span>
              <span className="hidden xl:inline text-[11px] font-normal text-slate-500 dark:text-cyan-300/75">
                • {previousLabel}
              </span>
            </button>

            <div className="relative hidden sm:flex items-center flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 pointer-events-none" />
              <input
                type="text"
                value={quickFilter}
                onChange={(e) => setQuickFilter(e.target.value)}
                placeholder={t.nav.searchPlaceholder}
                className="w-full ps-9 pe-3 py-1.5 text-sm rounded-xl bg-slate-100/90 dark:bg-navy-900/80 border border-slate-200 dark:border-cyan-400/20 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <AcademicLogos size="sm" className="hidden md:inline-flex" />

            <button
              type="button"
              onClick={() => { playLuxuryToggleTone(); toggleLang(); }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:border-amber-200/50 transition-colors"
              title="Switch Language"
            >
              <Languages className="w-4 h-4 text-blue-500 dark:text-cyan-400" />
              <span>{lang === 'en' ? 'العربية' : 'English'}</span>
            </button>

            <UiSoundToggleButton />

            <button
              type="button"
              onClick={() => { playLuxuryToggleTone(); toggleTheme(); }}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:border-amber-200/50 transition-colors"
              aria-label="Toggle theme"
              title="Toggle Light/Dark Hybrid Mode"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {hasAdminSession ? (
              <button
                type="button"
                onClick={handleGlobalAdminLogout}
                title={lang === 'ar' ? 'تسجيل خروج المدير والعودة للرئيسية' : 'Sign out admin & exit'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تسجيل خروج' : 'Logout'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/')}
                title={lang === 'ar' ? 'الذهاب إلى الصفحة الرئيسية' : 'Go to Home Page'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] hover:bg-slate-900 hover:text-white dark:hover:bg-white dark:hover:text-slate-950 text-slate-800 dark:text-white transition-colors whitespace-nowrap"
              >
                <Home className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'الرئيسية' : 'Home'}</span>
              </button>
            )}
          </div>
        </header>

        {/* Live Draft Preview Bar (Only visible to Owner during Preview-Before-Publish) */}
        {draftPreview.active && (
          <div className="sticky top-16 z-20 px-4 py-2 bg-gradient-to-r from-amber-500/25 via-purple-600/30 to-cyan-500/25 border-b border-amber-400/50 backdrop-blur-xl flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100">
            <div className="flex items-center gap-2 font-bold">
              <Crown className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'وضع المعاينة الحية قبل النشر — التغييرات تظهر لك فقط ولم تُنشر للزوار بعد'
                  : 'LIVE DRAFT PREVIEW MODE — Changes are visible only to you and not yet published'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openSecretGateway}
                className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-extrabold hover:brightness-110"
              >
                {lang === 'ar' ? 'فتح البوابة للنشر' : 'Open Gateway to Publish'}
              </button>
              <button
                type="button"
                onClick={clearDraftPreview}
                className="px-3 py-1 rounded-lg bg-white/10 border border-white/20 text-white hover:bg-white/20"
              >
                {lang === 'ar' ? 'إلغاء المعاينة' : 'Exit Preview'}
              </button>
            </div>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto flex flex-col">
          {/* Unified Prominent Sequential Back Bar (Always visible on Mobile & Desktop inside every tool/page) */}
          <div className="mb-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                playLuxuryToggleTone();
                goBack();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-extrabold border border-cyan-500/45 dark:border-cyan-400/40 bg-gradient-to-r from-cyan-500/15 via-blue-600/15 to-purple-600/15 hover:from-cyan-500/25 hover:to-purple-600/25 text-blue-700 dark:text-cyan-200 shadow-sm transition-all"
            >
              <BackArrowIcon className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'ar' ? `رجوع إلى ${previousLabel}` : `Back to ${previousLabel}`}
              </span>
            </button>
          </div>

          <div key={location.pathname} className="flex-1 page-enter-luxury">
            {currentToolBlocked ? (
              <div className="rounded-3xl border border-amber-400/35 bg-[#070B1E]/95 p-8 text-center space-y-4">
                <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
                <h2 className="font-display text-2xl font-bold text-white">
                  {lang === 'ar' ? 'هذه الأداة متوقفة مؤقتاً للصيانة' : 'This Tool is Temporarily Disabled'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto">
                  {lang === 'ar'
                    ? 'تم إيقاف هذه الوحدة مؤقتاً بواسطة إدارة المنصة. يرجى العودة لاحقاً.'
                    : 'This security module has been temporarily disabled by the platform owner.'}
                </p>
              </div>
            ) : (
              <Outlet />
            )}
          </div>
          <footer className="mt-10 pt-5 border-t border-slate-200/80 dark:border-cyan-400/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2.5 flex-wrap justify-center sm:justify-start">
              <img
                src="/developer/muhaimin.jpg"
                alt="Muhaimin Qasim Mohammed Salman"
                className="w-7 h-7 rounded-full object-cover object-top border border-cyan-400/50 shrink-0"
              />
              <div>
                <span className="font-semibold text-slate-700 dark:text-slate-200">Muhaimin Qasim Mohammed Salman</span>
                {' • '}
                <a href="tel:07866630360" className="font-mono text-blue-600 dark:text-cyan-300 hover:underline" dir="ltr">
                  07866630360
                </a>
                {' — '}Al-Mustaqbal University, College of Engineering, Cybersecurity Techniques Engineering &copy; 2026
              </div>
            </div>
            <AcademicLogos size="sm" />
          </footer>
        </main>
      </div>
      {!hideFloatingChat && <FloatingAiChatWidget />}
      <CameraModal />
    </div>
  );
}

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { translations } from '../i18n/translations';

const AppContext = createContext(null);

const DEFAULT_SOVEREIGN_CONFIG = {
  scene: 'worldmap',
  alertLevel: 'normal',
  eagleEyePulse: true,
  arcSpeed: 'normal',
  bannerEnabled: false,
  bannerTextAr: '',
  bannerTextEn: '',
  privateMode: false,
  hasPrivateCode: false,
  hiddenModules: []
};

export function AppProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('cs_lang') || 'en');
  const [theme, setTheme] = useState(() => localStorage.getItem('cs_theme') || 'dark');
  const [sovereignConfig, setSovereignConfig] = useState(DEFAULT_SOVEREIGN_CONFIG);
  const [secretGatewayOpen, setSecretGatewayOpen] = useState(false);
  const [warRoomMode, setWarRoomMode] = useState(false);
  const [hasPrivatePass, setHasPrivatePass] = useState(() => {
    try {
      return Boolean(sessionStorage.getItem('cs_private_pass'));
    } catch {
      return false;
    }
  });
  const [isAdmin, setIsAdmin] = useState(() => {
    try {
      return Boolean(sessionStorage.getItem('cs_admin_token'));
    } catch {
      return false;
    }
  });

  const refreshSovereignConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/sovereign/public-config');
      const data = await res.json();
      if (data?.ok && data.config) {
        setSovereignConfig({ ...DEFAULT_SOVEREIGN_CONFIG, ...data.config });
      }
    } catch {
      // Keep default config cleanly if offline
    }
  }, []);

  useEffect(() => {
    refreshSovereignConfig();
  }, [refreshSovereignConfig]);

  useEffect(() => {
    const syncAdmin = () => {
      try {
        setIsAdmin(Boolean(sessionStorage.getItem('cs_admin_token')));
      } catch {
        setIsAdmin(false);
      }
    };
    window.addEventListener('cs-admin-auth-change', syncAdmin);
    window.addEventListener('storage', syncAdmin);
    return () => {
      window.removeEventListener('cs-admin-auth-change', syncAdmin);
      window.removeEventListener('storage', syncAdmin);
    };
  }, []);

  // Global stealth shortcut: Ctrl + Shift + K opens Sovereign Secret Gateway; Esc exits War-Room Mode
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        setSecretGatewayOpen((v) => !v);
      } else if (e.key === 'Escape' && warRoomMode) {
        setWarRoomMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [warRoomMode]);

  useEffect(() => {
    localStorage.setItem('cs_lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('cs_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const toggleLang = () => setLang((prev) => (prev === 'en' ? 'ar' : 'en'));
  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const grantPrivatePass = useCallback((passToken) => {
    try {
      sessionStorage.setItem('cs_private_pass', String(passToken || 'ok'));
    } catch {}
    setHasPrivatePass(true);
  }, []);

  const isModuleHiddenForVisitor = useCallback(
    (moduleId) => {
      if (isAdmin) return false;
      return Array.isArray(sovereignConfig.hiddenModules) && sovereignConfig.hiddenModules.includes(moduleId);
    },
    [isAdmin, sovereignConfig.hiddenModules]
  );

  const t = translations[lang];
  const isRTL = lang === 'ar';

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        theme,
        setTheme,
        toggleTheme,
        t,
        isRTL,
        isAdmin,
        sovereignConfig,
        refreshSovereignConfig,
        secretGatewayOpen,
        openSecretGateway: () => setSecretGatewayOpen(true),
        closeSecretGateway: () => setSecretGatewayOpen(false),
        warRoomMode,
        setWarRoomMode,
        hasPrivatePass,
        grantPrivatePass,
        isModuleHiddenForVisitor
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

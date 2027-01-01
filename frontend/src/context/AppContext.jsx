import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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

const DEFAULT_CONTROL_PLANE = {
  pages: [],
  customPages: [],
  plugins: [],
  toolSettings: {},
  design: {
    preset: 'sovereign-royal',
    primaryAccent: '#00d2ff',
    secondaryAccent: '#a855f7',
    goldAccent: '#f59e0b',
    canvasBg: '#03050e',
    animationsMode: 'full',
    customLogoUrl: '',
    customBrandTitle: 'CYBER SHIELD AI',
    customHeroBgUrl: '',
    borderRadiusScale: 'luxury'
  },
  i18nOverrides: { ar: {}, en: {} }
};

function applyI18nOverrides(baseObj, flatOverrides) {
  if (!flatOverrides || typeof flatOverrides !== 'object' || Object.keys(flatOverrides).length === 0) {
    return baseObj;
  }
  const cloned = structuredClone(baseObj);
  for (const [dotPath, value] of Object.entries(flatOverrides)) {
    if (!dotPath || typeof value !== 'string' || !value.trim()) continue;
    const parts = dotPath.split('.').filter(Boolean);
    let cursor = cloned;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      if (!cursor[k] || typeof cursor[k] !== 'object') cursor[k] = {};
      cursor = cursor[k];
    }
    cursor[parts[parts.length - 1]] = value;
  }
  return cloned;
}

export function AppProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('cs_lang') || 'en');
  const [theme, setTheme] = useState(() => localStorage.getItem('cs_theme') || 'dark');
  const [sovereignConfig, setSovereignConfig] = useState(DEFAULT_SOVEREIGN_CONFIG);
  const [controlPlane, setControlPlane] = useState(DEFAULT_CONTROL_PLANE);
  const [draftPreview, setDraftPreview] = useState({
    active: false,
    sovereignConfig: null,
    controlPlane: null
  });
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
      if (data?.ok) {
        if (data.config) {
          setSovereignConfig({ ...DEFAULT_SOVEREIGN_CONFIG, ...data.config });
        }
        if (data.controlPlane) {
          setControlPlane({
            ...DEFAULT_CONTROL_PLANE,
            ...data.controlPlane,
            design: { ...DEFAULT_CONTROL_PLANE.design, ...(data.controlPlane.design || {}) },
            i18nOverrides: {
              ar: { ...(data.controlPlane.i18nOverrides?.ar || {}) },
              en: { ...(data.controlPlane.i18nOverrides?.en || {}) }
            }
          });
        }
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

  // Ultra-Stealth Keyboard Shortcut: Ctrl + Shift + Alt + O opens Sovereign Super Admin Gateway; Esc exits War-Room
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.altKey && String(e.key || '').toLowerCase() === 'o') {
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

  const effectiveSovereignConfig = useMemo(
    () => (draftPreview.active && draftPreview.sovereignConfig ? { ...sovereignConfig, ...draftPreview.sovereignConfig } : sovereignConfig),
    [draftPreview, sovereignConfig]
  );

  const effectiveControlPlane = useMemo(
    () => (draftPreview.active && draftPreview.controlPlane ? { ...controlPlane, ...draftPreview.controlPlane } : controlPlane),
    [draftPreview, controlPlane]
  );

  // Apply Live Sovereign Design CSS Variables & Animation Mode onto <html>
  useEffect(() => {
    const d = effectiveControlPlane?.design || DEFAULT_CONTROL_PLANE.design;
    const root = document.documentElement;
    root.style.setProperty('--cs-accent-primary', d.primaryAccent || '#00d2ff');
    root.style.setProperty('--cs-accent-secondary', d.secondaryAccent || '#a855f7');
    root.style.setProperty('--cs-gold', d.goldAccent || '#f59e0b');
    root.style.setProperty('--cs-canvas-bg', d.canvasBg || '#03050e');
    root.dataset.csAnim = d.animationsMode || 'full';
    if (d.animationsMode === 'off') {
      root.style.setProperty('--cs-anim-duration', '0.001ms');
    } else {
      root.style.removeProperty('--cs-anim-duration');
    }
  }, [effectiveControlPlane?.design]);

  const startDraftPreview = useCallback(({ sovereignConfig: draftSov, controlPlane: draftCp }) => {
    setDraftPreview({
      active: true,
      sovereignConfig: draftSov || null,
      controlPlane: draftCp || null
    });
    setSecretGatewayOpen(false);
  }, []);

  const clearDraftPreview = useCallback(() => {
    setDraftPreview({ active: false, sovereignConfig: null, controlPlane: null });
  }, []);

  const toggleLang = () => setLang((prev) => (prev === 'en' ? 'ar' : 'en'));
  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const grantPrivatePass = useCallback((passToken) => {
    try {
      sessionStorage.setItem('cs_private_pass', String(passToken || 'ok'));
    } catch {}
    setHasPrivatePass(true);
  }, []);

  const pagesById = useMemo(() => {
    const map = new Map();
    (effectiveControlPlane.pages || []).forEach((p) => {
      if (p?.id) map.set(p.id, p);
    });
    return map;
  }, [effectiveControlPlane.pages]);

  const isModuleHiddenForVisitor = useCallback(
    (moduleId) => {
      if (isAdmin && !draftPreview.active) return false;
      const pageEntry = pagesById.get(moduleId);
      if (pageEntry && pageEntry.visible === false) return true;
      return Array.isArray(effectiveSovereignConfig.hiddenModules) && effectiveSovereignConfig.hiddenModules.includes(moduleId);
    },
    [isAdmin, draftPreview.active, pagesById, effectiveSovereignConfig.hiddenModules]
  );

  const isToolDisabledForVisitor = useCallback(
    (moduleId) => {
      if (isAdmin && !draftPreview.active) return false;
      const pageEntry = pagesById.get(moduleId);
      return Boolean(pageEntry && pageEntry.enabled === false);
    },
    [isAdmin, draftPreview.active, pagesById]
  );

  const getPageMeta = useCallback((moduleId) => pagesById.get(moduleId) || null, [pagesById]);

  const t = useMemo(() => {
    const base = translations[lang] || translations.en;
    const overrides = effectiveControlPlane?.i18nOverrides?.[lang] || {};
    return applyI18nOverrides(base, overrides);
  }, [lang, effectiveControlPlane?.i18nOverrides]);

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
        sovereignConfig: effectiveSovereignConfig,
        controlPlane: effectiveControlPlane,
        refreshSovereignConfig,
        draftPreview,
        startDraftPreview,
        clearDraftPreview,
        secretGatewayOpen,
        openSecretGateway: () => setSecretGatewayOpen(true),
        closeSecretGateway: () => setSecretGatewayOpen(false),
        warRoomMode,
        setWarRoomMode,
        hasPrivatePass,
        grantPrivatePass,
        isModuleHiddenForVisitor,
        isToolDisabledForVisitor,
        getPageMeta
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

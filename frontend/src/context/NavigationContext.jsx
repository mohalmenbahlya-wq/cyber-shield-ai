import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

const NavigationContext = createContext(null);

const SCROLL_STORAGE_KEY = 'cs_nav_scroll_positions_v2';
const STACK_STORAGE_KEY = 'cs_nav_history_stack_v2';

const ROUTE_LABELS = {
  '/': { ar: 'الرئيسية', en: 'Home' },
  '/app': { ar: 'لوحة القيادة', en: 'Dashboard' },
  '/app/cyber-shield-lab': { ar: 'المختبر المستقل', en: 'Cyber Shield Lab' },
  '/app/osint-engine': { ar: 'محرك OSINT', en: 'OSINT Engine' },
  '/app/isp-command-center': { ar: 'مركز ISP', en: 'ISP Command' },
  '/app/security-watch': { ar: 'الحارس المستمر 24/7', en: '24/7 Security Watch' },
  '/app/command-center-3d': { ar: 'غرفة القيادة 3D', en: '3D Command Center' },
  '/app/zero-knowledge-vault': { ar: 'الخزينة العسكرية', en: 'Zero-Knowledge Vault' },
  '/app/edr-agent': { ar: 'وكيل الحماية الحي EDR', en: 'Live EDR Agent' },
  '/app/ai-analyst': { ar: 'المساعد AI', en: 'AI Brain' },
  '/app/website-scanner': { ar: 'فاحص المواقع', en: 'Website Scanner' },
  '/app/phishing-analyzer': { ar: 'محلل التصيّد', en: 'Phishing Intel' },
  '/app/password-security': { ar: 'كلمات المرور', en: 'Password Lab' },
  '/app/file-hash-analyzer': { ar: 'بصمة الملفات', en: 'File Hash' },
  '/app/log-analyzer': { ar: 'محلل السجلات', en: 'Log Analyzer' },
  '/app/ip-reputation': { ar: 'سمعة IP', en: 'IP Reputation' },
  '/app/incident-response': { ar: 'الاستجابة للحوادث', en: 'Incident Response' },
  '/app/target-links': { ar: 'روابط الأجهزة', en: 'Target Links' },
  '/app/usb-inspector': { ar: 'فاحص USB', en: 'USB Inspector' },
  '/app/iraq-threat-map': { ar: 'خريطة العراق', en: 'Iraq Threat Map' }
};

function loadScrollMap() {
  try {
    const raw = sessionStorage.getItem(SCROLL_STORAGE_KEY);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw);
    return new Map(Object.entries(parsed || {}));
  } catch {
    return new Map();
  }
}

function persistScrollMap(map) {
  try {
    const entries = [...map.entries()].slice(-100);
    sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota errors
  }
}

function loadStack() {
  try {
    const raw = sessionStorage.getItem(STACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistStack(stack) {
  try {
    sessionStorage.setItem(STACK_STORAGE_KEY, JSON.stringify(stack.slice(-40)));
  } catch {
    // ignore
  }
}

function getCurrentScrollY() {
  return Math.max(
    0,
    Math.round(window.scrollY || window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0)
  );
}

function applyInstantScrollY(y) {
  const html = document.documentElement;
  const prevBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  try {
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  } catch {
    window.scrollTo(0, y);
  }
  html.scrollTop = y;
  document.body.scrollTop = y;
  html.style.scrollBehavior = prevBehavior;
}

export function NavigationProvider({ children }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();

  const scrollMapRef = useRef(loadScrollMap());
  const activeRouteRef = useRef({ key: location.key, pathKey: `${location.pathname}${location.search}` });
  // Blocks scroll listener from overwriting saved positions during route transitions & POP restoration
  const restoringUntilRef = useRef(0);
  const userInteractedRef = useRef(false);

  const [historyStack, setHistoryStack] = useState(() => {
    const existing = loadStack();
    const cur = { key: location.key, pathname: location.pathname, search: location.search };
    if (existing.length === 0) {
      persistStack([cur]);
      return [cur];
    }
    return existing;
  });

  const saveCurrentPosition = useCallback((yOverride = null) => {
    const y = yOverride !== null ? yOverride : getCurrentScrollY();
    const { key, pathKey } = activeRouteRef.current;
    if (key) scrollMapRef.current.set(`key:${key}`, y);
    if (pathKey) scrollMapRef.current.set(`path:${pathKey}`, y);
    persistScrollMap(scrollMapRef.current);
  }, []);

  // Use manual browser scroll restoration so our deterministic engine controls POP vs PUSH cleanly
  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  // Detect genuine user scroll gestures (wheel / touch / keyboard) so we never fight the user
  useEffect(() => {
    const markUserInteraction = () => {
      userInteractedRef.current = true;
      restoringUntilRef.current = 0;
    };
    window.addEventListener('wheel', markUserInteraction, { passive: true });
    window.addEventListener('touchmove', markUserInteraction, { passive: true });
    window.addEventListener('keydown', markUserInteraction, { passive: true });

    // Capture exact scroll position on pointerdown (BEFORE React Router changes location!)
    const onPointerDownCapture = () => {
      if (Date.now() > restoringUntilRef.current) {
        saveCurrentPosition();
      }
    };
    window.addEventListener('pointerdown', onPointerDownCapture, { capture: true, passive: true });

    return () => {
      window.removeEventListener('wheel', markUserInteraction);
      window.removeEventListener('touchmove', markUserInteraction);
      window.removeEventListener('keydown', markUserInteraction);
      window.removeEventListener('pointerdown', onPointerDownCapture, { capture: true });
    };
  }, [saveCurrentPosition]);

  // Continuously save real scroll position ONLY when NOT restoring or transitioning
  useEffect(() => {
    let rafPending = false;
    const onScroll = () => {
      if (Date.now() < restoringUntilRef.current) return;
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(() => {
        rafPending = false;
        if (Date.now() < restoringUntilRef.current) return;
        saveCurrentPosition();
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, [saveCurrentPosition]);

  // Maintain real sequential navigation history stack
  useEffect(() => {
    const entry = { key: location.key, pathname: location.pathname, search: location.search };
    setHistoryStack((prev) => {
      let next;
      if (navigationType === 'PUSH') {
        const last = prev[prev.length - 1];
        if (last && last.key === entry.key && last.pathname === entry.pathname) {
          next = prev;
        } else {
          next = [...prev, entry].slice(-40);
        }
      } else if (navigationType === 'POP') {
        const matchIdx = [...prev].reverse().findIndex((item) => item.key === entry.key);
        if (matchIdx !== -1) {
          const realIdx = prev.length - 1 - matchIdx;
          next = prev.slice(0, realIdx + 1);
        } else {
          const pathIdx = [...prev].reverse().findIndex((item) => item.pathname === entry.pathname);
          if (pathIdx !== -1) {
            const realIdx = prev.length - 1 - pathIdx;
            next = prev.slice(0, realIdx + 1);
          } else {
            next = [entry];
          }
        }
      } else {
        next = prev.length > 0 ? [...prev.slice(0, -1), entry] : [entry];
      }
      persistStack(next);
      return next;
    });
  }, [location.key, location.pathname, location.search, navigationType]);

  // Deterministic Scroll Restoration on route change (runs BEFORE paint!)
  useLayoutEffect(() => {
    const nextPathKey = `${location.pathname}${location.search}`;
    activeRouteRef.current = { key: location.key, pathKey: nextPathKey };

    const timers = [];
    let rafId1 = null;
    let rafId2 = null;

    if (navigationType === 'POP') {
      const savedByKey = scrollMapRef.current.get(`key:${location.key}`);
      const savedByPath = scrollMapRef.current.get(`path:${nextPathKey}`);
      const targetY =
        typeof savedByKey === 'number' && savedByKey > 0
          ? savedByKey
          : typeof savedByPath === 'number' && savedByPath > 0
            ? savedByPath
            : 0;

      if (targetY > 0) {
        userInteractedRef.current = false;
        restoringUntilRef.current = Date.now() + 700;

        const restoreNow = () => {
          if (userInteractedRef.current) return;
          applyInstantScrollY(targetY);
        };

        restoreNow();
        rafId1 = window.requestAnimationFrame(() => {
          restoreNow();
          rafId2 = window.requestAnimationFrame(restoreNow);
        });

        for (const delay of [60, 160, 320, 550]) {
          timers.push(
            window.setTimeout(() => {
              if (!userInteractedRef.current && Math.abs(getCurrentScrollY() - targetY) > 4) {
                restoreNow();
              }
            }, delay)
          );
        }
      }

      return () => {
        if (rafId1) window.cancelAnimationFrame(rafId1);
        if (rafId2) window.cancelAnimationFrame(rafId2);
        timers.forEach((t) => window.clearTimeout(t));
      };
    }

    // PUSH or REPLACE: guard briefly so programmatic scroll to 0 never overwrites anything
    restoringUntilRef.current = Date.now() + 180;
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return undefined;
      }
    }

    applyInstantScrollY(0);
    rafId1 = window.requestAnimationFrame(() => applyInstantScrollY(0));

    return () => {
      if (rafId1) window.cancelAnimationFrame(rafId1);
      if (rafId2) window.cancelAnimationFrame(rafId2);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [location.key, location.pathname, location.search, location.hash, navigationType]);

  const browserHistoryIdx =
    typeof window !== 'undefined' && window.history?.state && typeof window.history.state.idx === 'number'
      ? window.history.state.idx
      : 0;

  const canGoBack = historyStack.length > 1 || browserHistoryIdx > 0;
  const previousEntry = historyStack.length > 1 ? historyStack[historyStack.length - 2] : null;

  const getRouteLabel = useCallback((pathname, lang = 'ar') => {
    if (!pathname) return lang === 'ar' ? 'الرئيسية' : 'Home';
    const clean = pathname.replace(/\/+$/, '') || '/';
    if (ROUTE_LABELS[clean]) return ROUTE_LABELS[clean][lang] || ROUTE_LABELS[clean].en;
    if (clean.startsWith('/app/lab/')) return lang === 'ar' ? 'المختبر المستقل' : 'Security Lab';
    if (clean.startsWith('/app/p/')) return lang === 'ar' ? 'صفحة مخصصة' : 'Custom Page';
    return lang === 'ar' ? 'السابق' : 'Previous';
  }, []);

  const goBack = useCallback(
    (fallbackPath = null) => {
      if (canGoBack) {
        navigate(-1);
        return;
      }
      if (fallbackPath) {
        navigate(fallbackPath);
        return;
      }
      const p = location.pathname;
      if (p.startsWith('/app/lab/')) {
        navigate('/app/cyber-shield-lab');
      } else if (p.startsWith('/app/') && p !== '/app') {
        navigate('/app');
      } else {
        navigate('/');
      }
    },
    [canGoBack, navigate, location.pathname]
  );

  const value = useMemo(
    () => ({
      canGoBack,
      previousEntry,
      historyDepth: historyStack.length,
      getRouteLabel,
      goBack
    }),
    [canGoBack, previousEntry, historyStack.length, getRouteLabel, goBack]
  );

  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}

export function useSmartNavigation() {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    throw new Error('useSmartNavigation must be used inside NavigationProvider');
  }
  return ctx;
}

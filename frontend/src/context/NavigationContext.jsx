import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

const NavigationContext = createContext(null);

const SCROLL_STORAGE_KEY = 'cs_nav_scroll_positions_v1';
const STACK_STORAGE_KEY = 'cs_nav_history_stack_v1';

const ROUTE_LABELS = {
  '/': { ar: 'الرئيسية', en: 'Home' },
  '/app': { ar: 'لوحة القيادة', en: 'Dashboard' },
  '/app/cyber-shield-lab': { ar: 'المختبر المستقل', en: 'Cyber Shield Lab' },
  '/app/osint-engine': { ar: 'محرك OSINT', en: 'OSINT Engine' },
  '/app/isp-command-center': { ar: 'مركز ISP', en: 'ISP Command' },
  '/app/iraq-integrity': { ar: 'دليل النزاهة', en: 'Iraq Integrity' },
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
    // Keep the most recent 80 scroll entries so sessionStorage stays compact
    const entries = [...map.entries()].slice(-80);
    sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore quota errors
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
    // ignore quota errors
  }
}

function getCurrentScrollY() {
  return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
}

function setWindowScrollY(y) {
  const html = document.documentElement;
  const prevBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  window.scrollTo({ top: y, left: 0, behavior: 'auto' });
  html.scrollTop = y;
  document.body.scrollTop = y;
  html.style.scrollBehavior = prevBehavior;
}

export function NavigationProvider({ children }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();

  const scrollMapRef = useRef(loadScrollMap());
  const activeKeyRef = useRef({ key: location.key, pathKey: `${location.pathname}${location.search}` });
  const userScrolledDuringRestoreRef = useRef(false);

  const [historyStack, setHistoryStack] = useState(() => {
    const existing = loadStack();
    const cur = { key: location.key, pathname: location.pathname, search: location.search };
    if (existing.length === 0) {
      persistStack([cur]);
      return [cur];
    }
    return existing;
  });

  // Disable browser's inconsistent native restoration so our deterministic manager handles both SPA & async data pages
  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  // Continuously record exact scroll position for current history entry + route
  useEffect(() => {
    activeKeyRef.current = { key: location.key, pathKey: `${location.pathname}${location.search}` };

    let rafPending = false;
    const onScroll = () => {
      userScrolledDuringRestoreRef.current = true;
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(() => {
        rafPending = false;
        const y = getCurrentScrollY();
        const { key, pathKey } = activeKeyRef.current;
        if (key) scrollMapRef.current.set(`key:${key}`, y);
        scrollMapRef.current.set(`path:${pathKey}`, y);
        persistScrollMap(scrollMapRef.current);
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      // Capture final scroll position right before leaving this route
      const y = getCurrentScrollY();
      const { key, pathKey } = activeKeyRef.current;
      if (key) scrollMapRef.current.set(`key:${key}`, y);
      scrollMapRef.current.set(`path:${pathKey}`, y);
      persistScrollMap(scrollMapRef.current);
    };
  }, [location.key, location.pathname, location.search]);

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
          // Fallback: match by pathname if key wasn't in session stack
          const pathIdx = [...prev].reverse().findIndex((item) => item.pathname === entry.pathname);
          if (pathIdx !== -1) {
            const realIdx = prev.length - 1 - pathIdx;
            next = prev.slice(0, realIdx + 1);
          } else {
            next = [entry];
          }
        }
      } else {
        // REPLACE
        next = prev.length > 0 ? [...prev.slice(0, -1), entry] : [entry];
      }
      persistStack(next);
      return next;
    });
  }, [location.key, location.pathname, location.search, navigationType]);

  // Smart Scroll Restoration:
  // - POP (Back button / Mobile Back / Browser Back-Forward): restore exact saved scroll position!
  // - PUSH / REPLACE: scroll to #hash target or top (0, 0).
  useLayoutEffect(() => {
    const timers = [];
    let rafId = null;

    if (navigationType === 'POP') {
      const pathKey = `${location.pathname}${location.search}`;
      const savedByKey = scrollMapRef.current.get(`key:${location.key}`);
      const savedByPath = scrollMapRef.current.get(`path:${pathKey}`);
      const targetY = typeof savedByKey === 'number' ? savedByKey : typeof savedByPath === 'number' ? savedByPath : null;

      if (targetY !== null && targetY > 0) {
        userScrolledDuringRestoreRef.current = false;

        const attemptRestore = () => {
          if (userScrolledDuringRestoreRef.current) return;
          setWindowScrollY(targetY);
          // Re-reset flag because programmatic scroll triggers scroll event
          userScrolledDuringRestoreRef.current = false;
        };

        attemptRestore();
        rafId = window.requestAnimationFrame(attemptRestore);
        // Retry briefly after async content (like Dashboard/Landing cards) finishes rendering
        for (const delay of [60, 180, 380]) {
          timers.push(
            window.setTimeout(() => {
              if (!userScrolledDuringRestoreRef.current && Math.abs(getCurrentScrollY() - targetY) > 6) {
                attemptRestore();
              }
            }, delay)
          );
        }
      }
      return () => {
        if (rafId) window.cancelAnimationFrame(rafId);
        timers.forEach((t) => window.clearTimeout(t));
      };
    }

    // PUSH or REPLACE: scroll to hash anchor if present, else top (0, 0)
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return undefined;
      }
    }

    setWindowScrollY(0);
    rafId = window.requestAnimationFrame(() => setWindowScrollY(0));

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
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
      // Direct-link fallback (when no previous history exists):
      // From a nested lab tool -> /app/cyber-shield-lab; from any /app/* tool -> /app; from /app -> /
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

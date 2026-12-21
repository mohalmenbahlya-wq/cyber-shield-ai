import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Link2,
  Lock,
  Plus,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  FileDown,
  Radio,
  LogOut,
  Loader2,
  MonitorSmartphone,
  MapPin,
  BatteryCharging,
  Eye,
  EyeOff,
  KeyRound,
  ShieldAlert,
  X,
  ChevronDown,
  ChevronUp,
  Search
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const TOKEN_STORAGE_KEY = 'cs_admin_token';

export function TargetLinkPage() {
  const { lang } = useApp();
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_STORAGE_KEY) || '');
  const [adminUser, setAdminUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(Boolean(sessionStorage.getItem(TOKEN_STORAGE_KEY)));

  // Login Form (Admin Access Code only — never prefilled or stored in frontend)
  const [accessCode, setAccessCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  // Dashboard Data & WS State
  const [stats, setStats] = useState({ totalSessions: 0, consentedDevices: 0, pendingSessions: 0 });
  const [sessions, setSessions] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [error, setError] = useState('');

  // Create Link Form
  const [label, setLabel] = useState('');
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [creating, setCreating] = useState(false);
  const [latestCreated, setLatestCreated] = useState(null);
  const [copiedId, setCopiedId] = useState('');

  // Detail Modal & Clean Progressive UI Controls
  const [selectedSession, setSelectedSession] = useState(null);
  const [pdfLoadingId, setPdfLoadingId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'consented' | 'pending' | 'declined'
  const [sessionSearch, setSessionSearch] = useState('');
  const [showSessionsTable, setShowSessionsTable] = useState(true);
  const wsRef = useRef(null);

  const authHeaders = useCallback(
    (extra = {}) => ({
      Authorization: `Bearer ${token}`,
      ...extra
    }),
    [token]
  );

  const handleLogout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken('');
    setAdminUser(null);
    setSessions([]);
    setLatestCreated(null);
    setWsConnected(false);
    wsRef.current?.close();
  }, []);

  const fetchSessions = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/target-links/sessions', { headers: authHeaders() });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load sessions.');
      setStats(data.stats || { totalSessions: 0, consentedDevices: 0, pendingSessions: 0 });
      setSessions(data.sessions || []);
    } catch (err) {
      setError(err.message);
    }
  }, [token, authHeaders, handleLogout]);

  // Verify existing token on mount
  useEffect(() => {
    if (!token) {
      setAuthChecking(false);
      return;
    }
    fetch('/api/auth/me', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Session expired'))))
      .then((data) => {
        setAdminUser(data.user);
        fetchSessions();
      })
      .catch(() => handleLogout())
      .finally(() => setAuthChecking(false));
  }, [token, authHeaders, fetchSessions, handleLogout]);

  // Live WebSocket connection for instant updates when visitors consent
  useEffect(() => {
    if (!adminUser || !token) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/target-links?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onerror = () => setWsConnected(false);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (['session_created', 'consent_submitted', 'session_declined', 'session_deleted'].includes(msg.type)) {
          fetchSessions();
          if (msg.type === 'consent_submitted' && selectedSession?.id === msg.payload?.sessionId) {
            setSelectedSession(msg.payload.session);
          }
        }
      } catch {
        // Ignore malformed frame
      }
    };

    return () => {
      ws.close();
    };
  }, [adminUser, token, fetchSessions, selectedSession?.id]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (lockoutSeconds > 0) return;
    setAuthError('');
    if (!accessCode) {
      setAuthError(lang === 'ar' ? 'يرجى إدخال رمز دخول المدير.' : 'Please enter the administrator access code.');
      return;
    }
    setLoginLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessCode })
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.retryAfterSeconds > 0) {
          setLockoutSeconds(Number(data.retryAfterSeconds));
        }
        throw new Error((lang === 'ar' && data.errorAr) ? data.errorAr : data.error || 'Authentication failed.');
      }
      sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      setToken(data.token);
      setAdminUser(data.user);
      setAccessCode('');
      setLockoutSeconds(0);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await fetch('/api/target-links/sessions', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ label: label.trim() || undefined, expiresInHours })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create session.');
      setLatestCreated(data.session);
      setLabel('');
      fetchSessions();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteSession = async (id) => {
    setError('');
    try {
      const res = await fetch(`/api/target-links/sessions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders()
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete session.');
      if (selectedSession?.id === id) setSelectedSession(null);
      if (latestCreated?.id === id) setLatestCreated(null);
      fetchSessions();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExportPdf = async (sessionId) => {
    setPdfLoadingId(sessionId);
    setError('');
    try {
      const res = await fetch(`/api/target-links/sessions/${encodeURIComponent(sessionId)}/pdf`, {
        method: 'POST',
        headers: authHeaders()
      });
      if (!res.ok) throw new Error('Failed to generate PDF report.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CyberShieldAI-TargetLink-${sessionId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setPdfLoadingId('');
    }
  };

  const getShareUrl = (tok) => `${window.location.origin}/t/${tok}`;

  const copyLink = async (id, tok) => {
    await navigator.clipboard.writeText(getShareUrl(tok));
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1800);
  };

  if (authChecking) {
    return (
      <div className="glass-panel rounded-2xl p-12 flex items-center justify-center gap-3 text-cyan-400">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>{lang === 'ar' ? 'جاري التحقق من جلسة المدير...' : 'Verifying administrator session...'}</span>
      </div>
    );
  }

  // Protected Admin Login Gate
  if (!adminUser) {
    return (
      <div className="max-w-lg mx-auto py-10">
        <form
          onSubmit={handleLogin}
          className="relative overflow-hidden hybrid-navy-surface rounded-3xl p-8 space-y-6 shadow-2xl border border-cyan-400/25"
        >
          <div className="pointer-events-none absolute -top-20 -end-20 w-48 h-48 rounded-full bg-sky-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -start-20 w-48 h-48 rounded-full bg-purple-500/15 blur-3xl" />

          {/* Official CYBER SHIELD AI Crest Identity on Login Page */}
          <div className="relative z-10 flex flex-col items-center text-center pb-5 border-b border-slate-400/20">
            <div className="group mb-3">
              <div
                className="brand-eagle-stage relative mx-auto flex items-center justify-center"
                style={{ '--eagle-size-sm': '68px', '--eagle-size-lg': '76px' }}
              >
                <span aria-hidden="true" className="brand-eagle-aura" />
                <div className="brand-eagle-3d relative w-full h-full flex items-center justify-center">
                  <img
                    src="/logos/cyber-shield-official-crest.png"
                    alt="CYBER SHIELD AI Official Crest"
                    width={76}
                    height={76}
                    decoding="async"
                    draggable="false"
                    className="brand-eagle-img w-full h-full object-contain select-none"
                  />
                  <span aria-hidden="true" className="brand-eagle-sheen" />
                </div>
              </div>
            </div>
            <div
              dir="ltr"
              className="font-display text-xl sm:text-2xl font-extrabold tracking-[0.12em] bg-gradient-to-r from-white via-slate-200 to-slate-300 bg-clip-text text-transparent"
            >
              CYBER SHIELD{' '}
              <span className="bg-gradient-to-r from-sky-300 via-cyan-300 to-purple-400 bg-clip-text text-transparent">
                AI
              </span>
            </div>
            <div className="text-xs font-semibold text-sky-200/90 mt-1">
              {lang === 'ar' ? 'أمانك الرقمي أولويتنا' : 'Your Digital Safety Is Our Priority'}
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600/30 to-purple-500/20 border border-sky-400/40 flex items-center justify-center shadow-glow shrink-0">
              <Lock className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-white">
                {lang === 'ar' ? 'مولّد روابط الأجهزة' : 'Device Link Generator'}
              </h1>
              <p className="text-xs text-sky-200/80">
                {lang === 'ar' ? 'حماية برمز دخول المدير' : 'Protected by Administrator Access Code'}
              </p>
            </div>
          </div>

          <p className="relative z-10 text-xs sm:text-sm text-slate-300 leading-relaxed">
            {lang === 'ar'
              ? 'هذه الأداة محمية ومخصصة للمدير المصرح له فقط. أدخل رمز دخول المدير للتحقق عبر الخادم قبل إنشاء روابط تشخيص الأجهزة أو عرض بيانات الجلسات.'
              : 'This module is restricted to authorized administrators. Enter the server-verified administrator access code to generate device diagnostic links and manage live sessions.'}
          </p>

          <div className="relative z-10 space-y-2">
            <label htmlFor="admin-access-code" className="flex items-center gap-1.5 text-xs font-medium text-cyan-200">
              <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
              <span>{lang === 'ar' ? 'رمز دخول المدير' : 'Administrator Access Code'}</span>
            </label>
            <div className="relative" dir="ltr">
              <input
                id="admin-access-code"
                type={showCode ? 'text' : 'password'}
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                autoComplete="current-password"
                disabled={lockoutSeconds > 0}
                placeholder={lang === 'ar' ? 'أدخل رمز الدخول...' : 'Enter access code...'}
                className={`w-full pl-4 pr-11 py-3 rounded-xl bg-white/10 border border-cyan-400/30 text-white text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/50 disabled:opacity-50 ${
                  lang === 'ar' && !accessCode ? 'text-right' : 'text-left'
                }`}
                dir={!accessCode && lang === 'ar' ? 'rtl' : 'ltr'}
              />
              <button
                type="button"
                onClick={() => setShowCode((s) => !s)}
                aria-label={showCode ? 'Hide code' : 'Show code'}
                className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-cyan-300 transition-colors"
              >
                {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {authError && (
            <div className="relative z-10 rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div>{authError}</div>
                {lockoutSeconds > 0 && (
                  <div className="font-mono text-[11px] text-amber-200">
                    {lang === 'ar'
                      ? `الإغلاق المؤقت ينتهي خلال: ${lockoutSeconds} ثانية`
                      : `Temporary lockout resets in: ${lockoutSeconds}s`}
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loginLoading || lockoutSeconds > 0}
            className="relative z-10 w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold text-sm shadow-glow hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 transition-all"
          >
            {loginLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {lockoutSeconds > 0
                ? lang === 'ar'
                  ? `محظور مؤقتاً (${lockoutSeconds}ث)`
                  : `Locked (${lockoutSeconds}s)`
                : lang === 'ar'
                  ? 'تسجيل الدخول'
                  : 'Sign In'}
            </span>
          </button>
        </form>
      </div>
    );
  }

  const filteredSessions = sessions.filter((s) => {
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;
    if (sessionSearch.trim()) {
      const q = sessionSearch.trim().toLowerCase();
      const latest = s.submissions?.[0];
      const hay = `${s.label || ''} ${s.id || ''} ${latest?.publicIp || ''} ${latest?.country || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Unified Executive Header + 4-Cell Clickable KPI Strip */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/95 dark:bg-[#070B1E] dark:bg-gradient-to-b dark:from-[#0A1128] dark:to-[#050816] backdrop-blur-2xl shadow-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-cyan-400/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
                <Link2 className="w-6 h-6 text-cyan-400" />
                <span>TARGET LINK INTELLIGENCE</span>
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                  wsConnected
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-500'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-500'
                }`}
              >
                <Radio className={`w-3 h-3 ${wsConnected ? 'animate-pulse' : ''}`} />
                <span>
                  {wsConnected
                    ? lang === 'ar'
                      ? 'WebSocket متصل مباشرة'
                      : 'LIVE WS'
                    : lang === 'ar'
                      ? 'جاري الاتصال بـ WS...'
                      : 'Reconnecting...'}
                </span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {lang === 'ar'
                ? 'مولّد روابط تحليل معلومات الأجهزة بموافقة صريحة مسبقة وتحديث فوري عبر WebSocket.'
                : 'Consent-first device diagnostic link generator with real-time WebSocket updates.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-semibold hover:border-rose-400 hover:text-rose-400 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{lang === 'ar' ? `خروج (${adminUser.username})` : `Sign Out (${adminUser.username})`}</span>
          </button>
        </div>

        {/* Unified Clickable KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x rtl:divide-x-reverse divide-slate-200/70 dark:divide-white/10">
          <button
            type="button"
            onClick={() => { setStatusFilter('all'); setShowSessionsTable(true); }}
            className={`p-3.5 sm:px-5 text-start hover:bg-cyan-500/10 transition-colors ${statusFilter === 'all' ? 'bg-cyan-500/10' : ''}`}
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'عدد الجلسات' : 'Total Sessions'}</div>
            <div className="font-display text-2xl font-extrabold text-cyan-400 mt-0.5">{stats.totalSessions}</div>
          </button>
          <button
            type="button"
            onClick={() => { setStatusFilter((f) => (f === 'consented' ? 'all' : 'consented')); setShowSessionsTable(true); }}
            className={`p-3.5 sm:px-5 text-start hover:bg-emerald-500/10 transition-colors ${statusFilter === 'consented' ? 'bg-emerald-500/10' : ''}`}
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'الأجهزة الموافقة' : 'Consented Devices'}</div>
            <div className="font-display text-2xl font-extrabold text-emerald-400 mt-0.5">{stats.consentedDevices}</div>
          </button>
          <button
            type="button"
            onClick={() => { setStatusFilter((f) => (f === 'pending' ? 'all' : 'pending')); setShowSessionsTable(true); }}
            className={`p-3.5 sm:px-5 text-start hover:bg-amber-500/10 transition-colors ${statusFilter === 'pending' ? 'bg-amber-500/10' : ''}`}
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'بانتظار الموافقة' : 'Pending Consent'}</div>
            <div className="font-display text-2xl font-extrabold text-amber-400 mt-0.5">{stats.pendingSessions}</div>
          </button>
          <div className="p-3.5 sm:px-5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'التحديث المباشر' : 'Realtime Channel'}</div>
            <div className="font-display text-base sm:text-lg font-bold text-sky-400 mt-1.5">
              {wsConnected ? 'WebSocket Active' : 'Standby'}
            </div>
          </div>
        </div>
      </div>

      {/* Create Unique Session Link Form */}
      <form onSubmit={handleCreateSession} className="glass-panel rounded-2xl p-5 space-y-4">
        <h2 className="font-display font-bold text-sm sm:text-base flex items-center gap-2">
          <Plus className="w-4 h-4 text-cyan-400" />
          <span>{lang === 'ar' ? 'إنشاء رابط فريد جديد لجلسة تشخيص' : 'Generate Unique Diagnostic Link'}</span>
        </h2>

        <div className="grid sm:grid-cols-12 gap-3">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={lang === 'ar' ? 'عنوان الجلسة (مثال: فحص جهاز الدعم الفني)' : 'Session label (e.g., Support Device Check)'}
            className="sm:col-span-7 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 text-sm"
          />
          <select
            value={expiresInHours}
            onChange={(e) => setExpiresInHours(Number(e.target.value))}
            className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 text-sm"
          >
            <option value={1}>1h</option>
            <option value={24}>24h</option>
            <option value={72}>72h</option>
            <option value={168}>7d</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="sm:col-span-3 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold text-sm hover:brightness-110 disabled:opacity-60"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>{lang === 'ar' ? 'إنشاء الرابط' : 'Create Link'}</span>
          </button>
        </div>

        {latestCreated && (
          <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-cyan-500">
                {lang === 'ar' ? 'تم إنشاء الرابط الفريد:' : 'Unique Consent Link Created:'} ({latestCreated.id})
              </div>
              <div className="font-mono text-xs text-slate-800 dark:text-white truncate mt-0.5" dir="ltr">
                {getShareUrl(latestCreated.token)}
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={() => copyLink(latestCreated.id, latestCreated.token)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                {copiedId === latestCreated.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === latestCreated.id ? (lang === 'ar' ? 'تم النسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}</span>
              </button>
              <a
                href={`/t/${latestCreated.token}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'فتح الرابط' : 'Open'}</span>
              </a>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-500">
            {error}
          </div>
        )}
      </form>

      {/* Collapsible, Filterable Sessions & Consented Telemetry Drawer */}
      <div className="rounded-3xl border border-sky-300/20 bg-gradient-to-br from-[#040B1E]/95 via-[#071430]/95 to-[#081A3D]/95 text-slate-100 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-cyan-400/20 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowSessionsTable((v) => !v)}
            className="flex items-center gap-2 font-display font-bold text-sm sm:text-base text-white hover:text-cyan-300 transition-colors"
          >
            <MonitorSmartphone className="w-5 h-5 text-cyan-400" />
            <span>{lang === 'ar' ? 'سجل الجلسات والأجهزة الموافقة' : 'Sessions & Consented Device Telemetry'}</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
              {filteredSessions.length}
            </span>
            {showSessionsTable ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                placeholder={lang === 'ar' ? 'بحث بالجلسة أو IP...' : 'Search session or IP...'}
                className="ps-8 pe-3 py-1.5 rounded-lg bg-white/5 border border-cyan-400/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
              />
            </div>
            {['all', 'consented', 'pending'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => { setStatusFilter(st); setShowSessionsTable(true); }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  statusFilter === st
                    ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:border-cyan-400/40'
                }`}
              >
                {st === 'all' ? (lang === 'ar' ? 'الكل' : 'All') : st === 'consented' ? (lang === 'ar' ? 'موافق' : 'Consented') : (lang === 'ar' ? 'بانتظار' : 'Pending')}
              </button>
            ))}
          </div>
        </div>

        {showSessionsTable && (filteredSessions.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-slate-400">
            {sessions.length === 0
              ? lang === 'ar'
                ? 'لا توجد جلسات بعد. أنشئ رابطاً جديداً أعلاه وشاركه للموافقة.'
                : 'No sessions yet. Generate a unique link above and open it to test visitor consent.'
              : lang === 'ar'
                ? 'لا توجد جلسات مطابقة للتصفية الحالية.'
                : 'No sessions match the current filter.'}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-cyan-400/15 bg-[#051029]/80 text-sky-300 text-xs">
                    <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الجلسة' : 'Session'}</th>
                    <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                    <th className="py-3 px-4 text-start">{lang === 'ar' ? 'Public IP والموقع' : 'IP & Location'}</th>
                    <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الجهاز والنظام' : 'Device & OS'}</th>
                    <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الوقت' : 'Timestamp'}</th>
                    <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الإجراءات' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-400/10">
                  {filteredSessions.map((s) => {
                    const latest = s.submissions?.[0];
                    return (
                      <tr key={s.id} className="hover:bg-cyan-400/[0.04]">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-white">{s.label}</div>
                          <div className="font-mono text-[11px] text-cyan-300">{s.id}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold uppercase ${
                              s.status === 'consented'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                                : s.status === 'declined'
                                ? 'bg-rose-500/15 text-rose-300 border-rose-400/35'
                                : 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                            }`}
                          >
                            {s.status} ({s.submissions?.length || 0})
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs">
                          {latest ? (
                            <div>
                              <div className="text-sky-200">{latest.publicIp}</div>
                              <div className="text-[11px] text-slate-400">
                                {latest.country} • {latest.isp}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          {latest ? (
                            <div>
                              <div>
                                {latest.deviceType} • {latest.os}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {latest.browser} • {latest.screenResolution}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-300">
                          {latest ? new Date(latest.receivedAt).toLocaleString() : new Date(s.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyLink(s.id, s.token)}
                              className="p-1.5 rounded-lg border border-white/10 hover:border-cyan-400 text-cyan-300"
                              title={lang === 'ar' ? 'نسخ الرابط' : 'Copy Link'}
                            >
                              {copiedId === s.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedSession(s)}
                              className="p-1.5 rounded-lg border border-white/10 hover:border-cyan-400 text-sky-300"
                              title={lang === 'ar' ? 'عرض التفاصيل' : 'View Details'}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportPdf(s.id)}
                              disabled={pdfLoadingId === s.id}
                              className="p-1.5 rounded-lg border border-white/10 hover:border-cyan-400 text-cyan-300 disabled:opacity-50"
                              title={lang === 'ar' ? 'تصدير PDF' : 'Export PDF'}
                            >
                              {pdfLoadingId === s.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(s.id)}
                              className="p-1.5 rounded-lg border border-white/10 hover:border-rose-400 text-rose-400"
                              title={lang === 'ar' ? 'حذف الجلسة' : 'Delete Session'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-cyan-400/15">
              {filteredSessions.map((s) => {
                const latest = s.submissions?.[0];
                return (
                  <div key={s.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-white">{s.label}</div>
                        <div className="font-mono text-[11px] text-cyan-300">{s.id}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] uppercase font-semibold">{s.status}</span>
                    </div>
                    {latest && (
                      <div className="rounded-xl bg-[#020817]/70 p-3 space-y-1 font-mono text-[11px]">
                        <div>IP: {latest.publicIp} ({latest.country})</div>
                        <div>Device: {latest.deviceType} • {latest.os} • {latest.browser}</div>
                        <div>Screen: {latest.screenResolution}</div>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button type="button" onClick={() => copyLink(s.id, s.token)} className="px-2.5 py-1 rounded-lg bg-white/10">Copy</button>
                      <button type="button" onClick={() => setSelectedSession(s)} className="px-2.5 py-1 rounded-lg bg-white/10">Details</button>
                      <button type="button" onClick={() => handleExportPdf(s.id)} className="px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-300">PDF</button>
                      <button type="button" onClick={() => handleDeleteSession(s.id)} className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300">Delete</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ))}
      </div>

      {/* Detailed Session Inspection Modal */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl border border-cyan-400/25 bg-[#040B1E] text-slate-100 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">{selectedSession.label}</h3>
                <div className="text-xs font-mono text-cyan-300">{selectedSession.id} • {selectedSession.status}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSession(null)}
                className="p-2 rounded-xl border border-white/10 text-slate-300 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(selectedSession.submissions || []).length === 0 ? (
              <p className="text-sm text-slate-400">
                {lang === 'ar' ? 'لم يوافق أي زائر على إرسال البيانات في هذه الجلسة بعد.' : 'No consented device submissions yet.'}
              </p>
            ) : (
              selectedSession.submissions.map((sub) => (
                <div key={sub.submissionId} className="rounded-2xl border border-cyan-400/20 bg-white/[0.03] p-4 space-y-2 text-xs font-mono">
                  <div className="flex justify-between text-cyan-300 font-bold">
                    <span>{sub.submissionId}</span>
                    <span>{new Date(sub.receivedAt).toLocaleString()}</span>
                  </div>
                  <div>Public IP: {sub.publicIp}</div>
                  <div>Location (Approx): {sub.country} — {sub.region}</div>
                  <div>ISP: {sub.isp}</div>
                  <div>Device / OS / Browser: {sub.deviceType} | {sub.os} | {sub.browser}</div>
                  <div>Screen Resolution: {sub.screenResolution}</div>
                  <div>Connection Info: {sub.connectionInfo}</div>
                  <div>Opened At: {sub.openedAt}</div>
                  <div className="flex items-center gap-1.5 text-sky-300">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      GPS (Opt-In): {sub.gps ? `${sub.gps.latitude}, ${sub.gps.longitude} (±${sub.gps.accuracyMeters ?? '?'}m)` : 'Not shared'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-300">
                    <BatteryCharging className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Battery (Opt-In): {sub.battery ? `${sub.battery.levelPercent}% (${sub.battery.charging ? 'Charging' : 'Discharging'})` : 'Not shared / Unsupported'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

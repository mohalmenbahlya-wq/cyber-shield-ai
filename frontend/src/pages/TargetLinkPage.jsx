import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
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
  ShieldCheck,
  X,
  ChevronDown,
  ChevronUp,
  Search,
  QrCode,
  Ban,
  Download,
  SlidersHorizontal,
  Gauge,
  Radar
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const TOKEN_STORAGE_KEY = 'cs_admin_token';

function escapeCsvCell(val) {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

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
  const [stats, setStats] = useState({ totalSessions: 0, consentedDevices: 0, pendingSessions: 0, revokedSessions: 0 });
  const [sessions, setSessions] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [error, setError] = useState('');

  // Create Link Form + Non-Invasive Diagnostic Policy Selector
  const [label, setLabel] = useState('');
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [showPolicyPanel, setShowPolicyPanel] = useState(false);
  const [linkOptions, setLinkOptions] = useState({
    singleUse: false,
    includeThreatIntel: true,
    includeBrowserAudit: true,
    includeLatencyTest: true,
    offerGpsOptIn: true,
    offerBatteryOptIn: true
  });
  const [creating, setCreating] = useState(false);
  const [latestCreated, setLatestCreated] = useState(null);
  const [latestQrDataUrl, setLatestQrDataUrl] = useState('');
  const [copiedId, setCopiedId] = useState('');

  // QR Modal, Detail Modal, Revoke & Filter Controls
  const [qrModalSession, setQrModalSession] = useState(null);
  const [qrModalDataUrl, setQrModalDataUrl] = useState('');
  const [selectedSession, setSelectedSession] = useState(null);
  const [pdfLoadingId, setPdfLoadingId] = useState('');
  const [revokingId, setRevokingId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'consented' | 'pending' | 'revoked'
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
    const currentToken = sessionStorage.getItem(TOKEN_STORAGE_KEY) || '';
    if (currentToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentToken}` }
      }).catch(() => {});
    }
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    window.dispatchEvent(new Event('cs-admin-auth-change'));
    setToken('');
    setAdminUser(null);
    setSessions([]);
    setLatestCreated(null);
    setLatestQrDataUrl('');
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
      setStats(data.stats || { totalSessions: 0, consentedDevices: 0, pendingSessions: 0, revokedSessions: 0 });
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

  // Live WebSocket connection using first-message auth handshake (no token in URL/logs!)
  useEffect(() => {
    if (!adminUser || !token) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/target-links`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'auth', token }));
    };
    ws.onclose = () => setWsConnected(false);
    ws.onerror = () => setWsConnected(false);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'ws_connected') {
          setWsConnected(true);
          return;
        }
        if (['session_created', 'consent_submitted', 'session_declined', 'session_revoked', 'session_deleted'].includes(msg.type)) {
          fetchSessions();
          if (msg.type === 'consent_submitted' && selectedSession?.id === msg.payload?.sessionId) {
            setSelectedSession(msg.payload.session);
          }
          if (msg.type === 'session_revoked' && selectedSession?.id === msg.payload?.id) {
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

  const getShareUrl = useCallback((tok) => `${window.location.origin}/t/${tok}`, []);

  // Generate offline crisp QR code automatically for newly created session
  useEffect(() => {
    if (!latestCreated?.token) {
      setLatestQrDataUrl('');
      return;
    }
    QRCode.toDataURL(getShareUrl(latestCreated.token), {
      width: 168,
      margin: 1,
      color: { dark: '#070B1E', light: '#FFFFFF' }
    })
      .then(setLatestQrDataUrl)
      .catch(() => setLatestQrDataUrl(''));
  }, [latestCreated, getShareUrl]);

  // Generate offline crisp QR code for QR modal
  useEffect(() => {
    if (!qrModalSession?.token) {
      setQrModalDataUrl('');
      return;
    }
    QRCode.toDataURL(getShareUrl(qrModalSession.token), {
      width: 260,
      margin: 2,
      color: { dark: '#070B1E', light: '#FFFFFF' }
    })
      .then(setQrModalDataUrl)
      .catch(() => setQrModalDataUrl(''));
  }, [qrModalSession, getShareUrl]);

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
        throw new Error(lang === 'ar' && data.errorAr ? data.errorAr : data.error || 'Authentication failed.');
      }
      sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      window.dispatchEvent(new Event('cs-admin-auth-change'));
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
        body: JSON.stringify({
          label: label.trim() || undefined,
          expiresInHours,
          options: linkOptions
        })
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

  const handleRevokeSession = async (id) => {
    setRevokingId(id);
    setError('');
    try {
      const res = await fetch(`/api/target-links/sessions/${encodeURIComponent(id)}/revoke`, {
        method: 'POST',
        headers: authHeaders()
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to revoke session.');
      if (selectedSession?.id === id) setSelectedSession(data.session);
      if (latestCreated?.id === id) setLatestCreated(data.session);
      fetchSessions();
    } catch (err) {
      setError(err.message);
    } finally {
      setRevokingId('');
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

  const handleExportAllCsv = () => {
    const header = [
      'SessionID',
      'Label',
      'Status',
      'SingleUse',
      'PublicIP',
      'Country',
      'ISP',
      'ThreatStanding',
      'DeviceType',
      'OS',
      'Browser',
      'LatencyMs',
      'HTTPS_SecureContext',
      'Timestamp'
    ];
    const lines = [header.map(escapeCsvCell).join(',')];
    for (const s of sessions) {
      const latest = s.submissions?.[0];
      lines.push(
        [
          s.id,
          s.label,
          s.status,
          s.options?.singleUse ? 'Yes' : 'No',
          latest?.publicIp || '',
          latest?.country || '',
          latest?.isp || '',
          latest?.threatIntel?.standing || '',
          latest?.deviceType || '',
          latest?.os || '',
          latest?.browser || '',
          latest?.latencyMs ?? '',
          latest?.browserSecurity?.secureContext ? 'Yes' : '',
          latest?.receivedAt || s.createdAt
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CyberShieldAI-TargetLinks-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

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

  // Protected Admin Login Gate (Preserved Official 3D Eagle Crest Design)
  if (!adminUser) {
    return (
      <div className="max-w-lg mx-auto py-10">
        <form
          onSubmit={handleLogin}
          className="relative overflow-hidden hybrid-navy-surface rounded-3xl p-8 space-y-6 shadow-2xl border border-cyan-400/25"
        >
          <div className="pointer-events-none absolute -top-20 -end-20 w-48 h-48 rounded-full bg-sky-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -start-20 w-48 h-48 rounded-full bg-purple-500/15 blur-3xl" />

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
      {/* Unified High-Contrast Executive Header + 4-Cell Clickable KPI Strip */}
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
                ? 'تشخيص تقني متقدم بموافقة صريحة مع رمز QR فوري، فحص سمعة IP المباشر، تدقيق أمان المتصفح، وتعطيل فوري للروابط.'
                : 'Consent-first diagnostics with instant QR codes, live IP Threat Intel enrichment, browser posture audit, and instant link revocation.'}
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
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'إجمالي الجلسات' : 'Total Sessions'}</div>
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
          <button
            type="button"
            onClick={() => { setStatusFilter((f) => (f === 'revoked' ? 'all' : 'revoked')); setShowSessionsTable(true); }}
            className={`p-3.5 sm:px-5 text-start hover:bg-rose-500/10 transition-colors ${statusFilter === 'revoked' ? 'bg-rose-500/10' : ''}`}
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'روابط معطّلة' : 'Revoked Links'}</div>
            <div className="font-display text-2xl font-extrabold text-rose-400 mt-0.5">{stats.revokedSessions || 0}</div>
          </button>
        </div>
      </div>

      {/* Create Unique Session Link + Customizable Non-Invasive Diagnostic Scope */}
      <form onSubmit={handleCreateSession} className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/20 bg-white/95 dark:bg-[#070B1E] p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-sm sm:text-base flex items-center gap-2">
            <Plus className="w-4 h-4 text-cyan-400" />
            <span>{lang === 'ar' ? 'إنشاء رابط تشخيص فريد مع رمز QR' : 'Generate Unique Diagnostic Link + QR Code'}</span>
          </h2>

          <button
            type="button"
            onClick={() => setShowPolicyPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              showPolicyPanel
                ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-500 dark:text-cyan-200'
                : 'border-slate-200 dark:border-white/15 bg-slate-100/70 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
            <span>{lang === 'ar' ? 'تخصيص خصائص التشخيص' : 'Customize Diagnostics'}</span>
            {showPolicyPanel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="grid sm:grid-cols-12 gap-3">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={lang === 'ar' ? 'عنوان الجلسة (مثال: تجربة لجنة التحكيم المباشرة)' : 'Session label (e.g., Live Competition Judge Demo)'}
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
            className="sm:col-span-3 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold text-sm hover:brightness-110 disabled:opacity-60 shadow-glow"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
            <span>{lang === 'ar' ? 'إنشاء الرابط وQR' : 'Create Link & QR'}</span>
          </button>
        </div>

        {/* Collapsible Non-Invasive Diagnostic Policy Selector */}
        {showPolicyPanel && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 p-4 rounded-2xl border border-slate-200/80 dark:border-cyan-400/20 bg-slate-50/70 dark:bg-[#050918] text-xs">
            {[
              { key: 'singleUse', ar: 'رابط استخدام لمرة واحدة فقط (Single-Use)', en: 'Single-Use Link (Auto-Close)' },
              { key: 'includeThreatIntel', ar: 'فحص سمعة IP المباشر (DShield + Feodo + OTX)', en: 'Live IP Threat Intel Check' },
              { key: 'includeBrowserAudit', ar: 'تدقيق أمان المتصفح (HTTPS / WebCrypto / Timezone)', en: 'Browser Security Posture Audit' },
              { key: 'includeLatencyTest', ar: 'قياس زمن استجابة الشبكة (Latency RTT)', en: 'Network Latency Test (RTT ms)' },
              { key: 'offerGpsOptIn', ar: 'إتاحة خيار GPS المنفصل (اختياري للزائر)', en: 'Offer Optional GPS Consent' },
              { key: 'offerBatteryOptIn', ar: 'إتاحة خيار البطارية (اختياري للزائر)', en: 'Offer Optional Battery Consent' }
            ].map((opt) => (
              <label
                key={opt.key}
                className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] cursor-pointer hover:border-cyan-400/40"
              >
                <input
                  type="checkbox"
                  checked={Boolean(linkOptions[opt.key])}
                  onChange={(e) => setLinkOptions((prev) => ({ ...prev, [opt.key]: e.target.checked }))}
                  className="w-4 h-4 accent-cyan-500 shrink-0"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">{opt[lang]}</span>
              </label>
            ))}
          </div>
        )}

        {/* Newly Created Link + Instant Scannable QR Code Card */}
        {latestCreated && (
          <div className="rounded-2xl border border-cyan-400/35 bg-cyan-500/10 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {latestQrDataUrl && (
                <div className="p-2 rounded-xl bg-white shadow-lg shrink-0">
                  <img src={latestQrDataUrl} alt="Session QR Code" className="w-24 h-24 sm:w-28 sm:h-28 block" />
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-cyan-500 dark:text-cyan-300">
                    {lang === 'ar' ? 'امسح رمز QR بالهاتف أو انسخ الرابط:' : 'Scan QR with phone or copy link:'} ({latestCreated.id})
                  </span>
                  {latestCreated.options?.singleUse && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                      Single-Use
                    </span>
                  )}
                </div>
                <div className="font-mono text-xs text-slate-800 dark:text-white break-all" dir="ltr">
                  {getShareUrl(latestCreated.token)}
                </div>
                <div className="flex flex-wrap gap-2 pt-1.5">
                  <button
                    type="button"
                    onClick={() => copyLink(latestCreated.id, latestCreated.token)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                  >
                    {copiedId === latestCreated.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === latestCreated.id ? (lang === 'ar' ? 'تم النسخ' : 'Copied') : lang === 'ar' ? 'نسخ الرابط' : 'Copy'}</span>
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
                  <button
                    type="button"
                    onClick={() => setQrModalSession(latestCreated)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 text-xs font-semibold"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'تكبير QR للعرض' : 'Enlarge QR'}</span>
                  </button>
                </div>
              </div>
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
      <div className="rounded-3xl border border-sky-300/20 bg-[#050C1F] bg-gradient-to-b from-[#07122D] to-[#040A1A] text-slate-100 shadow-2xl overflow-hidden">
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

            {['all', 'consented', 'pending', 'revoked'].map((st) => (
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
                {st === 'all'
                  ? lang === 'ar' ? 'الكل' : 'All'
                  : st === 'consented'
                    ? lang === 'ar' ? 'موافق' : 'Consented'
                    : st === 'pending'
                      ? lang === 'ar' ? 'بانتظار' : 'Pending'
                      : lang === 'ar' ? 'معطّل' : 'Revoked'}
              </button>
            ))}

            <button
              type="button"
              onClick={handleExportAllCsv}
              disabled={sessions.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-[11px] font-semibold disabled:opacity-40"
              title={lang === 'ar' ? 'تصدير جميع الجلسات إلى Excel (CSV)' : 'Export all sessions to CSV'}
            >
              <Download className="w-3 h-3" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {showSessionsTable &&
          (filteredSessions.length === 0 ? (
            <div className="p-8 text-center text-xs sm:text-sm text-slate-400">
              {sessions.length === 0
                ? lang === 'ar'
                  ? 'لا توجد جلسات بعد. أنشئ رابطاً جديداً أعلاه وامسح رمز QR للتجربة.'
                  : 'No sessions yet. Generate a link above and scan its QR code to test live consent.'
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
                      <th className="py-3 px-4 text-start">{lang === 'ar' ? 'IP والسمعة الأمنية' : 'IP & Threat Intel'}</th>
                      <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الجهاز والنظام' : 'Device & OS'}</th>
                      <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الوقت' : 'Timestamp'}</th>
                      <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الإجراءات' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cyan-400/10">
                    {filteredSessions.map((s) => {
                      const latest = s.submissions?.[0];
                      const standing = latest?.threatIntel?.standing;
                      return (
                        <tr key={s.id} className="hover:bg-cyan-400/[0.04]">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-white flex items-center gap-1.5">
                              <span>{s.label}</span>
                              {s.options?.singleUse && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[9px] font-bold">1x</span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-cyan-300">{s.id}</div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold uppercase ${
                                s.status === 'consented'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                                  : s.status === 'revoked' || s.status === 'declined'
                                    ? 'bg-rose-500/15 text-rose-300 border-rose-400/35'
                                    : 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                              }`}
                            >
                              {s.status} ({s.submissions?.length || 0})
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs">
                            {latest ? (
                              <div className="space-y-0.5">
                                <div className="text-sky-200 flex items-center gap-1.5">
                                  <span>{latest.publicIp}</span>
                                  {standing && (
                                    <span
                                      className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                        standing === 'clean'
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : standing === 'alert'
                                            ? 'bg-rose-500/20 text-rose-300'
                                            : 'bg-slate-500/25 text-slate-300'
                                      }`}
                                    >
                                      {standing}
                                    </span>
                                  )}
                                </div>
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
                                  {latest.browser} {latest.latencyMs ? `• ${latest.latencyMs}ms` : ''}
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
                                onClick={() => setQrModalSession(s)}
                                className="p-1.5 rounded-lg border border-white/10 hover:border-cyan-400 text-purple-300"
                                title={lang === 'ar' ? 'عرض رمز QR' : 'Show QR Code'}
                              >
                                <QrCode className="w-3.5 h-3.5" />
                              </button>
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
                              {s.status !== 'revoked' && (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeSession(s.id)}
                                  disabled={revokingId === s.id}
                                  className="p-1.5 rounded-lg border border-white/10 hover:border-amber-400 text-amber-300 disabled:opacity-50"
                                  title={lang === 'ar' ? 'تعطيل الرابط فوراً' : 'Revoke Link Immediately'}
                                >
                                  {revokingId === s.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                                </button>
                              )}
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
                          {latest.latencyMs && <div>Latency: {latest.latencyMs} ms</div>}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button type="button" onClick={() => setQrModalSession(s)} className="px-2.5 py-1 rounded-lg bg-purple-500/20 text-purple-200">QR</button>
                        <button type="button" onClick={() => copyLink(s.id, s.token)} className="px-2.5 py-1 rounded-lg bg-white/10">Copy</button>
                        <button type="button" onClick={() => setSelectedSession(s)} className="px-2.5 py-1 rounded-lg bg-white/10">Details</button>
                        <button type="button" onClick={() => handleExportPdf(s.id)} className="px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-300">PDF</button>
                        {s.status !== 'revoked' && (
                          <button type="button" onClick={() => handleRevokeSession(s.id)} className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300">Revoke</button>
                        )}
                        <button type="button" onClick={() => handleDeleteSession(s.id)} className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300">Delete</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ))}
      </div>

      {/* Presentation QR Code Modal (Scan Directly From Projector!) */}
      {qrModalSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
          onClick={() => setQrModalSession(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-cyan-400/35 bg-[#070E22] text-white p-6 text-center space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="text-start">
                <div className="font-display font-bold text-base">{qrModalSession.label}</div>
                <div className="text-[11px] font-mono text-cyan-300">{qrModalSession.id}</div>
              </div>
              <button
                type="button"
                onClick={() => setQrModalSession(null)}
                className="p-1.5 rounded-lg border border-white/10 text-slate-300 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {qrModalDataUrl && (
              <div className="mx-auto inline-block p-3.5 rounded-2xl bg-white shadow-xl">
                <img src={qrModalDataUrl} alt="Session QR Code" className="w-56 h-56 block" />
              </div>
            )}

            <p className="text-xs text-slate-300">
              {lang === 'ar'
                ? 'امسح الكود بكاميرا الهاتف لفتح صفحة الموافقة الصريحة وظهور البيانات هنا مباشرة عبر WebSocket.'
                : 'Scan with a phone camera to open the explicit consent page and stream live diagnostics here.'}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => copyLink(qrModalSession.id, qrModalSession.token)}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-bold"
              >
                {copiedId === qrModalSession.id ? (lang === 'ar' ? 'تم النسخ ✓' : 'Copied ✓') : lang === 'ar' ? 'نسخ الرابط' : 'Copy Link'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upgraded Detailed Session Inspection Modal (Includes Live Threat Intel + Browser Posture + RTT Latency) */}
      {selectedSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md"
          onClick={() => setSelectedSession(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl border border-cyan-400/25 bg-[#050C1F] text-slate-100 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">{selectedSession.label}</h3>
                <div className="text-xs font-mono text-cyan-300">
                  {selectedSession.id} • {selectedSession.status}
                  {selectedSession.options?.singleUse ? ' • Single-Use' : ''}
                </div>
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
                <div key={sub.submissionId} className="rounded-2xl border border-cyan-400/20 bg-white/[0.03] p-4 space-y-3 text-xs">
                  <div className="flex justify-between font-mono text-cyan-300 font-bold">
                    <span>{sub.submissionId}</span>
                    <span>{new Date(sub.receivedAt).toLocaleString()}</span>
                  </div>

                  {/* Live Threat Intelligence Enrichment Card */}
                  {sub.threatIntel && (
                    <div
                      className={`rounded-xl border p-3 flex items-start gap-2.5 ${
                        sub.threatIntel.standing === 'alert'
                          ? 'border-rose-400/40 bg-rose-500/10 text-rose-200'
                          : sub.threatIntel.standing === 'clean'
                            ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                            : 'border-cyan-400/25 bg-cyan-500/10 text-cyan-100'
                      }`}
                    >
                      <Radar className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="font-bold">
                          {lang === 'ar' ? 'سمعة IP عبر مصادر التهديدات الحية:' : 'Live IP Threat Intel Standing:'}{' '}
                          <span className="uppercase font-mono">{sub.threatIntel.standing}</span>
                        </div>
                        <div>{lang === 'ar' ? sub.threatIntel.summaryAr : sub.threatIntel.summaryEn}</div>
                        {sub.threatIntel.checked && (
                          <div className="font-mono text-[11px] opacity-85">
                            DShield: {sub.threatIntel.dshieldReports} | Feodo C2: {sub.threatIntel.feodoListed ? 'LISTED' : 'Clean'}
                            {sub.threatIntel.otxPulses !== null ? ` | OTX Pulses: ${sub.threatIntel.otxPulses}` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Core Device & Network Grid */}
                  <div className="grid sm:grid-cols-2 gap-2 font-mono text-[11px] bg-[#030714] rounded-xl p-3 border border-white/10">
                    <div>Public IP: {sub.publicIp}</div>
                    <div>Country/Region: {sub.country} — {sub.region}</div>
                    <div>ISP / ASN: {sub.isp} {sub.asn ? `(${sub.asn})` : ''}</div>
                    <div>Device / OS: {sub.deviceType} • {sub.os}</div>
                    <div>Browser: {sub.browser}</div>
                    <div>Screen: {sub.screenResolution}</div>
                    <div>Connection: {sub.connectionInfo}</div>
                    {sub.latencyMs && (
                      <div className="flex items-center gap-1 text-amber-300">
                        <Gauge className="w-3.5 h-3.5" />
                        <span>Latency (RTT): {sub.latencyMs} ms</span>
                      </div>
                    )}
                  </div>

                  {/* Non-Invasive Browser Security Posture */}
                  {sub.browserSecurity && (
                    <div className="rounded-xl border border-purple-400/20 bg-purple-950/20 p-3 space-y-1.5">
                      <div className="font-bold text-purple-200 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span>{lang === 'ar' ? 'جاهزية أمان المتصفح' : 'Browser Security Posture'}</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 font-mono text-[11px] text-slate-200">
                        <div>HTTPS: {sub.browserSecurity.secureContext ? 'Verified' : 'No'}</div>
                        <div>WebCrypto: {sub.browserSecurity.webCryptoSupported ? 'Ready' : 'No'}</div>
                        <div>Cookies: {sub.browserSecurity.cookiesEnabled ? 'Enabled' : 'Off'}</div>
                        <div>Timezone: {sub.browserSecurity.timezone}</div>
                        <div>Lang: {sub.browserSecurity.language}</div>
                        {sub.browserSecurity.hardwareConcurrency && (
                          <div>CPU Cores: {sub.browserSecurity.hardwareConcurrency}</div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Separate Opt-In GPS & Battery */}
                  <div className="flex flex-wrap gap-3 text-[11px] font-mono pt-1">
                    <div className="flex items-center gap-1.5 text-sky-300">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        GPS: {sub.gps ? `${sub.gps.latitude}, ${sub.gps.longitude} (±${sub.gps.accuracyMeters ?? '?'}m)` : 'Not shared'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-300">
                      <BatteryCharging className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Battery: {sub.battery ? `${sub.battery.levelPercent}% (${sub.battery.charging ? 'Charging' : 'Discharging'})` : 'Not shared'}
                      </span>
                    </div>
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

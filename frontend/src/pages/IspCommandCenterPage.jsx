import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Server,
  Activity,
  Cpu,
  HardDrive,
  Users,
  Network,
  Bell,
  ScrollText,
  Settings,
  ShieldCheck,
  Wifi,
  WifiOff,
  Lock,
  LogOut,
  Download,
  Copy,
  Check,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  BarChart3,
  KeyRound,
  ArrowDown,
  ArrowUp
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NocAreaChart, NocRingGauge, formatBps, formatBytes, formatDuration } from '../components/IspCharts';
import { BorderBeamCard } from '../components/BorderBeamCard';

const DEFAULT_INTERVAL_SEC = 30;

function buildRouterOsScript({ endpointUrl, routerId, wan1, wan2, wan1CapMbps, wan2CapMbps, intervalSec }) {
  const safeUrl = String(endpointUrl || 'https://cyber-shield-ai-hdd0.onrender.com/api/isp/ingest').trim().replace(/"/g, '');
  const safeId = String(routerId || 'RB2011-MAIN').trim().replace(/"/g, '');
  const w1 = String(wan1 || 'ether1').trim().replace(/"/g, '');
  const w2 = String(wan2 || 'ether2').trim().replace(/"/g, '');
  const w1Cap = Math.max(1, Number(wan1CapMbps) || 100) * 1000000;
  const w2Cap = Math.max(1, Number(wan2CapMbps) || 100) * 1000000;
  const iv = Math.max(10, Number(intervalSec) || 30);

  return `# =====================================================================
# CYBER SHIELD AI — Direct MikroTik RB2011 Telemetry (RouterOS 7.24.6)
# Architecture: Outbound HTTPS POST ONLY (NO management ports opened!)
# Security: Read-Only telemetry + check-certificate=yes + Bearer token
# =====================================================================

# Step 1 (one-time): Ensure RouterOS 7 trusts public TLS Root CAs
/certificate/settings set builtin-trust-anchors=trusted

# Step 2: Remove old script/scheduler if re-installing
/system script remove [find name="cybershield-isp-push"]
/system scheduler remove [find name="cybershield-isp-sched"]

# Step 3: Create the Read-Only Direct Push Script
/system script add name="cybershield-isp-push" policy=read,test dont-require-permissions=yes source={
  :local ingestUrl "${safeUrl}"
  :local apiToken "PASTE_YOUR_ISP_AGENT_TOKEN"
  :if (($apiToken = "") or ($apiToken = "PASTE_YOUR_ISP_AGENT_TOKEN")) do={
    :log error "CYBER SHIELD ISP: Replace PASTE_YOUR_ISP_AGENT_TOKEN with your real Render ISP_AGENT_TOKEN!"
    :error "ISP_AGENT_TOKEN placeholder not replaced"
  }
  :local routerId "${safeId}"
  :local wan1Name "${w1}"
  :local wan2Name "${w2}"
  :local wan1Cap ${w1Cap}
  :local wan2Cap ${w2Cap}
  :local pushInterval ${iv}

  :local res [/system resource get]
  :local cpuLoad ($res->"cpu-load")
  :local ramTotal ($res->"total-memory")
  :local ramFree ($res->"free-memory")
  :local uptimeStr ($res->"uptime")
  :local rosVer ($res->"version")
  :local board ($res->"board-name")
  :local ident [/system identity get name]

  :local pppActive [/ppp active print count-only]
  :local pppTotal [/ppp secret print count-only]
  :local fwConn [/ip firewall connection print count-only]

  # Unique nonce for server-side replay protection
  :local nowDate [/system clock get date]
  :local nowTime [/system clock get time]
  :local rnd [:rndnum from=100000 to=999999]
  :local nonce ($routerId . "-" . $nowDate . "-" . $nowTime . "-" . $rnd)

  # WAN 1 live traffic & link state
  :local w1Up false
  :local w1RxByte 0
  :local w1TxByte 0
  :local w1RxBps 0
  :local w1TxBps 0
  :local w1Id [/interface find where name=$wan1Name]
  :if ([:len $w1Id] > 0) do={
    :set w1Up [/interface get $w1Id running]
    :set w1RxByte [/interface get $w1Id rx-byte]
    :set w1TxByte [/interface get $w1Id tx-byte]
    :do {
      :local m1 [/interface monitor-traffic $wan1Name once as-value]
      :set w1RxBps ($m1->"rx-bits-per-second")
      :set w1TxBps ($m1->"tx-bits-per-second")
    } on-error={}
  }

  # WAN 2 live traffic & link state
  :local w2Up false
  :local w2RxByte 0
  :local w2TxByte 0
  :local w2RxBps 0
  :local w2TxBps 0
  :local w2Id [/interface find where name=$wan2Name]
  :if ([:len $w2Id] > 0) do={
    :set w2Up [/interface get $w2Id running]
    :set w2RxByte [/interface get $w2Id rx-byte]
    :set w2TxByte [/interface get $w2Id tx-byte]
    :do {
      :local m2 [/interface monitor-traffic $wan2Name once as-value]
      :set w2RxBps ($m2->"rx-bits-per-second")
      :set w2TxBps ($m2->"tx-bits-per-second")
    } on-error={}
  }

  # Build compact interface array (physical + WAN links only; skips dynamic <pppoe-*>)
  :local ifaceJson "["
  :local first true
  :local count 0
  :foreach i in=[/interface find where type="ether" or type="sfp" or type="bridge" or type="pppoe-out"] do={
    :if ($count < 16) do={
      :local n [/interface get $i name]
      :local t [/interface get $i type]
      :local r [/interface get $i running]
      :local d [/interface get $i disabled]
      :local rb [/interface get $i rx-byte]
      :local tb [/interface get $i tx-byte]
      :if ([:len $r] = 0) do={ :set r "false" }
      :if ([:len $d] = 0) do={ :set d "false" }
      :if ([:len $rb] = 0) do={ :set rb 0 }
      :if ([:len $tb] = 0) do={ :set tb 0 }
      :if (!$first) do={ :set ifaceJson ($ifaceJson . ",") }
      :set first false
      :set ifaceJson ($ifaceJson . "{\\"name\\":\\"" . $n . "\\",\\"type\\":\\"" . $t . "\\",\\"running\\":" . $r . ",\\"disabled\\":" . $d . ",\\"rxBytes\\":" . $rb . ",\\"txBytes\\":" . $tb . "}")
      :set count ($count + 1)
    }
  }
  :set ifaceJson ($ifaceJson . "]")

  # Construct JSON payload (strictly Read-Only telemetry)
  :local json ("{\\"routerId\\":\\"" . $routerId . "\\",\\"nonce\\":\\"" . $nonce . "\\",\\"intervalSeconds\\":" . $pushInterval . ",\\"routerInfo\\":{\\"model\\":\\"MikroTik RB2011\\",\\"boardName\\":\\"" . $board . "\\",\\"routerOsVersion\\":\\"RouterOS " . $rosVer . "\\",\\"identity\\":\\"" . $ident . "\\"},\\"cpuLoad\\":" . $cpuLoad . ",\\"ramTotalBytes\\":" . $ramTotal . ",\\"ramFreeBytes\\":" . $ramFree . ",\\"uptimeText\\":\\"" . $uptimeStr . "\\",\\"pppoeActive\\":" . $pppActive . ",\\"pppoeTotal\\":" . $pppTotal . ",\\"activeConnections\\":" . $fwConn . ",\\"wan1\\":{\\"name\\":\\"" . $wan1Name . "\\",\\"up\\":" . $w1Up . ",\\"rxBytes\\":" . $w1RxByte . ",\\"txBytes\\":" . $w1TxByte . ",\\"rxBps\\":" . $w1RxBps . ",\\"txBps\\":" . $w1TxBps . ",\\"capacityBps\\":" . $wan1Cap . "},\\"wan2\\":{\\"name\\":\\"" . $wan2Name . "\\",\\"up\\":" . $w2Up . ",\\"rxBytes\\":" . $w2RxByte . ",\\"txBytes\\":" . $w2TxByte . ",\\"rxBps\\":" . $w2RxBps . ",\\"txBps\\":" . $w2TxBps . ",\\"capacityBps\\":" . $wan2Cap . "},\\"interfaces\\":" . $ifaceJson . "}")

  # Outbound HTTPS POST (single line, official RouterOS 7.24.6 array header syntax, TLS verified!)
  :local hdrs {"Content-Type: application/json"; ("Authorization: Bearer " . $apiToken)}
  /tool fetch mode=https check-certificate=yes http-method=post http-header-field=$hdrs http-data=$json url=$ingestUrl output=none
}

# Step 4: Schedule periodic outbound HTTPS push
/system scheduler add name="cybershield-isp-sched" start-time=startup interval=${iv}s on-event="cybershield-isp-push" comment="CYBER SHIELD ISP Direct HTTPS Push"

# Step 5: Test immediately once
/system script run cybershield-isp-push`;
}

export function IspCommandCenterPage() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  // Auth state (HttpOnly cookie managed by server — NEVER stored in localStorage/JS!)
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState(null);
  const [idleTimeoutMin, setIdleTimeoutMin] = useState(30);

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [lockoutSec, setLockoutSec] = useState(0);

  // NOC dashboard state
  const [tab, setTab] = useState('overview'); // overview | dual-wan | intel | alerts | audit | settings
  const [wsLive, setWsLive] = useState(false);
  const [overview, setOverview] = useState(null);
  const [historyRange, setHistoryRange] = useState('daily');
  const [historyData, setHistoryData] = useState({ points: [], summary: {} });
  const [auditLogs, setAuditLogs] = useState([]);
  const [alertFilter, setAlertFilter] = useState('all'); // all | open | resolved
  const [busyMsg, setBusyMsg] = useState('');

  // Direct MikroTik RouterOS 7.24.6 Script Generator state
  const [cfgUrl, setCfgUrl] = useState(() => `${window.location.origin}/api/isp/ingest`);
  const [cfgRouterId, setCfgRouterId] = useState('RB2011-MAIN');
  const [cfgWan1, setCfgWan1] = useState('ether1');
  const [cfgWan2, setCfgWan2] = useState('ether2');
  const [cfgWan1Cap, setCfgWan1Cap] = useState(100);
  const [cfgWan2Cap, setCfgWan2Cap] = useState(100);
  const [cfgInterval, setCfgInterval] = useState(DEFAULT_INTERVAL_SEC);

  // Change password state
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const generatedScript = buildRouterOsScript({
    endpointUrl: cfgUrl,
    routerId: cfgRouterId,
    wan1: cfgWan1,
    wan2: cfgWan2,
    wan1CapMbps: cfgWan1Cap,
    wan2CapMbps: cfgWan2Cap,
    intervalSec: cfgInterval
  });

  const wsRef = useRef(null);
  const lastActivityRef = useRef(Date.now());

  const ispFetch = useCallback(async (url, opts = {}) => {
    const res = await fetch(url, { credentials: 'same-origin', ...opts });
    if (res.status === 401) {
      setUser(null);
      setWsLive(false);
      wsRef.current?.close();
    }
    return res;
  }, []);

  const loadOverview = useCallback(async () => {
    const res = await ispFetch('/api/isp/overview');
    if (res.ok) setOverview(await res.json());
  }, [ispFetch]);

  const loadHistory = useCallback(async (range) => {
    const res = await ispFetch(`/api/isp/history?range=${encodeURIComponent(range)}`);
    if (res.ok) setHistoryData(await res.json());
  }, [ispFetch]);

  const loadAudit = useCallback(async () => {
    const res = await ispFetch('/api/isp/audit-logs');
    if (res.ok) {
      const j = await res.json();
      setAuditLogs(Array.isArray(j.logs) ? j.logs : []);
    }
  }, [ispFetch]);

  // Initial session check
  useEffect(() => {
    fetch('/api/isp/auth/me', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.authenticated) {
          setUser(j.user);
          if (j.idleTimeoutMinutes) setIdleTimeoutMin(j.idleTimeoutMinutes);
        }
      })
      .catch(() => {})
      .finally(() => setAuthChecking(false));
  }, []);

  // Load NOC data after login
  useEffect(() => {
    if (!user) return;
    loadOverview();
    loadHistory(historyRange);
    loadAudit();
    const poll = setInterval(loadOverview, 15000);
    return () => clearInterval(poll);
  }, [user, loadOverview, loadHistory, loadAudit, historyRange]);

  // Lockout countdown timer
  useEffect(() => {
    if (lockoutSec <= 0) return undefined;
    const t = setInterval(() => setLockoutSec((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(t);
  }, [lockoutSec]);

  // Auto-logout handler
  const handleLogout = useCallback(async (reason = 'logout') => {
    try {
      await fetch('/api/isp/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason })
      });
    } catch {
      // ignore network errors
    }
    wsRef.current?.close();
    setWsLive(false);
    setUser(null);
    setOverview(null);
    setAuditLogs([]);
    setPassword('');
    if (reason === 'idle') {
      setLoginError(isAr ? 'تم تسجيل الخروج تلقائياً بعد فترة خمول لحماية الشبكة.' : 'Signed out automatically due to inactivity.');
    }
  }, [isAr]);

  // Client-side idle inactivity watcher (mirrors server idle check)
  useEffect(() => {
    if (!user) return undefined;
    const bump = () => { lastActivityRef.current = Date.now(); };
    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }));
    const checker = setInterval(() => {
      if (Date.now() - lastActivityRef.current > idleTimeoutMin * 60 * 1000) {
        handleLogout('idle');
      }
    }, 15000);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bump));
      clearInterval(checker);
    };
  }, [user, idleTimeoutMin, handleLogout]);

  // Live authenticated WebSocket stream (HttpOnly cookie sent automatically on upgrade!)
  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    let retryTimer = null;

    const connect = () => {
      if (!alive) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/isp-live`);
      wsRef.current = ws;

      ws.onopen = () => setWsLive(true);
      ws.onclose = () => {
        setWsLive(false);
        if (alive) retryTimer = setTimeout(connect, 4000);
      };
      ws.onerror = () => setWsLive(false);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'isp_telemetry') {
            setOverview((prev) => {
              const base = prev || { alerts: [], outages: [], recentSeries: [] };
              const nextSeries = [...(base.recentSeries || []).slice(-47), { ts: msg.sample.recordedAt, ...msg.sample }];
              return {
                ...base,
                connected: true,
                status: 'connected',
                agentInfo: msg.agentInfo || base.agentInfo,
                telemetry: msg.sample,
                agentLastSeenAt: msg.sample.recordedAt,
                recentSeries: nextSeries
              };
            });
          } else if (msg.type === 'isp_status') {
            setOverview((prev) => prev ? {
              ...prev,
              connected: Boolean(msg.connected),
              status: msg.status || (msg.connected ? 'connected' : 'disconnected'),
              lastSeen: msg.lastSeen || prev.lastSeen,
              agentLastSeenAt: msg.lastSeen || prev.agentLastSeenAt,
              lastAuthFailureAt: msg.lastAuthFailureAt || prev.lastAuthFailureAt,
              lastAuthFailureReason: msg.authFailureReason || prev.lastAuthFailureReason,
              agentInfo: msg.agentInfo || prev.agentInfo
            } : prev);
          } else if (msg.type === 'isp_alert') {
            loadOverview();
          }
        } catch {
          // ignore malformed frame
        }
      };
    };

    connect();
    return () => {
      alive = false;
      if (retryTimer) clearTimeout(retryTimer);
      wsRef.current?.close();
    };
  }, [user, loadOverview]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (lockoutSec > 0) return;
    setLoginBusy(true);
    setLoginError('');
    try {
      const res = await fetch('/api/isp/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.retryAfterSeconds > 0) setLockoutSec(Number(json.retryAfterSeconds));
        throw new Error(isAr && json.errorAr ? json.errorAr : (json.error || 'Authentication failed.'));
      }
      lastActivityRef.current = Date.now();
      setUser(json.user);
      if (json.idleTimeoutMinutes) setIdleTimeoutMin(json.idleTimeoutMinutes);
      setPassword('');
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwBusy(true);
    setPwMsg({ type: '', text: '' });
    try {
      const res = await ispFetch('/api/isp/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: curPass, newPassword: newPass })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(isAr && json.errorAr ? json.errorAr : (json.error || 'Failed to update password.'));
      setPwMsg({ type: 'ok', text: isAr ? 'تم تحديث كلمة المرور وتشفيرها بـ bcrypt وإلغاء الجلسات الأخرى.' : 'Password updated (bcrypt) and other sessions revoked.' });
      setCurPass('');
      setNewPass('');
      loadAudit();
    } catch (err) {
      setPwMsg({ type: 'err', text: err.message });
    } finally {
      setPwBusy(false);
    }
  };

  const handleAckAlert = async (id) => {
    setBusyMsg('');
    const res = await ispFetch(`/api/isp/alerts/${id}/ack`, { method: 'POST' });
    if (res.ok) {
      setBusyMsg(isAr ? 'تم تأكيد استلام التنبيه.' : 'Alert acknowledged.');
      loadOverview();
    }
  };

  const copyRosCommands = async () => {
    try {
      await navigator.clipboard.writeText(generatedScript);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const downloadRosScript = () => {
    const blob = new Blob([generatedScript], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cybershield-${cfgRouterId || 'rb2011'}.rsc`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (authChecking) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center gap-2 text-sm text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
        <span>{isAr ? 'جاري التحقق من جلسة ISP الآمنة...' : 'Verifying secure ISP session...'}</span>
      </div>
    );
  }

  // ==================== SECURE LOGIN GATE ====================
  if (!user) {
    return (
      <div dir={isAr ? 'rtl' : 'ltr'} className="max-w-md mx-auto py-10 px-2">
        <BorderBeamCard
          accent="emerald"
          secondaryAccent="cyan"
          dual
          duration={9.5}
          radius="lg"
          interactive={false}
          className="shadow-2xl"
          surfaceClassName="bg-[#0B0E17] p-7 sm:p-8 space-y-6"
        >
          <div className="relative z-10 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-cyan-500/10 border border-cyan-400/35 flex items-center justify-center">
              <Server className="w-7 h-7 text-cyan-300" />
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-cyan-300/90">
                ISP COMMAND CENTER
              </div>
              <h1 className="font-display font-bold text-2xl text-white mt-1">
                {isAr ? 'بوابة مراقبة شبكة MikroTik' : 'MikroTik Network Access'}
              </h1>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                {isAr
                  ? 'قسم معزول ومحمّي بـ bcrypt وجلسات HttpOnly Secure Cookie وقفل تلقائي عند الخمول.'
                  : 'Isolated NOC console protected by bcrypt hashing, HttpOnly Secure cookies, and idle lockout.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="relative z-10 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">{isAr ? 'اسم المستخدم' : 'Username'}</label>
              <input
                dir="ltr"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="isp_admin"
                className="w-full rounded-xl bg-[#070910] border border-white/15 px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">{isAr ? 'كلمة المرور' : 'Password'}</label>
              <input
                dir="ltr"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-xl bg-[#070910] border border-white/15 px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>

            {loginError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3 text-xs text-rose-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loginBusy || lockoutSec > 0 || !username.trim() || !password}
              className="w-full py-3 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-45 transition-colors"
            >
              {loginBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              <span>
                {lockoutSec > 0
                  ? (isAr ? `انتظر ${lockoutSec}ث` : `Locked (${lockoutSec}s)`)
                  : (isAr ? 'تسجيل الدخول الآمن' : 'Sign In Securely')}
              </span>
            </button>
          </form>

          <div className="relative z-10 pt-4 border-t border-white/[0.07] text-[11px] text-slate-400 flex items-center justify-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{isAr ? 'صلاحية افتراضية: قراءة ومراقبة فقط (Read-Only)' : 'Default role: Read-Only Monitoring'}</span>
          </div>
        </BorderBeamCard>
      </div>
    );
  }

  const connected = Boolean(overview?.connected);
  const connStatus = overview?.status || (connected ? 'connected' : 'disconnected'); // 'connected' | 'disconnected' | 'auth_failed'
  const lastSeenIso = overview?.lastSeen || overview?.agentLastSeenAt || null;
  const tel = overview?.telemetry || null;
  const info = overview?.agentInfo || { model: 'MikroTik RB2011', routerOsVersion: 'RouterOS 7.24.6' };
  const alerts = overview?.alerts || [];
  const filteredAlerts = alerts.filter((a) => {
    if (alertFilter === 'open') return !a.resolved_at;
    if (alertFilter === 'resolved') return Boolean(a.resolved_at);
    return true;
  });
  const outages = overview?.outages || [];
  const openAlertsCount = alerts.filter((a) => !a.resolved_at).length;

  const tabs = [
    { id: 'overview', icon: Activity, ar: 'القيادة المباشرة', en: 'Overview' },
    { id: 'dual-wan', icon: Network, ar: 'تحليل الخطين', en: 'Dual WAN' },
    { id: 'intel', icon: BarChart3, ar: 'التحليل التاريخي', en: 'Intelligence' },
    { id: 'alerts', icon: Bell, ar: `التنبيهات (${openAlertsCount})`, en: `Alerts (${openAlertsCount})` },
    { id: 'audit', icon: ScrollText, ar: 'سجل التدقيق', en: 'Audit Log' },
    { id: 'settings', icon: Settings, ar: 'الربط والأمان', en: 'Agent & Security' }
  ];

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="max-w-[1380px] mx-auto space-y-6 pb-12 text-white">
      {/* Executive NOC Header */}
      <header className="rounded-3xl bg-[#0B0E17] border border-white/[0.09] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#070910] border border-white/15 flex items-center justify-center shrink-0">
              <Server className={`w-7 h-7 ${connected ? 'text-emerald-400' : 'text-slate-400'}`} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-slate-400">
                  ISP COMMAND CENTER
                </span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  connStatus === 'connected'
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                    : connStatus === 'auth_failed'
                      ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                      : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                }`}>
                  {connStatus === 'connected' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                  <span>
                    {connStatus === 'connected'
                      ? 'CONNECTED LIVE'
                      : connStatus === 'auth_failed'
                        ? 'AUTHENTICATION FAILED'
                        : 'DISCONNECTED'}
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-[10px] font-mono text-slate-300">
                  LAST SEEN: {lastSeenIso ? new Date(lastSeenIso).toLocaleTimeString() : 'Never'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-[10px] font-mono text-slate-300">
                  {wsLive ? 'WS: LIVE' : 'WS: RECONNECTING'}
                </span>
              </div>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-white mt-1">
                {info.model} <span className="text-slate-500 font-light text-xl">• {info.routerOsVersion}</span>
              </h1>
              <div className="text-xs text-slate-400 font-mono mt-0.5">
                {isAr ? `المشغّل: ${user.username} (${user.role})` : `Operator: ${user.username} (${user.role})`} • {isAr ? `خمول: ${idleTimeoutMin} د` : `Idle: ${idleTimeoutMin}m`}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setTab('settings')}
              className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Settings className="w-3.5 h-3.5 text-cyan-300" />
              <span>{isAr ? 'سكربت MikroTik' : 'RouterOS Script'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleLogout('logout')}
              className="px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-300 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isAr ? 'خروج ISP' : 'Sign Out'}</span>
            </button>
          </div>
        </div>

        {/* Clean Tab Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                  active
                    ? 'bg-white text-slate-950 border-white'
                    : 'bg-[#070910] border-white/[0.08] text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isAr ? item.ar : item.en}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Honest Connection State Banner (ZERO fake live data!) */}
      {connStatus !== 'connected' && (
        <div className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          connStatus === 'auth_failed' ? 'bg-rose-500/10 border-rose-400/45' : 'bg-amber-500/10 border-amber-400/35'
        }`}>
          <div className="flex items-start gap-3">
            {connStatus === 'auth_failed' ? <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" /> : <WifiOff className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />}
            <div className="space-y-0.5">
              <div className={`text-sm font-bold ${connStatus === 'auth_failed' ? 'text-rose-100' : 'text-amber-100'}`}>
                {connStatus === 'auth_failed'
                  ? (isAr ? 'AUTHENTICATION FAILED — فشل التحقق من توكن الراوتر' : 'AUTHENTICATION FAILED — Router token or identity rejected')
                  : (isAr ? 'DISCONNECTED — بانتظار اتصال MikroTik RB2011 المباشر عبر HTTPS POST' : 'DISCONNECTED — Waiting for direct MikroTik RB2011 HTTPS POST')}
              </div>
              <p className={`text-xs ${connStatus === 'auth_failed' ? 'text-rose-200/85' : 'text-amber-200/80'}`}>
                {connStatus === 'auth_failed'
                  ? (overview?.lastAuthFailureReason || (isAr ? 'تأكد من تطابق ISP_AGENT_TOKEN بين Render وسكربت RouterOS.' : 'Verify ISP_AGENT_TOKEN matches on Render and RouterOS script.'))
                  : (isAr
                    ? 'بدون أي وكيل محلي أو فتح منافذ! انسخ سكربت RouterOS 7.24.6 من تبويب «الربط والأمان» وشغّله داخل الراوتر.'
                    : 'Zero local agent and zero open ports! Copy the RouterOS 7.24.6 script from Agent & Security tab and run it inside your RB2011.')}
              </p>
              <div className="text-[11px] font-mono text-slate-300 pt-0.5">
                LAST SEEN: {lastSeenIso ? new Date(lastSeenIso).toLocaleString() : (isAr ? 'لم يتصل بعد' : 'Never')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 ${connStatus === 'auth_failed' ? 'bg-rose-300 text-slate-950' : 'bg-amber-300 text-slate-950'}`}
          >
            {isAr ? 'إعداد سكربت MikroTik' : 'Configure Script'}
          </button>
        </div>
      )}

      {/* ==================== TAB 1: OVERVIEW ==================== */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Top KPI Row */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <BorderBeamCard accent="emerald" index={0} duration={9} interactive={false} surfaceClassName="bg-[#0B0E17] p-5">
              <div className="relative z-10">
                <NocRingGauge
                  value={tel?.healthScore ?? 0}
                  offline={!connected}
                  color={tel?.healthScore >= 80 ? '#34D399' : tel?.healthScore >= 50 ? '#FBBF24' : '#F87171'}
                  label={isAr ? 'صحة الشبكة' : 'Network Health'}
                  sublabel={connected ? `${tel?.healthScore}/100` : 'DISCONNECTED'}
                />
              </div>
            </BorderBeamCard>
            <BorderBeamCard accent="cyan" index={1} duration={9} interactive={false} surfaceClassName="bg-[#0B0E17] p-5">
              <div className="relative z-10">
                <NocRingGauge
                  value={tel?.cpuLoad ?? 0}
                  offline={!connected}
                  color={tel?.cpuLoad >= 85 ? '#F87171' : tel?.cpuLoad >= 70 ? '#FBBF24' : '#38BDF8'}
                  label={isAr ? 'استهلاك المعالج CPU' : 'Router CPU'}
                  sublabel={connected ? `Uptime: ${tel?.uptimeText}` : 'Offline'}
                />
              </div>
            </BorderBeamCard>
            <BorderBeamCard accent="violet" index={2} duration={9} interactive={false} surfaceClassName="bg-[#0B0E17] p-5">
              <div className="relative z-10">
                <NocRingGauge
                  value={tel?.ramTotalBytes ? Math.round((tel.ramUsedBytes / tel.ramTotalBytes) * 100) : 0}
                  offline={!connected}
                  color={tel?.ramFreePct < 15 ? '#F87171' : '#A78BFA'}
                  label={isAr ? 'الذاكرة المستخدمة RAM' : 'Memory Usage'}
                  sublabel={connected ? `${formatBytes(tel.ramUsedBytes)} / ${formatBytes(tel.ramTotalBytes)}` : 'Offline'}
                />
              </div>
            </BorderBeamCard>
            <BorderBeamCard accent="amber" index={3} duration={9} interactive={false} surfaceClassName="bg-[#0B0E17] p-5 flex flex-col justify-between">
              <div className="relative z-10 flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5"><Users className="w-4 h-4 text-cyan-300" /> {isAr ? 'مشتركو PPPoE' : 'PPPoE Subscribers'}</span>
                <span className="font-mono text-[10px]">{connected ? `${tel.activeConnections} conn` : '—'}</span>
              </div>
              <div className="relative z-10 flex items-baseline gap-3 mt-2">
                <span className="font-display font-black text-3xl text-white">{connected ? tel.pppoeActive : '—'}</span>
                <span className="text-xs text-emerald-400 font-semibold">{isAr ? 'متصل' : 'online'}</span>
                {connected && (
                  <span className="text-xs text-slate-400 font-mono ms-auto">{tel.pppoeOffline} {isAr ? 'غير متصل' : 'offline'}</span>
                )}
              </div>
            </BorderBeamCard>
          </div>

          {/* Live Bandwidth + Dual WAN Mini Summary */}
          <div className="grid lg:grid-cols-12 gap-5">
            <BorderBeamCard
              accent="cyan"
              secondaryAccent="amber"
              dual
              duration={11}
              beamLength={280}
              interactive={false}
              className="lg:col-span-8"
              surfaceClassName="bg-[#0B0E17] p-5 sm:p-6 space-y-4"
            >
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-base text-white">{isAr ? 'حركة البيانات اللحظية (Download / Upload)' : 'Live Aggregate Bandwidth'}</h2>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">
                    {connected ? `↓ ${formatBps(tel.totalRxBps)}  •  ↑ ${formatBps(tel.totalTxBps)}` : 'Waiting for RB2011 direct HTTPS telemetry...'}
                  </p>
                </div>
                <span className="text-[10px] font-mono text-slate-400 px-2.5 py-1 rounded-full border border-white/10">
                  {overview?.agentLastSeenAt ? new Date(overview.agentLastSeenAt).toLocaleTimeString() : 'Never'}
                </span>
              </div>

              <div className="relative z-10">
                <NocAreaChart
                  points={overview?.recentSeries || []}
                  series={[
                    { key: 'totalRxBps', label: 'Download', color: '#38BDF8' },
                    { key: 'totalTxBps', label: 'Upload', color: '#FDE68A' }
                  ]}
                  valueFormatter={formatBps}
                  emptyText={isAr ? 'لا توجد قراءات بعد — شغّل سكربت MikroTik لعرض المنحنيات الحقيقية.' : 'No live samples yet — run the MikroTik script to stream real metrics.'}
                />
              </div>
            </BorderBeamCard>

            <div className="lg:col-span-4 space-y-4">
              {[
                { name: tel?.wan1Name || 'WAN 1', up: tel?.wan1Up, rx: tel?.wan1RxBps, tx: tel?.wan1TxBps, util: tel?.wan1UtilizationPct, accent: 'cyan' },
                { name: tel?.wan2Name || 'WAN 2', up: tel?.wan2Up, rx: tel?.wan2RxBps, tx: tel?.wan2TxBps, util: tel?.wan2UtilizationPct, accent: 'amber' }
              ].map((w, idx) => (
                <BorderBeamCard key={w.name} accent={w.accent} index={idx + 1} duration={8.5} interactive={false} surfaceClassName="bg-[#0B0E17] p-5 space-y-3">
                  <div className="relative z-10 flex items-center justify-between">
                    <span className="font-display font-bold text-sm text-white">{w.name}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      !connected ? 'bg-slate-500/15 text-slate-400'
                      : w.up ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-rose-500/15 text-rose-300'
                    }`}>
                      {!connected ? 'NO SIGNAL' : w.up ? 'UP' : 'DOWN'}
                    </span>
                  </div>
                  <div className="relative z-10 grid grid-cols-2 gap-2 font-mono text-xs">
                    <div className="rounded-xl bg-[#070910] p-2.5 flex items-center gap-1.5 text-sky-300">
                      <ArrowDown className="w-3.5 h-3.5" /> {connected ? formatBps(w.rx) : '—'}
                    </div>
                    <div className="rounded-xl bg-[#070910] p-2.5 flex items-center gap-1.5 text-amber-200">
                      <ArrowUp className="w-3.5 h-3.5" /> {connected ? formatBps(w.tx) : '—'}
                    </div>
                  </div>
                  <div className="relative z-10 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-sky-300 to-amber-200 transition-all duration-500" style={{ width: `${connected ? (w.util || 0) : 0}%` }} />
                  </div>
                </BorderBeamCard>
              ))}
            </div>
          </div>

          {/* Interfaces Table */}
          <div className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-white">{isAr ? 'منافذ الشبكة (Network Interfaces)' : 'Network Interfaces'}</h3>
              <span className="font-mono text-[11px] text-slate-400">{connected ? `${tel?.interfaces?.length || 0} interfaces` : 'Disconnected'}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-[#070910] text-slate-400 font-mono uppercase text-[10px]">
                  <tr>
                    <th className="px-5 py-3 text-start">Interface</th>
                    <th className="px-5 py-3 text-start">Type</th>
                    <th className="px-5 py-3 text-start">Status</th>
                    <th className="px-5 py-3 text-start">Rx Rate</th>
                    <th className="px-5 py-3 text-start">Tx Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] font-mono">
                  {connected && (tel?.interfaces || []).length > 0 ? (
                    tel.interfaces.map((iface) => (
                      <tr key={iface.name} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-3 text-white font-semibold">{iface.name}</td>
                        <td className="px-5 py-3 text-slate-400">{iface.type}</td>
                        <td className="px-5 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${iface.running ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-500/15 text-slate-400'}`}>
                            {iface.disabled ? 'DISABLED' : iface.running ? 'RUNNING' : 'IDLE'}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-sky-300">{formatBps(iface.rxBps)}</td>
                        <td className="px-5 py-3 text-amber-200">{formatBps(iface.txBps)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-slate-400 font-sans">
                        {isAr ? 'لا توجد منافذ متصلة حالياً (Disconnected).' : 'No interface telemetry available while disconnected.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: DUAL WAN INTELLIGENCE ==================== */}
      {tab === 'dual-wan' && (
        <div className="space-y-5">
          <BorderBeamCard accent="cyan" secondaryAccent="violet" dual duration={10} interactive={false} surfaceClassName="bg-[#0B0E17] p-6 space-y-4">
            <h2 className="relative z-10 font-display font-bold text-lg text-white">{isAr ? 'مقارنة أداء الخط الأول بالخط الثاني (WAN 1 vs WAN 2)' : 'Dual WAN Download Comparison'}</h2>
            <div className="relative z-10">
              <NocAreaChart
                points={overview?.recentSeries || []}
                height={240}
                series={[
                  { key: 'wan1RxBps', label: 'WAN 1 Rx', color: '#38BDF8' },
                  { key: 'wan2RxBps', label: 'WAN 2 Rx', color: '#A78BFA' }
                ]}
                valueFormatter={formatBps}
                emptyText={isAr ? 'بانتظار قراءات الخطين من سكربت MikroTik المباشر.' : 'Waiting for Dual WAN samples from your direct MikroTik push.'}
              />
            </div>
          </BorderBeamCard>

          <div className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.07] font-display font-bold text-sm text-white">
              {isAr ? 'سجل انقطاعات الخطوط ومدتها' : 'WAN Outage History'}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead className="bg-[#070910] text-slate-400 text-[10px] uppercase">
                  <tr>
                    <th className="px-5 py-3 text-start">WAN</th>
                    <th className="px-5 py-3 text-start">Started</th>
                    <th className="px-5 py-3 text-start">Ended</th>
                    <th className="px-5 py-3 text-start">Duration</th>
                    <th className="px-5 py-3 text-start">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {outages.length > 0 ? outages.map((o) => (
                    <tr key={o.id}>
                      <td className="px-5 py-3 text-white font-bold">{o.wan_name}</td>
                      <td className="px-5 py-3 text-slate-300">{new Date(o.started_at).toLocaleString()}</td>
                      <td className="px-5 py-3 text-slate-300">{o.ended_at ? new Date(o.ended_at).toLocaleString() : 'ONGOING'}</td>
                      <td className="px-5 py-3 text-amber-200">{o.duration_seconds ? formatDuration(o.duration_seconds) : '—'}</td>
                      <td className="px-5 py-3 text-slate-400 font-sans">{o.reason}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan={5} className="px-5 py-8 text-center text-slate-400 font-sans">{isAr ? 'لا توجد انقطاعات مسجّلة.' : 'No outages recorded.'}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: NETWORK INTELLIGENCE (HISTORY) ==================== */}
      {tab === 'intel' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display font-bold text-lg text-white">{isAr ? 'التحليل التاريخي وأداء الشبكة' : 'Historical Network Intelligence'}</h2>
            <div className="inline-flex gap-1 p-1 rounded-full bg-[#0B0E17] border border-white/10">
              {[{ id: 'daily', ar: 'يومي 24س', en: 'Daily' }, { id: 'weekly', ar: 'أسبوعي 7ي', en: 'Weekly' }, { id: 'monthly', ar: 'شهري 30ي', en: 'Monthly' }].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setHistoryRange(r.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${historyRange === r.id ? 'bg-white text-slate-950' : 'text-slate-400 hover:text-white'}`}
                >
                  {isAr ? r.ar : r.en}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] p-4">
              <div className="text-[11px] text-slate-400">{isAr ? 'ذروة التحميل' : 'Peak Download'}</div>
              <div className="font-mono font-bold text-xl text-sky-300 mt-1">{formatBps(historyData.summary?.peakRx || 0)}</div>
            </div>
            <div className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] p-4">
              <div className="text-[11px] text-slate-400">{isAr ? 'ذروة الرفع' : 'Peak Upload'}</div>
              <div className="font-mono font-bold text-xl text-amber-200 mt-1">{formatBps(historyData.summary?.peakTx || 0)}</div>
            </div>
            <div className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] p-4">
              <div className="text-[11px] text-slate-400">{isAr ? 'متوسط CPU' : 'Avg CPU'}</div>
              <div className="font-mono font-bold text-xl text-white mt-1">{historyData.summary?.avgCpu || 0}%</div>
            </div>
            <div className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] p-4">
              <div className="text-[11px] text-slate-400">{isAr ? 'أعلى PPPoE متصل' : 'Peak PPPoE'}</div>
              <div className="font-mono font-bold text-xl text-emerald-300 mt-1">{historyData.summary?.peakPppoe || 0}</div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2"><Cpu className="w-4 h-4 text-sky-300" /> {isAr ? 'استهلاك المعالج والصحة' : 'CPU Load & Health'}</h3>
              <NocAreaChart
                points={historyData.points}
                series={[{ key: 'cpuLoad', label: 'CPU %', color: '#38BDF8' }, { key: 'healthScore', label: 'Health %', color: '#34D399' }]}
                valueFormatter={(v) => `${Math.round(v)}%`}
              />
            </div>
            <div className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2"><HardDrive className="w-4 h-4 text-purple-300" /> {isAr ? 'مشتركو PPPoE والاتصالات' : 'PPPoE Active Trend'}</h3>
              <NocAreaChart
                points={historyData.points}
                series={[{ key: 'pppoeActive', label: 'PPPoE Online', color: '#A78BFA' }]}
                valueFormatter={(v) => String(Math.round(v))}
              />
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: SMART ALERTS ==================== */}
      {tab === 'alerts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {[{ id: 'all', ar: 'الكل', en: 'All' }, { id: 'open', ar: 'نشطة', en: 'Active' }, { id: 'resolved', ar: 'محلولة', en: 'Resolved' }].map((f) => (
                <button key={f.id} type="button" onClick={() => setAlertFilter(f.id)} className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border ${alertFilter === f.id ? 'bg-white text-slate-950 border-white' : 'border-white/15 text-slate-300'}`}>
                  {isAr ? f.ar : f.en}
                </button>
              ))}
            </div>
            {busyMsg && <span className="text-xs text-emerald-300">{busyMsg}</span>}
          </div>

          <div className="space-y-2.5">
            {filteredAlerts.length > 0 ? filteredAlerts.map((a) => (
              <div key={a.id} className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${a.severity === 'critical' ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-200'}`}>
                      {a.severity}
                    </span>
                    <span className="text-sm font-bold text-white">{isAr ? a.title_ar : a.title_en}</span>
                    {a.resolved_at && <span className="text-[10px] text-emerald-400 font-semibold">✓ Resolved</span>}
                  </div>
                  <div className="text-xs text-slate-400">{a.detail} • <span className="font-mono">{new Date(a.created_at).toLocaleString()}</span></div>
                </div>
                {!a.acknowledged && (
                  <button type="button" onClick={() => handleAckAlert(a.id)} className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold shrink-0">
                    {isAr ? 'تأكيد الاستلام' : 'Acknowledge'}
                  </button>
                )}
              </div>
            )) : (
              <div className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] p-8 text-center text-xs text-slate-400">
                {isAr ? 'لا توجد تنبيهات مطابقة حالياً.' : 'No alerts matching this filter.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 5: AUDIT LOG ==================== */}
      {tab === 'audit' && (
        <div className="rounded-2xl bg-[#0B0E17] border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.07] font-display font-bold text-sm text-white">
            {isAr ? 'سجل الدخول والخروج ومحاولات الوصول' : 'ISP Security Audit Log'}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead className="bg-[#070910] text-slate-400 text-[10px] uppercase">
                <tr>
                  <th className="px-5 py-3 text-start">Time</th>
                  <th className="px-5 py-3 text-start">User</th>
                  <th className="px-5 py-3 text-start">Action</th>
                  <th className="px-5 py-3 text-start">IP</th>
                  <th className="px-5 py-3 text-start">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-5 py-3 text-slate-400 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="px-5 py-3 text-white">{l.username}</td>
                    <td className="px-5 py-3 text-cyan-300">{l.action}</td>
                    <td className="px-5 py-3 text-slate-400">{l.ip_address}</td>
                    <td className="px-5 py-3 text-slate-300 font-sans">{l.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 6: DIRECT ROUTEROS 7.24.6 SCRIPT & SECURITY ==================== */}
      {tab === 'settings' && (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Direct MikroTik HTTPS POST Script Generator */}
          <div className="lg:col-span-8 rounded-2xl bg-[#0B0E17] border border-white/[0.08] p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display font-bold text-lg text-white">
                {isAr ? 'الربط المباشر مع MikroTik RB2011 (RouterOS 7.24.6)' : 'Direct MikroTik RB2011 HTTPS POST (RouterOS 7.24.6)'}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {isAr
                  ? 'بدون أي Local Agent أو حاسبة شغّالة! الراوتر نفسه يرسل البيانات مباشرة إلى Render عبر HTTPS POST موثّق بشهادة TLS وتوكن سري — مع بقاء كل منافذ الإدارة مغلقة.'
                  : 'Zero local agent required! Your RB2011 pushes read-only telemetry directly via outbound HTTPS POST with TLS verification and Bearer token.'}
              </p>
            </div>

            {/* Connection Config Inputs */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-slate-300">{isAr ? 'رابط الاستقبال (HTTPS POST)' : 'HTTPS Ingest Endpoint'}</label>
                <input dir="ltr" value={cfgUrl} onChange={(e) => setCfgUrl(e.target.value)} className="w-full rounded-xl bg-[#070910] border border-white/15 px-3 py-2 font-mono text-white" />
              </div>
              <div className="space-y-1">
                <label className="text-slate-300">{isAr ? 'هوية الراوتر (Router ID)' : 'Router ID'}</label>
                <input dir="ltr" value={cfgRouterId} onChange={(e) => setCfgRouterId(e.target.value)} className="w-full rounded-xl bg-[#070910] border border-white/15 px-3 py-2 font-mono text-white" />
              </div>
              <div className="space-y-1">
                <label className="text-slate-300">WAN 1 Interface</label>
                <input dir="ltr" value={cfgWan1} onChange={(e) => setCfgWan1(e.target.value)} className="w-full rounded-xl bg-[#070910] border border-white/15 px-3 py-2 font-mono text-white" />
              </div>
              <div className="space-y-1">
                <label className="text-slate-300">WAN 2 Interface</label>
                <input dir="ltr" value={cfgWan2} onChange={(e) => setCfgWan2(e.target.value)} className="w-full rounded-xl bg-[#070910] border border-white/15 px-3 py-2 font-mono text-white" />
              </div>
              <div className="space-y-1">
                <label className="text-slate-300">{isAr ? 'فترة الإرسال (Scheduler)' : 'Push Interval'}</label>
                <select value={cfgInterval} onChange={(e) => setCfgInterval(Number(e.target.value))} className="w-full rounded-xl bg-[#070910] border border-white/15 px-3 py-2 font-mono text-white">
                  <option value={10}>10s</option>
                  <option value={15}>15s</option>
                  <option value={30}>30s</option>
                  <option value={60}>60s</option>
                  <option value={120}>120s</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-slate-300">WAN 1 Cap (Mbps)</label>
                <input dir="ltr" type="number" min="1" value={cfgWan1Cap} onChange={(e) => setCfgWan1Cap(e.target.value)} className="w-full rounded-xl bg-[#070910] border border-white/15 px-3 py-2 font-mono text-white" />
              </div>
              <div className="space-y-1">
                <label className="text-slate-300">WAN 2 Cap (Mbps)</label>
                <input dir="ltr" type="number" min="1" value={cfgWan2Cap} onChange={(e) => setCfgWan2Cap(e.target.value)} className="w-full rounded-xl bg-[#070910] border border-white/15 px-3 py-2 font-mono text-white" />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-amber-200 font-semibold">
                  {isAr ? 'استبدل PASTE_YOUR_ISP_AGENT_TOKEN بقيمة ISP_AGENT_TOKEN المضبوطة على Render:' : 'Replace PASTE_YOUR_ISP_AGENT_TOKEN with your Render ISP_AGENT_TOKEN:'}
                </span>
                <div className="flex gap-2">
                  <button type="button" onClick={copyRosCommands} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-slate-950 font-bold">
                    {copiedCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCmd ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ السكربت' : 'Copy Script')}</span>
                  </button>
                  <button type="button" onClick={downloadRosScript} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 font-semibold">
                    <Download className="w-3.5 h-3.5" />
                    <span>.rsc</span>
                  </button>
                </div>
              </div>
              <pre dir="ltr" className="rounded-xl bg-[#070910] border border-white/10 p-4 font-mono text-[11px] text-cyan-100 overflow-x-auto max-h-[340px] leading-relaxed">
                {generatedScript}
              </pre>
            </div>

            <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2 pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {isAr
                  ? 'المتغيرات على Render: ISP_ADMIN_USERNAME, ISP_ADMIN_PASSWORD, ISP_AGENT_TOKEN (اختياري: ISP_ROUTER_ID لتقييد هوية الراوتر).'
                  : 'Render env vars: ISP_ADMIN_USERNAME, ISP_ADMIN_PASSWORD, ISP_AGENT_TOKEN (optional: ISP_ROUTER_ID to pin router identity).'}
              </span>
            </div>
          </div>

          {/* Change Password (bcrypt + revoke other sessions) */}
          <form onSubmit={handleChangePassword} className="lg:col-span-4 rounded-2xl bg-[#0B0E17] border border-white/[0.08] p-6 space-y-4 self-start">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-amber-300" />
              <h2 className="font-display font-bold text-lg text-white">{isAr ? 'تغيير كلمة مرور ISP' : 'Change ISP Password'}</h2>
            </div>
            <p className="text-xs text-slate-400">
              {isAr
                ? 'تُشفّر كلمة المرور بـ bcrypt وتُغلق تلقائياً جميع الجلسات الأخرى المفتوحة لهذا الحساب.'
                : 'Stored strictly as a bcrypt hash. Updating revokes all other active sessions for your account.'}
            </p>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">{isAr ? 'كلمة المرور الحالية' : 'Current Password'}</label>
              <input dir="ltr" type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} className="w-full rounded-xl bg-[#070910] border border-white/15 px-3.5 py-2.5 text-sm font-mono text-white" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">{isAr ? 'كلمة المرور الجديدة (10 أحرف فأكثر)' : 'New Password (min 10 chars)'}</label>
              <input dir="ltr" type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} className="w-full rounded-xl bg-[#070910] border border-white/15 px-3.5 py-2.5 text-sm font-mono text-white" />
            </div>
            {pwMsg.text && (
              <div className={`rounded-xl p-3 text-xs border flex items-center gap-2 ${pwMsg.type === 'ok' ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-300' : 'bg-rose-500/10 border-rose-400/35 text-rose-300'}`}>
                {pwMsg.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                <span>{pwMsg.text}</span>
              </div>
            )}
            <button type="submit" disabled={pwBusy || !curPass || newPass.length < 10} className="w-full py-2.5 rounded-xl bg-white text-slate-950 font-bold text-xs sm:text-sm disabled:opacity-45 inline-flex items-center justify-center gap-2">
              {pwBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isAr ? 'تحديث كلمة المرور' : 'Update Password'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

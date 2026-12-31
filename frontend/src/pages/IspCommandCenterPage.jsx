import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Server,
  Activity,
  Radio,
  Search,
  Waves,
  ShieldAlert,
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
  Loader2,
  KeyRound,
  Users,
  Gauge,
  Bell,
  ScrollText,
  BarChart3,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  MikroTikRackHeroCard,
  ServerHealthStatusCard,
  DualWanPeaksAndBalanceCard,
  AllEthernetsLivePanel,
  NocAreaChart,
  formatBps
} from '../components/IspCharts';
import {
  IspSectorHealthView,
  IspDiagnosisClientsView,
  IspSpectrumRollbackView,
  IspCyberDefenseWanView
} from '../components/IspSectorViews';
import { BorderBeamCard } from '../components/BorderBeamCard';

const DEFAULT_INTERVAL_SEC = 30;

function buildRouterOsScript({ endpointUrl, routerId, wan1, wan2, wan1CapMbps, wan2CapMbps, intervalSec }) {
  const safeUrl = String(endpointUrl || 'https://cyber-shield-ai-hdd0.onrender.com/api/isp/ingest').trim().replace(/"/g, '');
  const safeId = String(routerId || 'RB2011-MAIN').trim().replace(/"/g, '');
  const w1 = String(wan1 || 'ether1').trim().replace(/"/g, '');
  const w2 = String(wan2 || 'ether3').trim().replace(/"/g, '');
  const w1Cap = Math.max(1, Number(wan1CapMbps) || 100) * 1000000;
  const w2Cap = Math.max(1, Number(wan2CapMbps) || 100) * 1000000;
  const iv = Math.max(10, Number(intervalSec) || 30);

  return `/certificate/settings set builtin-trust-anchors=trusted
/system script remove [find name="cybershield-isp-push"]
/system scheduler remove [find name="cybershield-isp-sched"]
:global csBusy false
/system script add name="cybershield-isp-push" policy=read,test dont-require-permissions=yes source={
  :global csBusy
  :if ($csBusy = true) do={ :return }
  :set csBusy true
  :do {
  :global csPingTick
  :global csW1Ping
  :global csW1Loss
  :global csW2Ping
  :global csW2Loss
  :if ([:typeof $csPingTick] != "num") do={ :set csPingTick 0 }
  :if ([:typeof $csW1Ping] != "num") do={ :set csW1Ping 0 }
  :if ([:typeof $csW1Loss] != "num") do={ :set csW1Loss 0 }
  :if ([:typeof $csW2Ping] != "num") do={ :set csW2Ping 0 }
  :if ([:typeof $csW2Loss] != "num") do={ :set csW2Loss 0 }
  :local ingestUrl "${safeUrl}"
  :local apiToken "PASTE_YOUR_ISP_AGENT_TOKEN"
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
  :local hddTotal ($res->"total-hdd-space")
  :local hddFree ($res->"free-hdd-space")
  :local uptimeStr [:tostr ($res->"uptime")]
  :local rosVer [:tostr ($res->"version")]
  :local board [:tostr ($res->"board-name")]
  :local ident [:tostr [/system identity get name]]
  :local voltage ""
  :local temp ""
  :do {
    :local vId [/system health find where name="voltage"]
    :if ([:len $vId] > 0) do={ :set voltage [:tostr [/system health get $vId value]] }
    :local tId [/system health find where name="temperature"]
    :if ([:len $tId] > 0) do={ :set temp [:tostr [/system health get $tId value]] }
  } on-error={}
  :local pppActive [/ppp active print count-only]
  :local pppTotal [/ppp secret print count-only]
  :local fwConn [/ip firewall connection print count-only]
  :local qCount [/queue simple print count-only]
  :local nowDate [:tostr [/system clock get date]]
  :local nowTime [:tostr [/system clock get time]]
  :local rnd [:rndnum from=100000 to=999999]
  :local nonce ($routerId . "-" . $nowDate . "-" . $nowTime . "-" . $rnd)
  :local w1Up false
  :local w1RxByte 0
  :local w1TxByte 0
  :local w1Id [/interface find where name=$wan1Name]
  :if ([:len $w1Id] > 0) do={
    :set w1Up [/interface get $w1Id running]
    :set w1RxByte [/interface get $w1Id rx-byte]
    :set w1TxByte [/interface get $w1Id tx-byte]
  }
  :local w2Up false
  :local w2RxByte 0
  :local w2TxByte 0
  :local w2Id [/interface find where name=$wan2Name]
  :if ([:len $w2Id] > 0) do={
    :set w2Up [/interface get $w2Id running]
    :set w2RxByte [/interface get $w2Id rx-byte]
    :set w2TxByte [/interface get $w2Id tx-byte]
  }
  :if (($csPingTick % 3) = 0) do={
    :do {
      :local rx1 [/ping 1.1.1.1 interface=$wan1Name count=2 interval=150ms]
      :set csW1Loss (((2 - $rx1) * 100) / 2)
      :if ($rx1 > 0) do={
        /tool flood-ping 1.1.1.1 count=2 size=56 do={
          :local p1 [:tonum ($"avg-rtt")]
          :if ([:typeof $p1] = "num") do={ :set csW1Ping $p1 }
        }
      }
    } on-error={ :set csW1Loss 100 }
    :do {
      :local rx2 [/ping 8.8.8.8 interface=$wan2Name count=2 interval=150ms]
      :set csW2Loss (((2 - $rx2) * 100) / 2)
      :if ($rx2 > 0) do={
        /tool flood-ping 8.8.8.8 count=2 size=56 do={
          :local p2 [:tonum ($"avg-rtt")]
          :if ([:typeof $p2] = "num") do={ :set csW2Ping $p2 }
        }
      }
    } on-error={ :set csW2Loss 100 }
  }
  :set csPingTick ($csPingTick + 1)
  :local ifaceJson "["
  :local first true
  :local count 0
  :foreach i in=[/interface find where type="ether" or type="sfp" or type="bridge" or type="pppoe-out" or type="vlan"] do={
    :if ($count < 24) do={
      :local n [:tostr [/interface get $i name]]
      :local t [:tostr [/interface get $i type]]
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
      :set ifaceJson ($ifaceJson . "{\\"name\\":\\"" . $n . "\\",\\"type\\":\\"" . $t . "\\",")
      :set ifaceJson ($ifaceJson . "\\"running\\":" . $r . ",\\"disabled\\":" . $d . ",")
      :set ifaceJson ($ifaceJson . "\\"rxBytes\\":" . $rb . ",\\"txBytes\\":" . $tb . "}")
      :set count ($count + 1)
    }
  }
  :set ifaceJson ($ifaceJson . "]")
  :local pppJson "["
  :local pFirst true
  :local pCnt 0
  :foreach u in=[/ppp active find] do={
    :if ($pCnt < 60) do={
      :local un [:tostr [/ppp active get $u name]]
      :local uip [:tostr [/ppp active get $u address]]
      :local ucid [:tostr [/ppp active get $u caller-id]]
      :local uup [:tostr [/ppp active get $u uptime]]
      :if (!$pFirst) do={ :set pppJson ($pppJson . ",") }
      :set pFirst false
      :set pppJson ($pppJson . "{\\"name\\":\\"" . $un . "\\",\\"ip\\":\\"" . $uip . "\\",")
      :set pppJson ($pppJson . "\\"callerId\\":\\"" . $ucid . "\\",\\"uptime\\":\\"" . $uup . "\\"}")
      :set pCnt ($pCnt + 1)
    }
  }
  :set pppJson ($pppJson . "]")
  :local topJson "["
  :local qFirst true
  :local qCnt 0
  :foreach pi in=[/interface find where type="pppoe-in" and running=yes] do={
    :if ($qCnt < 40) do={
      :local pn [:tostr [/interface get $pi name]]
      :local prx [/interface get $pi tx-byte]
      :local ptx [/interface get $pi rx-byte]
      :if ([:len $prx] = 0) do={ :set prx 0 }
      :if ([:len $ptx] = 0) do={ :set ptx 0 }
      :if (!$qFirst) do={ :set topJson ($topJson . ",") }
      :set qFirst false
      :set topJson ($topJson . "{\\"name\\":\\"" . $pn . "\\",\\"rxBytes\\":" . $prx . ",\\"txBytes\\":" . $ptx . "}")
      :set qCnt ($qCnt + 1)
    }
  }
  :set topJson ($topJson . "]")
  :local blkJson "["
  :local bFirst true
  :local bCnt 0
  :foreach b in=[/ip firewall address-list find where list~"block|black|ddos|brute|drop"] do={
    :if ($bCnt < 20) do={
      :local bip [:tostr [/ip firewall address-list get $b address]]
      :local bl [:tostr [/ip firewall address-list get $b list]]
      :if (!$bFirst) do={ :set blkJson ($blkJson . ",") }
      :set bFirst false
      :set blkJson ($blkJson . "{\\"ip\\":\\"" . $bip . "\\",\\"list\\":\\"" . $bl . "\\"}")
      :set bCnt ($bCnt + 1)
    }
  }
  :set blkJson ($blkJson . "]")
  :local failJson "["
  :local fFirst true
  :local fCnt 0
  :do {
    :foreach lg in=[/log find where message~"login failure"] do={
      :if ($fCnt < 12) do={
        :local lt [:tostr [/log get $lg time]]
        :local ltp [:tostr [/log get $lg topics]]
        :local lm [:tostr [/log get $lg message]]
        :if (([:typeof [:find $lm "\\""]] = "nil") and ([:typeof [:find $lm "\\\\"]] = "nil")) do={
          :if (!$fFirst) do={ :set failJson ($failJson . ",") }
          :set fFirst false
          :set failJson ($failJson . "{\\"time\\":\\"" . $lt . "\\",\\"service\\":\\"" . $ltp . "\\",\\"message\\":\\"" . $lm . "\\"}")
          :set fCnt ($fCnt + 1)
        }
      }
    }
  } on-error={}
  :set failJson ($failJson . "]")
  :local json ("{\\"routerId\\":\\"" . $routerId . "\\",\\"nonce\\":\\"" . $nonce . "\\",")
  :set json ($json . "\\"intervalSeconds\\":" . $pushInterval . ",")
  :set json ($json . "\\"routerInfo\\":{\\"model\\":\\"MikroTik RB2011\\",\\"boardName\\":\\"" . $board . "\\",")
  :set json ($json . "\\"routerOsVersion\\":\\"RouterOS " . $rosVer . "\\",\\"identity\\":\\"" . $ident . "\\"},")
  :set json ($json . "\\"cpuLoad\\":" . $cpuLoad . ",\\"ramTotalBytes\\":" . $ramTotal . ",\\"ramFreeBytes\\":" . $ramFree . ",")
  :set json ($json . "\\"uptimeText\\":\\"" . $uptimeStr . "\\",\\"pppoeActive\\":" . $pppActive . ",\\"pppoeTotal\\":" . $pppTotal . ",")
  :set json ($json . "\\"activeConnections\\":" . $fwConn . ",")
  :set json ($json . "\\"hardware\\":{\\"voltage\\":\\"" . $voltage . "\\",\\"temperature\\":\\"" . $temp . "\\",")
  :set json ($json . "\\"storageTotalBytes\\":" . $hddTotal . ",\\"storageFreeBytes\\":" . $hddFree . ",\\"queuesCount\\":" . $qCount . "},")
  :set json ($json . "\\"wan1\\":{\\"name\\":\\"" . $wan1Name . "\\",\\"up\\":" . $w1Up . ",\\"rxBytes\\":" . $w1RxByte . ",")
  :set json ($json . "\\"txBytes\\":" . $w1TxByte . ",\\"pingMs\\":" . $csW1Ping . ",\\"lossPct\\":" . $csW1Loss . ",\\"capacityBps\\":" . $wan1Cap . "},")
  :set json ($json . "\\"wan2\\":{\\"name\\":\\"" . $wan2Name . "\\",\\"up\\":" . $w2Up . ",\\"rxBytes\\":" . $w2RxByte . ",")
  :set json ($json . "\\"txBytes\\":" . $w2TxByte . ",\\"pingMs\\":" . $csW2Ping . ",\\"lossPct\\":" . $csW2Loss . ",\\"capacityBps\\":" . $wan2Cap . "},")
  :set json ($json . "\\"interfaces\\":" . $ifaceJson . ",\\"pppoeUsers\\":" . $pppJson . ",")
  :set json ($json . "\\"topConsumers\\":" . $topJson . ",\\"cyberDefense\\":{\\"blockedIps\\":" . $blkJson . ",\\"failedLogins\\":" . $failJson . "}}")
  :local hdrs {"Content-Type: application/json"; ("Authorization: Bearer " . $apiToken)}
  /tool fetch mode=https check-certificate=yes http-method=post http-header-field=$hdrs http-data=$json url=$ingestUrl output=none
  } on-error={}
  :set csBusy false
}
/system scheduler add name="cybershield-isp-sched" start-time=startup interval=${iv}s on-event="cybershield-isp-push" comment="CYBER SHIELD ISP Low-CPU Push"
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

  // NOC dashboard state (5 ultra-clean executive tabs + focused sub-views)
  const [tab, setTab] = useState('overview'); // overview | sectors | cyber | logs | settings
  const [overviewSub, setOverviewSub] = useState('subscribers'); // subscribers | ports | history
  const [sectorSubView, setSectorSubView] = useState('list'); // list | diagnosis | spectrum
  const [logsSub, setLogsSub] = useState('alerts'); // alerts | audit
  const [settingsSub, setSettingsSub] = useState('router'); // router | security
  const [showAdvScript, setShowAdvScript] = useState(false);
  const [showRawScript, setShowRawScript] = useState(false);
  const [wsLive, setWsLive] = useState(false);
  const [overview, setOverview] = useState(null);
  const [sectorsData, setSectorsData] = useState({ sectors: [], towers: [], summary: {}, changes: [], blacklist: [] });
  const [selectedSectorId, setSelectedSectorId] = useState('');
  const [historyRange, setHistoryRange] = useState('daily');
  const [historyData, setHistoryData] = useState({ points: [], summary: {} });
  const [auditLogs, setAuditLogs] = useState([]);
  const [pppQuery, setPppQuery] = useState('');
  const [onlyFlapping, setOnlyFlapping] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [tgTesting, setTgTesting] = useState(false);
  const [tgFeedback, setTgFeedback] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Direct MikroTik RouterOS 7.24.6 Script Generator state (ether1 & ether3 ONLY — NO ether2!)
  const [cfgUrl, setCfgUrl] = useState(() => `${window.location.origin}/api/isp/ingest`);
  const [cfgRouterId, setCfgRouterId] = useState('RB2011-MAIN');
  const [cfgWan1, setCfgWan1] = useState('ether1');
  const [cfgWan2, setCfgWan2] = useState('ether3');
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

  const flashToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? '' : cur)), 4500);
  }, []);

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

  const loadSectors = useCallback(async () => {
    const res = await ispFetch('/api/isp/sectors');
    if (res.ok) {
      const json = await res.json();
      setSectorsData(json);
      setSelectedSectorId((prev) => prev || json.sectors?.[0]?.id || '');
    }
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

  // Load NOC & Sector data after login + smart polling fallback
  useEffect(() => {
    if (!user) return undefined;
    loadOverview();
    loadSectors();
    loadHistory(historyRange);
    loadAudit();
    const poll = setInterval(() => {
      loadOverview();
      loadSectors();
    }, 15000);
    return () => clearInterval(poll);
  }, [user, loadOverview, loadSectors, loadHistory, loadAudit, historyRange]);

  // Lockout countdown timer
  useEffect(() => {
    if (lockoutSec <= 0) return undefined;
    const t = setInterval(() => setLockoutSec((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(t);
  }, [lockoutSec]);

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
    setSectorsData({ sectors: [], towers: [], summary: {}, changes: [], blacklist: [] });
    setAuditLogs([]);
    setPassword('');
    if (reason === 'idle') {
      setLoginError(isAr ? 'تم تسجيل الخروج تلقائياً بعد فترة خمول لحماية الشبكة.' : 'Signed out automatically due to inactivity.');
    }
  }, [isAr]);

  // Client-side idle inactivity watcher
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

  // 1-second live heartbeat ticker for "updated Xs ago"
  useEffect(() => {
    if (!user) return undefined;
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [user]);

  // Live authenticated WebSocket stream (/ws/isp-live)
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
              const nextPpp = msg.pppoeUsers ?? base.pppoeUsers ?? [];
              const prevP = base.peaks;
              const incP = msg.peaks;
              const mergedP = incP && prevP && prevP.monthKey === incP.monthKey
                ? {
                    ...incP,
                    wan1PeakRxBps: Math.max(prevP.wan1PeakRxBps || 0, incP.wan1PeakRxBps || 0),
                    wan1PeakTxBps: Math.max(prevP.wan1PeakTxBps || 0, incP.wan1PeakTxBps || 0),
                    wan1PeakAt: (incP.wan1PeakRxBps || 0) >= (prevP.wan1PeakRxBps || 0) ? (incP.wan1PeakAt || prevP.wan1PeakAt) : prevP.wan1PeakAt,
                    wan2PeakRxBps: Math.max(prevP.wan2PeakRxBps || 0, incP.wan2PeakRxBps || 0),
                    wan2PeakTxBps: Math.max(prevP.wan2PeakTxBps || 0, incP.wan2PeakTxBps || 0),
                    wan2PeakAt: (incP.wan2PeakRxBps || 0) >= (prevP.wan2PeakRxBps || 0) ? (incP.wan2PeakAt || prevP.wan2PeakAt) : prevP.wan2PeakAt,
                    totalPeakRxBps: Math.max(prevP.totalPeakRxBps || 0, incP.totalPeakRxBps || 0),
                    totalPeakTxBps: Math.max(prevP.totalPeakTxBps || 0, incP.totalPeakTxBps || 0),
                    totalPeakAt: (incP.totalPeakRxBps || 0) >= (prevP.totalPeakRxBps || 0) ? (incP.totalPeakAt || prevP.totalPeakAt) : prevP.totalPeakAt,
                    peakPppoeActive: Math.max(prevP.peakPppoeActive || 0, incP.peakPppoeActive || 0),
                    peakCpuLoad: Math.max(prevP.peakCpuLoad || 0, incP.peakCpuLoad || 0)
                  }
                : (incP ?? prevP);
              return {
                ...base,
                connected: true,
                status: 'connected',
                agentInfo: msg.agentInfo || base.agentInfo,
                telemetry: msg.sample,
                peaks: mergedP,
                monthCycle: msg.monthCycle ?? base.monthCycle,
                pppoeUsers: nextPpp,
                pppoeEvents: msg.pppoeEvents ?? base.pppoeEvents ?? [],
                flappingUsers: nextPpp.filter((u) => u.flapping),
                topConsumers: msg.topConsumers ?? base.topConsumers ?? [],
                hardware: msg.hardware ?? base.hardware ?? null,
                cyberDefense: msg.cyberDefense ?? base.cyberDefense,
                agentLastSeenAt: msg.sample.recordedAt,
                lastSeen: msg.sample.recordedAt,
                recentSeries: nextSeries
              };
            });
          } else if (msg.type === 'isp_sectors_update' || msg.type === 'isp_sector_change') {
            loadSectors();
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
  }, [user, loadOverview, loadSectors]);

  // Actions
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
      setPwMsg({ type: 'ok', text: isAr ? 'تم تحديث كلمة المرور بـ bcrypt وإلغاء الجلسات الأخرى.' : 'Password updated (bcrypt) and other sessions revoked.' });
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
    const res = await ispFetch(`/api/isp/alerts/${id}/ack`, { method: 'POST' });
    if (res.ok) {
      flashToast(isAr ? 'تم تأكيد استلام التنبيه.' : 'Alert acknowledged.');
      loadOverview();
    }
  };

  const handleAddSector = async (payload) => {
    const res = await ispFetch('/api/isp/sectors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = json.error || (isAr ? 'تعذر حفظ السكتر، تحقق من البيانات.' : 'Failed to save sector.');
      flashToast(msg);
      throw new Error(msg);
    }
    flashToast(isAr ? '✓ تم حفظ البرج والسكتر بنجاح.' : '✓ Tower & sector saved.');
    await loadSectors();
    return true;
  };

  const handleDeleteSector = async (id) => {
    const res = await ispFetch(`/api/isp/sectors/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      flashToast(isAr ? 'تم حذف السكتر.' : 'Sector removed.');
      await loadSectors();
    }
  };

  const handleApplySectorAction = async (sectorId, actionType, newValue, autoRollback = true) => {
    setActionBusy(true);
    try {
      const res = await ispFetch(`/api/isp/sectors/${encodeURIComponent(sectorId)}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionType, newValue, autoRollback })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Apply failed');
      flashToast(
        isAr
          ? `تمت جدولة الأمر الآمن (${json.commandText}) ${json.backupTaken ? 'مع نسخة احتياطية تلقائية.' : ''}`
          : `Queued safe command: ${json.commandText}`
      );
      await loadSectors();
      await loadAudit();
    } catch (err) {
      flashToast(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleManualRollback = async (changeId) => {
    setActionBusy(true);
    try {
      const res = await ispFetch(`/api/isp/sectors/changes/${changeId}/rollback`, { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Rollback failed');
      flashToast(isAr ? 'تم التراجع اليدوي بلمسة واحدة وإعادة القيمة السابقة.' : 'Manual rollback queued.');
      await loadSectors();
      await loadAudit();
    } catch (err) {
      flashToast(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRemoveBlacklist = async (sectorId, freq) => {
    const res = await ispFetch(`/api/isp/sectors/${encodeURIComponent(sectorId)}/blacklist/${freq}`, { method: 'DELETE' });
    if (res.ok) {
      flashToast(isAr ? `تمت إزالة التردد ${freq} MHz من القائمة السوداء.` : `Removed ${freq} MHz from blacklist.`);
      await loadSectors();
    }
  };

  const handleRequestSpectrumScan = async (sectorId) => {
    setActionBusy(true);
    try {
      const res = await ispFetch(`/api/isp/sectors/${encodeURIComponent(sectorId)}/scan-request`, { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Scan request failed');
      flashToast(isAr ? `✓ تمت جدولة فحص الطيف للسكتر (${json.command})` : `✓ Spectrum scan queued: ${json.command}`);
      await loadAudit();
    } catch (err) {
      flashToast(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleTestTelegram = async () => {
    setTgTesting(true);
    setTgFeedback('');
    try {
      const res = await ispFetch('/api/isp/telegram/test', { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      setTgFeedback(
        json.ok
          ? (isAr ? '✓ تم إرسال إشعار الاختبار بنجاح إلى تيليغرام.' : '✓ Test NOC alert sent to Telegram.')
          : (isAr ? `لم يُرسل: ${json.result?.reason || json.error || 'تحقق من متغيرات Render'}` : `Not sent: ${json.result?.reason || json.error}`)
      );
      await loadOverview();
    } finally {
      setTgTesting(false);
    }
  };

  const copyRosCommands = async () => {
    try {
      await navigator.clipboard.writeText(generatedScript);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore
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

  const pppoeUsers = useMemo(() => overview?.pppoeUsers || [], [overview]);
  const filteredPppoeUsers = useMemo(() => {
    const q = pppQuery.trim().toLowerCase();
    return pppoeUsers.filter((u) => {
      if (onlyFlapping && !u.flapping) return false;
      if (!q) return true;
      return (
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.ip || '').toLowerCase().includes(q) ||
        String(u.callerId || '').toLowerCase().includes(q)
      );
    });
  }, [pppoeUsers, pppQuery, onlyFlapping]);

  if (authChecking) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center gap-2 text-sm text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-[#38D9FF]" />
        <span>{isAr ? 'جاري التحقق من جلسة ISP الآمنة...' : 'Verifying secure ISP session...'}</span>
      </div>
    );
  }

  // ==================== SECURE LOGIN GATE ====================
  if (!user) {
    return (
      <div dir={isAr ? 'rtl' : 'ltr'} className="max-w-md mx-auto py-10 px-2">
        <BorderBeamCard
          accent="cyan"
          secondaryAccent="amber"
          dual
          duration={9.5}
          radius="lg"
          interactive={false}
          className="shadow-2xl"
          surfaceClassName="bg-[#071019] p-7 sm:p-8 space-y-6"
        >
          <div className="relative z-10 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#38D9FF]/10 border border-[#38D9FF]/35 flex items-center justify-center">
              <Server className="w-7 h-7 text-[#38D9FF]" />
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-[#38D9FF]">
                CYBER SHIELD • ISP NOC & CYBER DEFENSE
              </div>
              <h1 className="font-exo font-bold text-2xl text-white mt-1">
                {isAr ? 'بوابة مراقبة MikroTik والسكترات' : 'MikroTik NOC & Sector Defense'}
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
              <label className="text-xs font-semibold text-[#C9D6DF]">{isAr ? 'اسم المستخدم' : 'Username'}</label>
              <input
                dir="ltr"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="isp_admin"
                className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-[#38D9FF]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#C9D6DF]">{isAr ? 'كلمة المرور' : 'Password'}</label>
              <input
                dir="ltr"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-[#38D9FF]"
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
              className="w-full py-3 rounded-xl bg-[#38D9FF] text-slate-950 hover:bg-cyan-300 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-45 transition-colors"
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
            <span>{isAr ? 'مراقبة شبكات وأمن سيبراني وتشخيص سكترات ذكي' : 'NOC Telemetry, Sector Self-Healing & Read-Only Cyber Defense'}</span>
          </div>
        </BorderBeamCard>
      </div>
    );
  }

  const connected = Boolean(overview?.connected);
  const connStatus = overview?.status || (connected ? 'connected' : 'disconnected');
  const lastSeenIso = overview?.lastSeen || overview?.agentLastSeenAt || null;
  const tel = overview?.telemetry || null;
  const info = overview?.agentInfo || { model: 'MikroTik RB2011', routerOsVersion: 'RouterOS 7.24.6' };
  const alerts = overview?.alerts || [];
  const openAlerts = alerts.filter((a) => !a.resolved_at);
  const topConsumers = overview?.topConsumers || [];
  const flappingCount = (overview?.flappingUsers || []).length;
  const secSummary = sectorsData?.summary || overview?.sectorsSummary || {};

  const downloadNocReport = () => {
    const report = {
      generatedAt: new Date().toISOString(),
      router: info,
      status: connStatus,
      telemetry: tel,
      peaks: overview?.peaks,
      monthCycle: overview?.monthCycle,
      hardware: overview?.hardware,
      cyberDefense: overview?.cyberDefense,
      pppoeActiveCount: pppoeUsers.length,
      flappingCount
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cybershield-isp-noc-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const secSinceLast = lastSeenIso ? Math.max(0, Math.floor((nowTick - Date.parse(lastSeenIso)) / 1000)) : null;

  const tabs = [
    { id: 'overview', icon: Activity, ar: 'القيادة المباشرة', en: 'Overview' },
    { id: 'sectors', icon: Radio, ar: `السكترات (${secSummary.total || 0})`, en: `Sectors (${secSummary.total || 0})` },
    { id: 'cyber', icon: ShieldAlert, ar: 'الدفاع وether1/3', en: 'Defense & WAN' },
    { id: 'logs', icon: Bell, ar: `التنبيهات (${openAlerts.length})`, en: `Alerts (${openAlerts.length})` },
    { id: 'settings', icon: Settings, ar: 'الربط والأمان', en: 'Setup & Security' }
  ];

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="max-w-[1360px] mx-auto space-y-5 pb-12 text-white">
      {/* Ultra-Clean Executive CYBER SHIELD ISP Header */}
      <header className="isp-noc-surface rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#071019] border border-[#38D9FF]/30 flex items-center justify-center shrink-0">
              <Server className={`w-5 h-5 ${connected ? 'text-[#38D9FF]' : 'text-slate-400'}`} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-exo font-bold text-lg sm:text-xl text-white truncate">
                  {info.model}
                </h1>
                <span className="text-xs font-mono text-slate-400 hidden sm:inline">{info.routerOsVersion}</span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  connStatus === 'connected'
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                    : connStatus === 'auth_failed'
                      ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                      : 'bg-[#D97845]/15 border-[#D97845]/40 text-amber-200'
                }`}>
                  {connStatus === 'connected' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                  <span>
                    {connStatus === 'connected'
                      ? (secSinceLast !== null ? (isAr ? `مباشر • ${secSinceLast}ث` : `LIVE • ${secSinceLast}s`) : 'LIVE')
                      : connStatus === 'auth_failed'
                        ? 'AUTH FAILED'
                        : 'OFFLINE'}
                  </span>
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                CYBER SHIELD ISP NOC • {user.username} {wsLive ? '• WS' : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={downloadNocReport}
              title={isAr ? 'تصدير تقرير حالة الشبكة' : 'Export NOC Snapshot'}
              className="px-3 py-1.5 rounded-xl bg-[#071019] hover:bg-[#0E2034] border border-white/10 text-xs font-semibold inline-flex items-center gap-1.5 text-[#C9D6DF]"
            >
              <Download className="w-3.5 h-3.5 text-emerald-300" />
              <span className="hidden sm:inline">{isAr ? 'تصدير' : 'Export'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleLogout('logout')}
              className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isAr ? 'خروج' : 'Sign Out'}</span>
            </button>
          </div>
        </div>

        {/* Clean 5-Tab Navigation Bar */}
        <nav className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id === 'sectors') setSectorSubView('list');
                }}
                className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                  active
                    ? 'bg-[#38D9FF] text-slate-950 border-[#38D9FF] shadow-[0_0_22px_-8px_rgba(56,217,255,0.8)]'
                    : 'bg-[#071019] border-white/[0.07] text-[#C9D6DF] hover:border-[#38D9FF]/35 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isAr ? item.ar : item.en}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {toastMsg && (
        <div className="rounded-2xl bg-[#38D9FF]/15 border border-[#38D9FF]/40 px-4 py-3 text-xs font-bold text-cyan-100 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#38D9FF] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Honest Disconnected / Auth Failed Banner */}
      {connStatus !== 'connected' && (
        <div className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          connStatus === 'auth_failed' ? 'bg-rose-500/10 border-rose-400/45' : 'bg-[#D97845]/10 border-[#D97845]/40'
        }`}>
          <div className="flex items-center gap-3">
            {connStatus === 'auth_failed' ? <AlertTriangle className="w-5 h-5 text-rose-300 shrink-0" /> : <WifiOff className="w-5 h-5 text-[#D97845] shrink-0" />}
            <div className="text-xs sm:text-sm font-bold text-white">
              {connStatus === 'auth_failed'
                ? (overview?.lastAuthFailureReason || (isAr ? 'فشل التحقق من توكن الراوتر' : 'Router token rejected'))
                : (isAr ? 'بانتظار اتصال راوتر MikroTik RB2011 المباشر' : 'Waiting for direct MikroTik RB2011 push')}
            </div>
          </div>
          <button
            type="button"
            onClick={() => { setTab('settings'); setSettingsSub('router'); }}
            className="px-4 py-1.5 rounded-xl text-xs font-bold shrink-0 bg-[#38D9FF] text-slate-950"
          >
            {isAr ? 'ربط الراوتر' : 'Connect Router'}
          </button>
        </div>
      )}

      {/* ==================== TAB 1: CLEAN OVERVIEW ==================== */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* 0) Color-Coded Main Server Health Card (Green Excellent / Blue Moderate / Red Danger) */}
          <ServerHealthStatusCard
            connected={connected}
            telemetry={tel}
            cyberDefense={overview?.cyberDefense}
            isAr={isAr}
          />

          {/* 1) Hero Rack Card */}
          <MikroTikRackHeroCard
            connected={connected}
            telemetry={tel}
            hardware={overview?.hardware}
            agentInfo={info}
            recentSeries={overview?.recentSeries || []}
            flappingCount={flappingCount}
            isAr={isAr}
          />

          {/* 2) Monthly Peak Traffic (ether1 & ether3 + Day Counter) */}
          <DualWanPeaksAndBalanceCard
            connected={connected}
            telemetry={tel}
            peaks={overview?.peaks}
            monthCycle={overview?.monthCycle}
            isAr={isAr}
          />

          {/* 3) Focused Sub-View Switcher (Zero Vertical Clutter!) */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'subscribers', icon: Users, ar: `المشتركون وأعلى استهلاك (${pppoeUsers.length})`, en: `Subscribers & Top 10 (${pppoeUsers.length})` },
              { id: 'ports', icon: Activity, ar: `كل الإيثرات والمنافذ (${tel?.interfaces?.length || 0})`, en: `All Router Ports (${tel?.interfaces?.length || 0})` },
              { id: 'history', icon: BarChart3, ar: 'التحليل التاريخي', en: 'Historical Trend' }
            ].map((sub) => {
              const Icon = sub.icon;
              const active = overviewSub === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setOverviewSub(sub.id)}
                  className={`px-4 py-2 rounded-full text-xs font-bold border inline-flex items-center gap-2 transition-all ${
                    active
                      ? 'bg-white text-slate-950 border-white'
                      : 'bg-[#071019] border-white/10 text-[#C9D6DF] hover:border-[#38D9FF]/45 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{isAr ? sub.ar : sub.en}</span>
                </button>
              );
            })}
          </div>

          {/* Sub-View A: Live PPPoE Subscribers + Top 10 Consumers + Join/Leave Feed */}
          {overviewSub === 'subscribers' && (
            <div className="space-y-5">
              <div className="grid lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 isp-noc-surface rounded-3xl overflow-hidden flex flex-col">
                  <div className="p-5 border-b border-white/[0.07] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-exo font-bold text-base text-white flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#38D9FF]" />
                        {isAr ? 'مراقب المشتركين اللحظي (/ppp/active)' : 'Live PPPoE Subscribers'}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setOnlyFlapping((v) => !v)}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                          onlyFlapping
                            ? 'bg-[#D97845] text-slate-950 border-[#D97845]'
                            : 'bg-[#071019] border-[#D97845]/40 text-amber-200'
                        }`}
                      >
                        {isAr ? `كثيرو التقطيع (${flappingCount})` : `Flapping (${flappingCount})`}
                      </button>
                    </div>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                      <input
                        value={pppQuery}
                        onChange={(e) => setPppQuery(e.target.value)}
                        placeholder={isAr ? 'ابحث باسم المشترك أو IP أو MAC...' : 'Search username, IP, or MAC...'}
                        className="w-full rounded-xl bg-[#071019] border border-white/15 ps-9 pe-3 py-2 text-xs text-white focus:outline-none focus:border-[#38D9FF]"
                      />
                    </div>
                  </div>
                  <div className="overflow-x-auto flex-1 max-h-[360px]">
                    <table className="w-full text-xs">
                      <thead className="bg-[#071019] text-slate-400 font-mono uppercase text-[10px] sticky top-0">
                        <tr className="bg-[#071019] text-slate-400 font-mono uppercase text-[10px] sticky top-0">
                          <th className="px-4 py-2.5 text-start">{isAr ? 'المشترك' : 'User'}</th>
                          <th className="px-4 py-2.5 text-start">IP</th>
                          <th className="px-4 py-2.5 text-start">{isAr ? 'السرعة الآن' : 'Live Rate'}</th>
                          <th className="px-4 py-2.5 text-start">Uptime</th>
                          <th className="px-4 py-2.5 text-start">{isAr ? 'الحالة' : 'State'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05] font-mono">
                        {filteredPppoeUsers.length > 0 ? (
                          filteredPppoeUsers.map((u) => (
                            <tr key={`${u.name}-${u.ip}`} className="hover:bg-white/[0.02]">
                              <td className="px-4 py-2.5 text-white font-sans font-bold">{u.name}</td>
                              <td className="px-4 py-2.5 text-[#38D9FF]">{u.ip}</td>
                              <td dir="ltr" className="px-4 py-2.5 text-emerald-300 font-bold whitespace-nowrap">
                                {u.rxBps || u.txBps ? `↓ ${formatBps(u.rxBps)} • ↑ ${formatBps(u.txBps)}` : u.callerId}
                              </td>
                              <td className="px-4 py-2.5 text-slate-300">{u.uptime}</td>
                              <td className="px-4 py-2.5">
                                {u.flapping ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D97845]/25 text-amber-200 border border-[#D97845]/45">
                                    FLAPPING ({u.flaps}×)
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300">
                                    STABLE
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-400 font-sans">
                              {connected
                                ? (isAr ? 'لا توجد نتائج مطابقة.' : 'No matching subscribers.')
                                : (isAr ? 'بانتظار قائمة المشتركين من الراوتر.' : 'Awaiting live /ppp/active list.')}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 isp-noc-surface rounded-3xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-exo font-bold text-base text-white flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-[#D97845]" />
                      {isAr ? 'أعلى 10 مستهلكين للباندويث' : 'Top 10 Consumers'}
                    </h2>
                    <span className="text-[10px] font-mono text-[#38D9FF]">{topConsumers.length}/10</span>
                  </div>
                  {topConsumers.length > 0 ? (
                    <div className="space-y-3 max-h-[340px] overflow-y-auto pe-1">
                      {topConsumers.map((c, idx) => (
                        <div key={`${c.name}-${idx}`} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-white truncate">
                              <span className="text-slate-500 font-mono me-1.5">#{idx + 1}</span>
                              {c.name}
                            </span>
                            <span dir="ltr" className="font-mono text-[11px] text-[#38D9FF] shrink-0">
                              ↓ {formatBps(c.rxBps)} • ↑ {formatBps(c.txBps)}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#071019] overflow-hidden border border-white/[0.06]">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${c.pct}%`,
                                background: c.pct >= 85 ? 'linear-gradient(90deg, #D97845, #FB7185)' : 'linear-gradient(90deg, #38D9FF, #34D399)'
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="h-56 rounded-2xl border border-dashed border-white/10 bg-[#071019]/70 flex items-center justify-center text-xs text-slate-400 text-center px-4">
                      {isAr ? 'بانتظار قراءة Simple Queues من الراوتر الرئيسي.' : 'Awaiting Simple Queues telemetry.'}
                    </div>
                  )}
                </div>
              </div>

              {(overview?.pppoeEvents || []).length > 0 && (
                <div className="isp-noc-surface rounded-3xl p-4 space-y-3">
                  <div className="text-xs font-exo font-bold text-[#C9D6DF] flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{isAr ? 'آخر حركات دخول وخروج المشتركين' : 'Recent Connect / Disconnect Activity'}</span>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {(overview?.pppoeEvents || []).slice(0, 8).map((ev, i) => (
                      <div key={`${ev.name}-${ev.at}-${i}`} className="rounded-xl bg-[#071019] border border-white/[0.07] px-3 py-2 text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${ev.type === 'disconnected' ? 'bg-rose-400' : 'bg-emerald-400'}`} />
                            <span className="font-bold text-white truncate">{ev.name}</span>
                          </div>
                          <div dir="ltr" className="text-[10px] font-mono text-slate-500">{ev.ip}</div>
                        </div>
                        <span className={`text-[10px] font-bold shrink-0 ${ev.type === 'disconnected' ? 'text-rose-300' : 'text-emerald-300'}`}>
                          {ev.type === 'disconnected' ? (isAr ? 'فصل' : 'LEFT') : (isAr ? 'دخل' : 'JOINED')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Sub-View B: All Router Ports */}
          {overviewSub === 'ports' && (
            <AllEthernetsLivePanel
              connected={connected}
              interfaces={tel?.interfaces || []}
              isAr={isAr}
            />
          )}

          {/* Sub-View C: Historical Network Intelligence */}
          {overviewSub === 'history' && (
            <div className="isp-noc-surface rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-exo font-bold text-base text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#38D9FF]" />
                  {isAr ? 'التحليل التاريخي للباندويث' : 'Historical Bandwidth Intelligence'}
                </h3>
                <div className="inline-flex gap-1 p-1 rounded-full bg-[#071019] border border-white/10 text-[11px]">
                  {[{ id: 'daily', ar: 'يومي', en: '24h' }, { id: 'weekly', ar: 'أسبوعي', en: '7d' }, { id: 'monthly', ar: 'شهري', en: '30d' }].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setHistoryRange(r.id)}
                      className={`px-3 py-1 rounded-full font-bold ${historyRange === r.id ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400 hover:text-white'}`}
                    >
                      {isAr ? r.ar : r.en}
                    </button>
                  ))}
                </div>
              </div>
              <NocAreaChart
                points={historyData.points || []}
                height={230}
                series={[
                  { key: 'totalRxBps', label: 'Download', color: '#34D399' },
                  { key: 'totalTxBps', label: 'Upload', color: '#38D9FF' }
                ]}
                valueFormatter={formatBps}
                emptyText={isAr ? 'لا توجد قراءات تاريخية محفوظة بعد.' : 'No historical samples stored yet.'}
              />
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: UNIFIED SECTORS WORKSPACE ==================== */}
      {tab === 'sectors' && (
        <div className="space-y-4">
          {sectorSubView !== 'list' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSectorSubView('list')}
                className="px-3.5 py-1.5 rounded-xl bg-[#071019] hover:bg-[#0E2034] border border-white/15 text-xs font-bold text-[#C9D6DF] inline-flex items-center gap-1.5"
              >
                <ChevronRight className={`w-4 h-4 ${isAr ? '' : 'rotate-180'}`} />
                <span>{isAr ? 'كل الأبراج والسكترات' : 'All Towers & Sectors'}</span>
              </button>
              <div className="inline-flex rounded-xl bg-[#071019] border border-white/10 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setSectorSubView('diagnosis')}
                  className={`px-3.5 py-1.5 rounded-lg ${sectorSubView === 'diagnosis' ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400 hover:text-white'}`}
                >
                  {isAr ? 'التشخيص والمشتركون' : 'Diagnosis & Clients'}
                </button>
                <button
                  type="button"
                  onClick={() => setSectorSubView('spectrum')}
                  className={`px-3.5 py-1.5 rounded-lg ${sectorSubView === 'spectrum' ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400 hover:text-white'}`}
                >
                  {isAr ? 'الطيف والتراجع الآمن' : 'Spectrum & Rollback'}
                </button>
              </div>
            </div>
          )}

          {sectorSubView === 'list' && (
            <IspSectorHealthView
              sectorsData={sectorsData}
              isAr={isAr}
              onSelectSector={(id) => {
                setSelectedSectorId(id);
                setSectorSubView('diagnosis');
              }}
              onAddSector={handleAddSector}
              onDeleteSector={handleDeleteSector}
            />
          )}

          {sectorSubView === 'diagnosis' && (
            <IspDiagnosisClientsView
              sectorsData={sectorsData}
              selectedSectorId={selectedSectorId}
              onChangeSector={setSelectedSectorId}
              isAr={isAr}
              onApplyAction={handleApplySectorAction}
              onJumpSpectrum={(id) => {
                setSelectedSectorId(id);
                setSectorSubView('spectrum');
              }}
              actionBusy={actionBusy}
            />
          )}

          {sectorSubView === 'spectrum' && (
            <IspSpectrumRollbackView
              sectorsData={sectorsData}
              selectedSectorId={selectedSectorId}
              onChangeSector={setSelectedSectorId}
              isAr={isAr}
              onApplyAction={handleApplySectorAction}
              onManualRollback={handleManualRollback}
              onRemoveBlacklist={handleRemoveBlacklist}
              onRequestSpectrumScan={handleRequestSpectrumScan}
              actionBusy={actionBusy}
            />
          )}
        </div>
      )}

      {/* ==================== TAB 3: CYBER DEFENSE + ETHER1/ETHER3 + HARDWARE ==================== */}
      {tab === 'cyber' && (
        <IspCyberDefenseWanView
          overview={overview}
          connected={connected}
          isAr={isAr}
          onTestTelegram={handleTestTelegram}
          tgTesting={tgTesting}
          tgFeedback={tgFeedback}
        />
      )}

      {/* ==================== TAB 4: UNIFIED ALERTS & AUDIT LOGS ==================== */}
      {tab === 'logs' && (
        <div className="space-y-4">
          <div className="inline-flex rounded-xl bg-[#071019] border border-white/10 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setLogsSub('alerts')}
              className={`px-4 py-1.5 rounded-lg inline-flex items-center gap-1.5 ${logsSub === 'alerts' ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{isAr ? `التنبيهات (${alerts.length})` : `Alerts (${alerts.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => setLogsSub('audit')}
              className={`px-4 py-1.5 rounded-lg inline-flex items-center gap-1.5 ${logsSub === 'audit' ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>{isAr ? `سجل التدقيق (${auditLogs.length})` : `Audit Log (${auditLogs.length})`}</span>
            </button>
          </div>

          {logsSub === 'alerts' ? (
            <div className="isp-noc-surface rounded-3xl p-5 space-y-2.5">
              {alerts.length > 0 ? alerts.map((a) => (
                <div key={a.id} className="rounded-2xl bg-[#071019] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${a.severity === 'critical' ? 'bg-rose-500/20 text-rose-300' : 'bg-[#D97845]/20 text-amber-200'}`}>
                        {a.severity}
                      </span>
                      <span className="font-bold text-white">{isAr ? a.title_ar : a.title_en}</span>
                      {a.resolved_at && <span className="text-[10px] text-emerald-400 font-semibold">✓ Resolved</span>}
                    </div>
                    <div className="text-[11px] text-slate-400">{a.detail} • <span className="font-mono">{new Date(a.created_at).toLocaleString()}</span></div>
                  </div>
                  {!a.acknowledged && (
                    <button type="button" onClick={() => handleAckAlert(a.id)} className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold shrink-0">
                      {isAr ? 'تأكيد الاستلام' : 'Acknowledge'}
                    </button>
                  )}
                </div>
              )) : (
                <div className="py-12 text-center text-xs text-slate-400">
                  {isAr ? 'لا توجد تنبيهات حالياً — الشبكة مستقرة.' : 'No alerts — network is healthy.'}
                </div>
              )}
            </div>
          ) : (
            <div className="isp-noc-surface rounded-3xl overflow-hidden">
              <div className="overflow-x-auto max-h-[460px]">
                <table className="w-full text-xs font-mono">
                  <thead className="bg-[#071019] text-slate-400 text-[10px] uppercase sticky top-0">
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
                        <td className="px-5 py-2.5 text-slate-400 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                        <td className="px-5 py-2.5 text-white">{l.username}</td>
                        <td className="px-5 py-2.5 text-[#38D9FF]">{l.action}</td>
                        <td className="px-5 py-2.5 text-slate-400">{l.ip_address}</td>
                        <td className="px-5 py-2.5 text-slate-300 font-sans">{l.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: CLEAN & CALM SETUP & SECURITY ==================== */}
      {tab === 'settings' && (
        <div className="space-y-5">
          <div className="inline-flex rounded-xl bg-[#071019] border border-white/10 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setSettingsSub('router')}
              className={`px-4 py-1.5 rounded-lg inline-flex items-center gap-1.5 ${settingsSub === 'router' ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>{isAr ? 'ربط MikroTik' : 'Router Connection'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsSub('security')}
              className={`px-4 py-1.5 rounded-lg inline-flex items-center gap-1.5 ${settingsSub === 'security' ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{isAr ? 'كلمة المرور وتيليغرام' : 'Password & Telegram'}</span>
            </button>
          </div>

          {settingsSub === 'router' ? (
            <div className="isp-noc-surface rounded-3xl p-6 space-y-5">
              {/* Quick 2-Step Clean Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-exo font-bold text-lg text-white">
                    {isAr ? 'ربط راوتر MikroTik RB2011 المباشر' : 'Direct MikroTik RB2011 Setup'}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isAr
                      ? 'حمّل ملف .rsc وافلته داخل Winbox → Files ثم اكتب /import داخل Terminal.'
                      : 'Download the .rsc file, drop it in Winbox → Files, and run /import in Terminal.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={downloadRosScript}
                    className="px-4 py-2.5 rounded-xl bg-[#38D9FF] hover:bg-cyan-300 text-slate-950 font-bold text-xs inline-flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isAr ? 'تحميل ملف .rsc جاهز' : 'Download .rsc'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={copyRosCommands}
                    className="px-4 py-2.5 rounded-xl bg-[#071019] hover:bg-[#0E2034] border border-white/15 text-white font-bold text-xs inline-flex items-center gap-2"
                  >
                    {copiedCmd ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4 text-[#38D9FF]" />}
                    <span>{copiedCmd ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ السكربت' : 'Copy Script')}</span>
                  </button>
                </div>
              </div>

              {/* Clean Collapsible Toggles (No Wall of Inputs!) */}
              <div className="flex flex-wrap gap-2.5 pt-2 border-t border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setShowAdvScript((v) => !v)}
                  className="px-3.5 py-2 rounded-xl bg-[#071019] border border-white/10 hover:border-[#38D9FF]/40 text-xs font-semibold text-[#C9D6DF] inline-flex items-center gap-2"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#38D9FF]" />
                  <span>{isAr ? 'تخصيص المنافذ والسرعة (ether1 / ether3)' : 'Customize WAN & Push Interval'}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAdvScript ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowRawScript((v) => !v)}
                  className="px-3.5 py-2 rounded-xl bg-[#071019] border border-white/10 hover:border-[#38D9FF]/40 text-xs font-semibold text-[#C9D6DF] inline-flex items-center gap-2"
                >
                  <span>{showRawScript ? (isAr ? 'إخفاء كود السكربت' : 'Hide Raw Script') : (isAr ? 'معاينة كود السكربت' : 'Preview Script Code')}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showRawScript ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {showAdvScript && (
                <div className="rounded-2xl bg-[#071019] border border-white/[0.08] p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-slate-400">HTTPS Ingest URL</label>
                    <input dir="ltr" value={cfgUrl} onChange={(e) => setCfgUrl(e.target.value)} className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400">Router ID</label>
                    <input dir="ltr" value={cfgRouterId} onChange={(e) => setCfgRouterId(e.target.value)} className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400">{isAr ? 'سرعة البث' : 'Interval'}</label>
                    <select value={cfgInterval} onChange={(e) => setCfgInterval(Number(e.target.value))} className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white">
                      <option value={15}>15s (سريع)</option>
                      <option value={20}>20s (متوازن)</option>
                      <option value={30}>30s ★ (موصى به لـ RB2011)</option>
                      <option value={60}>60s (خفيف جداً)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400">WAN 1</label>
                    <input dir="ltr" value={cfgWan1} onChange={(e) => setCfgWan1(e.target.value)} className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400">WAN 2</label>
                    <input dir="ltr" value={cfgWan2} onChange={(e) => setCfgWan2(e.target.value)} className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400">WAN 1 Cap (Mbps)</label>
                    <input dir="ltr" type="number" min="1" value={cfgWan1Cap} onChange={(e) => setCfgWan1Cap(e.target.value)} className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400">WAN 2 Cap (Mbps)</label>
                    <input dir="ltr" type="number" min="1" value={cfgWan2Cap} onChange={(e) => setCfgWan2Cap(e.target.value)} className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white" />
                  </div>
                </div>
              )}

              {showRawScript && (
                <pre dir="ltr" className="rounded-2xl bg-[#071019] border border-white/10 p-4 font-mono text-[11px] text-cyan-100 overflow-x-auto max-h-[300px] leading-relaxed">
                  {generatedScript}
                </pre>
              )}
            </div>
          ) : (
            <div className="grid lg:grid-cols-2 gap-5">
              {/* Password Change Card */}
              <form onSubmit={handleChangePassword} className="isp-noc-surface rounded-3xl p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="w-5 h-5 text-[#D97845]" />
                  <h2 className="font-exo font-bold text-base text-white">{isAr ? 'تغيير كلمة مرور ISP' : 'Change ISP Password'}</h2>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-300">{isAr ? 'كلمة المرور الحالية' : 'Current Password'}</label>
                  <input dir="ltr" type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} className="w-full rounded-xl bg-[#071019] border border-white/15 px-3.5 py-2.5 text-sm font-mono text-white" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-300">{isAr ? 'كلمة المرور الجديدة (10 أحرف فأكثر)' : 'New Password (min 10 chars)'}</label>
                  <input dir="ltr" type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} className="w-full rounded-xl bg-[#071019] border border-white/15 px-3.5 py-2.5 text-sm font-mono text-white" />
                </div>
                {pwMsg.text && (
                  <div className={`rounded-xl p-3 text-xs border flex items-center gap-2 ${pwMsg.type === 'ok' ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-300' : 'bg-rose-500/10 border-rose-400/35 text-rose-300'}`}>
                    {pwMsg.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                    <span>{pwMsg.text}</span>
                  </div>
                )}
                <button type="submit" disabled={pwBusy || !curPass || newPass.length < 10} className="w-full py-2.5 rounded-xl bg-[#38D9FF] text-slate-950 font-bold text-xs sm:text-sm disabled:opacity-45 inline-flex items-center justify-center gap-2">
                  {pwBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isAr ? 'تحديث كلمة المرور' : 'Update Password'}</span>
                </button>
              </form>

              {/* Server Environment Summary */}
              <div className="isp-noc-surface rounded-3xl p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  <h2 className="font-exo font-bold text-base text-white">{isAr ? 'حالة الحماية ومتغيرات Render' : 'Security & Render Env Status'}</h2>
                </div>
                <div className="space-y-2.5 text-xs">
                  <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-3 flex items-center justify-between">
                    <span className="text-slate-300">ISP_AGENT_TOKEN</span>
                    <span className={`font-mono font-bold ${overview?.agentConfigured ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {overview?.agentConfigured ? 'CONFIGURED' : 'MISSING'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-3 flex items-center justify-between">
                    <span className="text-slate-300">Telegram NOC Bot</span>
                    <span className={`font-mono font-bold ${overview?.telegramStatus?.configured ? 'text-emerald-300' : 'text-slate-400'}`}>
                      {overview?.telegramStatus?.configured ? 'ACTIVE' : 'NOT SET'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-3 flex items-center justify-between">
                    <span className="text-slate-300">{isAr ? 'القفل التلقائي للخمول' : 'Idle Auto-Lock'}</span>
                    <span className="font-mono font-bold text-[#38D9FF]">{idleTimeoutMin} min</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={tgTesting || !overview?.telegramStatus?.configured}
                  onClick={handleTestTelegram}
                  className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white disabled:opacity-40"
                >
                  {tgTesting ? '...' : (isAr ? 'إرسال تنبيه اختباري على تيليغرام' : 'Send Test Telegram Alert')}
                </button>
                {tgFeedback && <div className="text-xs text-cyan-200">{tgFeedback}</div>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

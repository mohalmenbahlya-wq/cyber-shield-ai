import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Monitor,
  Terminal,
  ShieldAlert,
  RefreshCw,
  Copy,
  Check,
  Trash2,
  KeyRound,
  Activity,
  Network,
  Send,
  AlertTriangle
} from 'lucide-react';
import { useApp } from '../context/AppContext';

async function edrFetch(path, { method = 'GET', auth = false } = {}) {
  const headers = {};
  if (auth) {
    try {
      const tok = sessionStorage.getItem('cs_admin_token');
      if (tok) headers.Authorization = `Bearer ${tok}`;
    } catch {
      // ignore
    }
  }
  const res = await fetch(`/api/edr${path}`, { method, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && auth) {
      try {
        sessionStorage.removeItem('cs_admin_token');
        window.dispatchEvent(new Event('cs-admin-auth-change'));
      } catch {
        // ignore
      }
    }
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function EdrAgentPage() {
  const { lang, openSecretGateway } = useApp();
  const isAr = lang === 'ar';

  const [data, setData] = useState({ hosts: [], alerts: [], meta: {} });
  const [loading, setLoading] = useState(true);
  const [enrollment, setEnrollment] = useState(null);
  const [enrollOs, setEnrollOs] = useState('windows'); // 'windows' | 'linux'
  const [enrollBusy, setEnrollBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [selectedHostId, setSelectedHostId] = useState('');

  const [hasAdmin, setHasAdmin] = useState(() => {
    try {
      return Boolean(sessionStorage.getItem('cs_admin_token'));
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const sync = () => {
      try {
        setHasAdmin(Boolean(sessionStorage.getItem('cs_admin_token')));
      } catch {
        setHasAdmin(false);
      }
    };
    window.addEventListener('cs-admin-auth-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('cs-admin-auth-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const loadOverview = async () => {
    try {
      const out = await edrFetch('/overview');
      setData({
        hosts: Array.isArray(out.hosts) ? out.hosts : [],
        alerts: Array.isArray(out.alerts) ? out.alerts : [],
        meta: out.meta || {}
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
    const timer = setInterval(loadOverview, 15000);
    return () => clearInterval(timer);
  }, []);

  const loadEnrollment = async () => {
    setEnrollBusy(true);
    setError('');
    try {
      const out = await edrFetch('/enrollment', { auth: true });
      setEnrollment(out);
    } catch (err) {
      if (err.status === 401) {
        setError(isAr ? 'يتطلب صلاحية المدير لإظهار أمر ربط الجهاز. تم فتح نافذة الدخول.' : 'Admin login required to view agent enrollment script.');
        openSecretGateway();
      } else {
        setError(err.message);
      }
    } finally {
      setEnrollBusy(false);
    }
  };

  const handleRemoveHost = async (hostId) => {
    try {
      await edrFetch(`/hosts/${encodeURIComponent(hostId)}`, { method: 'DELETE', auth: true });
      await loadOverview();
    } catch (err) {
      if (err.status === 401) openSecretGateway();
      else setError(err.message);
    }
  };

  const copyCommand = async (cmd) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const hosts = data.hosts || [];
  const alerts = data.alerts || [];
  const onlineCount = hosts.filter((h) => h.online).length;
  const selectedHost = hosts.find((h) => h.hostId === selectedHostId) || hosts[0] || null;

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-[#06111c] via-[#091529] to-[#120d26] p-6 sm:p-7 shadow-[0_24px_70px_rgba(0,0,0,0.55)]">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-mono font-bold text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>CYBER SHIELD EDR • LIVE HOST TELEMETRY</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {isAr ? 'وكيل الحماية الحي للأجهزة والسيرفرات (Live EDR)' : 'Live Endpoint Detection & Response (EDR)'}
            </h1>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              {isAr
                ? 'اربط حاسوبك الويندوز أو سيرفر لينكس بأمر واحد فقط ليبثّ لحظياً: العمليات الشغالة، الاتصالات الشبكية الخارجية، محاولات الدخول الفاشلة (Event 4625)، واستهلاك الموارد مع كشف العمليات الخبيثة وتنبيه تلغرام فوري.'
                : 'Connect any Windows or Linux host with a single command to stream live processes, foreign TCP connections, failed logins (Event 4625), and CPU/RAM telemetry with automated threat detection & instant Telegram alerts.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2 text-xs font-bold text-slate-200 transition"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
              {isAr ? 'تحديث حي' : 'Refresh'}
            </button>
            <button
              type="button"
              onClick={loadEnrollment}
              disabled={enrollBusy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-600 hover:from-emerald-400 hover:to-cyan-500 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition"
            >
              <Terminal className="w-3.5 h-3.5" />
              {enrollBusy ? (isAr ? 'جارٍ التجهيز...' : 'Loading...') : (isAr ? 'ربط جهاز جديد (أمر واحد)' : 'Connect Host (1-Line)')}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-white/10 bg-[#0b132b]/85 p-4">
          <div className="text-xs text-slate-400">{isAr ? 'الأجهزة المسجّلة' : 'Enrolled Hosts'}</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{hosts.length}</div>
        </div>
        <div className="rounded-2xl border border-emerald-400/25 bg-emerald-950/20 p-4">
          <div className="text-xs text-emerald-300/80">{isAr ? 'متصلة الآن' : 'Online Now'}</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-300">{onlineCount}</div>
        </div>
        <div className="rounded-2xl border border-rose-400/25 bg-rose-950/20 p-4">
          <div className="text-xs text-rose-300/80">{isAr ? 'تنبيهات EDR' : 'EDR Alerts'}</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-300">{alerts.length}</div>
        </div>
        <div className="rounded-2xl border border-cyan-400/25 bg-cyan-950/20 p-4">
          <div className="text-xs text-cyan-300/80">{isAr ? 'إنذار تلغرام' : 'Telegram Alerts'}</div>
          <div className="mt-1 text-sm font-extrabold text-cyan-200 flex items-center gap-1.5">
            <Send className="w-4 h-4" />
            {data.meta?.telegramConfigured ? (isAr ? 'مفعّل ومربوط' : 'Connected') : (isAr ? 'بانتظار المفاتيح' : 'Pending Env')}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 1-Line Enrollment Panel (Shown after Admin clicks Connect Host) */}
      {enrollment && (
        <div className="rounded-3xl border border-emerald-400/35 bg-[#081224] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-400" />
                {isAr ? 'أمر تشغيل وكيل الحماية الحي (انسخه وشغّله على جهازك)' : 'Live EDR Agent 1-Line Command'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isAr
                  ? `يبثّ كل 30 ثانية إلى ${enrollment.ingestUrl} باستخدام توكن مشفّر (${enrollment.tokenMasked}).`
                  : `Streams every 30s to ${enrollment.ingestUrl} using authenticated token (${enrollment.tokenMasked}).`}
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => setEnrollOs('windows')}
                className={`px-3 py-1 rounded-lg text-xs font-bold ${enrollOs === 'windows' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'}`}
              >
                Windows (PowerShell)
              </button>
              <button
                type="button"
                onClick={() => setEnrollOs('linux')}
                className={`px-3 py-1 rounded-lg text-xs font-bold ${enrollOs === 'linux' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'}`}
              >
                Linux (Bash)
              </button>
            </div>
          </div>

          <pre className="rounded-2xl border border-white/10 bg-black/60 p-4 text-[11px] font-mono text-emerald-200 overflow-x-auto whitespace-pre-wrap break-all" dir="ltr">
            {enrollOs === 'windows' ? enrollment.windowsPs1 : enrollment.linuxBash}
          </pre>

          <button
            type="button"
            onClick={() => copyCommand(enrollOs === 'windows' ? enrollment.windowsPs1 : enrollment.linuxBash)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? (isAr ? 'تم نسخ الأمر!' : 'Command Copied!') : (isAr ? 'نسخ أمر التشغيل' : 'Copy Agent Command')}
          </button>
        </div>
      )}

      {/* Hosts Grid + Selected Host Telemetry Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 space-y-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Monitor className="w-4 h-4 text-cyan-400" />
            {isAr ? 'الأجهزة والسيرفرات المتصلة' : 'Connected Hosts'}
          </h2>
          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-[#0a1228]/70 p-6 text-center text-xs text-slate-400">
              {isAr ? 'جارٍ تحميل حالة أجهزة EDR...' : 'Loading EDR hosts...'}
            </div>
          ) : hosts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#0a1228]/60 p-6 text-center space-y-2">
              <Cpu className="w-8 h-8 text-emerald-400/70 mx-auto" />
              <div className="text-sm font-bold text-slate-200">
                {isAr ? 'لا توجد أجهزة مربوطة حتى الآن' : 'No hosts enrolled yet'}
              </div>
              <p className="text-xs text-slate-400">
                {isAr
                  ? 'اضغط على زر «ربط جهاز جديد (أمر واحد)» أعلاه وشغّل أمر PowerShell على لابتوبك ليظهر جهازك هنا خلال 3 ثوانٍ!'
                  : 'Click "Connect Host (1-Line)" above and run the PowerShell or Bash command on your machine to see it stream live here.'}
              </p>
              {!hasAdmin && (
                <button
                  type="button"
                  onClick={openSecretGateway}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {isAr ? 'تسجيل دخول المدير' : 'Admin Sign-In'}
                </button>
              )}
            </div>
          ) : (
            hosts.map((h) => (
              <div
                key={h.hostId}
                onClick={() => setSelectedHostId(h.hostId)}
                className={`cursor-pointer rounded-2xl border p-4 transition ${
                  selectedHost?.hostId === h.hostId
                    ? 'border-cyan-400/60 bg-[#0d1936]'
                    : 'border-white/10 bg-[#0a1228]/85 hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${h.online ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'}`} />
                      <span className="font-bold text-sm text-white">{h.hostname}</span>
                      <span className="rounded-md border border-white/10 bg-black/40 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                        Risk {h.riskScore}/100
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">{h.osPlatform}</div>
                  </div>
                  {hasAdmin && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleRemoveHost(h.hostId); }}
                      className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3 text-[11px] font-mono">
                  <div className="rounded-lg bg-black/35 px-2.5 py-1.5 text-slate-200">CPU: {h.cpuPct}%</div>
                  <div className="rounded-lg bg-black/35 px-2.5 py-1.5 text-slate-200">RAM: {h.ramPct}%</div>
                  <div className="rounded-lg bg-black/35 px-2.5 py-1.5 text-amber-300">Fail: {h.failedLogins}</div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Selected Host Live Deep Inspection */}
        <div className="xl:col-span-7 space-y-4">
          {selectedHost ? (
            <div className="rounded-3xl border border-white/10 bg-[#091024]/90 p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-white">{selectedHost.hostname}</h3>
                  <div className="text-xs text-slate-400">
                    {selectedHost.osPlatform} • {isAr ? 'آخر نبضة:' : 'Last heartbeat:'}{' '}
                    {new Date(selectedHost.lastSeenAt).toLocaleString()}
                  </div>
                </div>
                <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-mono font-bold text-emerald-300">
                  {selectedHost.online ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-2">
                  <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5" />
                    {isAr ? `العمليات النشطة (${selectedHost.processes?.length || 0})` : `Top Processes (${selectedHost.processes?.length || 0})`}
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1 text-[11px] font-mono">
                    {(selectedHost.processes || []).map((p, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1 text-slate-200">
                        <span className="truncate">{p.name}</span>
                        <span className="text-slate-400 shrink-0">PID {p.pid ?? '-'}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/35 p-4 space-y-2">
                  <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Network className="w-3.5 h-3.5" />
                    {isAr ? `الاتصالات الشبكية الخارجية (${selectedHost.connections?.length || 0})` : `Foreign TCP Connections (${selectedHost.connections?.length || 0})`}
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1 text-[11px] font-mono">
                    {(selectedHost.connections || []).length === 0 ? (
                      <div className="text-slate-500 py-3 text-center">{isAr ? 'لا توجد اتصالات خارجية مرصودة' : 'No foreign connections'}</div>
                    ) : (
                      selectedHost.connections.map((c, idx) => (
                        <div key={idx} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1 text-cyan-200">
                          <span className="truncate">{c.remoteIp}:{c.remotePort}</span>
                          <span className="text-slate-400 shrink-0">{c.process || 'net'}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Alerts Timeline */}
          <div className="rounded-3xl border border-white/10 bg-[#091024]/90 p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400" />
              {isAr ? 'سجل تنبيهات الكشف السلوكي EDR' : 'EDR Behavioral Alerts Timeline'}
            </h3>
            {alerts.length === 0 ? (
              <div className="text-xs text-slate-400 py-3 text-center">
                {isAr ? 'لا توجد عمليات خبيثة أو محاولات اختراق مسجّلة حتى الآن.' : 'No behavioral threats recorded yet.'}
              </div>
            ) : (
              <div className="space-y-2">
                {alerts.map((a) => (
                  <div key={a.id} className="rounded-2xl border border-rose-500/25 bg-rose-950/20 p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-rose-200">{isAr ? a.titleAr : a.titleEn}</span>
                      <span className="text-[10px] font-mono text-slate-400">{new Date(a.createdAt).toLocaleString()}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-300">{a.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  AlertTriangle,
  Radio,
  KeyRound,
  Send
} from 'lucide-react';
import { useApp } from '../context/AppContext';

async function watchApi(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    const tok = sessionStorage.getItem('cs_admin_token');
    if (tok) headers.Authorization = `Bearer ${tok}`;
  } catch {
    // ignore storage errors
  }
  const res = await fetch(`/api/security-watch${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      try {
        sessionStorage.removeItem('cs_admin_token');
        window.dispatchEvent(new Event('cs-admin-auth-change'));
      } catch {
        // ignore storage errors
      }
    }
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function statusPillClass(status) {
  if (status === 'healthy') return 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35';
  if (status === 'warning') return 'bg-amber-500/15 text-amber-300 border-amber-400/35';
  if (status === 'down') return 'bg-rose-500/15 text-rose-300 border-rose-400/35';
  return 'bg-slate-500/15 text-slate-300 border-slate-400/30';
}

function severityPillClass(sev) {
  const s = String(sev || '').toLowerCase();
  if (s === 'critical') return 'bg-rose-500/20 text-rose-300 border-rose-400/40';
  if (s === 'high') return 'bg-orange-500/20 text-orange-300 border-orange-400/40';
  if (s === 'medium') return 'bg-amber-500/20 text-amber-300 border-amber-400/40';
  return 'bg-cyan-500/15 text-cyan-300 border-cyan-400/35';
}

export function SecurityWatchPage() {
  const { lang, openSecretGateway } = useApp();
  const isAr = lang === 'ar';

  const [overview, setOverview] = useState({ meta: { schedulerActive: false, telegramConfigured: false }, targets: [], events: [] });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [checkingAll, setCheckingAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [urlInput, setUrlInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [telegramAlerts, setTelegramAlerts] = useState(true);

  const [hasAdmin, setHasAdmin] = useState(() => {
    try {
      return Boolean(sessionStorage.getItem('cs_admin_token'));
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const syncAuth = () => {
      try {
        setHasAdmin(Boolean(sessionStorage.getItem('cs_admin_token')));
      } catch {
        setHasAdmin(false);
      }
    };
    window.addEventListener('cs-admin-auth-change', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.removeEventListener('cs-admin-auth-change', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  const fetchOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await watchApi('/overview');
      setOverview({
        meta: data.meta || { schedulerActive: false, telegramConfigured: false },
        targets: Array.isArray(data.targets) ? data.targets : [],
        events: Array.isArray(data.events) ? data.events : []
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleAddTarget = async (e) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setAdding(true);
    setError('');
    setNotice('');
    try {
      await watchApi('/targets', {
        method: 'POST',
        body: { url: urlInput.trim(), label: labelInput.trim(), telegramAlerts }
      });
      setUrlInput('');
      setLabelInput('');
      setNotice(isAr ? 'تمت إضافة الموقع للمراقبة المستمرة وتنفيذ أول فحص أساسي بنجاح.' : 'Target added to 24/7 watch and baseline check completed.');
      await fetchOverview();
    } catch (err) {
      if (err.status === 401) {
        setError(
          isAr
            ? 'انتهت جلسة المدير (بسبب تحديث الخادم). تم فتح نافذة تسجيل الدخول — سجّل دخولك ثم أضف الموقع مباشرة.'
            : 'Admin session expired after server update. Please sign in again and retry.'
        );
        openSecretGateway();
      } else {
        setError(err.message);
      }
    } finally {
      setAdding(false);
    }
  };

  const handleCheckOne = async (id) => {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      const out = await watchApi(`/targets/${id}/check`, { method: 'POST' });
      const alertCount = Array.isArray(out.alerts) ? out.alerts.length : 0;
      setNotice(
        isAr
          ? `اكتمل الفحص المباشر (${alertCount > 0 ? `تم رصد ${alertCount} تنبيه` : 'لا توجد تغييرات خطرة'}).`
          : `Live check completed (${alertCount > 0 ? `${alertCount} alert(s) triggered` : 'no regressions detected'}).`
      );
      await fetchOverview();
    } catch (err) {
      if (err.status === 401) {
        setError(isAr ? 'انتهت جلسة المدير — سجّل الدخول مجدداً ثم أعد المحاولة.' : 'Admin session expired — please sign in again.');
        openSecretGateway();
      } else {
        setError(err.message);
      }
    } finally {
      setBusyId('');
    }
  };

  const handleCheckAll = async () => {
    setCheckingAll(true);
    setError('');
    setNotice('');
    try {
      const out = await watchApi('/check-all', { method: 'POST' });
      setNotice(
        isAr
          ? `تم فحص جميع المواقع المراقبة (${out.checkedCount || 0}) بنجاح.`
          : `Checked all ${out.checkedCount || 0} watched target(s) successfully.`
      );
      await fetchOverview();
    } catch (err) {
      if (err.status === 401) {
        setError(isAr ? 'انتهت جلسة المدير — سجّل الدخول مجدداً ثم أعد المحاولة.' : 'Admin session expired — please sign in again.');
        openSecretGateway();
      } else {
        setError(err.message);
      }
    } finally {
      setCheckingAll(false);
    }
  };

  const handleRemove = async (id) => {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      await watchApi(`/targets/${id}`, { method: 'DELETE' });
      setNotice(isAr ? 'تمت إزالة الهدف من قائمة المراقبة.' : 'Target removed from 24/7 watch.');
      await fetchOverview();
    } catch (err) {
      if (err.status === 401) {
        setError(isAr ? 'انتهت جلسة المدير — سجّل الدخول مجدداً ثم أعد المحاولة.' : 'Admin session expired — please sign in again.');
        openSecretGateway();
      } else {
        setError(err.message);
      }
    } finally {
      setBusyId('');
    }
  };

  const targets = overview.targets || [];
  const events = overview.events || [];
  const healthyCount = targets.filter((t) => t.lastStatus === 'healthy').length;
  const warningOrDownCount = targets.filter((t) => t.lastStatus === 'warning' || t.lastStatus === 'down').length;

  return (
    <div className="space-y-6 pb-10">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-cyan-500/25 bg-gradient-to-br from-[#071126] via-[#0c1430] to-[#120d2a] p-6 sm:p-7 shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-purple-600/15 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-[11px] font-bold tracking-wider text-amber-300 uppercase">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>{isAr ? 'المراقبة المستمرة 24/7 + إنذار تلغرام فوري' : 'CONTINUOUS 24/7 WATCH + INSTANT TELEGRAM'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {isAr ? 'الحارس المستمر 24/7 لمراقبة المواقع والأنظمة' : '24/7 Continuous Security Watch'}
            </h1>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              {isAr
                ? 'مراقبة آلية كل 15 دقيقة لحالة التوفر وزمن الاستجابة، صلاحية شهادة TLS/SSL، تراجع ترويسات الأمان (HSTS/CSP/XFO/nosniff)، وتغيير بصمة الصفحة الرئيسية (كشف اختراق الواجهة Defacement) مع إشعار فوري عبر Telegram.'
                : 'Automated 15-minute monitoring of uptime & latency, TLS/SSL expiry countdown, security header regression (HSTS/CSP/XFO/nosniff), and homepage integrity hash (defacement detection) with real-time Telegram alerts.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                overview.meta.schedulerActive
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-500/35 bg-slate-500/15 text-slate-300'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              {overview.meta.schedulerActive
                ? (isAr ? 'المجدول التلقائي نشط (15 د)' : 'Scheduler Active (15m)')
                : (isAr ? 'المجدول متوقف' : 'Scheduler Idle')}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                overview.meta.telegramConfigured
                  ? 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200'
                  : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              {overview.meta.telegramConfigured
                ? (isAr ? 'بوت تلغرام مربوط' : 'Telegram Bot Connected')
                : (isAr ? 'تلغرام بانتظار المفاتيح' : 'Telegram Pending Env Keys')}
            </span>

            {hasAdmin && targets.length > 0 && (
              <button
                type="button"
                onClick={handleCheckAll}
                disabled={checkingAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/20 hover:bg-cyan-500/30 px-3.5 py-2 text-xs font-bold text-cyan-100 transition disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingAll ? 'animate-spin' : ''}`} />
                {isAr ? 'فحص الكل الآن' : 'Check All Now'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-white/10 bg-[#0b132b]/85 p-4">
          <div className="text-xs text-slate-400">{isAr ? 'الأهداف المراقبة' : 'Watched Targets'}</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{targets.length}</div>
        </div>
        <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/20 p-4">
          <div className="text-xs text-emerald-300/80">{isAr ? 'سليمة ومستقرة' : 'Healthy'}</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-300">{healthyCount}</div>
        </div>
        <div className="rounded-2xl border border-rose-400/20 bg-rose-950/20 p-4">
          <div className="text-xs text-rose-300/80">{isAr ? 'تحذير أو توقف' : 'Warning / Down'}</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-300">{warningOrDownCount}</div>
        </div>
        <div className="rounded-2xl border border-purple-400/20 bg-purple-950/20 p-4">
          <div className="text-xs text-purple-300/80">{isAr ? 'أحداث وتنبيهات مسجلة' : 'Recorded Events'}</div>
          <div className="mt-1 text-2xl font-extrabold text-purple-200">{events.length}</div>
        </div>
      </div>

      {/* Notices & Errors */}
      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Add Target Form (Admin Protected) */}
      <div className="rounded-3xl border border-white/10 bg-[#0a1228]/90 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-cyan-400" />
              {isAr ? 'إضافة موقع أو نظام للمراقبة المستمرة' : 'Add Website to 24/7 Watch'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAr
                ? 'محمي بحاجز SSRF (يمنع مراقبة العناوين الداخلية أو الشبكة المحلية) ويتطلب صلاحية المدير.'
                : 'Protected by strict SSRF guard (public targets only) and requires Admin authentication.'}
            </p>
          </div>
          {!hasAdmin && (
            <button
              type="button"
              onClick={openSecretGateway}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-3.5 py-2 text-xs font-bold text-amber-200 transition"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {isAr ? 'تسجيل دخول المدير للإضافة' : 'Admin Sign-In to Manage'}
            </button>
          )}
        </div>

        <form onSubmit={handleAddTarget} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder={isAr ? 'https://example.edu.iq' : 'https://example.com'}
            disabled={!hasAdmin || adding}
            className="md:col-span-5 rounded-xl border border-white/12 bg-black/35 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-50"
          />
          <input
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder={isAr ? 'اسم وصفي (مثلاً: بوابة الجامعة)' : 'Friendly label (e.g., Main Portal)'}
            disabled={!hasAdmin || adding}
            className="md:col-span-3 rounded-xl border border-white/12 bg-black/35 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-50"
          />
          <label className="md:col-span-2 inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-black/25 px-3 py-2.5 text-xs text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={telegramAlerts}
              onChange={(e) => setTelegramAlerts(e.target.checked)}
              disabled={!hasAdmin || adding}
              className="accent-cyan-400"
            />
            <span>{isAr ? 'تنبيه تلغرام' : 'Telegram'}</span>
          </label>
          <button
            type="submit"
            disabled={!hasAdmin || adding || !urlInput.trim()}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-cyan-500/20 transition disabled:opacity-45"
          >
            <Plus className="w-4 h-4" />
            {adding ? (isAr ? 'جارٍ الإضافة...' : 'Adding...') : (isAr ? 'إضافة ومراقبة' : 'Add & Watch')}
          </button>
        </form>
      </div>

      {/* Watched Targets Grid */}
      <div className="space-y-3">
        <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
          <Globe className="w-4 h-4 text-cyan-400" />
          {isAr ? 'المواقع والأنظمة تحت المراقبة' : 'Monitored Websites & Systems'}
        </h2>

        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-[#0a1228]/70 p-8 text-center text-sm text-slate-400">
            {isAr ? 'جارٍ تحميل حالة الحارس المستمر...' : 'Loading Security Watch status...'}
          </div>
        ) : targets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#0a1228]/60 p-8 text-center space-y-2">
            <ShieldCheck className="w-8 h-8 text-cyan-400/70 mx-auto" />
            <div className="text-sm font-semibold text-slate-200">
              {isAr ? 'لا توجد مواقع مضافة للمراقبة المستمرة حالياً' : 'No websites are currently under 24/7 watch'}
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {isAr
                ? 'سجّل الدخول كمدير ثم أضف أي موقع رسمي لمراقبة التوفر وشهادة SSL وترويسات الأمان وبصمة الصفحة الرئيسية تلقائياً.'
                : 'Sign in as Admin and add any authorized public website to monitor uptime, SSL expiry, security headers, and defacement hash automatically.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {targets.map((target) => {
              const hdrs = target.lastHeaders || {};
              return (
                <div
                  key={target.id}
                  className="rounded-2xl border border-white/10 bg-[#0b132b]/90 p-5 space-y-4 hover:border-cyan-400/30 transition"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white truncate">{target.label}</h3>
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${statusPillClass(target.lastStatus)}`}>
                          {target.lastStatus}
                        </span>
                      </div>
                      <div className="text-xs text-cyan-300/80 font-mono truncate mt-0.5" dir="ltr">
                        {target.url}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        title={target.telegramAlerts ? 'Telegram Alerts ON' : 'Telegram Alerts OFF'}
                        className={`p-1.5 rounded-lg border ${
                          target.telegramAlerts
                            ? 'border-cyan-400/30 bg-cyan-500/10 text-cyan-300'
                            : 'border-white/10 bg-white/5 text-slate-500'
                        }`}
                      >
                        {target.telegramAlerts ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                      </span>
                      {hasAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCheckOne(target.id)}
                            disabled={busyId === target.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 transition disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3 h-3 ${busyId === target.id ? 'animate-spin' : ''}`} />
                            {isAr ? 'فحص' : 'Check'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemove(target.id)}
                            disabled={busyId === target.id}
                            className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 transition disabled:opacity-50"
                            title={isAr ? 'حذف' : 'Remove'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Telemetry Row */}
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl bg-black/30 border border-white/5 px-3 py-2">
                      <div className="text-[10px] text-slate-400">HTTP / Latency</div>
                      <div className="font-mono font-bold text-slate-100 mt-0.5">
                        {target.lastHttpStatus ? `${target.lastHttpStatus}` : '—'}
                        {target.lastLatencyMs != null ? ` · ${target.lastLatencyMs}ms` : ''}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/30 border border-white/5 px-3 py-2">
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Lock className="w-3 h-3 text-emerald-400" /> SSL
                      </div>
                      <div className="font-mono font-bold text-slate-100 mt-0.5">
                        {target.lastSslDays != null
                          ? (isAr ? `${target.lastSslDays} يوم` : `${target.lastSslDays}d`)
                          : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/30 border border-white/5 px-3 py-2">
                      <div className="text-[10px] text-slate-400">{isAr ? 'بصمة الواجهة' : 'Defacement Hash'}</div>
                      <div className="font-mono font-bold text-cyan-300 truncate mt-0.5">
                        {target.lastContentHash ? target.lastContentHash.slice(0, 12) : '—'}
                      </div>
                    </div>
                  </div>

                  {/* Security Headers Pills */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        ['hsts', 'HSTS'],
                        ['csp', 'CSP'],
                        ['xfo', 'XFO'],
                        ['nosniff', 'nosniff']
                      ].map(([key, label]) => (
                        <span
                          key={key}
                          className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                            hdrs[key]
                              ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                              : 'border-slate-500/30 bg-slate-500/10 text-slate-400'
                          }`}
                        >
                          {hdrs[key] ? '✓' : '✗'} {label}
                        </span>
                      ))}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {target.lastCheckedAt ? new Date(target.lastCheckedAt).toLocaleString() : (isAr ? 'بانتظار الفحص' : 'Pending')}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Alert Events Timeline */}
      <div className="rounded-3xl border border-white/10 bg-[#0a1228]/90 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            {isAr ? 'سجل التنبيهات والأحداث الأمنية' : 'Security Watch Alert Timeline'}
          </h2>
          <button
            type="button"
            onClick={fetchOverview}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs text-slate-200 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {isAr ? 'تحديث' : 'Refresh'}
          </button>
        </div>

        {events.length === 0 ? (
          <div className="text-xs text-slate-400 py-4 text-center">
            {isAr ? 'لم يتم تسجيل أي حوادث أو تراجعات أمنية حتى الآن.' : 'No security incidents or regressions recorded yet.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="rounded-2xl border border-white/10 bg-black/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${severityPillClass(ev.severity)}`}>
                      {ev.severity}
                    </span>
                    <span className="text-sm font-bold text-white">
                      {isAr ? ev.titleAr : ev.titleEn}
                    </span>
                    {ev.telegramSent && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                        <Send className="w-2.5 h-2.5" /> Telegram
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-300 font-mono break-all">{ev.detail}</div>
                </div>
                <div className="text-[11px] text-slate-400 shrink-0 font-mono">
                  {ev.createdAt ? new Date(ev.createdAt).toLocaleString() : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

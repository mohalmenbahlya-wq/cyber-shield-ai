import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldAlert,
  Lock,
  Unlock,
  X,
  Crosshair,
  KeyRound,
  Radar,
  Bot,
  Sliders,
  Loader2,
  Plus,
  Trash2,
  Copy,
  Check,
  LogOut,
  Server,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Sparkles,
  Send,
  AlertTriangle,
  RefreshCw,
  Crown
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const ALL_PLATFORM_MODULES = [
  { id: 'isp-command-center', ar: 'مركز قيادة ISP / MikroTik', en: 'ISP / MikroTik NOC' },
  { id: 'osint-engine', ar: 'محرك استخبارات OSINT', en: 'OSINT Engine' },
  { id: 'cyber-shield-lab', ar: 'المختبر المستقل', en: 'Security Lab' },
  { id: 'iraq-threat-map', ar: 'خريطة تهديدات العراق', en: 'Iraq Threat Map' },
  { id: 'ai-analyst', ar: 'المساعد الذكي AI', en: 'AI Security Brain' },
  { id: 'website-scanner', ar: 'فاحص أمان المواقع', en: 'Website Scanner' },
  { id: 'phishing-analyzer', ar: 'محلل روابط التصيد', en: 'Phishing Analyzer' },
  { id: 'ip-reputation', ar: 'فاحص سمعة IP', en: 'IP Reputation' },
  { id: 'file-hash-analyzer', ar: 'محلل بصمة الملفات', en: 'File Hash Analyzer' },
  { id: 'log-analyzer', ar: 'محلل السجلات الأمنية', en: 'Log Analyzer' },
  { id: 'password-security', ar: 'فاحص كلمات المرور', en: 'Password Checker' },
  { id: 'incident-response', ar: 'مساعد الاستجابة للحوادث', en: 'Incident Response' },
  { id: 'target-links', ar: 'مولّد روابط الأجهزة', en: 'Target Links' },
  { id: 'usb-inspector', ar: 'فاحص أجهزة USB', en: 'USB Inspector' }
];

function getStoredAdminToken() {
  try {
    return sessionStorage.getItem('cs_admin_token') || '';
  } catch {
    return '';
  }
}

async function sovFetch(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api/sovereign${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.errorAr || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function encodeVipPayload(name, note) {
  const json = JSON.stringify({ n: name.trim(), m: note.trim() });
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeVipParam(encoded) {
  try {
    const pad = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(pad);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (parsed && typeof parsed.n === 'string' && parsed.n.trim()) {
      return { name: parsed.n.trim().slice(0, 80), note: String(parsed.m || '').trim().slice(0, 180) };
    }
    return null;
  } catch {
    return null;
  }
}

// =========================================================================
// PRIVATE MODE LOCK SCREEN (Shown only when Admin enables Private Vault Mode)
// =========================================================================
export function PrivateModeGateOverlay() {
  const { lang, sovereignConfig, hasPrivatePass, grantPrivatePass, openSecretGateway } = useApp();
  const isAr = lang === 'ar';
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const tapRef = React.useRef({ count: 0, ts: 0 });

  const hasAdmin = Boolean(getStoredAdminToken());
  if (!sovereignConfig?.privateMode || hasAdmin || hasPrivatePass) return null;

  const handleShieldTap = () => {
    const now = Date.now();
    if (now - tapRef.current.ts > 1200) tapRef.current.count = 0;
    tapRef.current.ts = now;
    tapRef.current.count += 1;
    if (tapRef.current.count >= 3) {
      tapRef.current.count = 0;
      openSecretGateway();
    }
  };

  const handleUnlock = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setErr('');
    try {
      const res = await sovFetch('/private-unlock', { method: 'POST', body: { code: code.trim() } });
      if (res.passToken) grantPrivatePass(res.passToken);
    } catch (ex) {
      setErr(ex.message || (isAr ? 'رمز الدخول غير صحيح.' : 'Invalid access code.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[110] bg-[#05070a] text-white flex items-center justify-center p-4"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_48%_at_24%_36%,rgba(0,210,255,0.14),transparent_70%),radial-gradient(ellipse_55%_48%_at_76%_36%,rgba(255,42,75,0.14),transparent_70%)] pointer-events-none" />
      <div className="relative w-full max-w-md rounded-3xl border border-cyan-400/25 bg-[#080d17]/95 backdrop-blur-2xl p-7 shadow-2xl space-y-6 text-center">
        <button
          type="button"
          onClick={handleShieldTap}
          className="mx-auto w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-400/35 flex items-center justify-center"
          aria-label="CYBER SHIELD"
        >
          <Lock className="w-8 h-8 text-[#00d2ff]" />
        </button>

        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.26em] text-rose-400">
            PRIVATE VAULT MODE ACTIVE
          </div>
          <h1 className="font-display text-2xl font-black text-white">CYBER SHIELD AI</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            {isAr
              ? 'المنصة حالياً في وضع الحماية الخاصة. أدخل رمز الدعوة المصرح به للمتابعة.'
              : 'This platform is currently in Private Vault Mode. Enter an authorized access code to continue.'}
          </p>
        </div>

        <form onSubmit={handleUnlock} className="space-y-3">
          <input
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={isAr ? 'رمز الدخول الخاص...' : 'Enter access code...'}
            className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-4 py-3 text-sm text-white text-center font-mono focus:outline-none focus:border-cyan-400"
            autoFocus
          />
          {err && <div className="text-xs text-rose-400">{err}</div>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#00d2ff] to-blue-600 text-slate-950 font-bold text-sm hover:brightness-110 transition-all disabled:opacity-60"
          >
            {loading ? (isAr ? 'جاري التحقق...' : 'Verifying...') : isAr ? 'فتح المنصة' : 'Unlock Platform'}
          </button>
        </form>
      </div>
    </div>
  );
}

// =========================================================================
// MAIN STEALTH SOVEREIGN SECRET GATEWAY MODAL
// =========================================================================
export function SovereignSecretGateway() {
  const {
    lang,
    secretGatewayOpen,
    closeSecretGateway,
    sovereignConfig,
    refreshSovereignConfig,
    warRoomMode,
    setWarRoomMode
  } = useApp();
  const isAr = lang === 'ar';

  const [token, setToken] = useState(() => getStoredAdminToken());
  const [accessCode, setAccessCode] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState('omni'); // omni | vault | lockdown | ai | hero
  const [overview, setOverview] = useState(null);
  const [loadingOv, setLoadingOv] = useState(false);
  const [toast, setToast] = useState('');

  // Tab 1: Omni-Scan state
  const [omniTarget, setOmniTarget] = useState('');
  const [omniLoading, setOmniLoading] = useState(false);
  const [omniResult, setOmniResult] = useState(null);
  const [omniErr, setOmniErr] = useState('');

  // Tab 2: Encrypted Vault state
  const [vaultEntries, setVaultEntries] = useState([]);
  const [vaultSearch, setVaultSearch] = useState('');
  const [vaultTitle, setVaultTitle] = useState('');
  const [vaultContent, setVaultContent] = useState('');
  const [vaultCategory, setVaultCategory] = useState('intel');
  const [vaultSeverity, setVaultSeverity] = useState('high');
  const [vaultSaving, setVaultSaving] = useState(false);
  const [copiedId, setCopiedId] = useState('');

  // Tab 3 & 5: Config form state
  const [cfgForm, setCfgForm] = useState(() => ({ ...sovereignConfig, privateAccessCode: '' }));
  const [savingCfg, setSavingCfg] = useState(false);

  // Tab 4: God-Mode AI Commander
  const [aiMsgs, setAiMsgs] = useState([]);
  const [aiInput, setAiInput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  // Tab 5: VIP Link generator
  const [vipName, setVipName] = useState('');
  const [vipNote, setVipNote] = useState('');
  const [vipCopied, setVipCopied] = useState(false);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  const loadAllAdminData = useCallback(
    async (tok) => {
      if (!tok) return;
      setLoadingOv(true);
      try {
        const [ov, vRes] = await Promise.all([
          sovFetch('/overview', { token: tok }),
          sovFetch('/vault', { token: tok })
        ]);
        setOverview(ov);
        if (ov.config) {
          setCfgForm((prev) => ({ ...ov.config, privateAccessCode: prev.privateAccessCode || '' }));
        }
        setVaultEntries(vRes.entries || []);
      } catch (err) {
        if (err.status === 401) {
          try { sessionStorage.removeItem('cs_admin_token'); } catch {}
          setToken('');
          window.dispatchEvent(new Event('cs-admin-auth-change'));
        }
      } finally {
        setLoadingOv(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!secretGatewayOpen) return;
    const tok = getStoredAdminToken();
    setToken(tok);
    if (tok) loadAllAdminData(tok);
  }, [secretGatewayOpen, loadAllAdminData]);

  useEffect(() => {
    if (!secretGatewayOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeSecretGateway();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [secretGatewayOpen, closeSecretGateway]);

  if (!secretGatewayOpen) return null;

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    if (!accessCode.trim()) return;
    setAuthLoading(true);
    setAuthErr('');
    try {
      const res = await sovFetch('/auth', { method: 'POST', body: { accessCode: accessCode.trim() } });
      try { sessionStorage.setItem('cs_admin_token', res.token); } catch {}
      window.dispatchEvent(new Event('cs-admin-auth-change'));
      setToken(res.token);
      setAccessCode('');
      await loadAllAdminData(res.token);
    } catch (err) {
      setAuthErr(err.message || (isAr ? 'رمز المدير غير صحيح.' : 'Invalid admin code.'));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    try {
      const tok = getStoredAdminToken();
      if (tok) fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${tok}` } }).catch(() => {});
      sessionStorage.removeItem('cs_admin_token');
    } catch {}
    window.dispatchEvent(new Event('cs-admin-auth-change'));
    setToken('');
    setOverview(null);
  };

  const handleRunOmniScan = async (e) => {
    e.preventDefault();
    if (!omniTarget.trim()) return;
    setOmniLoading(true);
    setOmniErr('');
    setOmniResult(null);
    try {
      const res = await sovFetch('/omni-scan', {
        method: 'POST',
        token,
        body: { target: omniTarget.trim(), lang }
      });
      setOmniResult(res);
    } catch (err) {
      setOmniErr(err.message || 'Omni-Scan failed');
    } finally {
      setOmniLoading(false);
    }
  };

  const handleSaveOmniToVault = async () => {
    if (!omniResult) return;
    try {
      const summary = `Target: ${omniResult.target} (${omniResult.targetType})\nScanned: ${omniResult.scannedAt}\n\nAI Briefing:\n${omniResult.aiBriefing}\n\nRaw Modules:\n${JSON.stringify(omniResult.modules, null, 2)}`;
      const res = await sovFetch('/vault', {
        method: 'POST',
        token,
        body: {
          title: `Omni-Scan: ${omniResult.target}`,
          content: summary,
          category: 'target',
          severity: 'high'
        }
      });
      setVaultEntries((prev) => [res.entry, ...prev]);
      showToast(isAr ? 'تم حفظ التقرير مشفّراً بـ AES-256 داخل الخزنة!' : 'Saved encrypted to AES-256 Vault!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleCreateVaultNote = async (e) => {
    e.preventDefault();
    if (!vaultTitle.trim() || !vaultContent.trim()) return;
    setVaultSaving(true);
    try {
      const res = await sovFetch('/vault', {
        method: 'POST',
        token,
        body: {
          title: vaultTitle.trim(),
          content: vaultContent.trim(),
          category: vaultCategory,
          severity: vaultSeverity
        }
      });
      setVaultEntries((prev) => [res.entry, ...prev]);
      setVaultTitle('');
      setVaultContent('');
      showToast(isAr ? 'تم التشفير والحفظ بـ AES-256-GCM بنجاح' : 'Encrypted with AES-256-GCM & saved');
    } catch (err) {
      showToast(err.message);
    } finally {
      setVaultSaving(false);
    }
  };

  const handleDeleteVault = async (id) => {
    try {
      await sovFetch(`/vault/${encodeURIComponent(id)}`, { method: 'DELETE', token });
      setVaultEntries((prev) => prev.filter((x) => x.id !== id));
    } catch {}
  };

  const handleWipeVault = async () => {
    if (!window.confirm(isAr ? 'تأكيد مسح جميع السجلات المشفّرة نهائياً؟' : 'Permanently wipe ALL encrypted vault notes?')) return;
    try {
      await sovFetch('/vault/wipe/all', { method: 'DELETE', token });
      setVaultEntries([]);
      showToast(isAr ? 'تم مسح الخزنة بالكامل.' : 'Vault wiped.');
    } catch {}
  };

  const handleSaveConfig = async (overridePatch = null) => {
    setSavingCfg(true);
    try {
      const payload = overridePatch ? { ...cfgForm, ...overridePatch } : cfgForm;
      const res = await sovFetch('/config', { method: 'PUT', token, body: payload });
      setCfgForm({ ...res.config, privateAccessCode: '' });
      await refreshSovereignConfig();
      showToast(isAr ? 'تم تطبيق الإعدادات وحفظها بقاعدة البيانات فوراً ✅' : 'Live settings saved to PostgreSQL ✅');
    } catch (err) {
      showToast(err.message);
    } finally {
      setSavingCfg(false);
    }
  };

  const toggleHiddenModule = (modId) => {
    const current = Array.isArray(cfgForm.hiddenModules) ? cfgForm.hiddenModules : [];
    const next = current.includes(modId) ? current.filter((m) => m !== modId) : [...current, modId];
    setCfgForm((prev) => ({ ...prev, hiddenModules: next }));
    handleSaveConfig({ hiddenModules: next });
  };

  const handleKillOtherSessions = async () => {
    try {
      await sovFetch('/kill-sessions', { method: 'POST', token });
      showToast(isAr ? 'تم طرد وإنهاء جميع جلسات المدير الأخرى فوراً!' : 'All other admin sessions revoked!');
      loadAllAdminData(token);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleSendAiCommander = async (customPrompt = null) => {
    const q = String(customPrompt ?? aiInput).trim();
    if (!q || aiBusy) return;
    const nextMsgs = [...aiMsgs, { role: 'user', content: q }];
    setAiMsgs(nextMsgs);
    if (!customPrompt) setAiInput('');
    setAiBusy(true);
    try {
      const res = await sovFetch('/ai-commander', {
        method: 'POST',
        token,
        body: { message: q, lang, history: nextMsgs.slice(-6) }
      });
      setAiMsgs((prev) => [...prev, { role: 'assistant', content: res.reply }]);
    } catch (err) {
      setAiMsgs((prev) => [...prev, { role: 'assistant', content: `⚠️ ${err.message}` }]);
    } finally {
      setAiBusy(false);
    }
  };

  const generatedVipUrl = vipName.trim()
    ? `${window.location.origin}/?vip=${encodeVipPayload(vipName, vipNote)}`
    : '';

  const filteredVault = vaultSearch.trim()
    ? vaultEntries.filter((e) =>
        `${e.title} ${e.content} ${e.category}`.toLowerCase().includes(vaultSearch.trim().toLowerCase())
      )
    : vaultEntries;

  return createPortal(
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
      onClick={closeSecretGateway}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden rounded-3xl border border-cyan-400/30 bg-[#060a12] text-white shadow-[0_30px_90px_-15px_rgba(0,210,255,0.28)]"
      >
        {/* Top Sovereign Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-gradient-to-r from-[#081322] via-[#070b14] to-[#160910] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00d2ff]/20 to-[#ff2a4b]/20 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-[#00d2ff]" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#00d2ff] flex items-center gap-2">
                <span>SOVEREIGN SECRET GATEWAY</span>
                <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px]">
                  STEALTH ADMIN
                </span>
              </div>
              <h2 className="font-display font-bold text-base sm:text-lg text-white truncate">
                {isAr ? 'البوابة السيادية السرية — غرفة القيادة العليا' : 'Sovereign Vault — Executive Command'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {token && (
              <>
                <button
                  type="button"
                  onClick={() => loadAllAdminData(token)}
                  className="p-2 rounded-xl border border-white/10 bg-white/[0.04] hover:border-cyan-400/50 text-slate-300"
                  title={isAr ? 'تحديث البيانات' : 'Refresh'}
                >
                  <RefreshCw className={`w-4 h-4 ${loadingOv ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-bold"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isAr ? 'قفل' : 'Lock'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={closeSecretGateway}
              className="p-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/10 text-slate-300"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Toast feedback */}
        {toast && (
          <div className="px-5 py-2 bg-emerald-500/15 border-b border-emerald-400/30 text-emerald-300 text-xs font-semibold text-center">
            {toast}
          </div>
        )}

        {/* UNLOCKED vs LOCKED BODY */}
        {!token ? (
          <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#00d2ff]/15 to-[#ff2a4b]/15 border border-cyan-400/35 flex items-center justify-center">
              <Lock className="w-8 h-8 text-[#00d2ff]" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="font-display text-xl font-bold text-white">
                {isAr ? 'تحقق الهوية السيادية للمدير' : 'Sovereign Administrator Verification'}
              </h3>
              <p className="text-xs text-slate-400">
                {isAr
                  ? 'أدخل رمز دخول المدير لفتح الضربة الاستخباراتية، الخزنة المشفّرة AES-256، درع السيطرة، والمستشار القيادي AI.'
                  : 'Enter your Admin Access Code to unlock Omni-Scan, AES-256 Vault, Platform Lockdown, and AI Commander.'}
              </p>
            </div>

            <form onSubmit={handleAdminLogin} className="w-full max-w-sm space-y-3">
              <input
                type="password"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder={isAr ? 'رمز دخول المدير (ADMIN_ACCESS_CODE)...' : 'Admin Access Code...'}
                className="w-full rounded-xl bg-white/[0.04] border border-cyan-400/30 px-4 py-3 text-sm text-white text-center font-mono focus:outline-none focus:border-[#00d2ff]"
                autoFocus
              />
              {authErr && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {authErr}
                </div>
              )}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#00d2ff] to-blue-600 text-slate-950 font-bold text-sm hover:brightness-110 transition-all inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                <span>{isAr ? 'فتح البوابة السرية' : 'Unlock Sovereign Gateway'}</span>
              </button>
            </form>
            <div className="text-[11px] font-mono text-slate-500">
              {isAr ? 'ملاحظة: جميع محاولات الدخول الفاشلة تُسجَّل تلقائياً في سجل المتسللين مع الـ IP.' : 'All failed attempts are logged with IP in the Intruder Log.'}
            </div>
          </div>
        ) : (
          <>
            {/* 5 God-Mode Navigation Tabs */}
            <div className="px-4 py-2.5 border-b border-white/10 bg-[#080e1a] flex flex-wrap items-center gap-1.5">
              {[
                { id: 'omni', icon: Crosshair, ar: 'الضربة الاستخباراتية', en: 'Omni-Scan' },
                { id: 'vault', icon: KeyRound, ar: `الخزنة AES-256 (${vaultEntries.length})`, en: `AES-256 Vault (${vaultEntries.length})` },
                { id: 'lockdown', icon: Lock, ar: 'درع السيطرة والأمان', en: 'Lockdown & Log' },
                { id: 'ai', icon: Bot, ar: 'المستشار القيادي AI', en: 'AI Commander' },
                { id: 'hero', icon: Sliders, ar: 'الافتتاحية و VIP', en: 'Hero & VIP' }
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                      active
                        ? 'bg-[#00d2ff] text-slate-950 shadow-[0_0_20px_rgba(0,210,255,0.3)]'
                        : 'bg-white/[0.04] border border-white/10 text-slate-300 hover:border-cyan-400/40 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{isAr ? t.ar : t.en}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {/* ==================== TAB 1: 1-CLICK SOVEREIGN OMNI-SCAN ==================== */}
              {activeTab === 'omni' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-cyan-400/20 bg-white/[0.02] p-4 sm:p-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#00d2ff]">
                      <Crosshair className="w-4 h-4" />
                      <span>
                        {isAr
                          ? 'ضربة استخباراتية شاملة — اكتب موقعاً أو IP أو بريداً أو @يوزر لتشغيل كل المحركات بالتوازي'
                          : '1-Click Parallel Omni-Scan — enter any Domain, URL, IP, Email, or @Username'}
                      </span>
                    </div>
                    <form onSubmit={handleRunOmniScan} className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={omniTarget}
                        onChange={(e) => setOmniTarget(e.target.value)}
                        placeholder={isAr ? 'مثال: example.com أو 1.1.1.1 أو user@domain.com أو @username' : 'e.g. example.com, 1.1.1.1, user@domain.com, @handle'}
                        className="flex-1 rounded-xl bg-[#050811] border border-white/15 px-4 py-3 text-sm text-white font-mono focus:outline-none focus:border-[#00d2ff]"
                        dir="ltr"
                      />
                      <button
                        type="submit"
                        disabled={omniLoading}
                        className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#00d2ff] to-blue-600 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 shrink-0"
                      >
                        {omniLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                        <span>{omniLoading ? (isAr ? 'جاري الفحص الشامل...' : 'Scanning...') : isAr ? 'إطلاق الفحص الصاروخي' : 'Launch Omni-Scan'}</span>
                      </button>
                    </form>
                    {omniErr && <div className="text-xs text-rose-400">{omniErr}</div>}
                  </div>

                  {omniResult && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-500/5 px-4 py-3">
                        <div className="text-xs font-mono text-emerald-300">
                          TARGET: <strong className="text-white">{omniResult.target}</strong> • TYPE: {omniResult.targetType.toUpperCase()} • {(omniResult.durationMs / 1000).toFixed(1)}s
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveOmniToVault}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-xs font-bold hover:bg-cyan-500/25"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>{isAr ? 'حفظ مشفّراً بالخزنة AES-256' : 'Save Encrypted to Vault'}</span>
                        </button>
                      </div>

                      {/* Real Multi-Engine Cards */}
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {omniResult.modules?.website && (
                          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
                            <div className="text-[10px] font-mono uppercase text-[#00d2ff]">WEBSITE SECURITY</div>
                            {omniResult.modules.website.ok ? (
                              <>
                                <div className="text-2xl font-black text-white">
                                  {omniResult.modules.website.grade} <span className="text-sm font-mono text-cyan-300">({omniResult.modules.website.score}/100)</span>
                                </div>
                                <div className="text-xs text-slate-400">
                                  Risk: {omniResult.modules.website.riskLevel} • Findings: {omniResult.modules.website.findingsCount ?? 0}
                                </div>
                              </>
                            ) : (
                              <div className="text-xs text-amber-300">{omniResult.modules.website.error}</div>
                            )}
                          </div>
                        )}

                        {omniResult.modules?.phishing && (
                          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
                            <div className="text-[10px] font-mono uppercase text-rose-400">PHISHING INTEL</div>
                            {omniResult.modules.phishing.ok ? (
                              <>
                                <div className="text-xl font-black text-white">{omniResult.modules.phishing.verdict}</div>
                                <div className="text-xs text-slate-400">
                                  Risk Score: {omniResult.modules.phishing.riskScore}/100 • Indicators: {omniResult.modules.phishing.indicatorsCount}
                                </div>
                              </>
                            ) : (
                              <div className="text-xs text-amber-300">{omniResult.modules.phishing.error}</div>
                            )}
                          </div>
                        )}

                        {omniResult.modules?.ip && (
                          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
                            <div className="text-[10px] font-mono uppercase text-emerald-400">IP REPUTATION</div>
                            {omniResult.modules.ip.ok ? (
                              <>
                                <div className="text-base font-mono font-bold text-white">{omniResult.modules.ip.ip}</div>
                                <div className="text-xs text-slate-300">{omniResult.modules.ip.verdict} ({omniResult.modules.ip.riskScore}/100)</div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {omniResult.modules.ip.country || '—'} • {omniResult.modules.ip.org || '—'}
                                </div>
                              </>
                            ) : (
                              <div className="text-xs text-amber-300">{omniResult.modules.ip.error}</div>
                            )}
                          </div>
                        )}

                        {omniResult.modules?.email && (
                          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
                            <div className="text-[10px] font-mono uppercase text-amber-300">EMAIL OSINT</div>
                            {omniResult.modules.email.ok ? (
                              <>
                                <div className="text-sm font-bold text-white">{omniResult.modules.email.domain}</div>
                                <div className="text-xs text-slate-300">
                                  MX: {omniResult.modules.email.mxCount} • SPF: {omniResult.modules.email.spf ? '✅' : '❌'} • DMARC: {omniResult.modules.email.dmarc ? '✅' : '❌'}
                                </div>
                                <div className="text-xs text-slate-400">Breaches: {omniResult.modules.email.breachesCount}</div>
                              </>
                            ) : (
                              <div className="text-xs text-amber-300">{omniResult.modules.email.error}</div>
                            )}
                          </div>
                        )}

                        {omniResult.modules?.username && (
                          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2 sm:col-span-2 lg:col-span-3">
                            <div className="text-[10px] font-mono uppercase text-purple-300">USERNAME OSINT</div>
                            {omniResult.modules.username.ok ? (
                              <>
                                <div className="text-sm font-bold text-white">
                                  @{omniResult.modules.username.username} — {omniResult.modules.username.foundCount} {isAr ? 'حساب مرصود' : 'matches'}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {(omniResult.modules.username.topMatches || []).map((m, idx) => (
                                    <a
                                      key={idx}
                                      href={m.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-400/30 text-xs text-cyan-200 hover:bg-cyan-500/20"
                                    >
                                      {m.platform} ({m.confidence}%)
                                    </a>
                                  ))}
                                </div>
                              </>
                            ) : (
                              <div className="text-xs text-amber-300">{omniResult.modules.username.error}</div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* AI Executive Briefing */}
                      <div className="rounded-2xl border border-cyan-400/25 bg-[#091222] p-4 sm:p-5 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#00d2ff]">
                          <Bot className="w-4 h-4" />
                          <span>{isAr ? 'الملخص الاستخباراتي القيادي (AI Executive Dossier)' : 'AI Executive Intelligence Briefing'}</span>
                        </div>
                        <div className="text-xs sm:text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {omniResult.aiBriefing}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ==================== TAB 2: AES-256-GCM ENCRYPTED INTEL VAULT ==================== */}
              {activeTab === 'vault' && (
                <div className="grid lg:grid-cols-12 gap-5">
                  <form onSubmit={handleCreateVaultNote} className="lg:col-span-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3 h-fit">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#00d2ff] flex items-center gap-1.5">
                        <Plus className="w-4 h-4" />
                        <span>{isAr ? 'إضافة سجل سري مشفّر' : 'Add Encrypted Record'}</span>
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                        AES-256-GCM
                      </span>
                    </div>
                    <input
                      type="text"
                      value={vaultTitle}
                      onChange={(e) => setVaultTitle(e.target.value)}
                      placeholder={isAr ? 'عنوان السجل (مثال: ملاحظة برج النائم أو IP مشبوه)...' : 'Record title...'}
                      className="w-full rounded-xl bg-[#050811] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00d2ff]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={vaultCategory}
                        onChange={(e) => setVaultCategory(e.target.value)}
                        className="rounded-xl bg-[#050811] border border-white/15 px-2.5 py-2 text-xs text-white"
                      >
                        <option value="intel">{isAr ? 'استخبارات' : 'Intel'}</option>
                        <option value="network">{isAr ? 'شبكة / أبراج' : 'Network / ISP'}</option>
                        <option value="incident">{isAr ? 'حادثة أمنية' : 'Incident'}</option>
                        <option value="target">{isAr ? 'هدف فحص' : 'Target'}</option>
                        <option value="note">{isAr ? 'ملاحظة خاصة' : 'Private Note'}</option>
                      </select>
                      <select
                        value={vaultSeverity}
                        onChange={(e) => setVaultSeverity(e.target.value)}
                        className="rounded-xl bg-[#050811] border border-white/15 px-2.5 py-2 text-xs text-white"
                      >
                        <option value="info">{isAr ? 'عادي' : 'Info'}</option>
                        <option value="medium">{isAr ? 'متوسط' : 'Medium'}</option>
                        <option value="high">{isAr ? 'مهم' : 'High'}</option>
                        <option value="critical">{isAr ? 'سري للغاية' : 'Critical'}</option>
                      </select>
                    </div>
                    <textarea
                      rows={5}
                      value={vaultContent}
                      onChange={(e) => setVaultContent(e.target.value)}
                      placeholder={isAr ? 'اكتب المحتوى السري هنا — يُشفّر تلقائياً بـ AES-256-GCM قبل الحفظ بقاعدة البيانات...' : 'Secret content (encrypted with AES-256-GCM at rest)...'}
                      className="w-full rounded-xl bg-[#050811] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00d2ff]"
                    />
                    <button
                      type="submit"
                      disabled={vaultSaving}
                      className="w-full py-2.5 rounded-xl bg-[#00d2ff] text-slate-950 font-bold text-xs hover:brightness-110 disabled:opacity-60"
                    >
                      {vaultSaving ? (isAr ? 'جاري التشفير...' : 'Encrypting...') : isAr ? 'تشفير وحفظ في الخزنة' : 'Encrypt & Store'}
                    </button>
                  </form>

                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={vaultSearch}
                        onChange={(e) => setVaultSearch(e.target.value)}
                        placeholder={isAr ? 'بحث داخل الخزنة المشفّرة...' : 'Search decrypted vault...'}
                        className="flex-1 rounded-xl bg-[#050811] border border-white/15 px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#00d2ff]"
                      />
                      {vaultEntries.length > 0 && (
                        <button
                          type="button"
                          onClick={handleWipeVault}
                          className="px-3 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-bold shrink-0"
                        >
                          {isAr ? 'تدمير الكل' : 'Wipe All'}
                        </button>
                      )}
                    </div>

                    {filteredVault.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
                        {isAr ? 'الخزنة فارغة حالياً. أضف أول سجل مشفّر من اليمين.' : 'Vault is empty. Add your first AES-256 encrypted record.'}
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[420px] overflow-y-auto pe-1">
                        {filteredVault.map((entry) => (
                          <div key={entry.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-white">{entry.title}</div>
                                <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                  {entry.category.toUpperCase()} • {entry.severity.toUpperCase()} • {entry.encryption} • {new Date(entry.createdAt).toLocaleString()}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(entry.content);
                                    setCopiedId(entry.id);
                                    setTimeout(() => setCopiedId(''), 1500);
                                  }}
                                  className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-slate-300"
                                >
                                  {copiedId === entry.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteVault(entry.id)}
                                  className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="text-xs text-slate-200 whitespace-pre-wrap bg-[#050811] rounded-xl p-3 border border-white/[0.06] leading-relaxed">
                              {entry.content}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ==================== TAB 3: LOCKDOWN, TELEMETRY & INTRUDER LOG ==================== */}
              {activeTab === 'lockdown' && (
                <div className="space-y-5">
                  {/* Live Executive Telemetry Strip (Server + MikroTik RB2011) */}
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-2xl border border-cyan-400/20 bg-white/[0.03] p-4">
                      <div className="text-[10px] font-mono text-slate-400">RENDER SERVER</div>
                      <div className="text-lg font-black text-emerald-300 mt-1">
                        {overview?.server ? `${Math.floor(overview.server.uptimeSeconds / 60)}m UP` : '—'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        RAM: {overview?.server?.rssMb ?? '—'} MB
                      </div>
                    </div>

                    <div className="rounded-2xl border border-cyan-400/20 bg-white/[0.03] p-4">
                      <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                        <Server className="w-3 h-3 text-[#00d2ff]" /> MIKROTIK RB2011
                      </div>
                      <div className={`text-lg font-black mt-1 ${overview?.mikrotik?.connected ? 'text-emerald-300' : 'text-rose-400'}`}>
                        {overview?.mikrotik?.connected ? 'CONNECTED LIVE' : 'OFFLINE'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        CPU: {overview?.mikrotik?.cpuLoad ?? '—'}% • PPPoE: {overview?.mikrotik?.pppoeActive ?? 0}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-cyan-400/20 bg-white/[0.03] p-4">
                      <div className="text-[10px] font-mono text-slate-400">DUAL WAN (ether1 / ether3)</div>
                      <div className="text-sm font-mono font-bold text-white mt-1">
                        E1: {overview?.mikrotik?.wan1Up ? `${overview.mikrotik.wan1RxMbps}M` : 'DOWN'} • E3: {overview?.mikrotik?.wan2Up ? `${overview.mikrotik.wan2RxMbps}M` : 'DOWN'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        Sectors Online: {overview?.mikrotik?.sectorsSummary?.online ?? 0}/{overview?.mikrotik?.sectorsSummary?.total ?? 0}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 flex flex-col justify-between gap-2">
                      <div className="text-[10px] font-mono text-rose-300">EMERGENCY KILL-SWITCH</div>
                      <button
                        type="button"
                        onClick={handleKillOtherSessions}
                        className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors"
                      >
                        {isAr ? 'طرد كل الجلسات الأخرى فوراً' : 'Revoke All Other Sessions'}
                      </button>
                    </div>
                  </div>

                  {/* Private Mode Lockdown Card */}
                  <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.04] p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-white flex items-center gap-2">
                          <Lock className="w-4 h-4 text-amber-300" />
                          <span>{isAr ? 'وضع القفل الخاص للمنصة (Private Vault Mode)' : 'Platform Private Vault Mode'}</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {isAr
                            ? 'عند التفعيل، لا يفتح الموقع لأي زائر إلا بإدخال كود الدعوة الخاص أدناه (وأنت كمدير تبقى تدخل طبيعي).'
                            : 'When enabled, public visitors must enter the Private Access Code below to enter the platform.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !cfgForm.privateMode;
                          setCfgForm((p) => ({ ...p, privateMode: next }));
                          handleSaveConfig({ privateMode: next });
                        }}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                          cfgForm.privateMode
                            ? 'bg-rose-600 text-white'
                            : 'bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        {cfgForm.privateMode ? (isAr ? '🔴 مقفل (اضغط للفتح للعامة)' : '🔴 LOCKED (Click to Open)') : (isAr ? '🟢 مفتوح للعامة (اضغط للقفل)' : '🟢 PUBLIC (Click to Lock)')}
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={cfgForm.privateAccessCode || ''}
                        onChange={(e) => setCfgForm((p) => ({ ...p, privateAccessCode: e.target.value }))}
                        placeholder={isAr ? 'تعيين/تغيير رمز الدخول الخاص للضيوف (4 أحرف على الأقل)...' : 'Set/update guest Private Access Code (min 4 chars)...'}
                        className="flex-1 rounded-xl bg-[#050811] border border-white/15 px-3.5 py-2 text-xs text-white font-mono"
                      />
                      <button
                        type="button"
                        disabled={savingCfg}
                        onClick={() => handleSaveConfig()}
                        className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs hover:brightness-110 shrink-0"
                      >
                        {isAr ? 'حفظ الرمز' : 'Save Code'}
                      </button>
                    </div>
                  </div>

                  {/* Module Kill-Switch Grid */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-3">
                    <div className="text-xs font-bold text-[#00d2ff]">
                      {isAr ? 'إظهار / إخفاء أقسام المنصة عن الزوار لايف (تبقى ظاهرة للمدير دائماً)' : 'Live Public Module Visibility Switch (Always visible to Admin)'}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                      {ALL_PLATFORM_MODULES.map((m) => {
                        const hidden = (cfgForm.hiddenModules || []).includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => toggleHiddenModule(m.id)}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                              hidden
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                                : 'border-emerald-500/25 bg-emerald-500/5 text-slate-200 hover:border-cyan-400/40'
                            }`}
                          >
                            <span className="truncate">{isAr ? m.ar : m.en}</span>
                            {hidden ? <EyeOff className="w-3.5 h-3.5 shrink-0" /> : <Eye className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Live Intruder & Audit Log */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                      <AlertTriangle className="w-4 h-4" />
                      <span>{isAr ? 'سجل المتسللين والعمليات السيادية الحي' : 'Live Intruder & Sovereign Audit Log'}</span>
                    </div>
                    <div className="max-h-52 overflow-y-auto divide-y divide-white/[0.06] text-xs">
                      {(overview?.intruders || []).length === 0 ? (
                        <div className="py-4 text-center text-slate-500">{isAr ? 'لا توجد محاولات مسجلة حتى الآن.' : 'No security events logged yet.'}</div>
                      ) : (
                        (overview?.intruders || []).map((ev) => (
                          <div key={ev.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`px-2 py-0.5 rounded font-mono text-[10px] ${/fail|lock/i.test(ev.eventType) ? 'bg-rose-500/20 text-rose-300' : 'bg-cyan-500/15 text-cyan-300'}`}>
                                {ev.eventType}
                              </span>
                              <span className="text-slate-200 truncate">{ev.detail}</span>
                            </div>
                            <div className="font-mono text-[10px] text-slate-400 shrink-0">
                              {ev.ipAddress} • {new Date(ev.createdAt).toLocaleTimeString()}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== TAB 4: GOD-MODE AI COMMANDER ==================== */}
              {activeTab === 'ai' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {[
                      isAr ? 'أعطني تقرير قيادي شامل عن السيرفر والمايكروتك والأمان الآن' : 'Give me a live executive briefing on server, MikroTik & security now',
                      isAr ? 'هل توجد أي محاولات تسلل أو تنبيهات خطيرة اليوم؟' : 'Are there any intrusion attempts or critical alerts today?',
                      isAr ? 'شنو تقييمك لصحة الشبكة والسكترات وهل أحتاج تدخل؟' : 'Assess my ISP network & sectors health and recommend next actions'
                    ].map((q, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleSendAiCommander(q)}
                        className="px-3 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 hover:bg-cyan-500/20 text-xs text-cyan-200"
                      >
                        ⚡ {q}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#050811] p-4 min-h-[260px] max-h-[360px] overflow-y-auto space-y-3">
                    {aiMsgs.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-400 space-y-1">
                        <Bot className="w-8 h-8 text-[#00d2ff] mx-auto mb-2" />
                        <div>{isAr ? 'المستشار القيادي مرتبط مباشرةً بأرقام سيرفرك وراوتر MikroTik وسجل الأمان.' : 'AI Commander is wired directly to your live Server, MikroTik & Security telemetry.'}</div>
                      </div>
                    ) : (
                      aiMsgs.map((m, idx) => (
                        <div
                          key={idx}
                          className={`rounded-2xl p-3.5 text-xs sm:text-sm whitespace-pre-wrap leading-relaxed ${
                            m.role === 'user'
                              ? 'bg-cyan-500/15 border border-cyan-400/30 text-white ms-8'
                              : 'bg-white/[0.04] border border-white/10 text-slate-200 me-8'
                          }`}
                        >
                          {m.content}
                        </div>
                      ))
                    )}
                    {aiBusy && (
                      <div className="flex items-center gap-2 text-xs text-cyan-300">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{isAr ? 'جاري تحليل البيانات الحية...' : 'Analyzing live telemetry...'}</span>
                      </div>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendAiCommander();
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={aiInput}
                      onChange={(e) => setAiInput(e.target.value)}
                      placeholder={isAr ? 'اسأل المستشار القيادي عن سيرفرك أو راوترك أو الأمان...' : 'Ask AI Commander about your server, MikroTik, or security...'}
                      className="flex-1 rounded-xl bg-[#050811] border border-white/15 px-4 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-[#00d2ff]"
                    />
                    <button
                      type="submit"
                      disabled={aiBusy}
                      className="px-4 py-2.5 rounded-xl bg-[#00d2ff] text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                    >
                      <Send className="w-4 h-4" />
                      <span>{isAr ? 'إرسال' : 'Send'}</span>
                    </button>
                  </form>
                </div>
              )}

              {/* ==================== TAB 5: LIVE HERO DIRECTOR, WAR-ROOM & VIP LINKS ==================== */}
              {activeTab === 'hero' && (
                <div className="grid lg:grid-cols-2 gap-5">
                  {/* Live Hero Scene & Alert Director */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold text-[#00d2ff] flex items-center gap-1.5">
                        <Radar className="w-4 h-4" />
                        <span>{isAr ? 'مُخرج الافتتاحية الحي (ينطبق لجميع الزوار)' : 'Live Hero Director (Global)'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setWarRoomMode(!warRoomMode);
                          closeSecretGateway();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-[11px] font-bold hover:bg-rose-500/25"
                      >
                        {warRoomMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                        <span>{warRoomMode ? (isAr ? 'إنهاء العرض المسرحي' : 'Exit War-Room') : (isAr ? 'وضع العرض المسرحي 🎬' : 'War-Room Mode 🎬')}</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[11px] text-slate-400">{isAr ? 'مشهد خلفية الهيرو' : 'Hero Backdrop Scene'}</label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: 'worldmap', ar: '🌐 خريطة العالم', en: '🌐 World Map' },
                          { id: 'radar', ar: '📡 رادار عسكري', en: '📡 SOC Radar' },
                          { id: 'minimal', ar: '🌌 هدوء أسود', en: '🌌 Minimal' }
                        ].map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setCfgForm((p) => ({ ...p, scene: s.id }))}
                            className={`py-2 px-2 rounded-xl border text-xs font-bold ${
                              cfgForm.scene === s.id
                                ? 'border-[#00d2ff] bg-[#00d2ff]/15 text-white'
                                : 'border-white/10 bg-white/[0.03] text-slate-400'
                            }`}
                          >
                            {isAr ? s.ar : s.en}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[11px] text-slate-400">{isAr ? 'مستوى التأهب والألوان' : 'DEFCON Alert Level'}</label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: 'normal', ar: '🔵 مستقر', en: '🔵 Normal' },
                          { id: 'elevated', ar: '🟡 تأهب', en: '🟡 Elevated' },
                          { id: 'critical', ar: '🔴 دفاع قصوى', en: '🔴 Critical' }
                        ].map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => setCfgForm((p) => ({ ...p, alertLevel: a.id }))}
                            className={`py-2 px-2 rounded-xl border text-xs font-bold ${
                              cfgForm.alertLevel === a.id
                                ? 'border-[#00d2ff] bg-[#00d2ff]/15 text-white'
                                : 'border-white/10 bg-white/[0.03] text-slate-400'
                            }`}
                          >
                            {isAr ? a.ar : a.en}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-[11px] text-slate-400">{isAr ? 'سرعة حركة الأقواس' : 'Arc Speed'}</label>
                        <select
                          value={cfgForm.arcSpeed || 'normal'}
                          onChange={(e) => setCfgForm((p) => ({ ...p, arcSpeed: e.target.value }))}
                          className="w-full rounded-xl bg-[#050811] border border-white/15 px-3 py-2 text-xs text-white"
                        >
                          <option value="calm">{isAr ? 'هادئ' : 'Calm'}</option>
                          <option value="normal">{isAr ? 'متوازن' : 'Normal'}</option>
                          <option value="fast">{isAr ? 'سريع' : 'Fast'}</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[11px] text-slate-400">{isAr ? 'نبض عين النسر' : 'Eagle Eye Pulse'}</label>
                        <button
                          type="button"
                          onClick={() => setCfgForm((p) => ({ ...p, eagleEyePulse: !p.eagleEyePulse }))}
                          className={`w-full py-2 rounded-xl border text-xs font-bold ${
                            cfgForm.eagleEyePulse ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300' : 'border-white/10 bg-white/[0.03] text-slate-400'
                          }`}
                        >
                          {cfgForm.eagleEyePulse ? (isAr ? 'مفعّل ✅' : 'Enabled ✅') : (isAr ? 'متوقف' : 'Disabled')}
                        </button>
                      </div>
                    </div>

                    {/* Broadcast Banner */}
                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <label className="flex items-center justify-between text-xs text-slate-300">
                        <span>{isAr ? 'شريط إعلان عاجل أعلى الافتتاحية' : 'Top Broadcast Announcement Banner'}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(cfgForm.bannerEnabled)}
                          onChange={(e) => setCfgForm((p) => ({ ...p, bannerEnabled: e.target.checked }))}
                          className="w-4 h-4 accent-[#00d2ff]"
                        />
                      </label>
                      {cfgForm.bannerEnabled && (
                        <input
                          type="text"
                          value={cfgForm.bannerTextAr || ''}
                          onChange={(e) => setCfgForm((p) => ({ ...p, bannerTextAr: e.target.value, bannerTextEn: e.target.value }))}
                          placeholder={isAr ? 'نص الإعلان (مثال: عرض مشروع التخرج — جامعة المستقبل 2026)...' : 'Announcement banner text...'}
                          className="w-full rounded-xl bg-[#050811] border border-white/15 px-3 py-2 text-xs text-white"
                        />
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={savingCfg}
                      onClick={() => handleSaveConfig()}
                      className="w-full py-2.5 rounded-xl bg-[#00d2ff] text-slate-950 font-bold text-xs hover:brightness-110 disabled:opacity-60"
                    >
                      {savingCfg ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ وتطبيق على المنصة فوراً' : 'Save & Apply Live'}
                    </button>
                  </div>

                  {/* VIP Royal Invitation Link Generator */}
                  <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-amber-500/[0.06] to-transparent p-4 sm:p-5 space-y-3.5 h-fit">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                      <Crown className="w-4 h-4" />
                      <span>{isAr ? 'مولّد روابط الترحيب الملكي VIP (للجنة المناقشة والضيوف 🎓)' : 'VIP Personalized Welcome Link Generator 🎓'}</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {isAr
                        ? 'اكتب اسم الضيف أو اللجنة وسيولّد النظام رابطاً خاصاً يفتح بافتتاحية سينمائية ترحّب بالضيف باسمه مباشرة فوق الدرع والخريطة.'
                        : 'Enter a guest or committee name to generate a shareable link with a 3-second cinematic personalized greeting.'}
                    </p>
                    <input
                      type="text"
                      value={vipName}
                      onChange={(e) => setVipName(e.target.value)}
                      placeholder={isAr ? 'اسم الضيف (مثال: لجنة مناقشة جامعة المستقبل أو د. أحمد)...' : 'Guest name (e.g. Dr. Ahmed / Graduation Committee)...'}
                      className="w-full rounded-xl bg-[#050811] border border-white/15 px-3.5 py-2.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={vipNote}
                      onChange={(e) => setVipNote(e.target.value)}
                      placeholder={isAr ? 'رسالة ترحيب قصيرة اختيارية...' : 'Optional custom greeting line...'}
                      className="w-full rounded-xl bg-[#050811] border border-white/15 px-3.5 py-2.5 text-xs text-white"
                    />

                    {generatedVipUrl && (
                      <div className="space-y-2 pt-2">
                        <div className="rounded-xl bg-[#050811] border border-amber-400/30 p-3 font-mono text-[11px] text-amber-200 break-all" dir="ltr">
                          {generatedVipUrl}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(generatedVipUrl);
                              setVipCopied(true);
                              setTimeout(() => setVipCopied(false), 1800);
                            }}
                            className="flex-1 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5"
                          >
                            {vipCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{vipCopied ? (isAr ? 'تم النسخ!' : 'Copied!') : (isAr ? 'نسخ رابط الدعوة' : 'Copy VIP Link')}</span>
                          </button>
                          <a
                            href={generatedVipUrl}
                            className="px-4 py-2 rounded-xl border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center justify-center"
                          >
                            {isAr ? 'معاينة' : 'Preview'}
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}

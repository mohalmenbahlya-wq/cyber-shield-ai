import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldAlert,
  Lock,
  Unlock,
  X,
  Crosshair,
  KeyRound,
  Bot,
  Sliders,
  Loader2,
  Plus,
  Trash2,
  Copy,
  Check,
  LogOut,
  Send,
  RefreshCw,
  Crown,
  LayoutGrid,
  Puzzle,
  Palette,
  Users,
  Plug,
  Activity,
  History,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  CommandHqTab,
  PagesToolsTab,
  PluginsTab,
  DesignContentTab,
  UsersMfaTab,
  IntegrationsTab,
  SystemMonitorTab,
  BackupsAuditTab
} from './sovereign/SuperAdminTabs';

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
// PRIVATE MODE LOCK SCREEN (Shown only when Owner enables Private Vault Mode)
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

  // Ultra-stealth 5-tap emergency owner entry when site is locked
  const handleLockTap = () => {
    const now = Date.now();
    if (now - tapRef.current.ts > 2000) tapRef.current.count = 0;
    tapRef.current.ts = now;
    tapRef.current.count += 1;
    if (tapRef.current.count >= 5) {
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
      setCode('');
      if (res.passToken) grantPrivatePass(res.passToken);
    } catch (ex) {
      setCode('');
      setErr(ex.message || (isAr ? 'رمز الدخول غير صحيح.' : 'Invalid access code.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[110] bg-[#050816] text-white flex items-center justify-center p-4"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_48%_at_24%_36%,rgba(0,210,255,0.14),transparent_70%),radial-gradient(ellipse_55%_48%_at_76%_36%,rgba(168,85,247,0.18),transparent_70%)] pointer-events-none" />
      <div className="relative w-full max-w-md rounded-3xl border border-amber-400/30 bg-[#080d1d]/95 backdrop-blur-2xl p-7 shadow-2xl space-y-6 text-center">
        <div
          onClick={handleLockTap}
          className="mx-auto w-16 h-16 rounded-2xl bg-purple-500/15 border border-amber-400/40 flex items-center justify-center select-none"
        >
          <Lock className="w-8 h-8 text-amber-300" />
        </div>

        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.26em] text-amber-300">
            PRIVATE VAULT MODE ACTIVE
          </div>
          <h1 className="font-display text-2xl font-black text-white">CYBER SHIELD AI</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            {isAr
              ? 'المنصة حالياً في وضع الحماية الخاصة. أدخل رمز الدعوة المصرح به للمتابعة.'
              : 'This platform is currently in Private Vault Mode. Enter an authorized access code to continue.'}
          </p>
        </div>

        <form onSubmit={handleUnlock} className="space-y-3" autoComplete="off">
          <input
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="••••••••••••"
            autoComplete="new-password"
            spellCheck={false}
            className="w-full rounded-xl bg-white/[0.04] border border-purple-400/35 px-4 py-3 text-sm text-white text-center font-mono focus:outline-none focus:border-cyan-400"
            autoFocus
          />
          {err && <div className="text-xs text-rose-400">{err}</div>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 via-purple-600 to-amber-500 text-white font-bold text-sm hover:brightness-110 transition-all disabled:opacity-60"
          >
            {loading ? (isAr ? 'جاري التحقق...' : 'Verifying...') : isAr ? 'فتح المنصة' : 'Unlock Platform'}
          </button>
        </form>
      </div>
    </div>
  );
}

// =========================================================================
// SOVEREIGN SUPER ADMIN COMMAND CENTER (OWNER-ONLY STEALTH GATEWAY)
// =========================================================================
export function SovereignSecretGateway() {
  const {
    lang,
    secretGatewayOpen,
    closeSecretGateway,
    sovereignConfig,
    controlPlane,
    refreshSovereignConfig,
    startDraftPreview,
    clearDraftPreview,
    warRoomMode,
    setWarRoomMode
  } = useApp();
  const isAr = lang === 'ar';

  const [token, setToken] = useState(() => getStoredAdminToken());
  const [accessCode, setAccessCode] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaStepRequired, setMfaStepRequired] = useState(false);
  const [authErr, setAuthErr] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState('hq');
  const [overview, setOverview] = useState(null);
  const [cpDraft, setCpDraft] = useState(() => ({ ...controlPlane }));
  const [cfgForm, setCfgForm] = useState(() => ({ ...sovereignConfig, privateAccessCode: '' }));
  const [users, setUsers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [currentJti, setCurrentJti] = useState(null);
  const [integrations, setIntegrations] = useState([]);
  const [monitor, setMonitor] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [loadingData, setLoadingData] = useState(false);
  const [savingCp, setSavingCp] = useState(false);
  const [savingCfg, setSavingCfg] = useState(false);
  const [toast, setToast] = useState('');

  // Preserved Classic Sovereign Ops: Omni-Scan, AES-256 Vault, AI Commander, VIP Link
  const [omniTarget, setOmniTarget] = useState('');
  const [omniLoading, setOmniLoading] = useState(false);
  const [omniResult, setOmniResult] = useState(null);
  const [omniErr, setOmniErr] = useState('');

  const [vaultEntries, setVaultEntries] = useState([]);
  const [vaultTitle, setVaultTitle] = useState('');
  const [vaultContent, setVaultContent] = useState('');
  const [vaultCategory, setVaultCategory] = useState('intel');
  const [vaultSeverity, setVaultSeverity] = useState('high');
  const [vaultSaving, setVaultSaving] = useState(false);

  const [aiMsgs, setAiMsgs] = useState([]);
  const [aiInput, setAiInput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const [vipName, setVipName] = useState('');
  const [vipNote, setVipNote] = useState('');
  const [vipCopied, setVipCopied] = useState(false);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }, []);

  const loadAllOwnerData = useCallback(async (tok) => {
    if (!tok) return;
    setLoadingData(true);
    try {
      const [ov, vRes, uRes, sRes, iRes, mRes, snRes, aRes] = await Promise.all([
        sovFetch('/overview', { token: tok }),
        sovFetch('/vault', { token: tok }),
        sovFetch('/users', { token: tok }),
        sovFetch('/sessions', { token: tok }),
        sovFetch('/integrations', { token: tok }),
        sovFetch('/monitor', { token: tok }),
        sovFetch('/snapshots', { token: tok }),
        sovFetch('/audit-log?limit=60', { token: tok })
      ]);
      setOverview(ov);
      if (ov.config) setCfgForm((prev) => ({ ...ov.config, privateAccessCode: prev.privateAccessCode || '' }));
      if (ov.controlPlane) setCpDraft(ov.controlPlane);
      setVaultEntries(vRes.entries || []);
      setUsers(uRes.users || []);
      setSessions(sRes.sessions || []);
      setCurrentJti(sRes.currentJti || null);
      setIntegrations(iRes.integrations || []);
      setMonitor(mRes);
      setSnapshots(snRes.snapshots || []);
      setAuditLogs(aRes.entries || []);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        try { sessionStorage.removeItem('cs_admin_token'); } catch {}
        setToken('');
        setAuthErr(err.message || (isAr ? 'مصادقة المالك مطلوبة.' : 'Owner authentication required.'));
        window.dispatchEvent(new Event('cs-admin-auth-change'));
      }
    } finally {
      setLoadingData(false);
    }
  }, [isAr]);

  useEffect(() => {
    if (!secretGatewayOpen) {
      setAccessCode('');
      setTotpCode('');
      return;
    }
    const tok = getStoredAdminToken();
    setToken(tok);
    if (tok) loadAllOwnerData(tok);
  }, [secretGatewayOpen, loadAllOwnerData]);

  useEffect(() => {
    if (!secretGatewayOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeSecretGateway();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [secretGatewayOpen, closeSecretGateway]);

  if (!secretGatewayOpen) return null;

  const handleOwnerLogin = async (e) => {
    e.preventDefault();
    if (!accessCode.trim()) return;
    setAuthLoading(true);
    setAuthErr('');
    try {
      const res = await sovFetch('/auth', {
        method: 'POST',
        body: {
          accessCode: accessCode.trim(),
          ...(mfaStepRequired && totpCode.trim() ? { totpCode: totpCode.trim() } : {})
        }
      });

      if (res.mfaRequired && !res.ok) {
        setMfaStepRequired(true);
        setAuthErr(isAr ? res.errorAr || 'أدخل رمز MFA المكون من 6 أرقام.' : res.error || 'Enter 6-digit MFA code.');
        return;
      }

      try { sessionStorage.setItem('cs_admin_token', res.token); } catch {}
      window.dispatchEvent(new Event('cs-admin-auth-change'));
      setToken(res.token);
      setAccessCode('');
      setTotpCode('');
      setMfaStepRequired(false);
      await loadAllOwnerData(res.token);
    } catch (err) {
      setTotpCode('');
      if (!err.data?.mfaRequired) setAccessCode('');
      setAuthErr(err.message || (isAr ? 'بيانات المالك غير صحيحة.' : 'Invalid owner credentials.'));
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
    clearDraftPreview();
    setToken('');
    setOverview(null);
    setAccessCode('');
    setTotpCode('');
    setMfaStepRequired(false);
  };

  const handleSaveSovConfig = async (overridePatch = null) => {
    setSavingCfg(true);
    try {
      const payload = overridePatch ? { ...cfgForm, ...overridePatch } : cfgForm;
      const res = await sovFetch('/config', { method: 'PUT', token, body: payload });
      setCfgForm({ ...res.config, privateAccessCode: '' });
      await refreshSovereignConfig();
      showToast(isAr ? 'تم حفظ الإعدادات الحية في قاعدة البيانات' : 'Live sovereign config saved');
    } catch (err) {
      showToast(err.message);
    } finally {
      setSavingCfg(false);
    }
  };

  const handlePublishControlPlane = async (label = 'Live Publish', directPatch = null) => {
    setSavingCp(true);
    try {
      const body = directPatch
        ? { ...directPatch, createAutoSnapshot: true, snapshotLabel: label }
        : {
            pages: cpDraft.pages,
            customPages: cpDraft.customPages,
            plugins: cpDraft.plugins,
            design: cpDraft.design,
            i18nOverrides: cpDraft.i18nOverrides,
            bannedIps: cpDraft.bannedIps,
            createAutoSnapshot: true,
            snapshotLabel: label
          };
      const res = await sovFetch('/control-plane', { method: 'PUT', token, body });
      if (res.controlPlane) setCpDraft(res.controlPlane);
      clearDraftPreview();
      await refreshSovereignConfig();
      await loadAllOwnerData(token);
      showToast(isAr ? 'تم نشر التغييرات حياً وحفظ نسخة احتياطية تلقائية ✓' : 'Published live with automatic backup snapshot ✓');
    } catch (err) {
      showToast(err.message);
    } finally {
      setSavingCp(false);
    }
  };

  const handlePreviewDraft = () => {
    startDraftPreview({
      sovereignConfig: cfgForm,
      controlPlane: cpDraft
    });
  };

  const handleRunOmniScan = async (e) => {
    e.preventDefault();
    if (!omniTarget.trim()) return;
    setOmniLoading(true);
    setOmniErr('');
    setOmniResult(null);
    try {
      const res = await sovFetch('/omni-scan', { method: 'POST', token, body: { target: omniTarget.trim(), lang } });
      setOmniResult(res);
    } catch (err) {
      setOmniErr(err.message || 'Omni-Scan failed');
    } finally {
      setOmniLoading(false);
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
        body: { title: vaultTitle.trim(), content: vaultContent.trim(), category: vaultCategory, severity: vaultSeverity }
      });
      setVaultEntries((prev) => [res.entry, ...prev]);
      setVaultTitle('');
      setVaultContent('');
      showToast(isAr ? 'تم التشفير بـ AES-256-GCM والحفظ' : 'Encrypted (AES-256-GCM) & saved');
    } catch (err) {
      showToast(err.message);
    } finally {
      setVaultSaving(false);
    }
  };

  const handleSendAiCommander = async (e) => {
    e.preventDefault();
    const q = aiInput.trim();
    if (!q || aiBusy) return;
    const next = [...aiMsgs, { role: 'user', content: q }];
    setAiMsgs(next);
    setAiInput('');
    setAiBusy(true);
    try {
      const res = await sovFetch('/ai-commander', { method: 'POST', token, body: { message: q, lang, history: next.slice(-6) } });
      setAiMsgs((prev) => [...prev, { role: 'assistant', content: res.reply }]);
    } catch (err) {
      setAiMsgs((prev) => [...prev, { role: 'assistant', content: err.message }]);
    } finally {
      setAiBusy(false);
    }
  };

  const generatedVipUrl = vipName.trim() ? `${window.location.origin}/?vip=${encodeVipPayload(vipName, vipNote)}` : '';

  const TABS = [
    { id: 'hq', icon: Crown, ar: 'مركز القيادة', en: 'Command HQ' },
    { id: 'pages', icon: LayoutGrid, ar: 'الصفحات والأدوات', en: 'Pages & Tools' },
    { id: 'plugins', icon: Puzzle, ar: 'الإضافات Plugins', en: 'Plugins' },
    { id: 'design', icon: Palette, ar: 'التصميم والمحتوى', en: 'Design & i18n' },
    { id: 'users', icon: Users, ar: 'المستخدمون وMFA', en: 'Users & MFA' },
    { id: 'integrations', icon: Plug, ar: 'مفاتيح API', en: 'API Keys' },
    { id: 'monitor', icon: Activity, ar: 'مراقبة النظام', en: 'Monitor' },
    { id: 'backups', icon: History, ar: 'النسخ والتدقيق', en: 'Backups & Audit' },
    { id: 'omni', icon: Crosshair, ar: 'Omni-Scan', en: 'Omni-Scan' },
    { id: 'vault', icon: KeyRound, ar: `الخزنة (${vaultEntries.length})`, en: `Vault (${vaultEntries.length})` },
    { id: 'ai', icon: Bot, ar: 'المستشار AI', en: 'AI Commander' }
  ];

  return createPortal(
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
      onClick={closeSecretGateway}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden rounded-3xl border border-amber-400/35 bg-[#050816] text-white shadow-[0_30px_100px_-15px_rgba(124,58,237,0.42)]"
      >
        {/* Royal Sovereign Header (Dark Navy + Royal Purple + Neon Blue + Metallic Gold) */}
        <div className="px-5 py-4 border-b border-purple-400/25 bg-gradient-to-r from-[#070B1E] via-[#130B2E] to-[#08152B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400/25 via-purple-600/30 to-cyan-500/25 border border-amber-400/50 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(245,158,11,0.25)]">
              <Crown className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-300 flex items-center gap-2">
                <span>SOVEREIGN SUPER ADMIN COMMAND CENTER</span>
                <span className="hidden sm:inline px-2 py-0.5 rounded bg-purple-500/25 border border-purple-400/40 text-purple-200 text-[9px]">
                  OWNER ONLY
                </span>
              </div>
              <h2 className="font-display font-extrabold text-base sm:text-lg bg-gradient-to-r from-white via-cyan-200 to-amber-200 bg-clip-text text-transparent truncate">
                {isAr ? 'البوابة السيادية السرية — غرفة القيادة المركزية للمالك' : 'Sovereign Secret Gateway — Owner Control Plane'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {token && (
              <>
                <button
                  type="button"
                  onClick={() => setWarRoomMode(!warRoomMode)}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-purple-400/35 bg-purple-500/15 text-purple-200 text-xs font-bold"
                  title="War-Room Presentation Mode"
                >
                  {warRoomMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => loadAllOwnerData(token)}
                  className="p-2 rounded-xl border border-white/10 bg-white/[0.04] hover:border-cyan-400/50 text-cyan-300"
                  title={isAr ? 'تحديث' : 'Refresh'}
                >
                  <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-xs font-bold"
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

        {toast && (
          <div className="px-5 py-2 bg-gradient-to-r from-emerald-500/20 via-cyan-500/15 to-amber-500/20 border-b border-amber-400/35 text-amber-100 text-xs font-bold text-center">
            {toast}
          </div>
        )}

        {/* OWNER-ONLY STRICTLY MASKED AUTH SCREEN */}
        {!token ? (
          <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center space-y-5 bg-gradient-to-b from-[#06091B] to-[#040611]">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400/20 via-purple-600/25 to-cyan-500/20 border border-amber-400/45 flex items-center justify-center shadow-[0_0_30px_rgba(168,85,247,0.3)]">
              <Lock className="w-8 h-8 text-amber-300" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="font-display text-xl font-extrabold text-white">
                {isAr ? 'التحقق السيادي الحصري للمالك (OWNER)' : 'Sovereign Owner-Only Verification'}
              </h3>
              <p className="text-xs text-slate-400">
                {isAr
                  ? 'الدخول محصور بحساب المالك فقط. الرمز مخفي بالكامل ولا يظهر نهائياً، وجميع المحاولات تُسجَّل في سجل التدقيق.'
                  : 'Restricted strictly to the platform OWNER. Passcode is permanently masked and all attempts are logged.'}
              </p>
            </div>

            <form onSubmit={handleOwnerLogin} className="w-full max-w-sm space-y-3" autoComplete="off">
              {/* STRICTLY MASKED PASSWORD FIELD — NEVER REVEALED OR HINTED */}
              <input
                type="password"
                name="sovereign_owner_pass"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="••••••••••••"
                autoComplete="new-password"
                spellCheck={false}
                className="w-full rounded-xl bg-white/[0.04] border border-purple-400/40 px-4 py-3 text-sm text-white text-center font-mono tracking-widest focus:outline-none focus:border-amber-400"
                autoFocus
              />
              {mfaStepRequired && (
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="•••••• (MFA)"
                  className="w-full rounded-xl bg-white/[0.04] border border-amber-400/50 px-4 py-3 text-sm text-amber-200 text-center font-mono tracking-[0.4em] focus:outline-none focus:border-cyan-400"
                  required
                />
              )}
              {authErr && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {authErr}
                </div>
              )}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 via-purple-600 to-cyan-500 text-white font-extrabold text-sm hover:brightness-110 transition-all inline-flex items-center justify-center gap-2 disabled:opacity-60 shadow-lg"
              >
                {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                <span>{isAr ? 'دخول غرفة القيادة السيادية' : 'Unlock Super Admin Command Center'}</span>
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Scrollable Horizontal Royal Navigation Bar */}
            <div className="px-4 py-2.5 border-b border-purple-400/20 bg-[#070B1C] flex items-center gap-1.5 overflow-x-auto">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                      active
                        ? 'bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-400 text-slate-950 shadow-[0_0_18px_rgba(245,158,11,0.35)]'
                        : 'bg-white/[0.04] border border-white/10 text-slate-300 hover:border-purple-400/45 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{isAr ? t.ar : t.en}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Command Center Workspace */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {activeTab === 'hq' && (
                <CommandHqTab
                  isAr={isAr}
                  overview={overview}
                  cfgForm={cfgForm}
                  setCfgForm={setCfgForm}
                  onSaveSovConfig={handleSaveSovConfig}
                  savingCfg={savingCfg}
                  onOpenTab={setActiveTab}
                />
              )}

              {activeTab === 'pages' && (
                <PagesToolsTab
                  isAr={isAr}
                  cpDraft={cpDraft}
                  setCpDraft={setCpDraft}
                  onPreview={handlePreviewDraft}
                  onPublish={handlePublishControlPlane}
                  saving={savingCp}
                />
              )}

              {activeTab === 'plugins' && (
                <PluginsTab
                  isAr={isAr}
                  cpDraft={cpDraft}
                  setCpDraft={setCpDraft}
                  onPreview={handlePreviewDraft}
                  onPublish={handlePublishControlPlane}
                  saving={savingCp}
                />
              )}

              {activeTab === 'design' && (
                <div className="space-y-6">
                  <DesignContentTab
                    isAr={isAr}
                    cpDraft={cpDraft}
                    setCpDraft={setCpDraft}
                    cfgForm={cfgForm}
                    setCfgForm={setCfgForm}
                    onPreview={handlePreviewDraft}
                    onPublish={handlePublishControlPlane}
                    onSaveSovConfig={handleSaveSovConfig}
                    saving={savingCp || savingCfg}
                  />
                  {/* Preserved Private Access Code & VIP Link Generator */}
                  <div className="grid lg:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3 text-xs">
                      <div className="font-bold text-amber-300">{isAr ? 'رمز الدعوة لوضع الحماية الخاصة (Private Mode)' : 'Private Mode Guest Code'}</div>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          autoComplete="new-password"
                          value={cfgForm.privateAccessCode || ''}
                          onChange={(e) => setCfgForm((p) => ({ ...p, privateAccessCode: e.target.value }))}
                          placeholder="••••••••"
                          className="flex-1 rounded-xl bg-[#050816] border border-white/15 px-3 py-2 font-mono text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveSovConfig()}
                          className="px-4 py-2 rounded-xl bg-purple-600 text-white font-bold"
                        >
                          {isAr ? 'تحديث الرمز' : 'Save Code'}
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-amber-400/30 bg-white/[0.03] p-4 space-y-2.5 text-xs">
                      <div className="font-bold text-amber-300">{isAr ? 'مولّد روابط الترحيب الملكية (VIP Links)' : 'VIP Royal Welcome Link Generator'}</div>
                      <div className="grid grid-cols-2 gap-2">
                        <input type="text" value={vipName} onChange={(e) => setVipName(e.target.value)} placeholder={isAr ? 'اسم الضيف VIP' : 'VIP Guest Name'} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-white" />
                        <input type="text" value={vipNote} onChange={(e) => setVipNote(e.target.value)} placeholder={isAr ? 'رسالة قصيرة' : 'Short greeting'} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-white" />
                      </div>
                      {generatedVipUrl && (
                        <div className="flex items-center gap-2 rounded-xl bg-black/40 border border-cyan-400/25 p-2 font-mono text-[11px] text-cyan-200" dir="ltr">
                          <span className="truncate flex-1">{generatedVipUrl}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(generatedVipUrl);
                              setVipCopied(true);
                              setTimeout(() => setVipCopied(false), 1800);
                            }}
                            className="p-1.5 rounded bg-cyan-500/20 text-cyan-300"
                          >
                            {vipCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'users' && (
                <UsersMfaTab
                  isAr={isAr}
                  token={token}
                  sovFetch={sovFetch}
                  users={users}
                  setUsers={setUsers}
                  sessions={sessions}
                  currentJti={currentJti}
                  mfaStatus={cpDraft.mfaStatus}
                  cpDraft={cpDraft}
                  setCpDraft={setCpDraft}
                  onPublish={handlePublishControlPlane}
                  onRefresh={() => loadAllOwnerData(token)}
                  showToast={showToast}
                />
              )}

              {activeTab === 'integrations' && (
                <IntegrationsTab
                  isAr={isAr}
                  token={token}
                  sovFetch={sovFetch}
                  integrations={integrations}
                  setIntegrations={setIntegrations}
                  showToast={showToast}
                />
              )}

              {activeTab === 'monitor' && (
                <SystemMonitorTab
                  isAr={isAr}
                  monitor={monitor}
                  onRefresh={() => loadAllOwnerData(token)}
                />
              )}

              {activeTab === 'backups' && (
                <BackupsAuditTab
                  isAr={isAr}
                  token={token}
                  sovFetch={sovFetch}
                  snapshots={snapshots}
                  setSnapshots={setSnapshots}
                  auditLogs={auditLogs}
                  setAuditLogs={setAuditLogs}
                  cpDraft={cpDraft}
                  onRestored={async (restoredCp) => {
                    setCpDraft(restoredCp);
                    await refreshSovereignConfig();
                    await loadAllOwnerData(token);
                  }}
                  showToast={showToast}
                />
              )}

              {/* PRESERVED: OMNI-SCAN */}
              {activeTab === 'omni' && (
                <div className="space-y-4">
                  <form onSubmit={handleRunOmniScan} className="rounded-2xl border border-cyan-400/25 bg-white/[0.02] p-4 space-y-3">
                    <div className="text-xs font-bold text-cyan-300">
                      {isAr ? 'الضربة الاستخباراتية الشاملة (فحص متوازي لدومين أو IP أو بريد أو مستخدم)' : '1-Click Sovereign Parallel Omni-Scan'}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={omniTarget}
                        onChange={(e) => setOmniTarget(e.target.value)}
                        placeholder="domain.com | 8.8.8.8 | user@mail.com"
                        dir="ltr"
                        className="flex-1 rounded-xl bg-[#050816] border border-cyan-400/30 px-4 py-2.5 text-sm font-mono text-white"
                      />
                      <button type="submit" disabled={omniLoading} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white text-xs font-extrabold">
                        {omniLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : isAr ? 'تنفيذ Omni-Scan' : 'Run Omni-Scan'}
                      </button>
                    </div>
                    {omniErr && <div className="text-xs text-rose-400">{omniErr}</div>}
                  </form>
                  {omniResult && (
                    <div className="rounded-2xl border border-purple-400/30 bg-[#080d22] p-4 space-y-3 text-xs">
                      <div className="font-bold text-amber-300">{omniResult.target} ({omniResult.targetType})</div>
                      <pre className="whitespace-pre-wrap text-slate-200 leading-relaxed font-sans">{omniResult.aiBriefing}</pre>
                    </div>
                  )}
                </div>
              )}

              {/* PRESERVED: AES-256 VAULT */}
              {activeTab === 'vault' && (
                <div className="space-y-4">
                  <form onSubmit={handleCreateVaultNote} className="rounded-2xl border border-purple-400/30 bg-white/[0.02] p-4 space-y-3 text-xs">
                    <div className="font-bold text-amber-300">{isAr ? 'الخزنة الاستخباراتية المشفّرة بـ AES-256-GCM' : 'AES-256-GCM Encrypted Intelligence Vault'}</div>
                    <div className="grid sm:grid-cols-3 gap-2">
                      <input type="text" value={vaultTitle} onChange={(e) => setVaultTitle(e.target.value)} placeholder={isAr ? 'عنوان السجل' : 'Entry Title'} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-white" required />
                      <select value={vaultCategory} onChange={(e) => setVaultCategory(e.target.value)} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-cyan-200">
                        <option value="intel">Intel</option>
                        <option value="target">Target</option>
                        <option value="network">Network</option>
                      </select>
                      <select value={vaultSeverity} onChange={(e) => setVaultSeverity(e.target.value)} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-amber-200">
                        <option value="critical">Critical</option>
                        <option value="high">High</option>
                        <option value="info">Info</option>
                      </select>
                    </div>
                    <textarea rows={3} value={vaultContent} onChange={(e) => setVaultContent(e.target.value)} placeholder={isAr ? 'المحتوى السري (يُشفّر قبل الحفظ)...' : 'Encrypted content...'} className="w-full rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-white" required />
                    <button type="submit" disabled={vaultSaving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold">
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isAr ? 'تشفير وحفظ' : 'Encrypt & Store'}</span>
                    </button>
                  </form>
                  <div className="space-y-2">
                    {vaultEntries.map((v) => (
                      <div key={v.id} className="rounded-xl border border-white/10 bg-black/30 p-3.5 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{v.title} <span className="font-mono text-[10px] text-emerald-400">[{v.encryption || 'AES-256-GCM'}]</span></span>
                          <button
                            type="button"
                            onClick={async () => {
                              await sovFetch(`/vault/${encodeURIComponent(v.id)}`, { method: 'DELETE', token });
                              setVaultEntries((prev) => prev.filter((x) => x.id !== v.id));
                            }}
                            className="text-rose-400 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-slate-300 whitespace-pre-wrap">{v.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PRESERVED: AI COMMANDER */}
              {activeTab === 'ai' && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-white/10 bg-black/35 p-4 h-72 overflow-y-auto space-y-2.5 text-xs">
                    {aiMsgs.length === 0 && (
                      <div className="text-slate-400 text-center py-10">
                        {isAr ? 'اسأل المستشار القيادي AI عن حالة السيرفر أو MikroTik أو أي تحليل أمني...' : 'Ask Sovereign AI Commander about live server telemetry, MikroTik, or cyber operations...'}
                      </div>
                    )}
                    {aiMsgs.map((m, idx) => (
                      <div key={idx} className={`p-3 rounded-xl ${m.role === 'user' ? 'bg-purple-500/20 border border-purple-400/30 text-white' : 'bg-cyan-500/10 border border-cyan-400/25 text-cyan-100 whitespace-pre-wrap'}`}>
                        {m.content}
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendAiCommander} className="flex gap-2">
                    <input type="text" value={aiInput} onChange={(e) => setAiInput(e.target.value)} placeholder={isAr ? 'أمر أو سؤال للمستشار القيادي...' : 'Command or question...'} className="flex-1 rounded-xl bg-[#050816] border border-purple-400/35 px-4 py-2.5 text-xs text-white" />
                    <button type="submit" disabled={aiBusy} className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white text-xs font-bold inline-flex items-center gap-1.5">
                      {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>{isAr ? 'إرسال' : 'Send'}</span>
                    </button>
                  </form>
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

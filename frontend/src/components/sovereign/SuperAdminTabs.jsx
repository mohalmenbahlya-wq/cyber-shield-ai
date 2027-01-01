import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Power,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Activity,
  Database,
  Server,
  Users,
  Ban,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Palette,
  Languages,
  Download,
  RefreshCw,
  Plug,
  Cpu,
  Lock,
  Unlock,
  FileText,
  Crown,
  Loader2,
  Play
} from 'lucide-react';
import { downloadJsonReport } from '../../utils/downloadReport';

const DESIGN_PRESETS = [
  { id: 'sovereign-royal', name: 'Sovereign Royal', primary: '#00d2ff', secondary: '#a855f7', gold: '#f59e0b', bg: '#03050e' },
  { id: 'obsidian-gold', name: 'Obsidian Gold', primary: '#f59e0b', secondary: '#7c3aed', gold: '#fcd34d', bg: '#05060b' },
  { id: 'cyber-plasma', name: 'Cyber Plasma', primary: '#38d9ff', secondary: '#ec4899', gold: '#fbbf24', bg: '#040714' },
  { id: 'emerald-soc', name: 'Emerald SOC', primary: '#10b981', secondary: '#06b6d4', gold: '#f59e0b', bg: '#030b0d' }
];

// =========================================================================
// TAB: COMMAND HQ (Overview of entire platform, tools, plugins, DB, API)
// =========================================================================
export function CommandHqTab({ isAr, overview, cfgForm, setCfgForm, onSaveSovConfig, savingCfg, onOpenTab }) {
  const counts = overview?.counts || {};
  const srv = overview?.server || {};
  const db = overview?.database || {};
  const api = overview?.apiMetrics || {};

  const kpis = [
    { label: isAr ? 'الصفحات والأدوات' : 'Pages & Tools', val: `${counts.pages ?? 0}`, sub: `${counts.customPages ?? 0} custom`, color: 'text-cyan-300', tab: 'pages' },
    { label: isAr ? 'الإضافات الفعالة' : 'Active Plugins', val: `${counts.activePlugins ?? 0}/${counts.plugins ?? 0}`, sub: isAr ? 'توسعة حية' : 'Zero-code', color: 'text-purple-300', tab: 'plugins' },
    { label: isAr ? 'التكاملات المتصلة' : 'Integrations', val: `${counts.integrationsConfigured ?? 0}/${counts.integrationsTotal ?? 0}`, sub: 'API Hub', color: 'text-amber-300', tab: 'integrations' },
    { label: isAr ? 'الحسابات والجلسات' : 'Users / Sessions', val: `${counts.managedUsers ?? 0} / ${counts.activeSessions ?? 1}`, sub: 'RBAC + MFA', color: 'text-emerald-300', tab: 'users' },
    { label: isAr ? 'قاعدة البيانات' : 'PostgreSQL DB', val: db.connected ? 'ONLINE' : 'FALLBACK', sub: `${srv.rssMb ?? 0} MB RAM`, color: db.connected ? 'text-emerald-400' : 'text-amber-400', tab: 'monitor' },
    { label: isAr ? 'طلبات API ومتوسط السرعة' : 'API Req / Latency', val: `${api.totalRequests ?? 0}`, sub: `${api.avgLatencyMs ?? 0} ms avg`, color: 'text-cyan-300', tab: 'monitor' }
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {kpis.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => onOpenTab(k.tab)}
            className="text-start rounded-2xl border border-purple-400/25 bg-gradient-to-br from-[#0B1028] to-[#060919] p-4 hover:border-amber-400/50 transition space-y-1"
          >
            <div className="text-[11px] text-slate-400 font-semibold">{k.label}</div>
            <div className={`text-xl sm:text-2xl font-mono font-extrabold ${k.color}`}>{k.val}</div>
            <div className="text-[10px] font-mono text-slate-400">{k.sub}</div>
          </button>
        ))}
      </div>

      {/* Live Quick Platform Switches */}
      <div className="rounded-2xl border border-amber-400/30 bg-gradient-to-r from-[#0C1028] via-[#120B2B] to-[#0A1328] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300 uppercase tracking-wider">
            <Crown className="w-4 h-4" />
            <span>{isAr ? 'مفاتيح التحكم السيادي المباشر (Live Control)' : 'Live Sovereign Master Switches'}</span>
          </div>
          <span className="text-[10px] font-mono text-emerald-300">OWNER-ONLY LIVE SYNC</span>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white">{isAr ? 'وضع الحماية الخاصة (Private Mode)' : 'Private Vault Mode'}</div>
              <div className="text-[11px] text-slate-400">{isAr ? 'قفل المنصة بكود دعوة' : 'Lock site behind invite code'}</div>
            </div>
            <button
              type="button"
              disabled={savingCfg}
              onClick={() => {
                const next = !cfgForm.privateMode;
                setCfgForm((p) => ({ ...p, privateMode: next }));
                onSaveSovConfig({ privateMode: next });
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${cfgForm.privateMode ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-300'}`}
            >
              {cfgForm.privateMode ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white">{isAr ? 'شريط الإعلانات العلوي' : 'Broadcast Banner'}</div>
              <div className="text-[11px] text-slate-400">{isAr ? 'إعلان حي لكل الزوار' : 'Live sitewide banner'}</div>
            </div>
            <button
              type="button"
              disabled={savingCfg}
              onClick={() => {
                const next = !cfgForm.bannerEnabled;
                setCfgForm((p) => ({ ...p, bannerEnabled: next }));
                onSaveSovConfig({ bannerEnabled: next });
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${cfgForm.bannerEnabled ? 'bg-cyan-500 text-slate-950' : 'bg-white/10 text-slate-300'}`}
            >
              {cfgForm.bannerEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white">{isAr ? 'مستوى التأهب السيبراني' : 'Threat Alert Level'}</div>
              <div className="text-[11px] text-slate-400">{cfgForm.alertLevel || 'normal'}</div>
            </div>
            <select
              value={cfgForm.alertLevel || 'normal'}
              onChange={(e) => {
                const val = e.target.value;
                setCfgForm((p) => ({ ...p, alertLevel: val }));
                onSaveSovConfig({ alertLevel: val });
              }}
              className="rounded-lg bg-[#050816] border border-cyan-400/35 px-2.5 py-1.5 text-xs text-cyan-200 font-mono"
            >
              <option value="normal">Normal</option>
              <option value="elevated">Elevated</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// TAB: PAGES & CYBER TOOLS CONTROL (Show/Hide, Enable/Disable, Rename, Custom Pages)
// =========================================================================
export function PagesToolsTab({ isAr, cpDraft, setCpDraft, onPreview, onPublish, saving }) {
  const [newPage, setNewPage] = useState({
    slug: '',
    titleAr: '',
    titleEn: '',
    subtitleAr: '',
    subtitleEn: '',
    bodyAr: '',
    bodyEn: '',
    badge: 'CUSTOM',
    group: 'modules'
  });

  const pages = cpDraft.pages || [];
  const customPages = cpDraft.customPages || [];

  const updateBuiltin = (id, patch) => {
    setCpDraft((prev) => ({
      ...prev,
      pages: (prev.pages || []).map((p) => (p.id === id ? { ...p, ...patch } : p))
    }));
  };

  const handleAddCustomPage = (e) => {
    e.preventDefault();
    const slug = (newPage.slug || newPage.titleEn || newPage.titleAr)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!slug) return;
    const item = {
      id: `page_${slug}`,
      slug,
      path: `/app/p/${slug}`,
      titleAr: newPage.titleAr || slug,
      titleEn: newPage.titleEn || slug,
      subtitleAr: newPage.subtitleAr,
      subtitleEn: newPage.subtitleEn,
      bodyAr: newPage.bodyAr,
      bodyEn: newPage.bodyEn,
      badge: newPage.badge || 'CUSTOM',
      group: newPage.group,
      visible: true,
      enabled: true
    };
    setCpDraft((prev) => ({
      ...prev,
      customPages: [...(prev.customPages || []).filter((p) => p.slug !== slug), item]
    }));
    setNewPage({ slug: '', titleAr: '', titleEn: '', subtitleAr: '', subtitleEn: '', bodyAr: '', bodyEn: '', badge: 'CUSTOM', group: 'modules' });
  };

  const deleteCustomPage = (slug) => {
    setCpDraft((prev) => ({
      ...prev,
      customPages: (prev.customPages || []).filter((p) => p.slug !== slug)
    }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-amber-300 uppercase tracking-wider">
          {isAr ? 'التحكم الكامل بجميع صفحات وأدوات المنصة (16 أداة مدمجة + صفحات مخصصة)' : 'Full Platform Pages & Cyber Tools Control'}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onPreview}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-200 text-xs font-bold hover:bg-amber-500/25"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isAr ? 'معاينة قبل النشر' : 'Live Preview'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onPublish('Pages & Tools Update')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white text-xs font-bold hover:brightness-110 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{isAr ? 'نشر التغييرات حياً' : 'Publish Live'}</span>
          </button>
        </div>
      </div>

      {/* Built-in Pages & Tools Grid */}
      <div className="grid gap-2">
        {pages.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-white/10 bg-white/[0.03] p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          >
            <div className="grid sm:grid-cols-2 gap-2 flex-1">
              <input
                type="text"
                value={p.titleAr}
                onChange={(e) => updateBuiltin(p.id, { titleAr: e.target.value })}
                className="rounded-lg bg-[#050816] border border-white/10 px-3 py-1.5 text-xs text-white"
                placeholder="Arabic Title"
              />
              <input
                type="text"
                value={p.titleEn}
                onChange={(e) => updateBuiltin(p.id, { titleEn: e.target.value })}
                className="rounded-lg bg-[#050816] border border-white/10 px-3 py-1.5 text-xs text-cyan-100 font-mono"
                dir="ltr"
                placeholder="English Title"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <span className="text-[10px] font-mono text-slate-400">{p.id}</span>
              <button
                type="button"
                disabled={p.id === 'dashboard'}
                onClick={() => updateBuiltin(p.id, { visible: !p.visible })}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                  p.visible
                    ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-500/40 bg-slate-500/15 text-slate-400'
                }`}
              >
                {p.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                <span>{p.visible ? (isAr ? 'ظاهرة' : 'Visible') : isAr ? 'مخفية' : 'Hidden'}</span>
              </button>
              <button
                type="button"
                disabled={p.id === 'dashboard'}
                onClick={() => updateBuiltin(p.id, { enabled: !p.enabled })}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                  p.enabled
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                }`}
              >
                <Power className="w-3 h-3" />
                <span>{p.enabled ? (isAr ? 'مفعّلة' : 'Enabled') : isAr ? 'معطّلة' : 'Disabled'}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add Custom Dynamic Page */}
      <form onSubmit={handleAddCustomPage} className="rounded-2xl border border-purple-400/30 bg-[#0A0F24] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-purple-300">
          <Plus className="w-4 h-4" />
          <span>{isAr ? 'إضافة صفحة ديناميكية جديدة للمنصة (تُنشأ فوراً على /app/p/:slug)' : 'Create New Dynamic Platform Page (/app/p/:slug)'}</span>
        </div>
        <div className="grid sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={newPage.slug}
            onChange={(e) => setNewPage((p) => ({ ...p, slug: e.target.value }))}
            placeholder="slug (e.g. threat-briefing)"
            dir="ltr"
            className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs font-mono text-cyan-200"
            required
          />
          <input
            type="text"
            value={newPage.titleAr}
            onChange={(e) => setNewPage((p) => ({ ...p, titleAr: e.target.value }))}
            placeholder={isAr ? 'عنوان الصفحة بالعربية' : 'Arabic Title'}
            className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white"
            required
          />
          <input
            type="text"
            value={newPage.titleEn}
            onChange={(e) => setNewPage((p) => ({ ...p, titleEn: e.target.value }))}
            placeholder="English Title"
            dir="ltr"
            className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white"
            required
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <textarea
            rows={3}
            value={newPage.bodyAr}
            onChange={(e) => setNewPage((p) => ({ ...p, bodyAr: e.target.value }))}
            placeholder={isAr ? 'المحتوى بالعربية...' : 'Arabic content...'}
            className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white"
          />
          <textarea
            rows={3}
            value={newPage.bodyEn}
            onChange={(e) => setNewPage((p) => ({ ...p, bodyEn: e.target.value }))}
            placeholder="English content..."
            dir="ltr"
            className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:brightness-110"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isAr ? 'إضافة الصفحة للمسودة (ثم اضغط نشر)' : 'Add Page to Draft'}</span>
        </button>

        {customPages.length > 0 && (
          <div className="pt-3 border-t border-white/10 space-y-2">
            {customPages.map((cp) => (
              <div key={cp.slug} className="flex items-center justify-between gap-2 rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs">
                <div>
                  <span className="font-bold text-white">{isAr ? cp.titleAr : cp.titleEn}</span>{' '}
                  <span className="font-mono text-cyan-300 text-[11px]">/app/p/{cp.slug}</span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteCustomPage(cp.slug)}
                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}

// =========================================================================
// TAB: DYNAMIC MODULES & PLUGINS ENGINE (Zero-Code Expansion)
// =========================================================================
export function PluginsTab({ isAr, cpDraft, setCpDraft, onPreview, onPublish, saving }) {
  const [form, setForm] = useState({
    nameAr: '',
    nameEn: '',
    descriptionAr: '',
    descriptionEn: '',
    type: 'widget',
    placement: 'dashboard',
    targetUrl: '',
    badge: 'PLUGIN'
  });

  const plugins = cpDraft.plugins || [];

  const handleAdd = (e) => {
    e.preventDefault();
    if (!form.nameAr.trim() && !form.nameEn.trim()) return;
    const item = {
      id: `plg_${Date.now().toString(36)}`,
      ...form,
      enabled: true,
      createdAt: new Date().toISOString()
    };
    setCpDraft((prev) => ({ ...prev, plugins: [item, ...(prev.plugins || [])] }));
    setForm({ nameAr: '', nameEn: '', descriptionAr: '', descriptionEn: '', type: 'widget', placement: 'dashboard', targetUrl: '', badge: 'PLUGIN' });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-purple-300 uppercase tracking-wider">
          {isAr ? 'محرك الإضافات والوحدات الديناميكية (دون تعديل الكود)' : 'Dynamic Modules & Plugins Registry'}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onPreview} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-200 text-xs font-bold">
            <Eye className="w-3.5 h-3.5" />
            <span>{isAr ? 'معاينة' : 'Preview'}</span>
          </button>
          <button type="button" disabled={saving} onClick={() => onPublish('Plugins Update')} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white text-xs font-bold">
            <Save className="w-3.5 h-3.5" />
            <span>{isAr ? 'نشر الإضافات' : 'Publish Live'}</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleAdd} className="rounded-2xl border border-purple-400/30 bg-[#0A0F24] p-4 space-y-3">
        <div className="grid sm:grid-cols-2 gap-2.5">
          <input type="text" value={form.nameAr} onChange={(e) => setForm((p) => ({ ...p, nameAr: e.target.value }))} placeholder={isAr ? 'اسم الوحدة / الإضافة بالعربية' : 'Module Name (AR)'} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white" required />
          <input type="text" value={form.nameEn} onChange={(e) => setForm((p) => ({ ...p, nameEn: e.target.value }))} placeholder="Module Name (EN)" dir="ltr" className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white" required />
          <input type="text" value={form.descriptionAr} onChange={(e) => setForm((p) => ({ ...p, descriptionAr: e.target.value }))} placeholder={isAr ? 'وصف مختصر بالعربية' : 'Description (AR)'} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white" />
          <input type="text" value={form.descriptionEn} onChange={(e) => setForm((p) => ({ ...p, descriptionEn: e.target.value }))} placeholder="Description (EN)" dir="ltr" className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white" />
        </div>
        <div className="grid sm:grid-cols-3 gap-2.5">
          <select value={form.placement} onChange={(e) => setForm((p) => ({ ...p, placement: e.target.value }))} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-cyan-200">
            <option value="dashboard">{isAr ? 'عرض بلوحة القيادة (Dashboard)' : 'Dashboard Widget'}</option>
            <option value="sidebar">{isAr ? 'عرض بالقائمة الجانبية (Sidebar)' : 'Sidebar Module'}</option>
          </select>
          <input type="text" value={form.targetUrl} onChange={(e) => setForm((p) => ({ ...p, targetUrl: e.target.value }))} placeholder="/app/p/my-page or https://..." dir="ltr" className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs font-mono text-cyan-200" />
          <input type="text" value={form.badge} onChange={(e) => setForm((p) => ({ ...p, badge: e.target.value }))} placeholder="Badge (e.g. PRO)" dir="ltr" className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs font-mono text-amber-300" />
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold">
          <Plus className="w-3.5 h-3.5" />
          <span>{isAr ? 'إضافة Plugin جديد' : 'Add Plugin'}</span>
        </button>
      </form>

      <div className="grid gap-2.5">
        {plugins.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-6 border border-dashed border-white/10 rounded-2xl">
            {isAr ? 'لم يتم إضافة أي Plugins مخصصة بعد.' : 'No custom plugins installed yet.'}
          </div>
        ) : (
          plugins.map((plg) => (
            <div key={plg.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-white">{isAr ? plg.nameAr : plg.nameEn}</span>
                  <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 text-[10px] font-mono">{plg.placement}</span>
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-mono">{plg.badge}</span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">{plg.targetUrl || 'Static info widget'}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCpDraft((prev) => ({
                      ...prev,
                      plugins: prev.plugins.map((x) => (x.id === plg.id ? { ...x, enabled: !x.enabled } : x))
                    }))
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${plg.enabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-white/10 text-slate-400'}`}
                >
                  {plg.enabled ? 'ACTIVE' : 'DISABLED'}
                </button>
                <button
                  type="button"
                  onClick={() => setCpDraft((prev) => ({ ...prev, plugins: prev.plugins.filter((x) => x.id !== plg.id) }))}
                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// =========================================================================
// TAB: DESIGN STUDIO & ARABIC/ENGLISH CONTENT / i18n OVERRIDES
// =========================================================================
export function DesignContentTab({ isAr, cpDraft, setCpDraft, cfgForm, setCfgForm, onPreview, onPublish, onSaveSovConfig, saving }) {
  const design = cpDraft.design || {};
  const i18nAr = cpDraft.i18nOverrides?.ar || {};
  const i18nEn = cpDraft.i18nOverrides?.en || {};
  const [newKey, setNewKey] = useState('dashboard.title');
  const [newValAr, setNewValAr] = useState('');
  const [newValEn, setNewValEn] = useState('');

  const setDesignField = (field, value) => {
    setCpDraft((prev) => ({ ...prev, design: { ...(prev.design || {}), [field]: value } }));
  };

  const applyPreset = (preset) => {
    setCpDraft((prev) => ({
      ...prev,
      design: {
        ...(prev.design || {}),
        preset: preset.id,
        primaryAccent: preset.primary,
        secondaryAccent: preset.secondary,
        goldAccent: preset.gold,
        canvasBg: preset.bg
      }
    }));
  };

  const addTranslationOverride = (e) => {
    e.preventDefault();
    const k = newKey.trim();
    if (!k) return;
    setCpDraft((prev) => ({
      ...prev,
      i18nOverrides: {
        ar: newValAr.trim() ? { ...(prev.i18nOverrides?.ar || {}), [k]: newValAr.trim() } : prev.i18nOverrides?.ar || {},
        en: newValEn.trim() ? { ...(prev.i18nOverrides?.en || {}), [k]: newValEn.trim() } : prev.i18nOverrides?.en || {}
      }
    }));
    setNewValAr('');
    setNewValEn('');
  };

  const removeTranslationKey = (k) => {
    setCpDraft((prev) => {
      const ar = { ...(prev.i18nOverrides?.ar || {}) };
      const en = { ...(prev.i18nOverrides?.en || {}) };
      delete ar[k];
      delete en[k];
      return { ...prev, i18nOverrides: { ar, en } };
    });
  };

  const allKeys = [...new Set([...Object.keys(i18nAr), ...Object.keys(i18nEn)])];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-amber-300 uppercase">
          <Palette className="w-4 h-4" />
          <span>{isAr ? 'استوديو التصميم والألوان والأنيميشن والمحتوى AR/EN' : 'Live Design Studio & Bilingual Content Manager'}</span>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onPreview} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-200 text-xs font-bold">
            <Eye className="w-3.5 h-3.5" />
            <span>{isAr ? 'معاينة حية قبل النشر' : 'Preview Before Publish'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              await onSaveSovConfig(cfgForm);
              await onPublish('Design & Content Update');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white text-xs font-bold"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isAr ? 'حفظ ونشر للجميع' : 'Save & Publish Live'}</span>
          </button>
        </div>
      </div>

      {/* Royal Presets + Custom Color Pickers */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {DESIGN_PRESETS.map((pr) => (
            <button
              key={pr.id}
              type="button"
              onClick={() => applyPreset(pr)}
              className={`p-3 rounded-xl border text-start transition ${
                design.preset === pr.id ? 'border-amber-400 bg-amber-500/10' : 'border-white/10 bg-[#050816]'
              }`}
            >
              <div className="flex gap-1.5 mb-2">
                <span className="w-4 h-4 rounded-full" style={{ background: pr.primary }} />
                <span className="w-4 h-4 rounded-full" style={{ background: pr.secondary }} />
                <span className="w-4 h-4 rounded-full" style={{ background: pr.gold }} />
              </div>
              <div className="text-xs font-bold text-white">{pr.name}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            { field: 'primaryAccent', label: isAr ? 'الأزرق النيوني' : 'Neon Primary' },
            { field: 'secondaryAccent', label: isAr ? 'البنفسجي الملكي' : 'Royal Purple' },
            { field: 'goldAccent', label: isAr ? 'الذهبي المعدني' : 'Metallic Gold' },
            { field: 'canvasBg', label: isAr ? 'الخلفية الداكنة' : 'Dark Canvas' }
          ].map((c) => (
            <label key={c.field} className="flex items-center justify-between gap-2 rounded-xl bg-[#050816] border border-white/10 px-3 py-2">
              <span className="text-slate-300">{c.label}</span>
              <input
                type="color"
                value={design[c.field] || '#00d2ff'}
                onChange={(e) => setDesignField(c.field, e.target.value)}
                className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
              />
            </label>
          ))}
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="space-y-1">
            <label className="text-slate-400">{isAr ? 'الأنيميشن والحركة' : 'Animations Mode'}</label>
            <select
              value={design.animationsMode || 'full'}
              onChange={(e) => setDesignField('animationsMode', e.target.value)}
              className="w-full rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-white"
            >
              <option value="full">{isAr ? 'كاملة (Full)' : 'Full Animations'}</option>
              <option value="reduced">{isAr ? 'هادئة (Reduced)' : 'Reduced Motion'}</option>
              <option value="off">{isAr ? 'إيقاف (Off)' : 'Disabled'}</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-slate-400">{isAr ? 'مشهد الافتتاحية (Hero Scene)' : 'Hero Scene'}</label>
            <select
              value={cfgForm.scene || 'worldmap'}
              onChange={(e) => setCfgForm((p) => ({ ...p, scene: e.target.value }))}
              className="w-full rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-white"
            >
              <option value="worldmap">World Map Canvas</option>
              <option value="radar">Orbital Radar</option>
              <option value="minimal">Minimal Obsidian</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-slate-400">{isAr ? 'عنوان العلامة التجارية' : 'Brand Title'}</label>
            <input
              type="text"
              value={design.customBrandTitle || 'CYBER SHIELD AI'}
              onChange={(e) => setDesignField('customBrandTitle', e.target.value)}
              className="w-full rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-white font-mono"
              dir="ltr"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <input
            type="text"
            value={cfgForm.bannerTextAr || ''}
            onChange={(e) => setCfgForm((p) => ({ ...p, bannerTextAr: e.target.value }))}
            placeholder={isAr ? 'نص شريط الإعلانات بالعربية...' : 'Broadcast Banner (AR)'}
            className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-white"
          />
          <input
            type="text"
            value={cfgForm.bannerTextEn || ''}
            onChange={(e) => setCfgForm((p) => ({ ...p, bannerTextEn: e.target.value }))}
            placeholder="Broadcast Banner (EN)"
            dir="ltr"
            className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-white"
          />
        </div>
      </div>

      {/* Bilingual i18n Content Overrides */}
      <form onSubmit={addTranslationOverride} className="rounded-2xl border border-purple-400/30 bg-[#0A0F24] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
          <Languages className="w-4 h-4" />
          <span>{isAr ? 'تعديل النصوص والترجمات العربية والإنجليزية مباشرة (Live i18n)' : 'Live Arabic / English Content & Translation Overrides'}</span>
        </div>
        <div className="grid sm:grid-cols-3 gap-2.5">
          <select value={newKey} onChange={(e) => setNewKey(e.target.value)} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs font-mono text-amber-300">
            <option value="dashboard.title">dashboard.title</option>
            <option value="dashboard.subtitle">dashboard.subtitle</option>
            <option value="dashboard.modulesTitle">dashboard.modulesTitle</option>
            <option value="landing.footerText">landing.footerText</option>
            <option value="nav.dashboard">nav.dashboard</option>
            <option value="nav.overviewGroup">nav.overviewGroup</option>
            <option value="nav.modulesGroup">nav.modulesGroup</option>
          </select>
          <input type="text" value={newValAr} onChange={(e) => setNewValAr(e.target.value)} placeholder={isAr ? 'النص العربي الجديد...' : 'New Arabic Text'} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white" />
          <input type="text" value={newValEn} onChange={(e) => setNewValEn(e.target.value)} placeholder="New English Text" dir="ltr" className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white" />
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-extrabold">
          <Plus className="w-3.5 h-3.5" />
          <span>{isAr ? 'تطبيق تعديل النص على المسودة' : 'Add Text Override'}</span>
        </button>

        {allKeys.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-white/10">
            {allKeys.map((k) => (
              <div key={k} className="flex items-center justify-between gap-2 text-xs rounded-lg bg-black/30 px-3 py-2">
                <div className="min-w-0">
                  <span className="font-mono text-amber-300">{k}</span>
                  <div className="text-[11px] text-slate-300 truncate">
                    AR: {i18nAr[k] || '—'} | EN: {i18nEn[k] || '—'}
                  </div>
                </div>
                <button type="button" onClick={() => removeTranslationKey(k)} className="text-rose-400 p-1">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}

// =========================================================================
// TAB: USERS, RBAC, IP BANS, SESSIONS & OWNER TOTP MFA
// =========================================================================
export function UsersMfaTab({
  isAr,
  token,
  sovFetch,
  users,
  setUsers,
  sessions,
  currentJti,
  mfaStatus,
  cpDraft,
  setCpDraft,
  onPublish,
  onRefresh,
  showToast
}) {
  const [newUser, setNewUser] = useState({ username: '', displayName: '', role: 'analyst', password: '' });
  const [newIp, setNewIp] = useState('');
  const [newIpReason, setNewIpReason] = useState('');
  const [mfaSetup, setMfaSetup] = useState(null);
  const [mfaCode, setMfaCode] = useState('');

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      const res = await sovFetch('/users', { method: 'POST', token, body: newUser });
      setUsers((prev) => [res.user, ...prev]);
      setNewUser({ username: '', displayName: '', role: 'analyst', password: '' });
      showToast(isAr ? 'تم إنشاء الحساب بنجاح' : 'Account created');
    } catch (err) {
      showToast(err.message);
    }
  };

  const toggleBanUser = async (u) => {
    try {
      const nextStatus = u.status === 'banned' ? 'active' : 'banned';
      const res = await sovFetch(`/users/${encodeURIComponent(u.id)}`, { method: 'PUT', token, body: { status: nextStatus } });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, status: res.user.status } : x)));
    } catch (err) {
      showToast(err.message);
    }
  };

  const deleteUser = async (id) => {
    try {
      await sovFetch(`/users/${encodeURIComponent(id)}`, { method: 'DELETE', token });
      setUsers((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      showToast(err.message);
    }
  };

  const revokeSession = async (jti) => {
    try {
      await sovFetch(`/sessions/${encodeURIComponent(jti)}`, { method: 'DELETE', token });
      showToast(isAr ? 'تم إنهاء الجلسة فوراً' : 'Session revoked');
      onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const killAllOther = async () => {
    try {
      await sovFetch('/kill-sessions', { method: 'POST', token });
      showToast(isAr ? 'تم إنهاء جميع الجلسات الأخرى' : 'All other sessions killed');
      onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const startMfa = async () => {
    try {
      const res = await sovFetch('/mfa/setup', { method: 'POST', token });
      setMfaSetup(res);
    } catch (err) {
      showToast(err.message);
    }
  };

  const confirmMfa = async (e) => {
    e.preventDefault();
    try {
      await sovFetch('/mfa/confirm', { method: 'POST', token, body: { totpCode: mfaCode.trim() } });
      setMfaSetup(null);
      setMfaCode('');
      showToast(isAr ? 'تم تفعيل التحقق الثنائي TOTP MFA لحساب المالك بنجاح!' : 'Owner TOTP MFA enabled!');
      onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const disableMfa = async (e) => {
    e.preventDefault();
    try {
      await sovFetch('/mfa/disable', { method: 'POST', token, body: { totpCode: mfaCode.trim() } });
      setMfaCode('');
      showToast(isAr ? 'تم تعطيل MFA' : 'MFA disabled');
      onRefresh();
    } catch (err) {
      showToast(err.message);
    }
  };

  const addBannedIp = async (e) => {
    e.preventDefault();
    const ip = newIp.trim();
    if (!ip) return;
    const nextList = [...(cpDraft.bannedIps || []).filter((x) => x.ip !== ip), { ip, reason: newIpReason.trim() || 'Banned by Owner', bannedAt: new Date().toISOString() }];
    setCpDraft((prev) => ({ ...prev, bannedIps: nextList }));
    setNewIp('');
    setNewIpReason('');
    await onPublish('IP Banlist Updated', { bannedIps: nextList });
  };

  const removeBannedIp = async (ip) => {
    const nextList = (cpDraft.bannedIps || []).filter((x) => x.ip !== ip);
    setCpDraft((prev) => ({ ...prev, bannedIps: nextList }));
    await onPublish('IP Unbanned', { bannedIps: nextList });
  };

  return (
    <div className="space-y-5">
      {/* Owner-Only MFA Panel */}
      <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-r from-[#130C2B] to-[#081226] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300">
            <Crown className="w-4 h-4" />
            <span>{isAr ? 'حماية المالك الحصرية + التحقق الثنائي (Owner-Only TOTP MFA)' : 'Owner-Only Access + RFC 6238 TOTP MFA'}</span>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${mfaStatus?.enabled ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45' : 'bg-amber-500/15 text-amber-200 border-amber-400/40'}`}>
            {mfaStatus?.enabled ? 'MFA ACTIVE' : 'MFA NOT ENABLED'}
          </span>
        </div>

        {!mfaStatus?.enabled ? (
          !mfaSetup ? (
            <button type="button" onClick={startMfa} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold">
              <ShieldCheck className="w-4 h-4" />
              <span>{isAr ? 'تفعيل Google Authenticator / Authy MFA' : 'Setup Authenticator MFA'}</span>
            </button>
          ) : (
            <form onSubmit={confirmMfa} className="space-y-2.5 text-xs">
              <div className="rounded-xl bg-black/40 border border-cyan-400/30 p-3 font-mono text-cyan-200 break-all" dir="ltr">
                <div>Setup Key (Base32): <strong className="text-amber-300">{mfaSetup.secret}</strong></div>
                <div className="text-[10px] text-slate-400 mt-1">URI: {mfaSetup.otpauthUri}</div>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="••••••"
                  className="flex-1 rounded-xl bg-[#050816] border border-cyan-400/40 px-3 py-2 font-mono text-center text-white"
                  required
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-extrabold">
                  {isAr ? 'تأكيد وتفعيل' : 'Confirm & Enable'}
                </button>
              </div>
            </form>
          )
        ) : (
          <form onSubmit={disableMfa} className="flex flex-wrap gap-2 text-xs">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder={isAr ? 'رمز MFA الحالي لتعطيله' : 'Current 6-digit MFA code'}
              className="rounded-xl bg-[#050816] border border-rose-400/35 px-3 py-2 font-mono text-white"
              required
            />
            <button type="submit" className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold">
              {isAr ? 'تعطيل MFA' : 'Disable MFA'}
            </button>
          </form>
        )}
      </div>

      {/* Create Managed Operator Account (Admin/Analyst/Viewer — Never Owner) */}
      <form onSubmit={handleCreateUser} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
        <div className="text-xs font-bold text-cyan-300">
          {isAr ? 'إدارة الحسابات والصلاحيات (يُمنع أي Admin من دخول البوابة السيادية)' : 'Manage Operator Accounts & RBAC (Admins blocked from Owner Gateway)'}
        </div>
        <div className="grid sm:grid-cols-4 gap-2">
          <input type="text" value={newUser.username} onChange={(e) => setNewUser((p) => ({ ...p, username: e.target.value }))} placeholder="username" dir="ltr" className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white font-mono" required />
          <input type="text" value={newUser.displayName} onChange={(e) => setNewUser((p) => ({ ...p, displayName: e.target.value }))} placeholder={isAr ? 'الاسم الظاهر' : 'Display Name'} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white" required />
          <select value={newUser.role} onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value }))} className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-purple-200">
            <option value="admin">Admin (Non-Owner)</option>
            <option value="analyst">Analyst</option>
            <option value="viewer">Viewer</option>
          </select>
          <input type="password" autoComplete="new-password" value={newUser.password} onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))} placeholder="••••••••" className="rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white font-mono" required />
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-extrabold">
          <Plus className="w-3.5 h-3.5" />
          <span>{isAr ? 'إنشاء حساب جديد' : 'Create Account'}</span>
        </button>

        {users.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-white/10">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/30 px-3 py-2 text-xs">
                <div>
                  <span className="font-bold text-white">{u.displayName}</span>{' '}
                  <span className="font-mono text-cyan-300">@{u.username}</span>{' '}
                  <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 text-[10px] uppercase">{u.role}</span>{' '}
                  <span className={`px-2 py-0.5 rounded text-[10px] uppercase ${u.status === 'banned' ? 'bg-rose-500/25 text-rose-200' : 'bg-emerald-500/20 text-emerald-300'}`}>{u.status}</span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => toggleBanUser(u)} className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-400/35">
                    {u.status === 'banned' ? (isAr ? 'فك الحظر' : 'Unban') : isAr ? 'حظر' : 'Ban'}
                  </button>
                  <button type="button" onClick={() => deleteUser(u.id)} className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Active Sessions & IP Banlist */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-cyan-300">{isAr ? `الجلسات النشطة (${sessions.length})` : `Active Sessions (${sessions.length})`}</span>
            <button type="button" onClick={killAllOther} className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[11px] font-bold">
              {isAr ? 'طرد جميع الجلسات الأخرى' : 'Kill All Others'}
            </button>
          </div>
          <div className="space-y-1.5 text-xs font-mono">
            {sessions.map((s) => (
              <div key={s.jti} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-black/30">
                <div className="min-w-0">
                  <div className="text-white truncate">{s.username} ({s.role}) {s.jti === currentJti ? '★ YOU' : ''}</div>
                  <div className="text-[10px] text-slate-400">IP: {s.ip}</div>
                </div>
                {s.jti !== currentJti && (
                  <button type="button" onClick={() => revokeSession(s.jti)} className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[10px]">
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={addBannedIp} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
          <div className="text-xs font-bold text-rose-300">{isAr ? 'قائمة حظر عناوين IP (تُطبَّق فوراً على API)' : 'Live IP Banlist (Enforced on Backend)'}</div>
          <div className="flex gap-2">
            <input type="text" value={newIp} onChange={(e) => setNewIp(e.target.value)} placeholder="203.0.113.50" dir="ltr" className="flex-1 rounded-xl bg-[#050816] border border-white/15 px-3 py-1.5 text-xs font-mono text-white" />
            <input type="text" value={newIpReason} onChange={(e) => setNewIpReason(e.target.value)} placeholder={isAr ? 'السبب' : 'Reason'} className="flex-1 rounded-xl bg-[#050816] border border-white/15 px-3 py-1.5 text-xs text-white" />
            <button type="submit" className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-bold">Ban</button>
          </div>
          <div className="space-y-1.5 text-xs font-mono">
            {(cpDraft.bannedIps || []).map((b) => (
              <div key={b.ip} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-black/30">
                <span className="text-rose-200">{b.ip} — <span className="text-slate-400">{b.reason}</span></span>
                <button type="button" onClick={() => removeBannedIp(b.ip)} className="text-emerald-300 text-[11px]">Unban</button>
              </div>
            ))}
          </div>
        </form>
      </div>
    </div>
  );
}

// =========================================================================
// TAB: API KEYS & INTEGRATIONS HUB (Masked + AES-256 Override + Real Live Test)
// =========================================================================
export function IntegrationsTab({ isAr, token, sovFetch, integrations, setIntegrations, showToast }) {
  const [testingId, setTestingId] = useState('');
  const [testResults, setTestResults] = useState({});
  const [editEnvVar, setEditEnvVar] = useState('');
  const [secretInput, setSecretInput] = useState('');
  const [savingSecret, setSavingSecret] = useState(false);

  const runTest = async (id) => {
    setTestingId(id);
    try {
      const res = await sovFetch(`/integrations/test/${encodeURIComponent(id)}`, { method: 'POST', token });
      setTestResults((prev) => ({ ...prev, [id]: res.result }));
    } catch (err) {
      setTestResults((prev) => ({ ...prev, [id]: { ok: false, latencyMs: 0, detail: err.message } }));
    } finally {
      setTestingId('');
    }
  };

  const handleSaveSecret = async (e) => {
    e.preventDefault();
    if (!editEnvVar || !secretInput.trim()) return;
    setSavingSecret(true);
    try {
      const res = await sovFetch('/integrations/secret', {
        method: 'PUT',
        token,
        body: { envVar: editEnvVar, secretValue: secretInput.trim() }
      });
      if (res.integrations) setIntegrations(res.integrations);
      setSecretInput('');
      setEditEnvVar('');
      showToast(isAr ? 'تم تشفير المفتاح بـ AES-256 وتفعيله على السيرفر فوراً' : 'Key encrypted (AES-256) & activated live');
    } catch (err) {
      showToast(err.message);
    } finally {
      setSavingSecret(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
        {isAr
          ? 'جميع مفاتيح API محجوبة بالكامل ولا تُرسل للواجهة أبداً. أي مفتاح تضيفه هنا يُشفَّر بـ AES-256-GCM داخل قاعدة البيانات ويُفعّل فوراً.'
          : 'API key values are NEVER returned to the browser. Runtime overrides saved here are encrypted with AES-256-GCM in PostgreSQL.'}
      </div>

      {editEnvVar && (
        <form onSubmit={handleSaveSecret} className="rounded-2xl border border-cyan-400/40 bg-[#0A1026] p-4 flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-amber-300 font-bold">{editEnvVar}</span>
          <input
            type="password"
            autoComplete="new-password"
            value={secretInput}
            onChange={(e) => setSecretInput(e.target.value)}
            placeholder="••••••••••••••••"
            className="flex-1 min-w-[200px] rounded-xl bg-[#050816] border border-cyan-400/35 px-3 py-2 text-xs font-mono text-white"
            required
          />
          <button type="submit" disabled={savingSecret} className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-extrabold">
            {savingSecret ? '...' : isAr ? 'حفظ مشفّراً' : 'Encrypt & Save'}
          </button>
          <button type="button" onClick={() => { setEditEnvVar(''); setSecretInput(''); }} className="px-3 py-2 rounded-xl bg-white/10 text-xs text-slate-300">
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
        </form>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        {integrations.map((item) => {
          const tr = testResults[item.id];
          return (
            <div key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-white">{item.name}</div>
                  <div className="text-[10px] font-mono text-slate-400">{item.category} {item.envVar ? `• ${item.envVar}` : ''}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${item.configured ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' : 'bg-slate-500/20 text-slate-300 border-slate-400/35'}`}>
                  {item.configured ? 'CONFIGURED' : 'NOT SET'}
                </span>
              </div>

              {item.maskedHint && <div className="text-[11px] font-mono text-cyan-300">{item.maskedHint} ({item.source})</div>}

              {tr && (
                <div className={`rounded-lg px-2.5 py-1.5 text-[11px] font-mono ${tr.ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`} dir="ltr">
                  {tr.ok ? '✓' : '✕'} {tr.detail} ({tr.latencyMs}ms)
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={testingId === item.id}
                  onClick={() => runTest(item.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-[11px] font-bold"
                >
                  {testingId === item.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                  <span>{isAr ? 'اختبار الاتصال الحي' : 'Test Connection'}</span>
                </button>
                {item.editable && (
                  <button
                    type="button"
                    onClick={() => { setEditEnvVar(item.envVar); setSecretInput(''); }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-500/15 border border-purple-400/40 text-purple-200 text-[11px] font-bold"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>{isAr ? 'تحديث المفتاح' : 'Set Key'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// =========================================================================
// TAB: LIVE SYSTEM MONITOR (Backend, DB, API Metrics, Real Error Log)
// =========================================================================
export function SystemMonitorTab({ isAr, monitor, onRefresh }) {
  if (!monitor) return null;
  const { server, database, api } = monitor;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-xs font-bold text-cyan-300 uppercase">
          {isAr ? 'مراقبة الخادم وقاعدة البيانات وواجهات API والأخطاء الحية' : 'Live Backend, PostgreSQL, API & Error Telemetry'}
        </div>
        <button type="button" onClick={onRefresh} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-xs text-cyan-200">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{isAr ? 'تحديث' : 'Refresh'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-slate-400">Uptime</div>
          <div className="text-lg font-bold text-cyan-300">{Math.floor((server?.uptimeSeconds || 0) / 60)}m {(server?.uptimeSeconds || 0) % 60}s</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-slate-400">Memory (RSS / Heap)</div>
          <div className="text-lg font-bold text-purple-300">{server?.rssMb} / {server?.heapUsedMb} MB</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-slate-400">PostgreSQL</div>
          <div className={`text-lg font-bold ${database?.connected ? 'text-emerald-400' : 'text-amber-400'}`}>
            {database?.connected ? 'CONNECTED' : 'MEMORY MODE'}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-slate-400">API 2xx / 4xx / 5xx</div>
          <div className="text-sm font-bold text-white">
            <span className="text-emerald-400">{api?.status2xx}</span> / <span className="text-amber-300">{api?.status4xx}</span> / <span className="text-rose-400">{api?.status5xx}</span>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
          <div className="text-xs font-bold text-cyan-300">{isAr ? 'أكثر مسارات API نشاطاً' : 'Top Active API Routes'}</div>
          <div className="space-y-1.5 font-mono text-xs" dir="ltr">
            {(api?.topRoutes || []).map((r) => (
              <div key={r.route} className="flex justify-between p-2 rounded-lg bg-black/30">
                <span className="text-slate-200 truncate">{r.route}</span>
                <span className="text-cyan-300 font-bold">{r.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
          <div className="text-xs font-bold text-rose-300">{isAr ? 'أحدث أخطاء API (4xx / 5xx)' : 'Recent API Errors (4xx / 5xx)'}</div>
          {(api?.recentErrors || []).length === 0 ? (
            <div className="text-xs text-emerald-300 py-4 text-center">{isAr ? 'لا توجد أخطاء مسجلة حالياً ✓' : 'Zero recent API errors ✓'}</div>
          ) : (
            <div className="space-y-1.5 font-mono text-[11px] max-h-60 overflow-y-auto" dir="ltr">
              {api.recentErrors.map((e) => (
                <div key={e.id} className="p-2 rounded-lg bg-rose-500/10 border border-rose-400/25">
                  <span className="text-rose-300 font-bold">[{e.statusCode}] {e.method}</span> <span className="text-white">{e.path}</span>
                  <div className="text-[10px] text-slate-400">{e.ip} • {new Date(e.timestamp).toLocaleTimeString()}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// TAB: BACKUPS, ROLLBACK & IMMUTABLE AUDIT LOG
// =========================================================================
export function BackupsAuditTab({ isAr, token, sovFetch, snapshots, setSnapshots, auditLogs, setAuditLogs, cpDraft, onRestored, showToast }) {
  const [snapLabel, setSnapLabel] = useState('');
  const [auditQuery, setAuditQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const createSnap = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await sovFetch('/snapshots', { method: 'POST', token, body: { label: snapLabel.trim() || 'Manual Owner Backup' } });
      setSnapshots((prev) => [res.snapshot, ...prev]);
      setSnapLabel('');
      showToast(isAr ? 'تم إنشاء نسخة احتياطية كاملة بنجاح!' : 'Backup snapshot created!');
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const restoreSnap = async (id) => {
    if (!window.confirm(isAr ? 'تأكيد استعادة هذه النسخة؟ سيتم حفظ نسخة أمان تلقائياً قبل التراجع.' : 'Restore this snapshot? A pre-rollback safety backup will be saved first.')) return;
    setBusy(true);
    try {
      const res = await sovFetch(`/snapshots/${encodeURIComponent(id)}/restore`, { method: 'POST', token });
      showToast(isAr ? 'تم التراجع واستعادة النسخة الاحتياطية بنجاح!' : 'Snapshot restored successfully!');
      onRestored(res.controlPlane);
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const searchAudit = async (q) => {
    setAuditQuery(q);
    try {
      const res = await sovFetch(`/audit-log?limit=60&q=${encodeURIComponent(q)}`, { token });
      setAuditLogs(res.entries || []);
    } catch {}
  };

  return (
    <div className="space-y-5">
      {/* Snapshots & Rollback */}
      <div className="rounded-2xl border border-amber-400/35 bg-[#0A0F24] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-amber-300 uppercase">
            {isAr ? 'النسخ الاحتياطية والاستعادة والتراجع الفوري (Snapshots & Rollback)' : 'Backups, Versioned Snapshots & 1-Click Rollback'}
          </div>
          <button
            type="button"
            onClick={() => downloadJsonReport(`cybershield-sovereign-backup-${Date.now()}`, { exportedAt: new Date().toISOString(), controlPlane: cpDraft })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-xs text-cyan-200 font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isAr ? 'تصدير JSON' : 'Export JSON'}</span>
          </button>
        </div>

        <form onSubmit={createSnap} className="flex gap-2">
          <input
            type="text"
            value={snapLabel}
            onChange={(e) => setSnapLabel(e.target.value)}
            placeholder={isAr ? 'اسم النسخة الاحتياطية (مثلاً: قبل تعديل الألوان)...' : 'Snapshot label...'}
            className="flex-1 rounded-xl bg-[#050816] border border-white/15 px-3 py-2 text-xs text-white"
          />
          <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold">
            {isAr ? 'إنشاء نسخة الآن' : 'Create Snapshot'}
          </button>
        </form>

        <div className="space-y-2">
          {snapshots.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs">
              <div>
                <div className="font-bold text-white">{s.label}</div>
                <div className="text-[10px] font-mono text-slate-400">{s.id} • SHA: {s.checksum} • {new Date(s.createdAt).toLocaleString()}</div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => restoreSnap(s.id)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-500/20 border border-purple-400/45 text-purple-200 font-bold hover:bg-purple-500/30"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isAr ? 'استعادة / تراجع' : 'Rollback'}</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Immutable Audit Log */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-cyan-300 uppercase">
            {isAr ? 'سجل التدقيق الإداري غير القابل للتعديل (Sovereign Audit Log)' : 'Immutable Sovereign Audit Log'}
          </div>
          <input
            type="text"
            value={auditQuery}
            onChange={(e) => searchAudit(e.target.value)}
            placeholder={isAr ? 'بحث في السجل...' : 'Filter audit log...'}
            className="rounded-lg bg-[#050816] border border-white/15 px-3 py-1 text-xs text-white"
          />
        </div>
        <div className="space-y-1.5 max-h-72 overflow-y-auto font-mono text-[11px]">
          {auditLogs.map((a) => (
            <div key={a.id} className="p-2.5 rounded-lg bg-black/35 border border-white/5 flex flex-wrap justify-between gap-2">
              <div>
                <span className={a.status === 'denied' ? 'text-rose-400 font-bold' : 'text-emerald-300 font-bold'}>[{a.action}]</span>{' '}
                <span className="text-amber-300">{a.actor}</span> → <span className="text-cyan-200">{a.target}</span>
                <div className="text-slate-400">{a.details}</div>
              </div>
              <div className="text-end text-[10px] text-slate-400">
                <div>{a.ipAddress}</div>
                <div>{new Date(a.createdAt).toLocaleString()}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

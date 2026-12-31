import React, { useState } from 'react';
import {
  Radio,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  RotateCcw,
  Save,
  Sliders,
  Users,
  Activity,
  Cpu,
  HardDrive,
  Zap,
  Thermometer,
  Send,
  Loader2,
  Ban,
  Wrench,
  Waves,
  Copy,
  Check,
  Terminal,
  Search,
  Sparkles,
  Wifi,
  RefreshCw
} from 'lucide-react';
import {
  NocAreaChart,
  SectorHealthRing,
  SpectrumBarChart,
  formatBytes,
  formatDuration
} from './IspCharts';

// =========================================================================
// TAB 2: SECTOR HEALTH SCORE 0-100 DASHBOARD (MikroTik & UBNT + Filters)
// =========================================================================
export function IspSectorHealthView({
  sectorsData,
  isAr,
  onSelectSector,
  onAddSector,
  onDeleteSector
}) {
  const sectors = sectorsData?.sectors || [];
  const towers = sectorsData?.towers || [];
  const summary = sectorsData?.summary || {
    total: 0, online: 0, excellent: 0, acceptable: 0, poor: 0, totalClients: 0, mikrotikCount: 0, ubntCount: 0
  };

  const [vendorFilter, setVendorFilter] = useState('all'); // all | mikrotik | ubnt
  const [statusFilter, setStatusFilter] = useState('all'); // all | needs_fix | healthy | offline
  const [towerFilter, setTowerFilter] = useState('all');
  const [sectorSearch, setSectorSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [form, setForm] = useState({
    name: '',
    towerName: '',
    vendor: 'mikrotik',
    ipAddress: '',
    interfaceName: 'wlan1',
    model: 'BaseBox 5',
    frequencyMhz: 5240,
    channelWidthMhz: 20
  });

  const filtered = sectors.filter((s) => {
    if (vendorFilter !== 'all' && s.vendor !== vendorFilter) return false;
    if (towerFilter !== 'all' && s.towerName !== towerFilter) return false;
    if (statusFilter === 'needs_fix' && !(s.online && (s.tier === 'poor' || s.tier === 'acceptable'))) return false;
    if (statusFilter === 'healthy' && s.tier !== 'excellent') return false;
    if (statusFilter === 'offline' && s.online) return false;
    const q = sectorSearch.trim().toLowerCase();
    if (q) {
      const hay = `${s.name} ${s.towerName} ${s.ipAddress} ${s.ssid || ''} ${s.frequencyMhz}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const needsFixCount = sectors.filter((s) => s.online && (s.tier === 'poor' || s.tier === 'acceptable')).length;
  const offlineCount = sectors.filter((s) => !s.online).length;
  const healthyCount = sectors.filter((s) => s.tier === 'excellent').length;

  // Group filtered sectors by tower
  const byTower = filtered.reduce((acc, s) => {
    const t = s.towerName || 'Main Tower';
    if (!acc[t]) acc[t] = [];
    acc[t].push(s);
    return acc;
  }, {});

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormErr(isAr ? 'يرجى كتابة اسم السكتر.' : 'Sector name is required.');
      return;
    }
    setSaving(true);
    setFormErr('');
    try {
      await onAddSector({
        ...form,
        towerName: form.towerName.trim() || (isAr ? 'البرج الرئيسي' : 'Main Tower')
      });
      setForm({
        name: '',
        towerName: form.towerName, // keep last tower name handy for adding another sector!
        vendor: 'mikrotik',
        ipAddress: '',
        interfaceName: 'wlan1',
        model: 'BaseBox 5',
        frequencyMhz: 5240,
        channelWidthMhz: 20
      });
      setShowAdd(false);
    } catch (err) {
      setFormErr(err.message || (isAr ? 'فشل حفظ السكتر.' : 'Failed to save sector.'));
    } finally {
      setSaving(false);
    }
  };

  const openAddForTower = (tower = '') => {
    setFormErr('');
    setForm((prev) => ({ ...prev, towerName: tower || prev.towerName }));
    setShowAdd(true);
  };

  return (
    <div className="space-y-5">
      {/* Summary & Vendor Switcher */}
      <div className="isp-noc-surface rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#38D9FF]">
              SECTOR DIAGNOSTICS & SELF-HEALING ENGINE
            </div>
            <h2 className="font-exo font-bold text-xl text-white mt-0.5">
              {isAr ? 'لوحة صحة السكترات (MikroTik & UBNT)' : 'Sector Health Score Board (0–100)'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAr
                ? 'حساب صحة كل سكتر بمتوسط متحرك لآخر 3 دقائق (Moving Average) لمنع قفز القراءات عشوائياً.'
                : 'Stabilized 3-minute Moving Average health scoring based on CCQ, noise-floor, tower interference & weak clients.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openAddForTower('')}
              className="px-4 py-2 rounded-xl bg-[#38D9FF] hover:bg-cyan-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة برج وسكتر جديد' : 'Add Tower & Sector'}</span>
            </button>
          </div>
        </div>

        {/* Vendor Tabs + Overall Health Progress Bar */}
        <div className="grid md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 flex gap-2">
            {[
              { id: 'all', label: isAr ? `الكل (${summary.total})` : `All (${summary.total})` },
              { id: 'mikrotik', label: `MikroTik (${summary.mikrotikCount})` },
              { id: 'ubnt', label: `UBNT (${summary.ubntCount})` }
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVendorFilter(v.id)}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                  vendorFilter === v.id
                    ? 'bg-[#38D9FF]/15 border-[#38D9FF] text-[#38D9FF]'
                    : 'bg-[#071019] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="md:col-span-7 rounded-2xl bg-[#071019] border border-white/[0.08] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between text-xs">
              <span className="font-bold text-white">
                {summary.total} {isAr ? 'سكتر' : 'sectors'} • {summary.online} {isAr ? 'متصل' : 'online'} • {summary.totalClients} {isAr ? 'مشترك' : 'clients'}
              </span>
              <div className="flex items-center gap-3 text-[11px] font-mono">
                <span className="text-emerald-300">● {summary.excellent} {isAr ? 'ممتاز' : 'Good'}</span>
                <span className="text-[#D97845]">● {summary.acceptable} {isAr ? 'مقبول' : 'Fair'}</span>
                <span className="text-rose-400">● {summary.poor} {isAr ? 'ضعيف' : 'Poor'}</span>
              </div>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden flex">
              {summary.total > 0 && (
                <>
                  <div className="bg-emerald-400 h-full" style={{ width: `${(summary.excellent / summary.total) * 100}%` }} />
                  <div className="bg-[#D97845] h-full" style={{ width: `${(summary.acceptable / summary.total) * 100}%` }} />
                  <div className="bg-rose-500 h-full" style={{ width: `${(summary.poor / summary.total) * 100}%` }} />
                </>
              )}
            </div>
          </div>
        </div>

        {/* Search Bar + 4 Big Status Counter Tiles (matching reference dashboard) */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              value={sectorSearch}
              onChange={(e) => setSectorSearch(e.target.value)}
              placeholder={isAr ? 'ابحث باسم السكتر أو البرج أو IP أو SSID أو التردد...' : 'Search sector, tower, IP, SSID, or frequency...'}
              className="w-full rounded-xl bg-[#071019] border border-white/15 ps-10 pe-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#38D9FF]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { id: 'all', count: summary.total || 0, ar: 'الكل', en: 'All', color: 'text-[#38D9FF]' },
              { id: 'needs_fix', count: needsFixCount, ar: 'تحتاج إصلاحاً', en: 'Needs Fix', color: 'text-[#D97845]' },
              { id: 'offline', count: offlineCount, ar: 'لا ترد', en: 'Offline', color: 'text-slate-300' },
              { id: 'healthy', count: healthyCount, ar: 'سليمة', en: 'Healthy', color: 'text-emerald-300' }
            ].map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => setStatusFilter(tile.id)}
                className={`rounded-2xl p-3 text-center border transition-all ${
                  statusFilter === tile.id
                    ? 'bg-[#38D9FF]/15 border-[#38D9FF] shadow-[0_0_18px_-8px_rgba(56,217,255,0.7)]'
                    : 'bg-[#071019] border-white/[0.08] hover:border-white/25'
                }`}
              >
                <div className={`font-exo font-black text-2xl ${tile.color}`}>{tile.count}</div>
                <div className="text-[11px] font-bold text-[#C9D6DF] mt-0.5">{isAr ? tile.ar : tile.en}</div>
              </button>
            ))}
          </div>

          {/* Tower Filter Chips */}
          {towers.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setTowerFilter('all')}
                className={`px-3 py-1.5 rounded-full border font-semibold ${
                  towerFilter === 'all' ? 'bg-[#38D9FF]/20 border-[#38D9FF] text-[#38D9FF]' : 'bg-[#071019] border-white/10 text-slate-300'
                }`}
              >
                {isAr ? `كل الأبراج (${towers.length})` : `All Towers (${towers.length})`}
              </button>
              {towers.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTowerFilter(t)}
                  className={`px-3 py-1.5 rounded-full border font-semibold ${
                    towerFilter === t ? 'bg-[#38D9FF]/20 border-[#38D9FF] text-[#38D9FF]' : 'bg-[#071019] border-white/10 text-slate-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Register New Tower / Sector Form */}
        {showAdd && (
          <form onSubmit={handleCreate} className="rounded-2xl bg-[#071019] border border-[#38D9FF]/40 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="font-exo font-bold text-sm text-[#38D9FF]">
                {isAr ? 'إضافة برج وسكتر (MikroTik أو UBNT)' : 'Register Tower & Sector (MikroTik / UBNT)'}
              </div>
              <span className="text-[11px] text-slate-400">
                {isAr ? 'اكتب اسم برج جديد أو اختر برجاً موجوداً' : 'Type a new tower or pick an existing one'}
              </span>
            </div>

            <datalist id="isp-existing-towers">
              {towers.map((t) => <option key={t} value={t} />)}
            </datalist>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#C9D6DF]">{isAr ? 'اسم البرج *' : 'Tower Name *'}</label>
                <input
                  required
                  list="isp-existing-towers"
                  placeholder={isAr ? 'مثلاً: برج الحسينية' : 'e.g. Main Tower'}
                  value={form.towerName}
                  onChange={(e) => setForm({ ...form, towerName: e.target.value })}
                  className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 text-white focus:border-[#38D9FF] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#C9D6DF]">{isAr ? 'اسم السكتر *' : 'Sector Name *'}</label>
                <input
                  required
                  placeholder={isAr ? 'مثلاً: سكتر 912 شمال' : 'e.g. Sector 912 North'}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 text-white focus:border-[#38D9FF] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#C9D6DF]">{isAr ? 'نوع الجهاز' : 'Vendor'}</label>
                <select
                  value={form.vendor}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      vendor: e.target.value,
                      interfaceName: e.target.value === 'ubnt' ? 'ath0' : 'wlan1',
                      model: e.target.value === 'ubnt' ? 'LiteAP AC' : 'BaseBox 5'
                    })
                  }
                  className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 text-white"
                >
                  <option value="mikrotik">MikroTik (RouterOS)</option>
                  <option value="ubnt">UBNT / Ubiquiti (SNMP/SSH)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#C9D6DF]">{isAr ? 'عنوان IP السكتر' : 'Sector IP'}</label>
                <input
                  dir="ltr"
                  placeholder="10.88.1.11"
                  value={form.ipAddress}
                  onChange={(e) => setForm({ ...form, ipAddress: e.target.value })}
                  className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#C9D6DF]">{isAr ? 'واجهة الوايرلس' : 'Wireless Interface'}</label>
                <input
                  dir="ltr"
                  placeholder="wlan1 / ath0"
                  value={form.interfaceName}
                  onChange={(e) => setForm({ ...form, interfaceName: e.target.value })}
                  className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#C9D6DF]">{isAr ? 'التردد (MHz)' : 'Frequency (MHz)'}</label>
                <input
                  dir="ltr"
                  type="number"
                  placeholder="5240"
                  value={form.frequencyMhz}
                  onChange={(e) => setForm({ ...form, frequencyMhz: Number(e.target.value) })}
                  className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#C9D6DF]">{isAr ? 'عرض القناة' : 'Channel Width'}</label>
                <select
                  value={form.channelWidthMhz}
                  onChange={(e) => setForm({ ...form, channelWidthMhz: Number(e.target.value) })}
                  className="w-full rounded-xl bg-[#0B1726] border border-white/15 px-3 py-2 font-mono text-white"
                >
                  <option value={10}>10 MHz</option>
                  <option value={20}>20 MHz</option>
                  <option value={40}>40 MHz</option>
                  <option value={80}>80 MHz</option>
                </select>
              </div>
              <div className="flex items-end gap-2">
                <button type="submit" disabled={saving} className="flex-1 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold py-2">
                  {saving ? '...' : (isAr ? 'حفظ البرج والسكتر' : 'Save Sector')}
                </button>
                <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 rounded-xl bg-white/10 text-slate-300">
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </div>

            {formErr && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{formErr}</span>
              </div>
            )}
          </form>
        )}
      </div>

      {/* Tower-Grouped Sector Health Cards */}
      {Object.keys(byTower).length === 0 ? (
        <div className="isp-noc-surface rounded-3xl p-10 text-center space-y-3">
          <Radio className="w-10 h-10 text-[#38D9FF]/60 mx-auto" />
          <div className="font-exo font-bold text-base text-white">
            {isAr ? 'لا توجد سكترات مسجّلة أو متصلة بعد' : 'No sectors registered or pushing telemetry yet'}
          </div>
          <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
            {isAr
              ? 'يمكنك إضافة سكترات MikroTik أو UBNT يدوياً من زر «إضافة سكتر»، أو إرسال بياناتها مباشرة إلى /api/isp/sectors/ingest لتظهر بطاقات الصحة والتشخيص تلقائياً دون أي بيانات وهمية.'
              : 'Register your MikroTik or UBNT sectors above, or push live wireless registration tables to /api/isp/sectors/ingest.'}
          </p>
        </div>
      ) : (
        Object.entries(byTower).map(([towerName, list]) => {
          const avgScore = list.length
            ? Math.round(list.reduce((s, item) => s + (item.healthScore || 0), 0) / list.length)
            : 0;
          return (
            <div key={towerName} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-[#38D9FF]" />
                  <h3 className="font-exo font-bold text-base text-white">{towerName}</h3>
                  <span className="text-xs text-slate-400 font-mono">
                    ({list.length} {isAr ? 'سكتر' : 'sectors'})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openAddForTower(towerName)}
                    className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#38D9FF]/15 hover:bg-[#38D9FF]/25 border border-[#38D9FF]/40 text-[#38D9FF] inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isAr ? 'إضافة سكتر للبرج' : 'Add Sector'}</span>
                  </button>
                  <span className={`px-3 py-1 rounded-full text-xs font-mono font-bold border ${
                    avgScore >= 80
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                      : avgScore >= 55
                        ? 'bg-[#D97845]/15 border-[#D97845]/40 text-amber-200'
                        : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                  }`}>
                    {isAr ? `متوسط الصحة: ${avgScore}` : `Avg Health: ${avgScore}`}
                  </span>
                </div>
              </div>

              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {list.map((sec) => (
                  <div
                    key={sec.id}
                    onClick={() => onSelectSector(sec.id, 'diagnosis')}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && onSelectSector(sec.id, 'diagnosis')}
                    className={`isp-noc-card rounded-2xl p-4 cursor-pointer transition-all hover:border-[#38D9FF]/50 space-y-3 ${
                      sec.tier === 'poor' ? 'border-rose-500/35' : sec.tier === 'acceptable' ? 'border-[#D97845]/35' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${sec.online ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                          <span className="font-exo font-bold text-sm text-white truncate">{sec.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-mono uppercase text-[#C9D6DF]">
                            {sec.vendor}
                          </span>
                        </div>
                        <div className={`text-xs font-semibold line-clamp-1 ${
                          sec.tier === 'poor' ? 'text-rose-300' : sec.tier === 'acceptable' ? 'text-amber-200' : 'text-emerald-300'
                        }`}>
                          {isAr ? sec.topIssueAr : sec.topIssueEn}
                        </div>
                        <div dir="ltr" className="text-[11px] font-mono text-slate-400 flex flex-wrap gap-x-2.5 gap-y-0.5">
                          <span>{sec.ipAddress || 'no-ip'}</span>
                          <span>• {sec.frequencyMhz || '—'} MHz ({sec.channelWidthMhz}M)</span>
                        </div>
                      </div>
                      <SectorHealthRing score={sec.healthScore} offline={!sec.online} />
                    </div>

                    <div className="pt-2.5 border-t border-white/[0.07] flex items-center justify-between text-[11px] font-mono text-slate-300">
                      <span>CCQ: <strong className="text-white">{sec.online ? `${sec.ccq}%` : '—'}</strong></span>
                      <span>Noise: <strong className="text-white">{sec.online ? `${sec.noiseFloor} dBm` : '—'}</strong></span>
                      <span>Clients: <strong className="text-[#38D9FF]">{sec.clients?.length || 0}</strong></span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSector(sec.id);
                        }}
                        title={isAr ? 'حذف السكتر' : 'Remove sector'}
                        className="p-1 rounded-lg hover:bg-rose-500/20 text-slate-500 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

function buildSectorPushScript(sector, rosVersion = 'v6') {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://cyber-shield-ai-hdd0.onrender.com';
  const url = `${origin}/api/isp/sectors/ingest`;
  const iface = String(sector?.interfaceName || 'wlan1').replace(/"/g, '');
  const secId = String(sector?.id || 'sector-1').replace(/"/g, '');
  const secName = String(sector?.name || secId).replace(/"/g, '');
  const tower = String(sector?.towerName || 'Main Tower').replace(/"/g, '');
  const secIp = String(sector?.ipAddress || '').replace(/"/g, '');
  const isV7 = rosVersion === 'v7';

  const asciiOnly = (v, fb) => {
    const clean = String(v || '').replace(/[^\x20-\x7E]/g, '').replace(/["\\]/g, '').trim();
    return clean || fb;
  };
  const safeSecId = asciiOnly(secId, 'sec-main');
  const safeSecName = asciiOnly(secName, safeSecId);
  const safeTower = asciiOnly(tower, 'Tower');
  const safeSecIp = asciiOnly(secIp, '');
  const safeIface = asciiOnly(iface, 'wlan1');
  const scriptHeader = isV7
    ? '/system script add name="cybershield-sector-push" policy=read,test dont-require-permissions=yes source={'
    : '/system script add name="cybershield-sector-push" policy=read,test source={';
  const fetchBlock = isV7
    ? `  :local hdrs {"Content-Type: application/json"; ("Authorization: Bearer " . $apiToken)}\n  /tool fetch mode=https check-certificate=yes http-method=post http-header-field=$hdrs http-data=$json url=$ingestUrl output=none`
    : `  /tool fetch mode=https check-certificate=no http-method=post user="isp" password=$apiToken http-data=$json url=$ingestUrl keep-result=no`;

  return `/ip dns set servers=8.8.8.8,1.1.1.1
/system script remove [find name="cybershield-sector-push"]
/system scheduler remove [find name="cybershield-sector-sched"]
${scriptHeader}
  :local ingestUrl "${url}"
  :local apiToken "PASTE_YOUR_ISP_AGENT_TOKEN"
  :local iface "${safeIface}"
  :local secId "${safeSecId}"
  :local secName "${safeSecName}"
  :local towerName "${safeTower}"
  :local secIp "${safeSecIp}"
  :local freq "0"
  :local width "20"
  :local ccq "100"
  :local noise "-102"
  :local ani "none"
  :local ssid ""
  :local hwRet "7"
  :local rosVer [:tostr [/system resource get version]]
  :local board [:tostr [/system resource get board-name]]
  :do {
    :local wId [/interface wireless find where name=$iface]
    :if ([:len $wId] > 0) do={
      :set freq [:tostr [/interface wireless get $wId frequency]]
      :set width [:tostr [/interface wireless get $wId channel-width]]
      :set ani [:tostr [/interface wireless get $wId adaptive-noise-immunity]]
      :set ssid [:tostr [/interface wireless get $wId ssid]]
      :set hwRet [:tostr [/interface wireless get $wId hw-retries]]
      :local mon [/interface wireless monitor $wId once as-value]
      :if ([:len ($mon->"overall-tx-ccq")] > 0) do={ :set ccq [:tostr ($mon->"overall-tx-ccq")] }
      :if ([:len ($mon->"noise-floor")] > 0) do={ :set noise [:tostr ($mon->"noise-floor")] }
    }
  } on-error={}
  :local cliJson "["
  :local first true
  :local cnt 0
  :foreach r in=[/interface wireless registration-table find where interface=$iface] do={
    :if ($cnt < 40) do={
      :local mac [:tostr [/interface wireless registration-table get $r mac-address]]
      :local rname [:tostr [/interface wireless registration-table get $r radio-name]]
      :local lip [:tostr [/interface wireless registration-table get $r last-ip]]
      :local sig [:tostr [/interface wireless registration-table get $r signal-strength]]
      :local txsig [:tostr [/interface wireless registration-table get $r tx-signal-strength]]
      :local tccq [:tostr [/interface wireless registration-table get $r tx-ccq]]
      :local rccq [:tostr [/interface wireless registration-table get $r rx-ccq]]
      :local snr [:tostr [/interface wireless registration-table get $r signal-to-noise]]
      :local up [:tostr [/interface wireless registration-table get $r uptime]]
      :local dist [:tostr [/interface wireless registration-table get $r distance]]
      :local txr [:tostr [/interface wireless registration-table get $r tx-rate]]
      :if ([:len $rname] = 0) do={ :set rname $mac }
      :if (!$first) do={ :set cliJson ($cliJson . ",") }
      :set first false
      :set cliJson ($cliJson . "{\\"name\\":\\"" . $rname . "\\",\\"ip\\":\\"" . $lip . "\\",\\"mac\\":\\"" . $mac . "\\",")
      :set cliJson ($cliJson . "\\"signalStrength\\":\\"" . $sig . "\\",\\"txSignalStrength\\":\\"" . $txsig . "\\",")
      :set cliJson ($cliJson . "\\"txCcq\\":\\"" . $tccq . "\\",\\"rxCcq\\":\\"" . $rccq . "\\",\\"snr\\":\\"" . $snr . "\\",")
      :set cliJson ($cliJson . "\\"txRate\\":\\"" . $txr . "\\",\\"distanceKm\\":\\"" . $dist . "\\",\\"uptime\\":\\"" . $up . "\\"}")
      :set cnt ($cnt + 1)
    }
  }
  :set cliJson ($cliJson . "]")
  :local json ("{\\"id\\":\\"" . $secId . "\\",\\"name\\":\\"" . $secName . "\\",\\"towerName\\":\\"" . $towerName . "\\",")
  :set json ($json . "\\"vendor\\":\\"mikrotik\\",\\"ipAddress\\":\\"" . $secIp . "\\",\\"interfaceName\\":\\"" . $iface . "\\",")
  :set json ($json . "\\"model\\":\\"" . $board . "\\",\\"firmware\\":\\"RouterOS " . $rosVer . "\\",\\"ssid\\":\\"" . $ssid . "\\",")
  :set json ($json . "\\"hwRetries\\":\\"" . $hwRet . "\\",\\"frequencyMhz\\":\\"" . $freq . "\\",\\"channelWidthMhz\\":\\"" . $width . "\\",")
  :set json ($json . "\\"aniMode\\":\\"" . $ani . "\\",\\"ccq\\":\\"" . $ccq . "\\",\\"noiseFloor\\":\\"" . $noise . "\\",\\"clients\\":" . $cliJson . "}")
${fetchBlock}
}
/system scheduler add name="cybershield-sector-sched" start-time=startup interval=60s on-event="cybershield-sector-push" comment="CYBER SHIELD Sector Push"
/system script run cybershield-sector-push`;
}

// =========================================================================
// TAB 3: WIRELESS CLIENTS UNDER THE MICROSCOPE & ROOT-CAUSE DIAGNOSIS
// =========================================================================
export function IspDiagnosisClientsView({
  sectorsData,
  selectedSectorId,
  onChangeSector,
  isAr,
  onApplyAction,
  onJumpSpectrum,
  actionBusy
}) {
  const sectors = sectorsData?.sectors || [];
  const sector = sectors.find((s) => s.id === selectedSectorId) || sectors[0] || null;
  const [subTab, setSubTab] = useState('diagnosis'); // diagnosis | clients | before-after
  const [showScript, setShowScript] = useState(false);
  const [rosVer, setRosVer] = useState('v6');
  const [copiedSec, setCopiedSec] = useState(false);

  if (!sector) {
    return (
      <div className="isp-noc-surface rounded-3xl p-10 text-center space-y-2">
        <Users className="w-9 h-9 text-[#38D9FF]/60 mx-auto" />
        <div className="font-exo font-bold text-white">{isAr ? 'أضف سكتراً أولاً لعرض التشخيص والمشتركين' : 'Register or ingest a sector first'}</div>
      </div>
    );
  }

  const tierLabelAr = !sector.online ? 'غير متصل' : sector.tier === 'excellent' ? 'ممتازة' : sector.tier === 'acceptable' ? 'مقبولة' : 'ضعيفة';
  const tierColor = !sector.online ? 'text-slate-400' : sector.tier === 'excellent' ? 'text-emerald-300' : sector.tier === 'acceptable' ? 'text-amber-300' : 'text-rose-400';
  const headerTone = !sector.online
    ? 'border-white/15'
    : sector.tier === 'excellent'
      ? 'border-emerald-400/35 bg-gradient-to-br from-emerald-500/[0.08] via-[#0B1726] to-[#071019]'
      : sector.tier === 'acceptable'
        ? 'border-[#D97845]/40 bg-gradient-to-br from-[#D97845]/[0.08] via-[#0B1726] to-[#071019]'
        : 'border-rose-500/40 bg-gradient-to-br from-rose-500/[0.10] via-[#0B1726] to-[#071019]';

  return (
    <div className="space-y-5">
      {/* Sector Hero Card matching reference photo-9 (Health Ring + 4 KPI tiles + SSID/802.11/20MHz pills) */}
      <div className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${headerTone}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <SectorHealthRing score={sector.healthScore} offline={!sector.online} size={74} />
            <div>
              <div className="text-[11px] text-slate-400">{isAr ? 'صحة السكتر' : 'Sector Health'}</div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`font-exo font-black text-2xl ${tierColor}`}>{tierLabelAr}</span>
                <span className="text-slate-500">•</span>
                <h2 className="font-exo font-bold text-xl text-white">{sector.name}</h2>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sector.online ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35' : 'bg-slate-600/20 text-slate-400'}`}>
                  {sector.online ? (isAr ? '● مباشر' : '● LIVE') : 'OFFLINE'}
                </span>
              </div>
              <div dir="ltr" className="text-xs text-slate-400 font-mono mt-0.5">
                {sector.model} • {sector.firmware || sector.vendor.toUpperCase()} • {sector.towerName} • {sector.ipAddress || 'LAN'}
              </div>
            </div>
          </div>

          <select
            value={sector.id}
            onChange={(e) => onChangeSector(e.target.value)}
            className="rounded-xl bg-[#071019] border border-white/15 px-3.5 py-2 text-xs font-bold text-white"
          >
            {sectors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.towerName}) — {s.online ? `${s.healthScore}/100` : 'OFFLINE'}
              </option>
            ))}
          </select>
        </div>

        {/* 4 Bold Metric Tiles: CCQ | Noise | Clients | Frequency */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#071019]/90 border border-white/[0.08] p-3.5 text-center">
            <div className="text-[11px] text-slate-400">CCQ</div>
            <div className={`font-exo font-black text-2xl mt-0.5 ${sector.ccq >= 85 ? 'text-emerald-300' : sector.ccq >= 70 ? 'text-amber-300' : 'text-rose-400'}`}>
              {sector.online ? `${sector.ccq}%` : '—'}
            </div>
          </div>
          <div className="rounded-2xl bg-[#071019]/90 border border-white/[0.08] p-3.5 text-center">
            <div className="text-[11px] text-slate-400">{isAr ? 'الضجيج' : 'Noise Floor'}</div>
            <div dir="ltr" className="font-exo font-black text-2xl text-white mt-0.5">
              {sector.online ? `${sector.noiseFloor}` : '—'} <span className="text-xs font-mono text-slate-400">dBm</span>
            </div>
          </div>
          <div className="rounded-2xl bg-[#071019]/90 border border-white/[0.08] p-3.5 text-center">
            <div className="text-[11px] text-slate-400">{isAr ? 'المشتركون' : 'Clients'}</div>
            <div className="font-exo font-black text-2xl text-white mt-0.5">{sector.clients?.length || 0}</div>
          </div>
          <div className="rounded-2xl bg-[#071019]/90 border border-white/[0.08] p-3.5 text-center">
            <div className="text-[11px] text-slate-400">{isAr ? 'التردد' : 'Frequency'}</div>
            <div dir="ltr" className="font-exo font-black text-2xl text-[#38D9FF] mt-0.5">
              {sector.frequencyMhz || '—'}
            </div>
          </div>
        </div>

        {/* Protocol, Width & SSID Pills (like photo-9) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-[#38D9FF]/10 border border-[#38D9FF]/30 text-[#38D9FF] font-bold">
              {sector.protocol || '802.11'}
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-emerald-300 font-bold">
              {sector.channelWidthMhz || 20} MHz
            </span>
            {sector.ssid && (
              <span className="px-3 py-1 rounded-full bg-white/[0.06] border border-white/15 text-[#C9D6DF] inline-flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-[#38D9FF]" />
                <span>{sector.ssid}</span>
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-400">
            {isAr ? `متوسط آخر 3 دقائق (${sector.samplesInWindow || 0} عينة)` : `3-min Moving Avg (${sector.samplesInWindow || 0} samples)`}
          </span>
        </div>

        {/* Inner Sub-Tabs: التشخيص | المشتركون | قبل وبعد */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.08]">
          {[
            { id: 'diagnosis', ar: `التشخيص (${sector.actions?.length || 0})`, en: `Diagnosis (${sector.actions?.length || 0})` },
            { id: 'clients', ar: `المشتركون تحت المجهر (${sector.clients?.length || 0})`, en: `Clients (${sector.clients?.length || 0})` },
            { id: 'before-after', ar: 'قبل وبعد الإصلاح', en: 'Before / After' }
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setSubTab(st.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all ${
                subTab === st.id
                  ? 'bg-[#38D9FF] text-slate-950 border-[#38D9FF]'
                  : 'bg-[#071019] border-white/15 text-[#C9D6DF] hover:border-[#38D9FF]/45'
              }`}
            >
              {isAr ? st.ar : st.en}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onJumpSpectrum(sector.id)}
            className="px-4 py-1.5 rounded-full text-xs font-bold border bg-[#071019] border-white/15 text-[#C9D6DF] hover:border-emerald-400/50 hover:text-emerald-300"
          >
            {isAr ? 'التردد والطيف ←' : 'Frequency & Spectrum →'}
          </button>
        </div>

        {/* Prominent "إصلاح الكل (N) بتعديل واحد" CTA button (matching photo-9!) */}
        {subTab === 'diagnosis' && sector.online && sector.fixableSettingsCount > 0 && (
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => onApplyAction(sector.id, 'fix_all_settings', 'all', false)}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#38D9FF] via-sky-400 to-cyan-300 hover:brightness-110 text-slate-950 font-exo font-black text-sm inline-flex items-center justify-center gap-2 shadow-[0_10px_30px_-10px_rgba(56,217,255,0.85)] disabled:opacity-45"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {isAr
                ? `إصلاح الكل (${sector.fixableSettingsCount}) بتعديل واحد`
                : `Fix All (${sector.fixableSettingsCount}) Settings in One Click`}
            </span>
          </button>
        )}

        {/* ROOT CAUSE CARD ("لا تخمّن.. ابدأ من هنا") + DETAILED DIAGNOSTIC WARNING CARDS */}
        {subTab === 'diagnosis' && (
          <div className="grid lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 rounded-2xl bg-[#071019] border border-rose-500/30 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-rose-300 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  {isAr ? 'السبب الأرجح (ابدأ من هنا)' : 'Most Likely Root Cause'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#38D9FF]/15 text-[#38D9FF] text-[10px] font-mono font-bold">
                  {isAr ? `الثقة: ${sector.rootCause?.confidencePct || 85}%` : `Confidence ${sector.rootCause?.confidencePct || 85}%`}
                </span>
              </div>
              <div className="font-exo font-bold text-base text-white leading-snug">
                {isAr ? sector.rootCause?.ar : sector.rootCause?.en}
              </div>
              {!sector.online && (
                <div className="rounded-xl bg-[#38D9FF]/10 border border-[#38D9FF]/30 p-3 space-y-2 text-xs text-slate-200">
                  <div className="text-[11px] text-slate-300 leading-relaxed">
                    {isAr
                      ? `لأن عنوان ${sector.ipAddress || 'السكتر'} داخلي بشبكتك، السيرفر السحابي ما يگدر يدخل عليه مباشرة — انسخ سكربت الربط التالي وشغّله داخل السكتر (New Terminal) حتى يبث قراءاته الحقيقية فوراً:`
                      : `Because ${sector.ipAddress || 'this sector'} is on your private LAN, paste the push script into this sector's MikroTik Terminal to stream real telemetry:`}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowScript((v) => !v)}
                    className="px-3 py-1.5 rounded-xl bg-[#38D9FF] hover:bg-cyan-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>{showScript ? (isAr ? 'إخفاء سكربت ربط السكتر' : 'Hide Sector Script') : (isAr ? 'عرض سكربت ربط هذا السكتر' : 'Show Sector Connect Script')}</span>
                  </button>
                </div>
              )}
              {sector.towerConflicts?.length > 0 && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-2.5 text-xs text-rose-200 space-y-1">
                  {sector.towerConflicts.map((c) => (
                    <div key={c.sectorId} className="flex items-center justify-between font-mono text-[11px]">
                      <span>⚠ {c.sectorName} ({c.vendor})</span>
                      <span>{c.frequencyMhz} MHz (gap {c.edgeGapMhz} MHz)</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 space-y-3">
              {sector.actions?.length > 0 ? (
                sector.actions.map((act, idx) => (
                  <div key={idx} className="rounded-2xl bg-[#071019] border border-[#D97845]/35 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#D97845]/20 text-amber-300 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </span>
                        <span className="font-exo font-bold text-sm text-white">{isAr ? act.titleAr : act.titleEn}</span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#D97845]/15 border border-[#D97845]/40 text-amber-200 text-[10px] font-bold">
                        {isAr ? 'تحذير' : 'WARN'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">{act.detailAr}</p>

                    {act.settingKey && act.oldVal && act.newVal && (
                      <div dir="ltr" className="rounded-xl bg-[#0B1726] border border-white/[0.07] px-3 py-2 font-mono text-[11px] flex items-center justify-between">
                        <span className="text-slate-400">{act.settingKey}</span>
                        <span>
                          <span className="text-rose-400">{act.oldVal}</span>
                          <span className="text-slate-500 mx-2">→</span>
                          <span className="text-emerald-300 font-bold">{act.newVal}</span>
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => {
                          if (act.actionType === 'frequency_change') {
                            onJumpSpectrum(sector.id);
                          } else if (act.actionType === 'inspect_clients') {
                            setSubTab('clients');
                          } else {
                            onApplyAction(sector.id, act.actionType, act.newValue, false);
                          }
                        }}
                        className="px-4 py-1.5 rounded-xl bg-[#38D9FF] hover:bg-cyan-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>{isAr ? act.btnAr : act.btnEn}</span>
                      </button>
                      {act.disconnectsBriefly && (
                        <span className="text-[11px] text-slate-400">
                          {isAr ? '⚡ ينقطع المشتركون ثوانٍ ثم يعودون' : '⚡ Brief reconnect (few seconds)'}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-2xl bg-[#071019] border border-emerald-500/25 p-5 text-xs text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{isAr ? 'لا توجد إجراءات تصحيحية مطلوبة حالياً — إعدادات السكتر سليمة.' : 'No corrective actions required right now.'}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* BEFORE & AFTER COMPARISON CARD (matching photo-8: "من ضعيف إلى ممتاز") */}
        {subTab === 'before-after' && (
          <div className="space-y-4">
            {sector.beforeSnapshot ? (
              <div className="grid md:grid-cols-2 gap-4 items-stretch">
                {/* BEFORE */}
                <div className="rounded-2xl bg-rose-500/[0.08] border border-rose-500/40 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-0.5 rounded-full bg-rose-500/20 text-rose-200 text-xs font-bold">
                      {isAr ? '● قبل الإصلاح' : '● BEFORE'}
                    </span>
                    <SectorHealthRing score={sector.beforeSnapshot.healthScore} size={58} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs bg-[#071019]/80 rounded-xl p-3">
                    <div>
                      <div className="text-[10px] text-slate-400">CCQ</div>
                      <div className="font-bold text-amber-300">{sector.beforeSnapshot.ccq}%</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">{isAr ? 'الضجيج' : 'Noise'}</div>
                      <div className="font-bold text-white">{sector.beforeSnapshot.noiseFloor} dBm</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">{isAr ? 'التردد' : 'Freq'}</div>
                      <div className="font-bold text-[#38D9FF]">{sector.beforeSnapshot.frequencyMhz} MHz</div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {isAr ? 'الخطوات المنفّذة:' : 'Steps applied:'}{' '}
                    <strong className="text-[#38D9FF]">{(sector.beforeSnapshot.steps || []).join('  ←  ')}</strong>
                  </div>
                </div>

                {/* AFTER (Current Live) */}
                <div className="rounded-2xl bg-emerald-500/[0.08] border border-emerald-400/40 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 text-xs font-bold">
                      {isAr ? '● بعد الإصلاح (مباشر)' : '● AFTER (LIVE)'}
                    </span>
                    <SectorHealthRing score={sector.healthScore} offline={!sector.online} size={58} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs bg-[#071019]/80 rounded-xl p-3">
                    <div>
                      <div className="text-[10px] text-slate-400">CCQ</div>
                      <div className="font-bold text-emerald-300">{sector.ccq}%</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">{isAr ? 'الضجيج' : 'Noise'}</div>
                      <div className="font-bold text-white">{sector.noiseFloor} dBm</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">{isAr ? 'التردد' : 'Freq'}</div>
                      <div className="font-bold text-emerald-300">{sector.frequencyMhz} MHz</div>
                    </div>
                  </div>
                  <div className="text-[11px] text-emerald-200 font-bold">
                    {isAr
                      ? `التحسّن الفعلي في الصحة: ${sector.healthScore - sector.beforeSnapshot.healthScore >= 0 ? '+' : ''}${sector.healthScore - sector.beforeSnapshot.healthScore} نقطة`
                      : `Health delta: ${sector.healthScore - sector.beforeSnapshot.healthScore >= 0 ? '+' : ''}${sector.healthScore - sector.beforeSnapshot.healthScore} pts`}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#071019] border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
                {isAr
                  ? 'لم يُطبّق أي إصلاح على هذا السكتر بعد — بمجرد تنفيذ «نقل التردد» أو «إصلاح الإعدادات» يحفظ النظام لقطة حقيقية (قبل) ويقارنها تلقائياً بالنتيجة المباشرة (بعد) بدون أي أرقام وهمية.'
                  : 'No fixes applied yet — the engine automatically records a real Before snapshot on your first fix and compares it live against After.'}
              </div>
            )}
          </div>
        )}
        {/* Optional Sector Push Script Drawer (RouterOS 6.49 & RouterOS 7) */}
        {showScript && (
          <div className="rounded-2xl bg-[#071019] border border-[#38D9FF]/35 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-[#38D9FF]">
                  {isAr ? `سكربت ربط السكتر (${sector.name})` : `Sector Push Script (${sector.name})`}
                </span>
                <div className="inline-flex rounded-lg bg-[#0B1726] border border-white/10 p-0.5">
                  <button
                    type="button"
                    onClick={() => setRosVer('v6')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${rosVer === 'v6' ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400'}`}
                  >
                    RouterOS 6 (BaseBox/912)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRosVer('v7')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${rosVer === 'v7' ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400'}`}
                  >
                    RouterOS 7
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(buildSectorPushScript(sector, rosVer));
                    setCopiedSec(true);
                    setTimeout(() => setCopiedSec(false), 1800);
                  } catch {
                    // ignore
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
              >
                {copiedSec ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSec ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ السكربت' : 'Copy Script')}</span>
              </button>
            </div>
            <div className="text-[11px] text-amber-200">
              {isAr
                ? 'استبدل PASTE_YOUR_ISP_AGENT_TOKEN بقيمة ISP_AGENT_TOKEN مالتك والصقه في New Terminal داخل السكتر:'
                : 'Replace PASTE_YOUR_ISP_AGENT_TOKEN with your ISP_AGENT_TOKEN and paste in the sector Terminal:'}
            </div>
            <pre dir="ltr" className="rounded-xl bg-[#040B12] border border-white/10 p-3 font-mono text-[11px] text-cyan-100 overflow-x-auto max-h-64 leading-relaxed">
              {buildSectorPushScript(sector, rosVer)}
            </pre>
          </div>
        )}
      </div>

      {/* WIRELESS CLIENTS UNDER THE MICROSCOPE (Registration Table + Rule-Based Auto-Diagnosis) */}
      {subTab === 'clients' && (
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="font-exo font-bold text-base text-white">
            {isAr
              ? `فحص المشتركين اللاسلكيين تحت المجهر (${sector.clients?.length || 0})`
              : `Wireless Clients Inspector (${sector.clients?.length || 0})`}
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            {isAr ? 'إشارة المشترك • إشارة البرج • TX/RX CCQ • SNR • ch0/ch1' : 'TX/RX Signal • TX/RX CCQ • SNR • ch0/ch1'}
          </span>
        </div>

        {sector.clients?.length > 0 ? (
          <div className="grid md:grid-cols-2 gap-4">
            {sector.clients.map((c, idx) => {
              const borderClass =
                c.severity === 'critical'
                  ? 'border-rose-500/40'
                  : c.severity === 'warning'
                    ? 'border-[#D97845]/40'
                    : 'border-emerald-500/25';
              return (
                <div key={`${c.mac || c.name}-${idx}`} className={`isp-noc-card rounded-2xl p-4 border ${borderClass} space-y-3`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-white">{c.name}</div>
                      <div dir="ltr" className="text-[11px] font-mono text-slate-400">
                        {c.ip || '—'} • {c.mac || '—'}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      c.severity === 'critical'
                        ? 'bg-rose-500/20 text-rose-300'
                        : c.severity === 'warning'
                          ? 'bg-[#D97845]/20 text-amber-200'
                          : 'bg-emerald-500/20 text-emerald-300'
                    }`}>
                      {c.severity === 'critical' ? (isAr ? 'حرج' : 'CRITICAL') : c.severity === 'warning' ? (isAr ? 'تحذير' : 'WARN') : (isAr ? 'ممتاز' : 'OK')}
                    </span>
                  </div>

                  {/* Primary RF Metrics Row */}
                  <div dir="ltr" className="grid grid-cols-4 gap-2 text-center font-mono text-xs bg-[#071019] rounded-xl p-2.5 border border-white/[0.06]">
                    <div>
                      <div className="text-[10px] text-slate-500">{isAr ? 'إشارة المشترك' : 'Client Sig'}</div>
                      <div className={`font-bold ${c.txSignalStrength < -75 ? 'text-rose-400' : c.txSignalStrength < -68 ? 'text-amber-300' : 'text-emerald-300'}`}>
                        {c.txSignalStrength} dBm
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">TX CCQ</div>
                      <div className={`font-bold ${c.txCcq < 70 ? 'text-rose-400' : c.txCcq < 85 ? 'text-amber-300' : 'text-emerald-300'}`}>
                        {c.txCcq}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">RX CCQ</div>
                      <div className={`font-bold ${c.rxCcq < 70 ? 'text-rose-400' : c.rxCcq < 85 ? 'text-amber-300' : 'text-emerald-300'}`}>
                        {c.rxCcq}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">SNR</div>
                      <div className="font-bold text-white">{c.snr} dB</div>
                    </div>
                  </div>

                  {/* Secondary RF Details: Rate, Distance, Uptime, ch0/ch1 */}
                  <div dir="ltr" className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                    <span>Rate: <strong className="text-slate-200">{c.rate || c.txRate || '—'}</strong></span>
                    <span>Dist: <strong className="text-slate-200">{c.distanceKm} km</strong></span>
                    <span>Up: <strong className="text-slate-200">{c.uptime}</strong></span>
                    <span>ch0/ch1: <strong className="text-[#38D9FF]">{c.ch0 ?? '—'}/{c.ch1 ?? '—'}</strong></span>
                  </div>

                  {/* Rule-Based Auto-Diagnosis Notes */}
                  <div className="space-y-1 pt-2 border-t border-white/[0.06]">
                    {(c.diagnosis || []).map((d, di) => (
                      <div
                        key={di}
                        className={`text-xs flex items-start gap-1.5 ${
                          d.severity === 'critical'
                            ? 'text-rose-300'
                            : d.severity === 'warning'
                              ? 'text-amber-200'
                              : 'text-emerald-300'
                        }`}
                      >
                        <span>•</span>
                        <span>{isAr ? d.ar : d.en}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="isp-noc-card rounded-2xl p-8 text-center text-xs text-slate-400">
            {isAr ? 'لا توجد قراءات مشتركين لاسلكيين (Registration Table) لهذا السكتر حالياً.' : 'No wireless registration table entries received for this sector yet.'}
          </div>
        )}
      </div>
      )}
    </div>
  );
}

// =========================================================================
// TAB 4: SPECTRUM SCAN, TOWER INTERFERENCE, SAFE APPLY & AUTO-ROLLBACK
// =========================================================================
export function IspSpectrumRollbackView({
  sectorsData,
  selectedSectorId,
  onChangeSector,
  isAr,
  onApplyAction,
  onManualRollback,
  onRemoveBlacklist,
  onRequestSpectrumScan,
  actionBusy
}) {
  const sectors = sectorsData?.sectors || [];
  const changes = sectorsData?.changes || [];
  const sector = sectors.find((s) => s.id === selectedSectorId) || sectors[0] || null;

  const [targetFreq, setTargetFreq] = useState('');
  const [autoRollback, setAutoRollback] = useState(true);

  if (!sector) {
    return (
      <div className="isp-noc-surface rounded-3xl p-10 text-center text-xs text-slate-400">
        {isAr ? 'أضف سكتراً أولاً لاستخدام فحص الطيف والإصلاح الآمن.' : 'Register a sector first to use Spectrum Scan & Safe Rollback.'}
      </div>
    );
  }

  const rec = sector.spectrum?.recommended || null;
  const chosenFreq = Number(targetFreq || rec?.frequencyMhz || 0);
  const previewCmd = chosenFreq
    ? sector.vendor === 'ubnt'
      ? `ubnt-set-freq ${sector.interfaceName} ${chosenFreq}`
      : `/interface wireless set ${sector.interfaceName} frequency=${chosenFreq}`
    : '';

  return (
    <div className="space-y-5">
      {/* Live 3-Minute Auto-Rollback Progress Banner */}
      {sector.rollbackMonitor && (
        <div className="rounded-2xl bg-[#38D9FF]/10 border border-[#38D9FF]/45 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#38D9FF] inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              {isAr
                ? `إصلاح آمن قيد المتابعة (${sector.rollbackMonitor.oldFreq} → ${sector.rollbackMonitor.newFreq} MHz): عودة ${sector.rollbackMonitor.returnedClients} من ${sector.rollbackMonitor.baselineClients} مشترك`
                : `Safe Apply monitoring (${sector.rollbackMonitor.oldFreq} → ${sector.rollbackMonitor.newFreq} MHz): ${sector.rollbackMonitor.returnedClients}/${sector.rollbackMonitor.baselineClients} clients returned`}
            </span>
            <span className="font-mono font-bold text-white">
              {sector.rollbackMonitor.returnPct}% • {sector.rollbackMonitor.remainingSec}s
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[#071019] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#38D9FF] to-emerald-400 transition-all duration-500"
              style={{ width: `${sector.rollbackMonitor.returnPct}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-300">
            {isAr
              ? 'إذا لم يعد 50% من المشتركين على الأقل خلال 3 دقائق، سيتراجع السيرفر تلقائياً للتردد السابق ويضيف التردد الفاشل للقائمة السوداء.'
              : 'If fewer than 50% of clients return within 3 minutes, the server automatically rolls back and blacklists this frequency.'}
          </div>
        </div>
      )}

      {/* Spectrum Chart + Safe Frequency Change Panel */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 isp-noc-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-exo font-bold text-lg text-white flex items-center gap-2">
                <Waves className="w-5 h-5 text-[#38D9FF]" />
                {isAr ? 'فحص الطيف واقتراح أنظف تردد' : 'Spectrum Scan & Cleanest Frequency'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {sector.spectrumScannedAt
                  ? `${isAr ? 'آخر فحص:' : 'Last scan:'} ${new Date(sector.spectrumScannedAt).toLocaleString()}`
                  : (isAr ? 'بانتظار قراءات spectral-scan من الراوتر' : 'Waiting for spectral-scan push')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => onRequestSpectrumScan && onRequestSpectrumScan(sector.id)}
                className="px-3.5 py-1.5 rounded-xl bg-[#38D9FF]/15 hover:bg-[#38D9FF]/25 border border-[#38D9FF]/40 text-[#38D9FF] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${actionBusy ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'فحص طيف جديد' : 'New Scan'}</span>
              </button>
              <select
                value={sector.id}
                onChange={(e) => {
                  onChangeSector(e.target.value);
                  setTargetFreq('');
                }}
                className="rounded-xl bg-[#071019] border border-white/15 px-3 py-1.5 text-xs font-bold text-white"
              >
                {sectors.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.frequencyMhz} MHz)</option>
                ))}
              </select>
            </div>
          </div>

          <SpectrumBarChart
            channels={sector.spectrum?.channels || []}
            isAr={isAr}
            onSelectFreq={(f) => setTargetFreq(String(f))}
          />

          {rec && (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-emerald-300">
                  {isAr ? `التردد المقترح الأنظف: ${rec.frequencyMhz} MHz` : `Recommended Cleanest: ${rec.frequencyMhz} MHz`}
                </div>
                <div className="text-xs text-slate-300 mt-0.5">{rec.summaryAr}</div>
              </div>
              <button
                type="button"
                onClick={() => setTargetFreq(String(rec.frequencyMhz))}
                className="px-4 py-2 rounded-xl bg-emerald-400 text-slate-950 font-bold text-xs shrink-0"
              >
                {isAr ? `اختيار ${rec.frequencyMhz} MHz` : `Select ${rec.frequencyMhz} MHz`}
              </button>
            </div>
          )}
        </div>

        {/* Safe Apply + Daily Backup + Auto-Rollback Card */}
        <div className="lg:col-span-5 isp-noc-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-exo font-bold text-base text-white flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#38D9FF]" />
              {isAr ? 'تغيير التردد الآمن والتراجع التلقائي' : 'Safe Apply & Auto-Rollback'}
            </h3>
            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-400/30 px-2 py-0.5 rounded-full">
              <Save className="w-3 h-3" />
              {sector.lastBackupDate ? `Backup: ${sector.lastBackupDate}` : (isAr ? 'نسخة تلقائية قبل التعديل' : 'Auto-Backup Ready')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs font-mono">
            <div className="rounded-xl bg-[#071019] border border-white/10 p-3">
              <div className="text-slate-400 text-[10px]">{isAr ? 'التردد الحالي' : 'Current Freq'}</div>
              <div className="text-lg font-bold text-rose-300 mt-0.5">{sector.frequencyMhz || '—'} MHz</div>
            </div>
            <div className="rounded-xl bg-[#071019] border border-[#38D9FF]/30 p-3">
              <div className="text-slate-400 text-[10px]">{isAr ? 'التردد الجديد (MHz)' : 'Target Freq'}</div>
              <input
                dir="ltr"
                type="number"
                value={targetFreq || rec?.frequencyMhz || ''}
                onChange={(e) => setTargetFreq(e.target.value)}
                placeholder="5320"
                className="w-full bg-transparent text-lg font-bold text-emerald-300 focus:outline-none mt-0.5"
              />
            </div>
          </div>

          {previewCmd && (
            <pre dir="ltr" className="rounded-xl bg-[#071019] border border-white/10 p-3 font-mono text-[11px] text-[#38D9FF] overflow-x-auto">
              {previewCmd}
            </pre>
          )}

          {/* Field Technician Warnings (matching photo-4) */}
          <div className="rounded-xl bg-[#071019]/80 border border-white/[0.07] p-3 space-y-1.5 text-[11px] text-slate-300 leading-relaxed">
            <div>⚡ {isAr ? 'يعيد الكرت تشغيل البث، فينقطع المشتركون بضع ثوانٍ ثم يعودون وحدهم، وتُتابع عودتهم بعد التطبيق.' : 'Wireless card briefly restarts; clients reconnect automatically while monitored.'}</div>
            <div>📡 {isAr ? 'تأكد أن أجهزة المشتركين تقبل التردد الجديد: إن كانت قائمة الترددات (Frequency Scan List) محصورة فأضفه إليها أولاً، وإلا لن يعودوا.' : 'Ensure client CPE Frequency Scan Lists allow the target frequency before applying.'}</div>
          </div>

          <label className="flex items-start gap-3 rounded-xl bg-[#071019] border border-white/10 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRollback}
              onChange={(e) => setAutoRollback(e.target.checked)}
              className="mt-1 accent-[#38D9FF]"
            />
            <div className="text-xs">
              <div className="font-bold text-white">{isAr ? 'تفعيل التراجع التلقائي (3 دقائق • ≥ 50%)' : 'Enable 3-Min Auto-Rollback (≥ 50%)'}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {isAr
                  ? 'يأخذ نسخة احتياطية (/system backup و /export) قبل أول تعديل في اليوم ويعيد التردد السابق تلقائياً إذا فشل رجوع نصف المشتركين.'
                  : 'Takes automatic daily backup and restores previous frequency if fewer than 50% of clients reconnect within 3 minutes.'}
              </div>
            </div>
          </label>

          <button
            type="button"
            disabled={actionBusy || !chosenFreq}
            onClick={() => onApplyAction(sector.id, 'frequency_change', chosenFreq, autoRollback)}
            className="w-full py-2.5 rounded-xl bg-[#38D9FF] hover:bg-cyan-300 text-slate-950 font-bold text-xs sm:text-sm disabled:opacity-40"
          >
            {actionBusy
              ? (isAr ? 'جاري التنفيذ...' : 'Applying...')
              : (isAr ? `تطبيق آمن → ${chosenFreq || '—'} MHz` : `Safe Apply → ${chosenFreq || '—'} MHz`)}
          </button>

          {/* Frequency Blacklist */}
          <div className="pt-3 border-t border-white/[0.08] space-y-2">
            <div className="text-xs font-bold text-[#D97845] flex items-center gap-1.5">
              <Ban className="w-3.5 h-3.5" />
              {isAr ? `القائمة السوداء للترددات (${sector.blacklist?.length || 0})` : `Blacklisted Frequencies (${sector.blacklist?.length || 0})`}
            </div>
            {sector.blacklist?.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {sector.blacklist.map((b) => (
                  <span key={b.frequency_mhz} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#D97845]/15 border border-[#D97845]/35 text-xs font-mono text-amber-200">
                    {b.frequency_mhz} MHz
                    <button
                      type="button"
                      onClick={() => onRemoveBlacklist(sector.id, b.frequency_mhz)}
                      className="text-rose-300 hover:text-white"
                      title="Remove"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-slate-500">
                {isAr ? 'لا توجد ترددات محظورة لهذا السكتر.' : 'No blacklisted frequencies for this sector.'}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tower Co-Channel Comparison Table (< 10 MHz) + Change Audit Log with 1-Click Rollback */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 isp-noc-surface rounded-3xl p-5 space-y-3">
          <h3 className="font-exo font-bold text-sm text-white">
            {isAr ? `مقارنة ترددات البرج نفسه (${sector.towerName} — قاعدة 10 MHz)` : `Same-Tower Co-Channel Check (${sector.towerName})`}
          </h3>
          <div className="space-y-2">
            {(sector.towerPeers || []).map((p) => (
              <div
                key={p.id}
                className={`rounded-xl px-3.5 py-2.5 border text-xs flex items-center justify-between ${
                  p.overlaps
                    ? 'bg-rose-500/10 border-rose-500/40'
                    : p.isSelf
                      ? 'bg-[#38D9FF]/10 border-[#38D9FF]/35'
                      : 'bg-[#071019] border-white/[0.08]'
                }`}
              >
                <div>
                  <div className="font-bold text-white">{p.name} {p.isSelf && (isAr ? '(هذا السكتر)' : '(Current)')}</div>
                  <div dir="ltr" className="text-[11px] font-mono text-slate-400">
                    {p.vendor.toUpperCase()} • {p.frequencyMhz} MHz • {p.channelWidthMhz} MHz
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  p.isSelf
                    ? 'bg-[#38D9FF]/20 text-[#38D9FF]'
                    : p.overlaps
                      ? 'bg-rose-500/25 text-rose-200'
                      : 'bg-emerald-500/15 text-emerald-300'
                }`}>
                  {p.isSelf ? 'SELF' : p.overlaps ? (isAr ? 'يتداخل!' : 'OVERLAP') : (isAr ? `بعيد (${p.edgeGapMhz}M)` : `OK (${p.edgeGapMhz}M)`)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 isp-noc-surface rounded-3xl p-5 space-y-3">
          <h3 className="font-exo font-bold text-sm text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#38D9FF]" />
            {isAr ? 'سجل تعديلات السكترات والتراجع بلمسة واحدة' : 'Sector Change Audit Log & 1-Click Rollback'}
          </h3>
          {changes.length > 0 ? (
            <div className="space-y-2.5 max-h-[320px] overflow-y-auto">
              {changes.map((ch) => (
                <div key={ch.id} className="rounded-xl bg-[#071019] border border-white/[0.08] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-white">{ch.sector_name}</span>
                      <span dir="ltr" className="font-mono text-[#38D9FF]">
                        {ch.setting_key}: {ch.old_value} → {ch.new_value}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        ch.status === 'auto_rolled_back' || ch.status === 'rolled_back'
                          ? 'bg-[#D97845]/20 text-amber-200'
                          : ch.status === 'monitoring'
                            ? 'bg-[#38D9FF]/20 text-[#38D9FF]'
                            : 'bg-emerald-500/20 text-emerald-300'
                      }`}>
                        {ch.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {ch.detail} • <span className="font-mono">{new Date(ch.created_at).toLocaleString()}</span>
                    </div>
                  </div>
                  {ch.status !== 'rolled_back' && ch.status !== 'auto_rolled_back' && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => onManualRollback(ch.id)}
                      className="px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isAr ? 'تراجع الآن' : 'Rollback'}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-400 py-8 text-center">
              {isAr ? 'لا توجد تعديلات سكترات مسجّلة بعد.' : 'No sector changes recorded yet.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// TAB 5: ETHER1 & ETHER3 PING/LOSS + CYBER DEFENSE (READ-ONLY) + HW + TELEGRAM
// =========================================================================
export function IspCyberDefenseWanView({
  overview,
  connected,
  isAr,
  onTestTelegram,
  tgTesting,
  tgFeedback
}) {
  const tel = overview?.telemetry || null;
  const hw = overview?.hardware || null;
  const cd = overview?.cyberDefense || {
    readOnly: true,
    ddosSuspected: false,
    ddosRatio: 1,
    connectionBaseline: 0,
    activeConnections: 0,
    blockedIps: [],
    failedLogins: []
  };
  const tg = overview?.telegramStatus || { configured: false, cooldownSeconds: 300, sentCount: 0 };
  const outages = overview?.outages || [];
  const series = overview?.recentSeries || [];

  return (
    <div className="space-y-5">
      {/* 1) REAL ETHER1 & ETHER3 PING (ms) & PACKET LOSS (%) — ZERO ETHER2 */}
      <div className="isp-noc-surface rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#38D9FF]">
              DUAL WAN QUALITY MONITOR (ETHER1 & ETHER3 ONLY)
            </div>
            <h2 className="font-exo font-bold text-lg text-white mt-0.5">
              {isAr ? 'فحص جودة الخطين الحقيقي (Ping & Packet Loss على ether1 / ether3)' : 'Real ether1 & ether3 Ping (ms) & Packet Loss (%)'}
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-400">Target: 1.1.1.1 / 8.8.8.8</span>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {[
            {
              name: tel?.wan1Name || 'ether1',
              label: isAr ? 'الخط الأول (ether1)' : 'Primary WAN (ether1)',
              up: tel?.wan1Up,
              ping: tel?.wan1PingMs,
              loss: tel?.wan1LossPct,
              accent: '#38D9FF'
            },
            {
              name: tel?.wan2Name || 'ether3',
              label: isAr ? 'الخط الثاني (ether3)' : 'Secondary WAN (ether3)',
              up: tel?.wan2Up,
              ping: tel?.wan2PingMs,
              loss: tel?.wan2LossPct,
              accent: '#34D399'
            }
          ].map((w) => (
            <div key={w.name} className="isp-noc-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-exo font-bold text-base text-white">{w.name}</div>
                  <div className="text-[11px] text-slate-400">{w.label}</div>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                  !connected ? 'bg-slate-500/20 text-slate-400'
                  : w.up ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-rose-500/20 text-rose-300'
                }`}>
                  {!connected ? 'DISCONNECTED' : w.up ? 'ONLINE' : 'DOWN'}
                </span>
              </div>
              <div dir="ltr" className="grid grid-cols-2 gap-3 font-mono">
                <div className="rounded-xl bg-[#071019] border border-white/[0.07] p-3">
                  <div className="text-[10px] text-slate-400">Ping Latency</div>
                  <div className="text-xl font-black mt-0.5" style={{ color: w.accent }}>
                    {connected && w.ping !== null && w.ping !== undefined ? `${w.ping} ms` : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#071019] border border-white/[0.07] p-3">
                  <div className="text-[10px] text-slate-400">Packet Loss</div>
                  <div className={`text-xl font-black mt-0.5 ${Number(w.loss) >= 5 ? 'text-rose-400' : 'text-emerald-300'}`}>
                    {connected && w.loss !== null && w.loss !== undefined ? `${w.loss}%` : '—'}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <NocAreaChart
          points={series}
          height={200}
          series={[
            { key: 'wan1PingMs', label: 'ether1 Ping (ms)', color: '#38D9FF' },
            { key: 'wan2PingMs', label: 'ether3 Ping (ms)', color: '#34D399' },
            { key: 'wan1LossPct', label: 'ether1 Loss (%)', color: '#FB7185' },
            { key: 'wan2LossPct', label: 'ether3 Loss (%)', color: '#D97845' }
          ]}
          valueFormatter={(v) => `${Number(v || 0).toFixed(1)}`}
          emptyText={isAr ? 'بانتظار قراءات Ping و Packet Loss الحقيقية لـ ether1 و ether3 من الراوتر.' : 'Awaiting live ether1/ether3 Ping & Loss metrics.'}
        />
      </div>

      {/* 2) MIKROTIK CYBER DEFENSE & DDOS MONITOR (STRICTLY READ-ONLY) */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 isp-noc-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#D97845]">
                READ-ONLY MIKROTIK CYBER DEFENSE
              </div>
              <h3 className="font-exo font-bold text-lg text-white flex items-center gap-2 mt-0.5">
                <ShieldAlert className="w-5 h-5 text-[#D97845]" />
                {isAr ? 'مراقبة هجمات DDoS ومحاولات الدخول المشبوهة' : 'DDoS Flood & Brute-Force Monitor'}
              </h3>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
              cd.ddosSuspected
                ? 'bg-rose-500/20 border-rose-400/50 text-rose-200 animate-pulse'
                : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
            }`}>
              {cd.ddosSuspected ? (isAr ? '⚠ قفزة اتصالات / DDoS!' : '⚠ FLOOD DETECTED') : (isAr ? 'الحالة الأمنية مستقرة' : 'BASELINE NORMAL')}
            </span>
          </div>

          <div dir="ltr" className="grid grid-cols-3 gap-3 font-mono text-xs">
            <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-3">
              <div className="text-[10px] text-slate-400">Active Conns</div>
              <div className="text-lg font-black text-[#38D9FF] mt-0.5">{connected ? cd.activeConnections.toLocaleString() : '—'}</div>
            </div>
            <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-3">
              <div className="text-[10px] text-slate-400">Rolling Baseline</div>
              <div className="text-lg font-black text-[#C9D6DF] mt-0.5">{connected ? cd.connectionBaseline.toLocaleString() : '—'}</div>
            </div>
            <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-3">
              <div className="text-[10px] text-slate-400">Spike Ratio</div>
              <div className={`text-lg font-black mt-0.5 ${cd.ddosSuspected ? 'text-rose-400' : 'text-emerald-300'}`}>
                {connected ? `${cd.ddosRatio}x` : '—'}
              </div>
            </div>
          </div>

          {/* Failed Logins (/log Winbox/SSH/API Brute-Force) */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-amber-200">
              {isAr ? `محاولات الدخول الفاشلة في سجل الراوتر (/log) (${cd.failedLogins?.length || 0})` : `Router /log Login Failures (${cd.failedLogins?.length || 0})`}
            </div>
            {cd.failedLogins?.length > 0 ? (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {cd.failedLogins.map((f, idx) => (
                  <div key={idx} className="rounded-xl bg-[#071019] border border-rose-500/25 px-3 py-2 text-xs font-mono flex flex-wrap items-center justify-between gap-2">
                    <span className="text-rose-300 font-bold">{f.srcIp}</span>
                    <span className="text-[#38D9FF]">{f.service}</span>
                    <span className="text-slate-300 font-sans truncate max-w-[260px]">{f.message}</span>
                    <span className="text-slate-500 text-[10px]">{f.time}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl bg-[#071019] border border-white/[0.06] p-4 text-xs text-slate-400 text-center">
                {isAr ? 'لا توجد محاولات دخول مشبوهة مرصودة في آخر قراءة لسجل الراوتر.' : 'No suspicious login failures detected in latest router log push.'}
              </div>
            )}
          </div>

          {/* Blocked IPs (/ip/firewall/address-list) */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#C9D6DF]">
              {isAr ? `العناوين المحظورة في Firewall Address Lists (${cd.blockedIps?.length || 0})` : `Firewall Address-List Blocked IPs (${cd.blockedIps?.length || 0})`}
            </div>
            {cd.blockedIps?.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-white/[0.07]">
                <table className="w-full text-xs font-mono">
                  <thead className="bg-[#071019] text-slate-400 text-[10px] uppercase">
                    <tr>
                      <th className="px-3 py-2 text-start">IP</th>
                      <th className="px-3 py-2 text-start">List</th>
                      <th className="px-3 py-2 text-start">Timeout</th>
                      <th className="px-3 py-2 text-start">Comment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {cd.blockedIps.slice(0, 20).map((b, i) => (
                      <tr key={`${b.ip}-${i}`}>
                        <td className="px-3 py-2 text-rose-300 font-bold">{b.ip}</td>
                        <td className="px-3 py-2 text-[#38D9FF]">{b.list}</td>
                        <td className="px-3 py-2 text-slate-400">{b.timeout}</td>
                        <td className="px-3 py-2 text-slate-300 font-sans">{b.comment || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-xl bg-[#071019] border border-white/[0.06] p-4 text-xs text-slate-400 text-center">
                {isAr ? 'لا توجد عناوين محظورة مستلمة من Address Lists حالياً.' : 'No Firewall Address-List entries received yet.'}
              </div>
            )}
          </div>
        </div>

        {/* 3) HARDWARE HEALTH + INSTANT TELEGRAM NOC ALERTS */}
        <div className="lg:col-span-5 space-y-5">
          {/* Hardware Health (/system/health & /system/resource) */}
          <div className="isp-noc-surface rounded-3xl p-5 space-y-4">
            <h3 className="font-exo font-bold text-base text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#38D9FF]" />
              {isAr ? 'صحة الهاردوير والطاقة (/system/health)' : 'Hardware Health & Power'}
            </h3>
            <div className="grid grid-cols-2 gap-3 font-mono text-xs">
              <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-3">
                <div className="text-[10px] text-slate-400 flex items-center gap-1"><Zap className="w-3 h-3 text-[#D97845]" /> Voltage</div>
                <div className="text-lg font-black text-white mt-1">
                  {connected && hw?.voltage !== null && hw?.voltage !== undefined ? `${hw.voltage} V` : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-3">
                <div className="text-[10px] text-slate-400 flex items-center gap-1"><Thermometer className="w-3 h-3 text-amber-300" /> Temperature</div>
                <div className="text-lg font-black text-white mt-1">
                  {connected && hw?.temperature !== null && hw?.temperature !== undefined ? `${hw.temperature} °C` : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-3">
                <div className="text-[10px] text-slate-400 flex items-center gap-1"><HardDrive className="w-3 h-3 text-[#38D9FF]" /> Flash Storage</div>
                <div className="text-lg font-black text-white mt-1">
                  {connected && hw?.storagePct !== null && hw?.storagePct !== undefined ? `${hw.storagePct}%` : '—'}
                </div>
                {connected && hw?.storageTotalBytes > 0 && (
                  <div className="text-[10px] text-slate-500">{formatBytes(hw.storageUsedBytes)} / {formatBytes(hw.storageTotalBytes)}</div>
                )}
              </div>
              <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-3">
                <div className="text-[10px] text-slate-400 flex items-center gap-1"><Activity className="w-3 h-3 text-emerald-300" /> Simple Queues</div>
                <div className="text-lg font-black text-white mt-1">
                  {connected && hw?.queuesCount !== null && hw?.queuesCount !== undefined ? hw.queuesCount : '—'}
                </div>
              </div>
            </div>
          </div>

          {/* Instant Telegram NOC Alerts Card (ZERO Secrets in Frontend!) */}
          <div className="isp-noc-surface rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-exo font-bold text-base text-white flex items-center gap-2">
                <Send className="w-4 h-4 text-[#38D9FF]" />
                {isAr ? 'تنبيهات تيليغرام الفورية (Telegram NOC)' : 'Instant Telegram NOC Alerts'}
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                tg.configured ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35' : 'bg-amber-500/15 text-amber-200 border border-amber-400/35'
              }`}>
                {tg.configured ? 'CONFIGURED (ENV)' : 'NOT CONFIGURED'}
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              {isAr
                ? 'تُحفظ مفاتيح TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID حصراً داخل متغيرات البيئة في Render ولا تُرسل للمتصفح مطلقاً، مع نظام Alert Cooldown لمنع تكرار الإشعارات.'
                : 'TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID live exclusively in Render server env vars (never sent to the browser) with built-in Alert Cooldown.'}
            </p>

            <div dir="ltr" className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
              <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-2.5">
                <span className="text-slate-400 block">Cooldown</span>
                <strong className="text-white">{tg.cooldownSeconds}s</strong>
              </div>
              <div className="rounded-xl bg-[#071019] border border-white/[0.08] p-2.5">
                <span className="text-slate-400 block">Alerts Sent</span>
                <strong className="text-[#38D9FF]">{tg.sentCount || 0}</strong>
              </div>
            </div>

            <button
              type="button"
              disabled={tgTesting || !tg.configured}
              onClick={onTestTelegram}
              className="w-full py-2.5 rounded-xl bg-[#38D9FF] hover:bg-cyan-300 text-slate-950 font-bold text-xs disabled:opacity-40 inline-flex items-center justify-center gap-2"
            >
              {tgTesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{isAr ? 'إرسال تنبيه اختباري على تيليغرام' : 'Send Test Telegram NOC Alert'}</span>
            </button>

            {tgFeedback && (
              <div className="text-xs text-cyan-200 bg-[#38D9FF]/10 border border-[#38D9FF]/30 rounded-xl p-2.5">
                {tgFeedback}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* WAN Outage History Table */}
      <div className="isp-noc-surface rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] font-exo font-bold text-sm text-white flex items-center justify-between">
          <span>{isAr ? 'سجل انقطاعات ether1 و ether3 ومدتها' : 'ether1 / ether3 Outage History'}</span>
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono">
            <thead className="bg-[#071019] text-slate-400 text-[10px] uppercase">
              <tr>
                <th className="px-5 py-3 text-start">Interface</th>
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
                <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-400 font-sans">{isAr ? 'لا توجد انقطاعات مسجّلة.' : 'No outages recorded.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  Search,
  Landmark,
  Camera,
  User,
  FileText,
  ShieldCheck,
  Plus,
  RefreshCw,
  Loader2,
  Lock,
  Unlock,
  Archive,
  CheckCircle2,
  Database,
  Scale,
  Filter
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DATA_STATUS_BADGE,
  PortraitUploadModal,
  OfficialEditorModal,
  OfficialDossierModal,
  adminApiRequest
} from '../components/IraqIntegrityModals';

export function IraqIntegrityPage() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [meta, setMeta] = useState({ categories: [], governorates: [], stats: null });
  const [officials, setOfficials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  // Search, Filter & Sort states
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const [governorate, setGovernorate] = useState('');
  const [party, setParty] = useState('');
  const [tenure, setTenure] = useState('all'); // 'all' | 'current' | 'former'
  const [sort, setSort] = useState('position'); // 'position' | 'alpha_ar' | 'alpha_en' | 'updated'

  // Admin state (reusing existing CYBER SHIELD AI cs_admin_token!)
  const [adminToken, setAdminToken] = useState(() => {
    try {
      return sessionStorage.getItem('cs_admin_token') || '';
    } catch {
      return '';
    }
  });
  const [adminMode, setAdminMode] = useState(false);
  const [reviewFilter, setReviewFilter] = useState('all');
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [accessCode, setAccessCode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  // Auto-collector state
  const [collecting, setCollecting] = useState(false);
  const [collectReport, setCollectReport] = useState(null);

  // Modals
  const [selectedDossierId, setSelectedDossierId] = useState('');
  const [portraitTarget, setPortraitTarget] = useState(null);
  const [editorTarget, setEditorTarget] = useState(undefined); // undefined=closed, null=new, obj=edit

  const isAdmin = Boolean(adminToken);

  const loadMeta = async () => {
    try {
      const res = await adminApiRequest('/meta');
      setMeta(res);
    } catch {
      // ignore meta error
    }
  };

  const clearExpiredAdminSession = () => {
    try {
      sessionStorage.removeItem('cs_admin_token');
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event('cs-admin-auth-change'));
    setAdminToken('');
    setAdminMode(false);
  };

  const loadOfficials = async () => {
    setLoading(true);
    setErr('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (category !== 'all') params.set('category', category);
      if (governorate.trim()) params.set('governorate', governorate.trim());
      if (party.trim()) params.set('party', party.trim());
      if (tenure !== 'all') params.set('tenure', tenure);
      params.set('sort', sort);

      if (adminMode && adminToken) {
        params.set('reviewStatus', reviewFilter);
        try {
          const res = await adminApiRequest(`/admin/officials?${params.toString()}`, { token: adminToken });
          setOfficials(res.officials || []);
          return;
        } catch (adminEx) {
          if (/admin authentication|unauthorized|401|expired|invalid/i.test(adminEx.message || '')) {
            clearExpiredAdminSession();
            params.delete('reviewStatus');
            const pubRes = await adminApiRequest(`/officials?${params.toString()}`);
            setOfficials(pubRes.officials || []);
            return;
          }
          throw adminEx;
        }
      }
      const res = await adminApiRequest(`/officials?${params.toString()}`);
      setOfficials(res.officials || []);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMeta();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      loadOfficials();
    }, 180);
    return () => clearTimeout(t);
  }, [q, category, governorate, party, tenure, sort, adminMode, reviewFilter, adminToken]);

  const handleAdminUnlock = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthErr('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessCode })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        throw new Error(data.errorAr || data.error || 'Authentication failed.');
      }
      sessionStorage.setItem('cs_admin_token', data.token);
      window.dispatchEvent(new Event('cs-admin-auth-change'));
      setAdminToken(data.token);
      setAdminMode(true);
      setShowAdminLogin(false);
      setAccessCode('');
    } catch (ex) {
      setAuthErr(ex.message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRunCollector = async () => {
    setCollecting(true);
    setCollectReport(null);
    setErr('');
    try {
      const res = await adminApiRequest('/admin/collect', {
        method: 'POST',
        token: adminToken,
        body: { scopes: ['presidents', 'prime_ministers', 'mps'], reviewStatus: 'pending_review' }
      });
      setCollectReport(res.report);
      setAdminMode(true);
      setReviewFilter('pending_review');
      await loadMeta();
      await loadOfficials();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setCollecting(false);
    }
  };

  const handleQuickReviewAction = async (official, nextReviewStatus, nextDataStatus) => {
    try {
      await adminApiRequest(`/admin/officials/${encodeURIComponent(official.id)}`, {
        method: 'PUT',
        token: adminToken,
        body: { reviewStatus: nextReviewStatus, ...(nextDataStatus ? { dataStatus: nextDataStatus } : {}) }
      });
      await loadMeta();
      await loadOfficials();
    } catch (ex) {
      setErr(ex.message);
    }
  };

  const categoryLabel = (catId) => {
    const found = (meta.categories || []).find((c) => c.id === catId);
    return found ? (isAr ? found.ar : found.en) : catId;
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Luxury Executive Header */}
      <div className="rounded-3xl border border-[#38D9FF]/30 bg-gradient-to-br from-[#071019] via-[#0b1829] to-[#071019] p-5 sm:p-7 text-white shadow-2xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-[0.26em] text-[#38D9FF] flex items-center gap-2">
              <Landmark className="w-3.5 h-3.5" />
              <span>IRAQ INTEGRITY • NATIONAL OFFICIALS INTELLIGENCE DIRECTORY</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-white">
              {isAr ? 'الدليل الوطني للشخصيات والمسؤولين في العراق' : 'Iraq National Officials Intelligence Directory'}
            </h1>
            <p className="text-xs sm:text-sm text-[#C9D6DF] max-w-3xl leading-relaxed">
              {isAr
                ? 'قاعدة بيانات وطنية منظمة ومحايدة للشخصيات السياسية والمسؤولين الحاليين والسابقين في العراق، بملف مستقل وصورة ومصادر موثقة لكل شخصية، مع تمييز صريح بين الحقائق الموثقة والادعاءات المنشورة والقرارات القضائية.'
                : 'Structured, strictly neutral directory of current and former Iraqi public officials with independent dossiers, verified sources, portraits, and explicit evidentiary separation.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => setAdminMode((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-black transition-all ${
                    adminMode
                      ? 'bg-[#D97845] text-slate-950 shadow-lg'
                      : 'bg-white/[0.06] border border-white/15 text-white hover:border-[#38D9FF]/50'
                  }`}
                >
                  <Unlock className="w-4 h-4" />
                  <span>{adminMode ? (isAr ? 'لوحة الإدارة مفعّلة' : 'Admin Mode Active') : (isAr ? 'فتح لوحة الإدارة' : 'Admin Panel')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTarget(null)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#38D9FF] text-slate-950 text-xs font-black hover:brightness-110"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isAr ? 'إضافة شخصية' : 'Add Official'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowAdminLogin((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-xs font-bold text-slate-200 hover:border-[#38D9FF]/50"
              >
                <Lock className="w-3.5 h-3.5 text-[#38D9FF]" />
                <span>{isAr ? 'دخول المشرف المخوّل' : 'Authorized Admin Login'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Neutrality & Evidence Attribution Notice */}
        <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.06] px-4 py-2.5 text-[11px] text-emerald-200 flex items-start gap-2">
          <Scale className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>{isAr ? meta.neutralityNoticeAr : meta.neutralityNoticeEn}</span>
        </div>

        {/* Live Directory Stats */}
        {meta.stats && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
            {[
              { label: isAr ? 'الملفات المنشورة' : 'Published Profiles', val: meta.stats.totalPublished },
              { label: isAr ? 'المسؤولون الحاليون' : 'Current Officials', val: meta.stats.currentOfficials },
              { label: isAr ? 'المسؤولون السابقون' : 'Former Officials', val: meta.stats.formerOfficials },
              { label: isAr ? 'ملفات بصورة شخصية' : 'With Portraits', val: meta.stats.withPortraits },
              { label: isAr ? 'قيد مراجعة المشرف' : 'Pending Review', val: meta.stats.totalPendingReview }
            ].map((s, i) => (
              <div key={i} className="rounded-2xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-center">
                <div className="font-display text-xl font-black text-[#38D9FF]">{s.val}</div>
                <div className="text-[11px] text-slate-300">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Inline Admin Unlock Form */}
        {showAdminLogin && !isAdmin && (
          <form onSubmit={handleAdminUnlock} className="rounded-2xl border border-[#38D9FF]/35 bg-black/45 p-4 flex flex-col sm:flex-row items-center gap-3">
            <input
              type="password"
              required
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value)}
              placeholder={isAr ? 'أدخل رمز دخول المشرف (CYBER SHIELD Admin Code)...' : 'Enter CYBER SHIELD Admin Access Code...'}
              className="flex-1 w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
            />
            <button type="submit" disabled={authBusy} className="px-5 py-2.5 rounded-xl bg-[#38D9FF] text-slate-950 font-black text-xs">
              {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : (isAr ? 'تفعيل الإدارة' : 'Unlock Admin')}
            </button>
            {authErr && <div className="text-xs text-rose-300">{authErr}</div>}
          </form>
        )}

        {/* Admin Toolbar: Auto-Collector + Review Filter */}
        {isAdmin && adminMode && (
          <div className="rounded-2xl border border-[#D97845]/40 bg-[#D97845]/[0.08] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-[#D97845]">{isAr ? 'حالة المراجعة:' : 'Review Queue:'}</span>
              {[
                { id: 'all', ar: 'الكل', en: 'All' },
                { id: 'published', ar: 'منشور', en: 'Published' },
                { id: 'pending_review', ar: 'قيد المراجعة', en: 'Pending Review' },
                { id: 'archived', ar: 'مؤرشف', en: 'Archived' }
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setReviewFilter(st.id)}
                  className={`px-3 py-1.5 rounded-lg font-bold ${
                    reviewFilter === st.id ? 'bg-[#D97845] text-slate-950' : 'bg-black/40 border border-white/15 text-slate-200'
                  }`}
                >
                  {isAr ? st.ar : st.en}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={collecting}
              onClick={handleRunCollector}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#38D9FF]/15 border border-[#38D9FF]/45 text-[#38D9FF] font-bold hover:bg-[#38D9FF]/25"
            >
              {collecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
              <span>{collecting ? (isAr ? 'جاري الجمع من المصادر الرسمية العامة...' : 'Collecting Public Civic Data...') : (isAr ? 'جمع البيانات المنشورة تلقائياً (Wikidata)' : 'Auto-Collect Public Civic Records')}</span>
            </button>
          </div>
        )}

        {collectReport && (
          <div className="rounded-2xl border border-[#38D9FF]/35 bg-black/50 p-3.5 text-xs space-y-1">
            <div className="font-bold text-[#38D9FF]">
              {isAr
                ? `تم استيراد ${collectReport.inserted} ملف جديد لقائمة المراجعة (وتخطي ${collectReport.skippedExisting} موجود مسبقاً)`
                : `Imported ${collectReport.inserted} profile(s) to review queue (${collectReport.skippedExisting} already existed)`}
            </div>
            <p className="text-slate-300">{isAr ? collectReport.honestCoverageNoteAr : collectReport.honestCoverageNoteEn}</p>
          </div>
        )}
      </div>

      {/* 10 Constitutional & Governmental Category Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setCategory('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
            category === 'all'
              ? 'bg-[#38D9FF] text-slate-950 border-[#38D9FF]'
              : 'bg-white/95 dark:bg-[#071019] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-[#38D9FF]/50'
          }`}
        >
          {isAr ? 'جميع التصنيفات' : 'All Categories'}
        </button>
        {(meta.categories || []).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategory(c.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
              category === c.id
                ? 'bg-[#38D9FF] text-slate-950 border-[#38D9FF]'
                : 'bg-white/95 dark:bg-[#071019] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-[#38D9FF]/50'
            }`}
          >
            {isAr ? c.ar : c.en}
            {meta.stats?.byCategory?.[c.id] > 0 ? ` (${meta.stats.byCategory[c.id]})` : ''}
          </button>
        ))}
      </div>

      {/* Search & Multi-Facet Filter Bar */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[#38D9FF] absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={isAr ? 'بحث بالاسم، المنصب، المحافظة، أو الكتلة...' : 'Search name, position, governorate, party...'}
            className="w-full ps-9 pe-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/45 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white outline-none focus:border-[#38D9FF]"
          />
        </div>

        <select
          value={governorate}
          onChange={(e) => setGovernorate(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0b1726] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white"
        >
          <option value="">{isAr ? 'جميع المحافظات' : 'All Governorates'}</option>
          {(meta.governorates || []).map((g) => (
            <option key={g.id} value={g.ar}>{isAr ? g.ar : g.en}</option>
          ))}
        </select>

        <select
          value={tenure}
          onChange={(e) => setTenure(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0b1726] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white"
        >
          <option value="all">{isAr ? 'الحاليون والسابقون' : 'Current & Former'}</option>
          <option value="current">{isAr ? 'المسؤولون الحاليون فقط' : 'Current Officials Only'}</option>
          <option value="former">{isAr ? 'المسؤولون السابقون فقط' : 'Former Officials Only'}</option>
        </select>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0b1726] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white"
        >
          <option value="position">{isAr ? 'ترتيب حسب المنصب' : 'Sort by Position Rank'}</option>
          <option value="alpha_ar">{isAr ? 'ترتيب أبجدي (أ-ي)' : 'Alphabetical (AR)'}</option>
          <option value="alpha_en">{isAr ? 'ترتيب أبجدي (A-Z)' : 'Alphabetical (EN)'}</option>
          <option value="updated">{isAr ? 'الأحدث تحديثاً' : 'Recently Updated'}</option>
        </select>
      </div>

      {err && <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-3 text-xs text-rose-400">{err}</div>}

      {/* Directory Grid */}
      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#38D9FF]" />
        </div>
      ) : officials.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] p-10 text-center space-y-3">
          <Landmark className="w-10 h-10 text-[#38D9FF]/60 mx-auto" />
          <div className="font-display text-base font-bold text-slate-900 dark:text-white">
            {isAr ? 'لا توجد ملفات مطابقة في الدليل حالياً' : 'No matching official profiles found'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {isAr
              ? 'حرصاً على المصداقية، لا يحتوي الدليل على أي بيانات أو صور وهمية. يمكن للمشرف المخوّل إضافة ملفات موثقة يدوياً أو تشغيل أداة الجمع من المصادر العامة الرسمية ثم مراجعتها ونشرها.'
              : 'To guarantee factual integrity, zero mock profiles or fake photos are seeded. Authorized admins can add verified profiles manually or run the public civic collector for review.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {officials.map((o) => {
            const ds = DATA_STATUS_BADGE[o.dataStatus] || DATA_STATUS_BADGE.needs_review;
            return (
              <div
                key={o.id}
                className="group rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#071019] hover:border-[#38D9FF]/50 transition-all p-4 flex flex-col justify-between gap-4 shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3.5">
                    {/* Portrait with default fallback */}
                    <div className="w-20 h-20 rounded-2xl overflow-hidden border border-[#38D9FF]/35 bg-slate-100 dark:bg-slate-900 flex items-center justify-center shrink-0">
                      {o.portraitUrl ? (
                        <img src={o.portraitUrl} alt={o.fullNameAr} loading="lazy" className="w-full h-full object-cover" />
                      ) : (
                        <User className="w-9 h-9 text-slate-400 dark:text-slate-600" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                        <span className={`px-2 py-0.5 rounded-full border font-bold ${o.isCurrent ? 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-300 border-emerald-400/35' : 'bg-amber-500/15 text-amber-500 dark:text-amber-300 border-amber-400/35'}`}>
                          {o.isCurrent ? (isAr ? 'حالي' : 'Current') : (isAr ? 'سابق' : 'Former')}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full border font-bold ${ds.cls}`}>
                          {isAr ? ds.ar : ds.en}
                        </span>
                        {o.reviewStatus !== 'published' && (
                          <span className="px-2 py-0.5 rounded-full bg-[#D97845]/20 text-[#D97845] border border-[#D97845]/40 font-bold">
                            {o.reviewStatus}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-sm font-black text-slate-900 dark:text-white truncate">{o.fullNameAr}</h3>
                      <div className="text-xs text-[#38D9FF] font-semibold line-clamp-1">
                        {o.currentPositionAr || categoryLabel(o.category)}
                      </div>
                      {(o.tenureStart || o.tenureEnd) && (
                        <div className="font-mono text-[10px] text-slate-500" dir="ltr">
                          {o.tenureStart || '—'} → {o.tenureEnd || (o.isCurrent ? 'Present' : '—')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-200/70 dark:border-white/[0.07] pt-2.5">
                    <div className="truncate">
                      <span className="text-slate-400">{isAr ? 'الجهة / المحافظة: ' : 'Entity / Gov: '}</span>
                      {[o.governorateAr, o.institutionAr].filter(Boolean).join(' • ') || categoryLabel(o.category)}
                    </div>
                    {o.partyOrBlocAr && (
                      <div className="truncate">
                        <span className="text-slate-400">{isAr ? 'الحزب / الكتلة: ' : 'Party / Bloc: '}</span>
                        {o.partyOrBlocAr}
                      </div>
                    )}
                    <div className="font-mono text-[10px] text-slate-500">
                      {isAr ? 'آخر تحديث:' : 'Updated:'} {o.updatedAt?.slice(0, 10)}
                    </div>
                  </div>
                </div>

                {/* Card Actions: "+ إضافة صورة شخصية" + "فتح الملف الكامل" + Admin Quick Publish/Archive */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedDossierId(o.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#38D9FF]/15 border border-[#38D9FF]/40 text-[#38D9FF] text-xs font-bold hover:bg-[#38D9FF] hover:text-slate-950 transition-all"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{isAr ? 'فتح الملف الكامل' : 'Open Full Dossier'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!isAdmin) {
                          setShowAdminLogin(true);
                          return;
                        }
                        setPortraitTarget(o);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-[#38D9FF]/60 hover:text-[#38D9FF]"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{isAr ? '+ إضافة صورة شخصية' : '+ Photo'}</span>
                    </button>
                  </div>

                  {isAdmin && adminMode && (
                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/10 text-[11px]">
                      {o.reviewStatus !== 'published' && (
                        <button
                          type="button"
                          onClick={() => handleQuickReviewAction(o, 'published', 'verified')}
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 font-bold"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{isAr ? 'اعتماد ونشر' : 'Approve & Publish'}</span>
                        </button>
                      )}
                      {o.reviewStatus !== 'archived' && (
                        <button
                          type="button"
                          onClick={() => handleQuickReviewAction(o, 'archived')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-500/15 border border-white/15 text-slate-300"
                        >
                          <Archive className="w-3 h-3" />
                          <span>{isAr ? 'أرشفة' : 'Archive'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      {selectedDossierId && (
        <OfficialDossierModal
          officialId={selectedDossierId}
          isAr={isAr}
          isAdmin={isAdmin}
          adminMode={adminMode}
          adminToken={adminToken}
          onAuthExpired={clearExpiredAdminSession}
          onClose={() => setSelectedDossierId('')}
          onOpenPortraitUpload={(off) => setPortraitTarget(off)}
          onOpenEdit={(off) => setEditorTarget(off)}
          onRefreshParent={() => {
            loadMeta();
            loadOfficials();
          }}
        />
      )}

      {portraitTarget && (
        <PortraitUploadModal
          official={portraitTarget}
          isAr={isAr}
          adminToken={adminToken}
          onClose={() => setPortraitTarget(null)}
          onSaved={() => {
            loadMeta();
            loadOfficials();
          }}
        />
      )}

      {editorTarget !== undefined && (
        <OfficialEditorModal
          official={editorTarget}
          categories={meta.categories}
          governorates={meta.governorates}
          isAr={isAr}
          adminToken={adminToken}
          onClose={() => setEditorTarget(undefined)}
          onSaved={() => {
            loadMeta();
            loadOfficials();
          }}
        />
      )}
    </div>
  );
}

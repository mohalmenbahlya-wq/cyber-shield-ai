import React, { useEffect, useState } from 'react';
import {
  X,
  Camera,
  Trash2,
  Upload,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Bot,
  Loader2,
  Plus,
  Building2,
  Calendar,
  Scale,
  MessageSquareText,
  FileText,
  Briefcase,
  Link2,
  ShieldCheck,
  User
} from 'lucide-react';

export const EVIDENCE_BADGE_MAP = {
  verified_fact: {
    ar: 'معلومة موثقة',
    en: 'Verified Fact',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
  },
  published_allegation: {
    ar: 'ادعاء منشور',
    en: 'Published Allegation',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-400/35'
  },
  audit_indicator: {
    ar: 'مؤشر يحتاج تدقيقاً',
    en: 'Audit Indicator',
    cls: 'bg-sky-500/15 text-sky-300 border-sky-400/35'
  },
  pending_case: {
    ar: 'قضية قيد النظر',
    en: 'Pending Case',
    cls: 'bg-orange-500/15 text-orange-300 border-orange-400/35'
  },
  final_judicial_ruling: {
    ar: 'قرار قضائي نهائي',
    en: 'Final Judicial Ruling',
    cls: 'bg-rose-500/15 text-rose-300 border-rose-400/35'
  }
};

export const DATA_STATUS_BADGE = {
  verified: { ar: 'موثقة', en: 'Verified', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-400/35' },
  needs_review: { ar: 'تحتاج تحققاً', en: 'Needs Verification', cls: 'bg-amber-500/15 text-amber-300 border-amber-400/35' },
  unavailable: { ar: 'غير متوفرة', en: 'Unavailable', cls: 'bg-slate-500/15 text-slate-300 border-slate-400/35' }
};

export async function adminApiRequest(path, { method = 'GET', body = null, token = '' } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api/iraq-integrity${path}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

// Client-side Canvas image optimizer (resizes to max 512px and compresses to WEBP/JPEG cleanly!)
export function compressImageFileToDataUrl(file, maxDim = 512) {
  return new Promise((resolve, reject) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      return reject(new Error('Unsupported file type. Only JPG, PNG, and WEBP are allowed.'));
    }
    if (file.size > 10 * 1024 * 1024) {
      return reject(new Error('Selected file is too large (max 10 MB before compression).'));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        // Prefer WEBP when supported, fallback to JPEG
        let out = canvas.toDataURL('image/webp', 0.84);
        if (!out.startsWith('data:image/webp')) {
          out = canvas.toDataURL('image/jpeg', 0.86);
        }
        resolve({ dataUrl: out, width: w, height: h, approxKb: Math.round((out.length * 0.75) / 1024) });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

// =========================================================================
// 1. PORTRAIT UPLOAD MODAL ("+ إضافة صورة شخصية")
// =========================================================================
export function PortraitUploadModal({ official, isAr, adminToken, onClose, onSaved }) {
  const [preview, setPreview] = useState(official?.portraitUrl || '');
  const [compressedDataUrl, setCompressedDataUrl] = useState('');
  const [metaText, setMetaText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (!official) return null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    try {
      const out = await compressImageFileToDataUrl(file, 512);
      setPreview(out.dataUrl);
      setCompressedDataUrl(out.dataUrl);
      setMetaText(`${out.width}×${out.height}px • ~${out.approxKb} KB`);
    } catch (ex) {
      setErr(ex.message);
    }
  };

  const handleSave = async () => {
    if (!compressedDataUrl) {
      setErr(isAr ? 'يرجى اختيار صورة أولاً.' : 'Please select an image first.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await adminApiRequest(`/admin/officials/${encodeURIComponent(official.id)}/portrait`, {
        method: 'POST',
        token: adminToken,
        body: {
          imageData: compressedDataUrl,
          expectedSlug: official.slug // Prevents cross-profile overwrite by name collision!
        }
      });
      onSaved?.(res.official);
      onClose();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await adminApiRequest(`/admin/officials/${encodeURIComponent(official.id)}/portrait`, {
        method: 'DELETE',
        token: adminToken
      });
      onSaved?.(res.official);
      onClose();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-[#38D9FF]/35 bg-[#071019] text-white p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-black text-[#38D9FF]">
            <Camera className="w-4 h-4" />
            <span>{isAr ? '+ إضافة / تعديل الصورة الشخصية' : '+ Add / Update Portrait Photo'}</span>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Strict Identity Verification Banner */}
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs space-y-0.5">
          <div className="font-bold text-white">{official.fullNameAr}</div>
          {official.fullNameEn && <div className="text-slate-400">{official.fullNameEn}</div>}
          <div className="font-mono text-[10px] text-[#38D9FF]" dir="ltr">
            Profile ID: {official.id} • Slug: {official.slug}
          </div>
        </div>

        {/* Live Preview */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-36 h-36 rounded-2xl overflow-hidden border-2 border-[#38D9FF]/40 bg-slate-900 flex items-center justify-center">
            {preview ? (
              <img src={preview} alt={official.fullNameAr} className="w-full h-full object-cover" />
            ) : (
              <User className="w-16 h-16 text-slate-600" />
            )}
          </div>
          {metaText && <div className="font-mono text-[11px] text-emerald-300">{metaText}</div>}
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#38D9FF]/45 bg-[#38D9FF]/10 text-[#38D9FF] text-xs font-bold cursor-pointer hover:bg-[#38D9FF]/20">
            <Upload className="w-4 h-4" />
            <span>{isAr ? 'اختر صورة من الجهاز أو الهاتف (JPG / PNG / WEBP)' : 'Select Image (JPG / PNG / WEBP)'}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} className="hidden" />
          </label>
        </div>

        {err && <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-2.5 text-xs text-rose-300">{err}</div>}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
          {official.hasPortrait ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleRemove}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-bold hover:bg-rose-500/20"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isAr ? 'حذف الصورة' : 'Delete'}</span>
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl border border-white/15 text-xs text-slate-300">
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={busy || !compressedDataUrl}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#38D9FF] text-slate-950 font-black text-xs disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{isAr ? 'حفظ الصورة' : 'Save Portrait'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. ADMIN CREATE / EDIT OFFICIAL MODAL
// =========================================================================
export function OfficialEditorModal({ official, categories, governorates, isAr, adminToken, onClose, onSaved }) {
  const isEdit = Boolean(official?.id);
  const [form, setForm] = useState({
    fullNameAr: official?.fullNameAr || '',
    fullNameEn: official?.fullNameEn || '',
    category: official?.category || 'mp',
    currentPositionAr: official?.currentPositionAr || '',
    currentPositionEn: official?.currentPositionEn || '',
    isCurrent: official ? Boolean(official.isCurrent) : true,
    tenureStart: official?.tenureStart || '',
    tenureEnd: official?.tenureEnd || '',
    governorateAr: official?.governorateAr || '',
    governorateEn: official?.governorateEn || '',
    institutionAr: official?.institutionAr || '',
    institutionEn: official?.institutionEn || '',
    partyOrBlocAr: official?.partyOrBlocAr || '',
    partyOrBlocEn: official?.partyOrBlocEn || '',
    biographyAr: official?.biographyAr || '',
    biographyEn: official?.biographyEn || '',
    dataStatus: official?.dataStatus || 'needs_review',
    reviewStatus: official?.reviewStatus || 'published',
    externalQid: official?.externalQid || ''
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const res = isEdit
        ? await adminApiRequest(`/admin/officials/${encodeURIComponent(official.id)}`, { method: 'PUT', token: adminToken, body: form })
        : await adminApiRequest('/admin/officials', { method: 'POST', token: adminToken, body: form });
      onSaved?.(res.official);
      onClose();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl rounded-3xl border border-[#38D9FF]/35 bg-[#071019] text-white p-5 sm:p-6 space-y-4 my-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <h3 className="font-display text-base font-black text-[#38D9FF]">
            {isEdit ? (isAr ? 'تعديل ملف الشخصية' : 'Edit Official Profile') : (isAr ? '+ إضافة شخصية جديدة للدليل الوطني' : '+ Add New Official Profile')}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'الاسم الكامل (عربي) *' : 'Full Name (Arabic) *'}</span>
            <input required value={form.fullNameAr} onChange={set('fullNameAr')} className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'الاسم الكامل (إنجليزي)' : 'Full Name (English)'}</span>
            <input dir="ltr" value={form.fullNameEn} onChange={set('fullNameEn')} className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15" />
          </label>

          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'التصنيف الرسمي' : 'Official Category'}</span>
            <select value={form.category} onChange={set('category')} className="w-full px-3 py-2 rounded-xl bg-[#0b1726] border border-white/15">
              {(categories || []).map((c) => (
                <option key={c.id} value={c.id}>{isAr ? c.ar : c.en}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'المحافظة' : 'Governorate'}</span>
            <select
              value={form.governorateAr}
              onChange={(e) => {
                const g = (governorates || []).find((x) => x.ar === e.target.value);
                setForm((p) => ({ ...p, governorateAr: e.target.value, governorateEn: g?.en || '' }));
              }}
              className="w-full px-3 py-2 rounded-xl bg-[#0b1726] border border-white/15"
            >
              <option value="">{isAr ? '— اختر المحافظة (اختياري) —' : '— Select Governorate —'}</option>
              {(governorates || []).map((g) => (
                <option key={g.id} value={g.ar}>{isAr ? g.ar : g.en}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'المنصب (عربي)' : 'Position (Arabic)'}</span>
            <input value={form.currentPositionAr} onChange={set('currentPositionAr')} className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'الجهة / المؤسسة الحكومية' : 'Government Institution'}</span>
            <input value={form.institutionAr} onChange={set('institutionAr')} className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15" />
          </label>

          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'تاريخ بدء المنصب' : 'Tenure Start (YYYY-MM-DD)'}</span>
            <input dir="ltr" placeholder="2022-10-27" value={form.tenureStart} onChange={set('tenureStart')} className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'تاريخ الانتهاء (اتركه فارغاً للحالي)' : 'Tenure End (Blank if Current)'}</span>
            <input dir="ltr" placeholder="YYYY-MM-DD" value={form.tenureEnd} onChange={set('tenureEnd')} className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15" />
          </label>

          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'الحزب / الكتلة (إذا منشور وموثق)' : 'Party / Bloc (Only if Published)'}</span>
            <input value={form.partyOrBlocAr} onChange={set('partyOrBlocAr')} className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'حالة المنصب' : 'Tenure Status'}</span>
            <select
              value={form.isCurrent ? 'current' : 'former'}
              onChange={(e) => setForm((p) => ({ ...p, isCurrent: e.target.value === 'current' }))}
              className="w-full px-3 py-2 rounded-xl bg-[#0b1726] border border-white/15"
            >
              <option value="current">{isAr ? 'مسؤول حالي' : 'Current Officeholder'}</option>
              <option value="former">{isAr ? 'مسؤول سابق' : 'Former Officeholder'}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'حالة توثيق البيانات' : 'Data Verification Status'}</span>
            <select value={form.dataStatus} onChange={set('dataStatus')} className="w-full px-3 py-2 rounded-xl bg-[#0b1726] border border-white/15">
              <option value="verified">{isAr ? 'موثقة' : 'Verified'}</option>
              <option value="needs_review">{isAr ? 'تحتاج تحققاً' : 'Needs Verification'}</option>
              <option value="unavailable">{isAr ? 'غير متوفرة' : 'Unavailable'}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-300 font-bold">{isAr ? 'حالة النشر والمراجعة' : 'Review / Publish Status'}</span>
            <select value={form.reviewStatus} onChange={set('reviewStatus')} className="w-full px-3 py-2 rounded-xl bg-[#0b1726] border border-white/15">
              <option value="published">{isAr ? 'منشور في الدليل' : 'Published'}</option>
              <option value="pending_review">{isAr ? 'قيد المراجعة' : 'Pending Review'}</option>
              <option value="archived">{isAr ? 'مؤرشف' : 'Archived'}</option>
            </select>
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-slate-300 font-bold">{isAr ? 'السيرة المهنية والسياسية المنشورة' : 'Published Career & Political Biography'}</span>
          <textarea rows={3} value={form.biographyAr} onChange={set('biographyAr')} className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15" />
        </label>

        {err && <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-2.5 text-xs text-rose-300">{err}</div>}

        <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-white/15 text-xs text-slate-300">
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#38D9FF] text-slate-950 font-black text-xs">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isEdit ? (isAr ? 'حفظ التعديلات' : 'Save Changes') : (isAr ? 'إنشاء الملف' : 'Create Profile')}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

// =========================================================================
// 3. FULL INDEPENDENT 9-SECTION OFFICIAL DOSSIER MODAL + IRAQ INTEGRITY AI
// =========================================================================
export function OfficialDossierModal({
  officialId,
  isAr,
  isAdmin,
  adminMode = false,
  adminToken,
  onAuthExpired,
  onClose,
  onOpenPortraitUpload,
  onOpenEdit,
  onRefreshParent
}) {
  const [dossier, setDossier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Admin quick-add forms inside dossier
  const [addMode, setAddMode] = useState(''); // '' | 'position' | 'record' | 'source'
  const [posForm, setPosForm] = useState({ titleAr: '', institutionAr: '', startDate: '', endDate: '', isCurrent: false, sourceUrl: '' });
  const [recForm, setRecForm] = useState({
    sectionType: 'statement_decision',
    evidenceClassification: 'verified_fact',
    titleAr: '',
    summaryAr: '',
    sourceName: '',
    sourceUrl: '',
    publishedAt: ''
  });
  const [srcForm, setSrcForm] = useState({ title: '', publisher: '', url: '', publishedAt: '' });
  const [submitting, setSubmitting] = useState(false);

  const loadDossier = async () => {
    setLoading(true);
    setErr('');
    try {
      if (isAdmin && adminMode && adminToken) {
        try {
          const res = await adminApiRequest(`/admin/officials/${encodeURIComponent(officialId)}`, { token: adminToken });
          setDossier(res.dossier);
          return;
        } catch (adminEx) {
          if (/admin authentication|unauthorized|401|expired|invalid/i.test(adminEx.message || '')) {
            onAuthExpired?.();
          } else {
            throw adminEx;
          }
        }
      }
      const res = await adminApiRequest(`/officials/${encodeURIComponent(officialId)}`);
      setDossier(res.dossier);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (officialId) {
      setAiAnalysis(null);
      loadDossier();
    }
  }, [officialId]);

  const handleRunIntegrityAi = async () => {
    setAiLoading(true);
    try {
      const res = await adminApiRequest('/ai/analyze', {
        method: 'POST',
        body: { officialId: dossier.id, lang: isAr ? 'ar' : 'en' }
      });
      setAiAnalysis(res.analysis);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddPosition = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await adminApiRequest(`/admin/officials/${encodeURIComponent(dossier.id)}/positions`, { method: 'POST', token: adminToken, body: posForm });
      setPosForm({ titleAr: '', institutionAr: '', startDate: '', endDate: '', isCurrent: false, sourceUrl: '' });
      setAddMode('');
      await loadDossier();
      onRefreshParent?.();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddRecord = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await adminApiRequest(`/admin/officials/${encodeURIComponent(dossier.id)}/records`, { method: 'POST', token: adminToken, body: recForm });
      setRecForm({ sectionType: 'statement_decision', evidenceClassification: 'verified_fact', titleAr: '', summaryAr: '', sourceName: '', sourceUrl: '', publishedAt: '' });
      setAddMode('');
      await loadDossier();
      onRefreshParent?.();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddSource = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await adminApiRequest(`/admin/officials/${encodeURIComponent(dossier.id)}/sources`, { method: 'POST', token: adminToken, body: srcForm });
      setSrcForm({ title: '', publisher: '', url: '', publishedAt: '' });
      setAddMode('');
      await loadDossier();
      onRefreshParent?.();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setSubmitting(false);
    }
  };

  const renderRecordsSection = (num, titleAr, titleEn, icon, items) => (
    <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-black text-[#38D9FF]">
        {icon}
        <span>{num}. {isAr ? titleAr : titleEn} ({items.length})</span>
      </div>
      {items.length === 0 ? (
        <div className="text-xs text-slate-400">
          {isAr ? 'لا توجد سجلات موثقة ومضافة لهذا القسم حالياً (الحالة: غير متوفرة).' : 'No verified published records currently available in this section.'}
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((r) => {
            const ev = EVIDENCE_BADGE_MAP[r.evidenceClassification] || EVIDENCE_BADGE_MAP.verified_fact;
            return (
              <div key={r.id} className="rounded-xl border border-white/10 bg-black/35 p-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-white">{isAr ? r.titleAr : r.titleEn || r.titleAr}</span>
                  <span className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold ${ev.cls}`}>
                    {isAr ? ev.ar : ev.en}
                  </span>
                </div>
                {(r.summaryAr || r.summaryEn) && (
                  <p className="text-slate-300 leading-relaxed">{isAr ? r.summaryAr : r.summaryEn || r.summaryAr}</p>
                )}
                <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-slate-400">
                  {r.sourceName && <span>{isAr ? 'المصدر:' : 'Source:'} {r.sourceName}</span>}
                  {r.publishedAt && <span>{r.publishedAt}</span>}
                  {r.sourceUrl && (
                    <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#38D9FF] hover:underline">
                      <ExternalLink className="w-3 h-3" />
                      <span>{isAr ? 'رابط المصدر' : 'Source Link'}</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-3xl border border-[#38D9FF]/35 bg-[#071019] text-white p-5 sm:p-6 space-y-5 my-4 shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="font-mono text-[11px] text-[#38D9FF] tracking-wider uppercase">
            IRAQ INTEGRITY • INDEPENDENT OFFICIAL DOSSIER
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#38D9FF]" />
          </div>
        ) : err && !dossier ? (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-4 text-xs text-rose-300">{err}</div>
        ) : dossier ? (
          <div className="space-y-4">
            {/* Section 1: Basic Information + Portrait */}
            <div className="rounded-2xl border border-[#38D9FF]/25 bg-gradient-to-br from-[#0b1829] to-[#071019] p-4 sm:p-5 flex flex-col sm:flex-row gap-5">
              <div className="flex flex-col items-center gap-2 shrink-0">
                <div className="w-32 h-32 rounded-2xl overflow-hidden border-2 border-[#38D9FF]/45 bg-slate-900 flex items-center justify-center">
                  {dossier.portraitUrl ? (
                    <img src={dossier.portraitUrl} alt={dossier.fullNameAr} className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-14 h-14 text-slate-600" />
                  )}
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onOpenPortraitUpload?.(dossier)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#38D9FF]/15 border border-[#38D9FF]/40 text-[#38D9FF] text-[11px] font-bold hover:bg-[#38D9FF]/25"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{isAr ? '+ إضافة صورة شخصية' : '+ Portrait'}</span>
                  </button>
                )}
              </div>

              <div className="flex-1 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-black text-white">{dossier.fullNameAr}</h2>
                    {dossier.fullNameEn && <div className="text-xs text-slate-400">{dossier.fullNameEn}</div>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                    <span className={`px-2.5 py-0.5 rounded-full border font-bold ${dossier.isCurrent ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40' : 'bg-amber-500/15 text-amber-300 border-amber-400/40'}`}>
                      {dossier.isCurrent ? (isAr ? 'مسؤول حالي' : 'Current Official') : (isAr ? 'مسؤول سابق' : 'Former Official')}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full border font-bold ${(DATA_STATUS_BADGE[dossier.dataStatus] || DATA_STATUS_BADGE.needs_review).cls}`}>
                      {isAr ? (DATA_STATUS_BADGE[dossier.dataStatus] || DATA_STATUS_BADGE.needs_review).ar : (DATA_STATUS_BADGE[dossier.dataStatus] || DATA_STATUS_BADGE.needs_review).en}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300">
                  <div><strong className="text-slate-400">{isAr ? 'المنصب:' : 'Position:'}</strong> {dossier.currentPositionAr || (isAr ? 'غير متوفر' : 'N/A')}</div>
                  <div><strong className="text-slate-400">{isAr ? 'الفترة الزمنية:' : 'Tenure:'}</strong> {dossier.tenureStart || '—'} → {dossier.tenureEnd || (dossier.isCurrent ? (isAr ? 'حتى الآن' : 'Present') : '—')}</div>
                  <div><strong className="text-slate-400">{isAr ? 'المحافظة / الجهة:' : 'Governorate / Inst:'}</strong> {[dossier.governorateAr, dossier.institutionAr].filter(Boolean).join(' • ') || '—'}</div>
                  <div><strong className="text-slate-400">{isAr ? 'الحزب / الكتلة:' : 'Party / Bloc:'}</strong> {dossier.partyOrBlocAr || (isAr ? 'غير منشور / غير متوفر' : 'Not published')}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleRunIntegrityAi}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#38D9FF] to-sky-400 text-slate-950 font-black text-xs"
                  >
                    {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
                    <span>{isAr ? 'تحليل IRAQ INTEGRITY AI المحايد' : 'Run Neutral IRAQ INTEGRITY AI'}</span>
                  </button>
                  {isAdmin && (
                    <>
                      <button type="button" onClick={() => onOpenEdit?.(dossier)} className="px-3 py-2 rounded-xl border border-white/15 text-xs font-bold hover:border-[#38D9FF]/50">
                        {isAr ? 'تعديل الملف' : 'Edit Profile'}
                      </button>
                      <button type="button" onClick={() => setAddMode(addMode === 'position' ? '' : 'position')} className="px-3 py-2 rounded-xl border border-white/15 text-xs hover:border-[#38D9FF]/50">
                        + {isAr ? 'منصب' : 'Position'}
                      </button>
                      <button type="button" onClick={() => setAddMode(addMode === 'record' ? '' : 'record')} className="px-3 py-2 rounded-xl border border-white/15 text-xs hover:border-[#38D9FF]/50">
                        + {isAr ? 'سجل/وثيقة' : 'Record'}
                      </button>
                      <button type="button" onClick={() => setAddMode(addMode === 'source' ? '' : 'source')} className="px-3 py-2 rounded-xl border border-white/15 text-xs hover:border-[#38D9FF]/50">
                        + {isAr ? 'مصدر' : 'Source'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {err && <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-2.5 text-xs text-rose-300">{err}</div>}

            {/* Inline Admin Quick-Add Forms */}
            {isAdmin && addMode === 'position' && (
              <form onSubmit={handleAddPosition} className="rounded-2xl border border-[#38D9FF]/35 bg-[#0b1829] p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input required placeholder={isAr ? 'عنوان المنصب (عربي) *' : 'Position Title *'} value={posForm.titleAr} onChange={(e) => setPosForm({ ...posForm, titleAr: e.target.value })} className="px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <input placeholder={isAr ? 'المؤسسة' : 'Institution'} value={posForm.institutionAr} onChange={(e) => setPosForm({ ...posForm, institutionAr: e.target.value })} className="px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <input dir="ltr" placeholder="Start (YYYY-MM-DD)" value={posForm.startDate} onChange={(e) => setPosForm({ ...posForm, startDate: e.target.value })} className="px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <input dir="ltr" placeholder="End (YYYY-MM-DD)" value={posForm.endDate} onChange={(e) => setPosForm({ ...posForm, endDate: e.target.value })} className="px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <input dir="ltr" placeholder="Source URL (https://...)" value={posForm.sourceUrl} onChange={(e) => setPosForm({ ...posForm, sourceUrl: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <div className="sm:col-span-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setAddMode('')} className="px-3 py-1.5 rounded-lg border border-white/15">{isAr ? 'إلغاء' : 'Cancel'}</button>
                  <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-[#38D9FF] text-slate-950 font-black">{isAr ? 'إضافة المنصب' : 'Add Position'}</button>
                </div>
              </form>
            )}

            {isAdmin && addMode === 'record' && (
              <form onSubmit={handleAddRecord} className="rounded-2xl border border-[#38D9FF]/35 bg-[#0b1829] p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <select value={recForm.sectionType} onChange={(e) => setRecForm({ ...recForm, sectionType: e.target.value })} className="px-3 py-2 rounded-xl bg-[#071019] border border-white/15">
                  <option value="activity">{isAr ? '4. النشاط النيابي أو الحكومي' : '4. Parliamentary/Gov Activity'}</option>
                  <option value="statement_decision">{isAr ? '5. التصريحات والقرارات والمواقف' : '5. Statements & Decisions'}</option>
                  <option value="declared_interest">{isAr ? '6. الشركات والمصالح المعلنة قانونياً' : '6. Disclosed Interests'}</option>
                  <option value="oversight_judicial">{isAr ? '7. التقارير الرقابية والقضايا القضائية' : '7. Oversight & Judicial'}</option>
                  <option value="official_response">{isAr ? '8. ردود الشخصية وتوضيحاتها' : '8. Official Response / Clarification'}</option>
                </select>
                <select value={recForm.evidenceClassification} onChange={(e) => setRecForm({ ...recForm, evidenceClassification: e.target.value })} className="px-3 py-2 rounded-xl bg-[#071019] border border-white/15">
                  {Object.entries(EVIDENCE_BADGE_MAP).map(([id, v]) => (
                    <option key={id} value={id}>{isAr ? v.ar : v.en}</option>
                  ))}
                </select>
                <input required placeholder={isAr ? 'عنوان السجل *' : 'Record Title *'} value={recForm.titleAr} onChange={(e) => setRecForm({ ...recForm, titleAr: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <textarea rows={2} placeholder={isAr ? 'التفاصيل الموثقة...' : 'Verified summary...'} value={recForm.summaryAr} onChange={(e) => setRecForm({ ...recForm, summaryAr: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <input required placeholder={isAr ? 'اسم المصدر *' : 'Source Name *'} value={recForm.sourceName} onChange={(e) => setRecForm({ ...recForm, sourceName: e.target.value })} className="px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <input dir="ltr" placeholder="Source URL (https://...)" value={recForm.sourceUrl} onChange={(e) => setRecForm({ ...recForm, sourceUrl: e.target.value })} className="px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <div className="sm:col-span-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setAddMode('')} className="px-3 py-1.5 rounded-lg border border-white/15">{isAr ? 'إلغاء' : 'Cancel'}</button>
                  <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-[#38D9FF] text-slate-950 font-black">{isAr ? 'حفظ السجل' : 'Save Record'}</button>
                </div>
              </form>
            )}

            {isAdmin && addMode === 'source' && (
              <form onSubmit={handleAddSource} className="rounded-2xl border border-[#38D9FF]/35 bg-[#0b1829] p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input required placeholder={isAr ? 'عنوان الوثيقة/المصدر *' : 'Source Title *'} value={srcForm.title} onChange={(e) => setSrcForm({ ...srcForm, title: e.target.value })} className="px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <input placeholder={isAr ? 'الجهة الناشرة' : 'Publisher'} value={srcForm.publisher} onChange={(e) => setSrcForm({ ...srcForm, publisher: e.target.value })} className="px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <input required dir="ltr" placeholder="URL (https://...) *" value={srcForm.url} onChange={(e) => setSrcForm({ ...srcForm, url: e.target.value })} className="px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <input dir="ltr" placeholder="Published Date (YYYY-MM-DD)" value={srcForm.publishedAt} onChange={(e) => setSrcForm({ ...srcForm, publishedAt: e.target.value })} className="px-3 py-2 rounded-xl bg-black/40 border border-white/15" />
                <div className="sm:col-span-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setAddMode('')} className="px-3 py-1.5 rounded-lg border border-white/15">{isAr ? 'إلغاء' : 'Cancel'}</button>
                  <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-[#38D9FF] text-slate-950 font-black">{isAr ? 'إضافة المصدر' : 'Add Source'}</button>
                </div>
              </form>
            )}

            {/* IRAQ INTEGRITY AI Neutral Analysis Drawer */}
            {aiAnalysis && (
              <div className="rounded-2xl border border-[#38D9FF]/40 bg-[#38D9FF]/[0.06] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2 font-black text-[#38D9FF]">
                  <span className="flex items-center gap-1.5"><Bot className="w-4 h-4" />{isAr ? 'تحليل محرك IRAQ INTEGRITY AI (محايد ومستند للمصادر)' : 'IRAQ INTEGRITY AI Neutral Evidence Analysis'}</span>
                  <span className="font-mono text-[10px] text-emerald-300">{isAr ? 'بدون تقييم اتهام' : 'Zero Accusation Score'}</span>
                </div>
                <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {isAr ? aiAnalysis.summary?.ar : aiAnalysis.summary?.en}
                </p>
                {(aiAnalysis.correlations || []).length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <div className="font-bold text-amber-300">{isAr ? 'الارتباطات المؤسسية والمصدرية مع ملفات أخرى:' : 'Factual Cross-Dossier Correlations:'}</div>
                    {aiAnalysis.correlations.map((c) => (
                      <div key={c.relatedOfficialId} className="rounded-lg bg-black/30 px-3 py-2">
                        <strong>{c.fullNameAr}</strong>: {(isAr ? c.reasonsAr : c.reasonsEn).join(' • ')}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Section 2: Current & Former Positions */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-black text-[#38D9FF]">
                <Calendar className="w-4 h-4" />
                <span>2. {isAr ? 'المنصب الحالي والمناصب السابقة' : 'Current & Former Positions'} ({(dossier.positions || []).length})</span>
              </div>
              {(dossier.positions || []).length === 0 ? (
                <div className="text-xs text-slate-400">{isAr ? 'لا توجد مناصب إضافية مسجلة في التسلسل الزمني.' : 'No additional timeline positions recorded.'}</div>
              ) : (
                <div className="space-y-2">
                  {dossier.positions.map((p) => (
                    <div key={p.id} className="rounded-xl border border-white/10 bg-black/35 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-white">{p.titleAr}</div>
                        <div className="text-slate-400">{p.institutionAr} • {p.startDate || '—'} → {p.endDate || (p.isCurrent ? (isAr ? 'حالياً' : 'Present') : '—')}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full border font-mono text-[10px] ${p.isCurrent ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35' : 'bg-slate-500/15 text-slate-300 border-slate-400/35'}`}>
                        {p.isCurrent ? (isAr ? 'حالي' : 'Current') : (isAr ? 'سابق' : 'Former')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section 3: Published Career & Political Biography */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-black text-[#38D9FF]">
                <FileText className="w-4 h-4" />
                <span>3. {isAr ? 'السيرة المهنية والسياسية المنشورة' : 'Published Career & Political Biography'}</span>
              </div>
              <p className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                {dossier.biographyAr || (isAr ? 'السيرة المنشورة غير متوفرة حالياً في الدليل.' : 'Published biography not yet available.')}
              </p>
            </div>

            {/* Sections 4..8 */}
            {renderRecordsSection(4, 'النشاط النيابي أو الحكومي', 'Parliamentary / Governmental Activity', <Building2 className="w-4 h-4" />, dossier.sections?.activity || [])}
            {renderRecordsSection(5, 'التصريحات والقرارات والمواقف المنشورة', 'Published Statements, Decisions & Positions', <FileText className="w-4 h-4" />, dossier.sections?.statementsDecisions || [])}
            {renderRecordsSection(6, 'الشركات والمصالح المعلنة رسمياً والمتاحة قانونياً', 'Officially Disclosed Companies & Interests', <Briefcase className="w-4 h-4" />, dossier.sections?.declaredInterests || [])}
            {renderRecordsSection(7, 'التقارير الرقابية والقضايا القضائية المنشورة والموثقة', 'Published Oversight Reports & Judicial Cases', <Scale className="w-4 h-4" />, dossier.sections?.oversightJudicial || [])}
            {renderRecordsSection(8, 'ردود الشخصية أو توضيحاتها المنشورة', 'Published Official Responses & Clarifications', <MessageSquareText className="w-4 h-4" />, dossier.sections?.officialResponses || [])}

            {/* Section 9: All Sources & Publication Dates */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-black text-[#38D9FF]">
                <Link2 className="w-4 h-4" />
                <span>9. {isAr ? 'جميع المصادر والروابط وتواريخ النشر' : 'All Sources, Links & Publication Dates'} ({(dossier.sources || []).length})</span>
              </div>
              {(dossier.sources || []).length === 0 ? (
                <div className="text-xs text-slate-400">{isAr ? 'لا توجد مصادر مرفقة بعد.' : 'No verified sources attached yet.'}</div>
              ) : (
                <div className="space-y-1.5">
                  {dossier.sources.map((s) => (
                    <a
                      key={s.id}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs hover:border-[#38D9FF]/50"
                    >
                      <span className="font-semibold text-white">{s.title} {s.publisher ? `— ${s.publisher}` : ''}</span>
                      <span className="font-mono text-[10px] text-[#38D9FF] inline-flex items-center gap-1">
                        {s.publishedAt || s.retrievedAt?.slice(0, 10)} <ExternalLink className="w-3 h-3" />
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

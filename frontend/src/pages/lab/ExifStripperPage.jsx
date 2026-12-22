import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ImageOff,
  ArrowRight,
  ArrowLeft,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Camera,
  Calendar,
  Sliders,
  Trash2,
  ShieldCheck,
  Loader2,
  FileText,
  ExternalLink
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { processAndCleanImageFile, buildExifAuditReport } from '../../utils/exifStripperEngine';
import { downloadJsonReport, downloadTextReport } from '../../utils/downloadReport';

function formatBytes(n) {
  if (!Number.isFinite(n)) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function ExifStripperPage() {
  const { lang, isRTL } = useApp();
  const isAr = lang === 'ar';
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const [stripIcc, setStripIcc] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState(null);

  // Clean up object URLs on unmount/change
  useEffect(() => {
    return () => {
      if (result?.origPreviewUrl) URL.revokeObjectURL(result.origPreviewUrl);
      if (result?.cleanedPreviewUrl) URL.revokeObjectURL(result.cleanedPreviewUrl);
    };
  }, [result]);

  const runProcess = async (file, iccFlag) => {
    if (!file) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const processed = await processAndCleanImageFile(file, { stripIcc: iccFlag });
      setResult((prev) => {
        if (prev?.origPreviewUrl) URL.revokeObjectURL(prev.origPreviewUrl);
        if (prev?.cleanedPreviewUrl) URL.revokeObjectURL(prev.cleanedPreviewUrl);
        return processed;
      });
    } catch (err) {
      setErrorMsg(err.message || (isAr ? 'تعذرت معالجة الصورة.' : 'Failed to process image.'));
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    runProcess(file, stripIcc);
    e.target.value = '';
  };

  const handleToggleIcc = (checked) => {
    setStripIcc(checked);
    if (selectedFile) runProcess(selectedFile, checked);
  };

  const before = result?.before;
  const after = result?.after;

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/cyber-shield-lab"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0920] border border-indigo-500/35 hover:border-indigo-400/70 text-xs font-bold text-slate-200 transition-colors"
        >
          <BackIcon className="w-4 h-4 text-indigo-300" />
          <span>{isAr ? 'العودة إلى Cyber Shield Lab' : 'Back to Cyber Shield Lab'}</span>
        </Link>

        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0B0920] border border-white/15 text-xs text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={stripIcc}
            onChange={(e) => handleToggleIcc(e.target.checked)}
            className="accent-indigo-400"
          />
          <span>{isAr ? 'حذف ملف ألوان ICC أيضاً (اختياري)' : 'Also strip ICC color profile'}</span>
        </label>
      </div>

      <section className="rounded-3xl bg-[#070618] border border-indigo-500/35 p-5 sm:p-7 space-y-6 shadow-[0_20px_60px_-20px_rgba(99,102,241,0.28)]">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/15 border border-indigo-400/45 text-indigo-300 flex items-center justify-center shrink-0">
            <ImageOff className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 text-[10px] font-bold">
                {isAr ? 'أداة متاحة ومحلية 100%' : 'AVAILABLE • 100% LOCAL'}
              </span>
              <span dir="ltr" className="font-mono text-[10px] text-indigo-300">exifr • Lossless JPEG/PNG/WebP Stripper</span>
            </div>
            <h1 className="font-display font-black text-2xl sm:text-3xl text-white">
              {isAr ? 'منظّف البيانات الوصفية للصور (Local EXIF Stripper)' : 'Local EXIF & Metadata Stripper'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              {isAr
                ? 'يفحص ويُزيل بيانات EXIF وGPS وXMP وIPTC والتعليقات محلياً داخل متصفحك دون رفع أي صورة إلى الخادم، مع إعادة فحص تلقائية للنسخة النظيفة.'
                : 'Inspects and losslessly removes EXIF, GPS, XMP, IPTC, and comments locally in your browser with automatic post-clean re-verification.'}
            </p>
          </div>
        </div>

        {/* Upload Zone */}
        <label className="cursor-pointer w-full py-8 px-5 rounded-2xl bg-[#0B0920] hover:bg-indigo-500/10 border-2 border-dashed border-indigo-400/45 flex flex-col items-center justify-center text-center gap-2 transition-colors">
          <Upload className="w-9 h-9 text-indigo-300" />
          <span className="text-sm sm:text-base font-bold text-white">
            {selectedFile ? selectedFile.name : isAr ? 'ارفع صورة لفحصها وتنظيف بياناتها الوصفية' : 'Upload an image to inspect & clean metadata'}
          </span>
          <span className="text-[11px] text-slate-400">
            {isAr
              ? 'JPG / JPEG / PNG / WebP (تنظيف ثنائي بدون فقدان الجودة) • TIFF (استخراج وتحليل كامل) • ≤ 30 MB'
              : 'JPG / JPEG / PNG / WebP (lossless binary strip) • TIFF (full inspection) • ≤ 30 MB'}
          </span>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/tiff,.jpg,.jpeg,.png,.webp,.tif,.tiff" onChange={handleFileChange} className="hidden" />
        </label>

        {busy && (
          <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-4 flex items-center justify-center gap-3 text-sm text-cyan-200">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>{isAr ? 'جاري استخراج البيانات الوصفية وتنظيف الملف وإعادة الفحص...' : 'Inspecting, stripping metadata, and re-verifying...'}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-400/50 p-4 text-xs sm:text-sm text-rose-200 flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {result && before && (
          <div className="space-y-5">
            {/* TIFF Honest Notice */}
            {!result.supportedLossless && result.tiffNotice && (
              <div className="rounded-2xl bg-amber-500/15 border border-amber-400/50 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-100">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <span>{result.tiffNotice[lang]}</span>
              </div>
            )}

            {/* Before vs After Summary KPIs */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
                <div className="text-[11px] text-slate-400">{isAr ? 'الصيغة والحجم الأصلي' : 'Format & Original Size'}</div>
                <div className="font-mono font-bold text-lg text-white mt-1">
                  {result.format.toUpperCase()} • {formatBytes(before.sizeBytes)}
                </div>
              </div>
              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
                <div className="text-[11px] text-slate-400">{isAr ? 'البيانات قبل التنظيف' : 'Metadata Before'}</div>
                <div className={`font-mono font-bold text-lg mt-1 ${before.hasSensitiveMetadata ? 'text-amber-300' : 'text-emerald-300'}`}>
                  {before.rawTagCount} {isAr ? 'وسم' : 'tags'} {before.gps ? '• GPS!' : ''}
                </div>
              </div>
              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
                <div className="text-[11px] text-slate-400">{isAr ? 'إعادة الفحص بعد التنظيف' : 'Verified After Clean'}</div>
                <div className="font-mono font-bold text-lg text-emerald-300 mt-1">
                  {after ? `${after.rawTagCount} ${isAr ? 'وسم' : 'tags'} • ${formatBytes(after.sizeBytes)}` : '—'}
                </div>
              </div>
              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
                <div className="text-[11px] text-slate-400">{isAr ? 'الأقسام المحذوفة / المتبقية' : 'Removed / Retained'}</div>
                <div className="font-mono font-bold text-lg mt-1">
                  <span className="text-emerald-300">{result.removedSegments.length}</span>
                  <span className="text-slate-500 mx-1.5">/</span>
                  <span className={result.retainedSegments.length ? 'text-amber-300' : 'text-slate-300'}>{result.retainedSegments.length}</span>
                </div>
              </div>
            </div>

            {/* Extracted Sensitive Metadata Cards */}
            <div className="grid md:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                  <Camera className="w-4 h-4" />
                  <span>{isAr ? 'معلومات الكاميرا والجهاز' : 'Camera & Device'}</span>
                </div>
                <div className="text-xs text-slate-200 space-y-1">
                  <div>{isAr ? 'الشركة:' : 'Make:'} <strong className="text-white">{before.camera.make || (isAr ? 'غير موجود' : 'None')}</strong></div>
                  <div>{isAr ? 'الطراز:' : 'Model:'} <strong className="text-white">{before.camera.model || (isAr ? 'غير موجود' : 'None')}</strong></div>
                  <div>{isAr ? 'العدسة:' : 'Lens:'} <strong className="text-white">{before.camera.lens || (isAr ? 'غير موجود' : 'None')}</strong></div>
                  <div>{isAr ? 'البرنامج:' : 'Software:'} <strong className="text-white">{before.software || (isAr ? 'غير موجود' : 'None')}</strong></div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <Sliders className="w-4 h-4" />
                  <span>{isAr ? 'الإعدادات والتاريخ' : 'Exposure & Dates'}</span>
                </div>
                <div className="text-xs text-slate-200 space-y-1">
                  <div>ISO: <strong className="text-white">{before.exposure.iso || '—'}</strong> • {before.exposure.fNumber || '—'} • {before.exposure.exposureTime || '—'}</div>
                  <div className="flex items-center gap-1.5 pt-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{before.dates.original || before.dates.created || (isAr ? 'لا يوجد تاريخ التقاط' : 'No capture date')}</span>
                  </div>
                  {before.artist && <div>{isAr ? 'المالك/المصور:' : 'Artist:'} <strong className="text-white">{before.artist}</strong></div>}
                </div>
              </div>

              <div className={`rounded-2xl border p-4 space-y-2 ${before.gps ? 'bg-rose-500/15 border-rose-400/55' : 'bg-[#0B0920] border-white/10'}`}>
                <div className={`flex items-center gap-2 text-xs font-bold ${before.gps ? 'text-rose-200' : 'text-emerald-300'}`}>
                  <MapPin className="w-4 h-4" />
                  <span>{isAr ? 'إحداثيات الموقع (GPS)' : 'GPS Location'}</span>
                </div>
                {before.gps ? (
                  <div className="space-y-2 text-xs text-rose-100">
                    <div dir="ltr" className="font-mono font-bold text-sm">
                      {before.gps.latitude}, {before.gps.longitude}
                    </div>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${before.gps.latitude}&mlon=${before.gps.longitude}#map=15/${before.gps.latitude}/${before.gps.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-amber-200 hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{isAr ? 'معاينة الإحداثي على الخريطة' : 'Inspect on OpenStreetMap'}</span>
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-slate-300">
                    {isAr ? 'لم يتم العثور على إحداثيات GPS في هذه الصورة.' : 'No GPS coordinates detected.'}
                  </p>
                )}
              </div>
            </div>

            {/* Post-Clean Verification & Download */}
            {result.supportedLossless && after && (
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/45 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-emerald-200 font-bold text-sm sm:text-base">
                    <ShieldCheck className="w-6 h-6 text-emerald-300" />
                    <span>
                      {after.gps
                        ? isAr ? 'تحذير: لا تزال بيانات GPS موجودة!' : 'Warning: GPS still present!'
                        : result.retainedSegments.length > 0
                          ? isAr ? 'تم حذف البيانات الحساسة (تبقّت أقسام غير حساسة مذكورة بالأسفل)' : 'Sensitive metadata removed (retained non-sensitive segments listed below)'
                          : isAr ? 'تم التنظيف وإعادة الفحص: لم تُرصد بيانات وصفية حساسة!' : 'Cleaned & re-verified: no sensitive metadata detected!'}
                    </span>
                  </div>
                  <span dir="ltr" className="font-mono text-xs text-emerald-200">
                    {result.dimensionsIntact
                      ? `${result.cleanedDims.width}×${result.cleanedDims.height}px ✓`
                      : `${result.origDims?.width ?? '?'}×${result.origDims?.height ?? '?'}`}
                  </span>
                </div>

                {/* Before / After Side-by-Side Preview */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#050411] border border-white/10 p-2.5 space-y-1.5">
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                      <span>{isAr ? 'الأصلية (قبل)' : 'BEFORE'}</span>
                      <span>{formatBytes(before.sizeBytes)}</span>
                    </div>
                    <img src={result.origPreviewUrl} alt="Original" className="w-full max-h-[220px] object-contain rounded-lg mx-auto" />
                  </div>
                  <div className="rounded-xl bg-[#050411] border border-emerald-400/35 p-2.5 space-y-1.5">
                    <div className="flex justify-between text-[11px] text-emerald-300 font-mono">
                      <span>{isAr ? 'النظيفة (بعد)' : 'AFTER CLEAN'}</span>
                      <span>{formatBytes(after.sizeBytes)}</span>
                    </div>
                    <img src={result.cleanedPreviewUrl} alt="Cleaned" className="w-full max-h-[220px] object-contain rounded-lg mx-auto" />
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2.5">
                  <a
                    href={result.cleanedPreviewUrl}
                    download={result.cleanFileName}
                    className="py-3 px-5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-[#051218] font-display font-black text-xs sm:text-sm inline-flex items-center gap-2 hover:brightness-110 transition-all"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isAr ? 'تنزيل الصورة النظيفة' : 'Download Clean Image'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => downloadTextReport('CyberShieldLab-EXIF-Report.txt', buildExifAuditReport(result, lang))}
                    className="py-3 px-4 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/45 text-purple-200 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{isAr ? 'تقرير TXT' : 'TXT Report'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadJsonReport('CyberShieldLab-EXIF-Report.json', {
                        fileName: result.fileName,
                        format: result.format,
                        before: { sizeBytes: before.sizeBytes, rawTagCount: before.rawTagCount, gps: before.gps, camera: before.camera, dates: before.dates, segments: before.segments },
                        after: { sizeBytes: after.sizeBytes, rawTagCount: after.rawTagCount, gps: after.gps, segments: after.segments },
                        removedSegments: result.removedSegments,
                        retainedSegments: result.retainedSegments,
                        dimensionsIntact: result.dimensionsIntact
                      })
                    }
                    className="py-3 px-4 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isAr ? 'تقرير JSON' : 'JSON Report'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Honest Removed vs Retained Segments Audit */}
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 space-y-2.5">
                <h3 className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <Trash2 className="w-4 h-4" />
                  <span>{isAr ? `الأقسام المحذوفة فعلياً (${result.removedSegments.length})` : `Removed Segments (${result.removedSegments.length})`}</span>
                </h3>
                {result.removedSegments.length === 0 ? (
                  <p className="text-xs text-slate-400">{isAr ? 'لا توجد أقسام بيانات وصفية قابلة للحذف في هذا الملف.' : 'No removable metadata segments found.'}</p>
                ) : (
                  <ul className="space-y-1.5 font-mono text-xs text-slate-200">
                    {result.removedSegments.map((s, idx) => (
                      <li key={idx} className="flex justify-between bg-[#050411] px-3 py-1.5 rounded-lg">
                        <span>{s.type}</span>
                        <span className="text-emerald-300">{formatBytes(s.bytes)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 space-y-2.5">
                <h3 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isAr ? `الأقسام المتبقية بشفافية (${result.retainedSegments.length})` : `Retained Segments (${result.retainedSegments.length})`}</span>
                </h3>
                {result.retainedSegments.length === 0 ? (
                  <p className="text-xs text-slate-400">{isAr ? 'لم تتبقَّ أقسام وصفية إضافية خارج بيانات الصورة الأساسية.' : 'No extra metadata segments retained.'}</p>
                ) : (
                  <ul className="space-y-1.5 font-mono text-xs text-slate-200">
                    {result.retainedSegments.map((s, idx) => (
                      <li key={idx} className="flex justify-between bg-[#050411] px-3 py-1.5 rounded-lg">
                        <span>{s.type}</span>
                        <span className="text-amber-200">{formatBytes(s.bytes)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

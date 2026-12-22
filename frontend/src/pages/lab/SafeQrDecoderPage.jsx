import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  QrCode,
  ArrowRight,
  ArrowLeft,
  Upload,
  Camera,
  CameraOff,
  Copy,
  Check,
  AlertTriangle,
  ShieldAlert,
  ShieldQuestion,
  Info,
  ExternalLink,
  Loader2,
  Download,
  FileText,
  ArrowDown,
  Lock
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { decodeQrFromImageData, decodeQrFromImageFile, buildSafeQrTextReport } from '../../utils/safeQrEngine';
import { downloadJsonReport, downloadTextReport } from '../../utils/downloadReport';

const VERDICT_STYLES = {
  high_risk: {
    box: 'bg-rose-500/15 border-rose-400/60 text-rose-200',
    badge: 'bg-rose-500/25 border-rose-400/60 text-rose-200',
    icon: ShieldAlert
  },
  medium_risk: {
    box: 'bg-amber-500/15 border-amber-400/55 text-amber-200',
    badge: 'bg-amber-500/25 border-amber-400/55 text-amber-200',
    icon: AlertTriangle
  },
  low_indicators: {
    box: 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200',
    badge: 'bg-cyan-500/25 border-cyan-400/50 text-cyan-200',
    icon: Info
  },
  insufficient_data: {
    box: 'bg-slate-500/15 border-slate-400/45 text-slate-200',
    badge: 'bg-slate-500/25 border-slate-400/45 text-slate-200',
    icon: ShieldQuestion
  }
};

export function SafeQrDecoderPage() {
  const { lang, isRTL } = useApp();
  const isAr = lang === 'ar';
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const [previewUrl, setPreviewUrl] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [decodeInfo, setDecodeInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [copied, setCopied] = useState(false);
  const [allowOpenConfirm, setAllowOpenConfirm] = useState(false);
  const [traceRedirects, setTraceRedirects] = useState(true);

  // Camera Scanner state
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const scanCanvasRef = useRef(null);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const analyzeDecodedContent = async (text, sourceLabel = '') => {
    setRawContent(text);
    setDecodeInfo(sourceLabel);
    setAnalysis(null);
    setAllowOpenConfirm(false);
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/lab/safe-qr/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawContent: text, traceRedirects })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setAnalysis(json);
    } catch (err) {
      setErrorMsg(err.message || (isAr ? 'تعذر إتمام تحليل محتوى QR عبر الخادم.' : 'Failed to analyze QR content.'));
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    setErrorMsg('');
    setAnalysis(null);
    setRawContent('');
    setAllowOpenConfirm(false);
    setBusy(true);
    try {
      const decoded = await decodeQrFromImageFile(file);
      setPreviewUrl(decoded.previewDataUrl);
      if (!decoded.found) {
        setBusy(false);
        setErrorMsg(
          isAr
            ? 'لم يتم العثور على رمز QR واضح داخل الصورة. تأكد أن الصورة غير ضبابية، مقصوصة بشكل مناسب، وذات إضاءة جيدة.'
            : 'No readable QR code detected in this image. Ensure it is clear, well-lit, and not cropped.'
        );
        return;
      }
      await analyzeDecodedContent(
        decoded.data,
        isAr ? `تم الفك من صورة (${decoded.width}×${decoded.height}px)` : `Decoded from image (${decoded.width}×${decoded.height}px)`
      );
    } catch (err) {
      setBusy(false);
      setErrorMsg(err.message || (isAr ? 'تعذرت قراءة ملف الصورة.' : 'Failed to decode image.'));
    }
    e.target.value = '';
  };

  const startCamera = async () => {
    setCamError('');
    setErrorMsg('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError(isAr ? 'المتصفح لا يدعم الكاميرا أو الرابط ليس عبر HTTPS.' : 'Camera API unavailable (requires HTTPS).');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      streamRef.current = stream;
      setCamActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        const scanTick = () => {
          const video = videoRef.current;
          if (!video || !streamRef.current) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            if (!scanCanvasRef.current) scanCanvasRef.current = document.createElement('canvas');
            const c = scanCanvasRef.current;
            c.width = video.videoWidth;
            c.height = video.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(video, 0, 0, c.width, c.height);
            const frame = ctx.getImageData(0, 0, c.width, c.height);
            const decoded = decodeQrFromImageData(frame);
            if (decoded?.data) {
              stopCamera();
              analyzeDecodedContent(decoded.data, isAr ? 'تم الالتقاط من الكاميرا مباشرة' : 'Decoded live from camera');
              return;
            }
          }
          rafRef.current = requestAnimationFrame(scanTick);
        };
        rafRef.current = requestAnimationFrame(scanTick);
      });
    } catch (err) {
      setCamError(
        err.name === 'NotAllowedError'
          ? isAr ? 'تم رفض إذن الكاميرا. اسمح بالوصول أو ارفع صورة QR بدلاً من ذلك.' : 'Camera permission denied.'
          : err.message
      );
      stopCamera();
    }
  };

  const handleCopyRaw = async () => {
    if (!rawContent) return;
    try {
      await navigator.clipboard.writeText(rawContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const isHttpUrl = Boolean(analysis?.payload?.url && /^https?:\/\//i.test(analysis.payload.url));
  const styleCfg = analysis ? VERDICT_STYLES[analysis.verdict] || VERDICT_STYLES.insufficient_data : null;
  const VerdictIcon = styleCfg?.icon || Info;

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/cyber-shield-lab"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0920] border border-rose-500/35 hover:border-rose-400/70 text-xs font-bold text-slate-200 transition-colors"
        >
          <BackIcon className="w-4 h-4 text-rose-300" />
          <span>{isAr ? 'العودة إلى Cyber Shield Lab' : 'Back to Cyber Shield Lab'}</span>
        </Link>
        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0B0920] border border-white/15 text-xs text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={traceRedirects}
            onChange={(e) => setTraceRedirects(e.target.checked)}
            className="accent-rose-400"
          />
          <span>{isAr ? 'تتبع إعادة التوجيه بأمان (SSRF-Safe)' : 'Safe redirect tracing'}</span>
        </label>
      </div>

      <section className="rounded-3xl bg-[#070618] border border-rose-500/35 p-5 sm:p-7 space-y-6 shadow-[0_20px_60px_-20px_rgba(244,63,94,0.28)]">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-400/45 text-rose-300 flex items-center justify-center shrink-0">
            <QrCode className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 text-[10px] font-bold">
                {isAr ? 'أداة متاحة ومستقلة' : 'AVAILABLE TOOL'}
              </span>
              <span dir="ltr" className="font-mono text-[10px] text-rose-300">jsQR • OpenPhish • Safe Redirect Trace</span>
            </div>
            <h1 className="font-display font-black text-2xl sm:text-3xl text-white">
              {isAr ? 'درع فحص رموز QR الآمن (Safe QR Decoder)' : 'Safe QR Decoder'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              {isAr
                ? 'يفك رموز QR من الصور أو الكاميرا دون فتح أي رابط تلقائياً، ويكشف النطاق الأصلي وسلاسل إعادة التوجيه ومؤشرات التصيد.'
                : 'Decodes QR codes from images or camera without auto-opening links, tracing redirects safely and inspecting phishing indicators.'}
            </p>
          </div>
        </div>

        {/* Upload & Camera Controls */}
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-5 space-y-4">
            <h2 className="font-bold text-sm text-white">{isAr ? '1. اختر مصدر رمز QR' : '1. Choose QR Source'}</h2>

            <label className="cursor-pointer w-full py-7 px-4 rounded-2xl bg-[#050411] hover:bg-rose-500/10 border-2 border-dashed border-rose-400/40 flex flex-col items-center justify-center text-center gap-2 transition-colors">
              <Upload className="w-8 h-8 text-rose-300" />
              <span className="text-sm font-bold text-white">
                {isAr ? 'ارفع صورة تحتوي على رمز QR' : 'Upload QR Code Image'}
              </span>
              <span className="text-[11px] text-slate-400">PNG / JPG / WebP / GIF (≤ 15 MB)</span>
              <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
            </label>

            <div className="flex flex-wrap gap-2">
              {!camActive ? (
                <button
                  type="button"
                  onClick={startCamera}
                  className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 transition-all"
                >
                  <Camera className="w-4 h-4" />
                  <span>{isAr ? 'فحص بالكاميرا مباشرة' : 'Scan with Camera'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="flex-1 py-3 px-4 rounded-xl bg-rose-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>{isAr ? 'إيقاف الكاميرا' : 'Stop Camera'}</span>
                </button>
              )}
            </div>

            {camError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-3 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{camError}</span>
              </div>
            )}
          </div>

          {/* Live Preview / Camera Feed */}
          <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 flex flex-col items-center justify-center min-h-[220px]">
            {camActive ? (
              <div className="relative w-full overflow-hidden rounded-xl border border-rose-400/50 bg-black">
                <video ref={videoRef} playsInline muted className="w-full max-h-[260px] object-cover" />
                <span className="absolute top-2 start-2 px-2.5 py-1 rounded-full bg-rose-600/90 text-[10px] font-bold text-white flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  {isAr ? 'وجّه الكاميرا نحو الرمز...' : 'Point camera at QR...'}
                </span>
              </div>
            ) : previewUrl ? (
              <img src={previewUrl} alt="Uploaded QR" className="max-h-[240px] rounded-xl object-contain border border-white/10 bg-white/5 p-1" />
            ) : (
              <div className="text-center text-slate-400 text-xs space-y-2 p-6">
                <QrCode className="w-10 h-10 mx-auto text-rose-400/50" />
                <p>{isAr ? 'المعالجة الأولية لفك الرمز تتم محلياً داخل المتصفح قبل إرسال الرابط للفحص الأمني.' : 'QR decoding happens locally in your browser before inspecting any extracted URL.'}</p>
              </div>
            )}
          </div>
        </div>

        {/* Loading State */}
        {busy && (
          <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-4 flex items-center justify-center gap-3 text-sm text-cyan-200">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>{isAr ? 'جاري فك الترميز وفحص الروابط وسلسلة إعادة التوجيه...' : 'Decoding and running security checks...'}</span>
          </div>
        )}

        {/* Error Message */}
        {errorMsg && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-400/50 p-4 text-xs sm:text-sm text-rose-200 flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Analysis Report */}
        {analysis && styleCfg && (
          <div className="space-y-5 pt-2">
            {/* Honest Verdict Banner */}
            <div className={`rounded-2xl border p-5 space-y-3 ${styleCfg.box}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <VerdictIcon className="w-7 h-7 shrink-0" />
                  <div>
                    <div className="text-[11px] font-mono uppercase opacity-80">
                      {analysis.payload?.summary?.[lang] || analysis.payload?.type}
                    </div>
                    <h3 className="font-display font-black text-xl text-white">
                      {analysis.verdictLabel?.[lang]}
                    </h3>
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full border text-xs font-bold ${styleCfg.badge}`}>
                  {isAr ? `${analysis.findingsCount} مؤشر` : `${analysis.findingsCount} indicators`}
                </span>
              </div>

              <p className="text-xs text-slate-100/90 flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 opacity-80" />
                <span>{analysis.neverSafeGuarantee?.[lang]}</span>
              </p>
            </div>

            {/* Raw Content + Copy Without Opening + Gated Open */}
            <div className="rounded-2xl bg-[#0B0920] border border-purple-500/35 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-300">
                  {isAr ? 'المحتوى الأصلي المستخرج (لم يُفتح تلقائياً)' : 'Extracted Raw Content (Not Auto-Opened)'}
                </span>
                {decodeInfo && <span className="text-[11px] text-slate-400">{decodeInfo}</span>}
              </div>

              <pre dir="ltr" className="rounded-xl bg-[#050411] border border-white/15 p-3.5 font-mono text-xs sm:text-sm text-cyan-200 whitespace-pre-wrap break-all">
                {analysis.rawContent}
              </pre>

              {analysis.defangedPreview && (
                <div className="text-[11px] text-slate-400 font-mono" dir="ltr">
                  Defanged: <span className="text-amber-200">{analysis.defangedPreview}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyRaw}
                  className="py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/20 text-xs font-bold text-white flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? (isAr ? 'تم النسخ بأمان' : 'Copied safely') : (isAr ? 'نسخ دون فتح' : 'Copy without opening')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadTextReport('CyberShieldLab-SafeQR-Report.txt', buildSafeQrTextReport(analysis, lang))}
                  className="py-2.5 px-4 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/45 text-purple-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <FileText className="w-4 h-4" />
                  <span>{isAr ? 'تنزيل تقرير TXT' : 'TXT Report'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadJsonReport('CyberShieldLab-SafeQR-Report.json', analysis)}
                  className="py-2.5 px-4 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  <span>{isAr ? 'تنزيل تقرير JSON' : 'JSON Report'}</span>
                </button>
              </div>

              {isHttpUrl && (
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowOpenConfirm}
                      onChange={(e) => setAllowOpenConfirm(e.target.checked)}
                      className="accent-amber-400"
                    />
                    <span>
                      {isAr
                        ? 'راجعت الرابط الأصلي والوجهة النهائية وأتحمل مسؤولية فتحه في تبويب جديد.'
                        : 'I reviewed the raw URL and destination and choose to open it in a new tab.'}
                    </span>
                  </label>
                  <div>
                    {allowOpenConfirm ? (
                      <a
                        href={analysis.payload.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="inline-flex items-center gap-2 py-2 px-4 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-bold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{isAr ? 'فتح الرابط الآن' : 'Open URL Now'}</span>
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-2 py-2 px-4 rounded-xl bg-white/5 border border-white/10 text-slate-500 text-xs">
                        <Lock className="w-3.5 h-3.5" />
                        <span>{isAr ? 'الفتح المباشر مقفل لحمايتك حتى تؤكد المراجعة' : 'Direct link opening locked until confirmed'}</span>
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Findings List */}
            {analysis.findings?.length > 0 && (
              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-5 space-y-3">
                <h3 className="font-bold text-sm text-white">
                  {isAr ? 'تفاصيل الفحص والأسباب المرصودة' : 'Detailed Findings & Reasons'}
                </h3>
                <div className="space-y-2.5">
                  {analysis.findings.map((f) => (
                    <div key={f.id} className="rounded-xl bg-[#050411] border border-white/10 p-3.5 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-white">{f.title?.[lang]}</span>
                        <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[10px] uppercase text-amber-200">
                          {f.severity}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{f.reason?.[lang]}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Redirect Chain Trace */}
            {analysis.redirectTrace?.hops?.length > 0 && (
              <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/30 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-cyan-200">
                    {isAr ? 'سلسلة إعادة التوجيه الآمنة (Redirect Chain)' : 'Safe Redirect Chain'}
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400">
                    {analysis.redirectTrace.hopCount} {isAr ? 'تحويل' : 'hops'}
                  </span>
                </div>
                <div className="space-y-2">
                  {analysis.redirectTrace.hops.map((hop, idx) => (
                    <React.Fragment key={`${hop.hop}-${idx}`}>
                      <div className={`rounded-xl border p-3 text-xs font-mono ${hop.blocked ? 'bg-rose-500/15 border-rose-400/50 text-rose-200' : 'bg-[#050411] border-white/10 text-slate-200'}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-amber-300">Hop {hop.hop}</span>
                          <span className="px-2 py-0.5 rounded bg-white/10 text-[10px]">
                            {hop.blocked ? 'BLOCKED (SSRF)' : hop.status ? `HTTP ${hop.status}` : 'ERROR'}
                          </span>
                        </div>
                        <div dir="ltr" className="mt-1 break-all text-cyan-200">{hop.defangedUrl}</div>
                        {(hop.reason || hop.error) && (
                          <div className="mt-1 text-[11px] text-rose-300">{hop.reason || hop.error}</div>
                        )}
                      </div>
                      {idx < analysis.redirectTrace.hops.length - 1 && (
                        <ArrowDown className="w-4 h-4 text-cyan-400/60 mx-auto" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}

            {/* OpenPhish Feed Transparency */}
            {analysis.urlAnalysis?.externalFeeds?.length > 0 && (
              <div className="rounded-xl bg-[#0B0920] border border-white/10 px-4 py-3 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
                {analysis.urlAnalysis.externalFeeds.map((feed) => (
                  <span key={feed.name}>
                    {feed.name}: <strong className={feed.status === 'checked' ? 'text-emerald-300' : 'text-amber-300'}>{feed.status}</strong>
                    {feed.matched ? ' (MATCHED!)' : feed.feedSize ? ` (${feed.feedSize} active URLs)` : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

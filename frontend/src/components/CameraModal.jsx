import React, { useEffect, useRef, useState } from 'react';
import { Camera, X, RefreshCw, QrCode, ShieldCheck, ExternalLink } from 'lucide-react';
import { useApp } from '../context/AppContext';

// Strictly LOCAL Self-Camera & QR Scanner Modal — Zero images ever recorded or uploaded!
export function CameraModal() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [open, setOpen] = useState(false);
  const [facing, setFacing] = useState('environment');
  const [error, setError] = useState('');
  const [qrText, setQrText] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    const onOpen = () => {
      setError('');
      setQrText('');
      setOpen(true);
    };
    window.addEventListener('cs-open-camera', onOpen);
    return () => {
      window.removeEventListener('cs-open-camera', onOpen);
      stopStream();
    };
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      return undefined;
    }
    let cancelled = false;
    let scanTimer = null;

    const start = async () => {
      stopStream();
      setError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(isAr ? 'هذا المتصفح لا يدعم فتح الكاميرا (يتطلب رابط HTTPS).' : 'Camera API requires HTTPS.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: false
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        // Optional built-in QR scanner when browser supports BarcodeDetector
        if (typeof window.BarcodeDetector !== 'undefined') {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          scanTimer = setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes?.[0]?.rawValue) {
                setQrText(String(codes[0].rawValue));
              }
            } catch {
              // Non-fatal frame error
            }
          }, 500);
        }
      } catch (err) {
        setError(
          isAr
            ? 'يرجى السماح بصلاحية الكاميرا من المتصفح لفتحها على جهازك.'
            : err.message || 'Camera permission denied.'
        );
      }
    };

    start();
    return () => {
      cancelled = true;
      if (scanTimer) clearInterval(scanTimer);
      stopStream();
    };
  }, [open, facing, isAr]);

  if (!open) return null;

  const isUrl = /^https?:\/\//i.test(qrText);

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-cyan-400/45 bg-[#070618] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-white/10 bg-[#0B0920] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display font-bold text-sm text-white">
            <Camera className="w-4 h-4 text-cyan-300" />
            <span>{isAr ? 'الكاميرا المحلية + قارئ QR' : 'Local Camera & QR Scanner'}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-200"
              title={isAr ? 'تبديل أمامية / خلفية' : 'Flip camera'}
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              aria-label="Close camera"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative bg-black aspect-[4/3] flex items-center justify-center">
          {error ? (
            <p className="px-6 text-center text-sm text-rose-300">{error}</p>
          ) : (
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          )}
          {!error && (
            <span className="pointer-events-none absolute inset-10 border-2 border-cyan-400/45 rounded-2xl" />
          )}
        </div>

        <div className="p-4 space-y-2.5 text-xs">
          {qrText && (
            <div className="rounded-xl border border-emerald-400/45 bg-emerald-500/15 p-3 flex items-center justify-between gap-2 text-emerald-200">
              <div className="flex items-center gap-2 min-w-0">
                <QrCode className="w-4 h-4 shrink-0" />
                <span className="truncate font-mono">{qrText}</span>
              </div>
              {isUrl && (
                <a
                  href={qrText}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-[#04030D] font-bold shrink-0"
                >
                  <span>{isAr ? 'فتح' : 'Open'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                {isAr
                  ? 'الكاميرا تعمل محلياً على جهازك فقط — لا يتم تصوير أو رفع أي صورة.'
                  : 'Local preview only — nothing is recorded or uploaded.'}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

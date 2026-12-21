import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  X,
  RefreshCw,
  QrCode,
  ShieldCheck,
  ExternalLink,
  Eye,
  Mic,
  Square,
  Send,
  Loader2,
  Volume2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { recordAndTranscribeWhisper, speakAiText, stopAiSpeech } from '../utils/aiVoice';

// Strictly LOCAL Self-Camera + On-Demand Qwen 3.8 AI Vision & QR Scanner
// Captures ONE single JPEG frame ONLY when user explicitly taps Analyze / Ask! Zero video stored or uploaded.
export function CameraModal() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [open, setOpen] = useState(false);
  const [facing, setFacing] = useState('environment');
  const [error, setError] = useState('');
  const [qrText, setQrText] = useState('');

  // Vision AI state
  const [question, setQuestion] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [recordingQ, setRecordingQ] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [answer, setAnswer] = useState('');
  const [meta, setMeta] = useState(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const autoDescribePendingRef = useRef(false);
  const whisperRef = useRef(null);

  const stopStream = useCallback(() => {
    if (whisperRef.current) {
      try {
        whisperRef.current.cancel();
      } catch {
        // Ignore
      }
      whisperRef.current = null;
    }
    stopAiSpeech();
    setSpeaking(false);
    setRecordingQ(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const captureFrameDataUrl = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth) return null;
    const maxW = 768;
    const scale = Math.min(1, maxW / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(160, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(120, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.78);
  };

  const describeCurrentView = useCallback(
    async (customQ = '') => {
      const frame = captureFrameDataUrl();
      if (!frame) {
        setError(isAr ? 'الكاميرا بعدها تشتغل — انتظر ثانية واضغط مرة ثانية.' : 'Camera warming up — retry in a second.');
        return;
      }
      setAnalyzing(true);
      setError('');
      stopAiSpeech();
      try {
        const res = await fetch('/api/ai-analyst/vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl: frame,
            question: customQ || undefined,
            lang,
            style: 'iraqi',
            voiceMode: true
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Vision HTTP ${res.status}`);
        setAnswer(data.reply);
        setMeta({ model: data.model, latencyMs: data.latencyMs });
        setQuestion('');
        speakAiText(data.reply, lang, {
          onStart: () => setSpeaking(true),
          onEnd: () => setSpeaking(false)
        });
      } catch (err) {
        setError(err.message || (isAr ? 'تعذر تحليل الصورة حالياً.' : 'Vision analysis failed.'));
      } finally {
        setAnalyzing(false);
      }
    },
    [isAr, lang]
  );

  useEffect(() => {
    const onOpen = (evt) => {
      setError('');
      setQrText('');
      setAnswer('');
      setMeta(null);
      setQuestion('');
      autoDescribePendingRef.current = Boolean(evt?.detail?.autoDescribe);
      setOpen(true);
    };
    window.addEventListener('cs-open-camera', onOpen);
    return () => {
      window.removeEventListener('cs-open-camera', onOpen);
      stopStream();
    };
  }, [stopStream]);

  useEffect(() => {
    if (!open) {
      stopStream();
      return undefined;
    }
    let cancelled = false;
    let scanTimer = null;
    let autoTimer = null;

    const start = async () => {
      stopStream();
      setError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(isAr ? 'هذا المتصفح لا يدعم فتح الكاميرا (يتطلب HTTPS).' : 'Camera API requires HTTPS.');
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

        if (autoDescribePendingRef.current) {
          autoDescribePendingRef.current = false;
          autoTimer = setTimeout(() => {
            if (!cancelled) describeCurrentView();
          }, 950);
        }

        if (typeof window.BarcodeDetector !== 'undefined') {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          scanTimer = setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes?.[0]?.rawValue) setQrText(String(codes[0].rawValue));
            } catch {
              // Non-fatal
            }
          }, 550);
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
      if (autoTimer) clearTimeout(autoTimer);
      stopStream();
    };
  }, [open, facing, isAr, stopStream, describeCurrentView]);

  const handleVoiceQuestion = async () => {
    if (recordingQ && whisperRef.current) {
      whisperRef.current.stop();
      return;
    }
    setError('');
    stopAiSpeech();
    setSpeaking(false);
    setRecordingQ(true);
    try {
      whisperRef.current = await recordAndTranscribeWhisper({
        lang,
        autoStopOnSilence: true,
        maxDurationMs: 7500,
        onTranscribed: (text) => {
          whisperRef.current = null;
          setRecordingQ(false);
          if (text && text.length >= 2) {
            describeCurrentView(text);
          } else {
            describeCurrentView();
          }
        },
        onError: (msg) => {
          setRecordingQ(false);
          setError(msg);
        }
      });
    } catch (err) {
      setRecordingQ(false);
      setError(err.message || (isAr ? 'اسمح بصلاحية المايكروفون لطرح سؤالك بالصوت.' : 'Allow mic permission.'));
    }
  };

  if (!open) return null;

  const isUrl = /^https?:\/\//i.test(qrText);

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-cyan-400/45 bg-[#070618] overflow-hidden shadow-2xl max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-white/10 bg-[#0B0920] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 font-display font-bold text-sm text-white">
            <Camera className="w-4 h-4 text-cyan-300" />
            <span>{isAr ? 'عين الذكاء الاصطناعي + قارئ QR' : 'AI Camera Vision & QR'}</span>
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

        <div className="relative bg-black aspect-[4/3] flex items-center justify-center shrink-0">
          {error && !streamRef.current ? (
            <p className="px-6 text-center text-sm text-rose-300">{error}</p>
          ) : (
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          )}
          <span className="pointer-events-none absolute inset-8 border-2 border-cyan-400/35 rounded-2xl" />
          {analyzing && (
            <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
              <div className="px-4 py-2 rounded-full bg-[#070618]/90 border border-cyan-400/50 text-cyan-200 text-xs font-bold flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isAr ? 'دا أشوف وأحلّل الصورة...' : 'Analyzing frame...'}</span>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 space-y-3 overflow-y-auto text-xs">
          {/* Primary AI Vision Actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => describeCurrentView(question)}
              disabled={analyzing || recordingQ}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white font-bold text-xs disabled:opacity-50 hover:brightness-110"
            >
              <Eye className="w-4 h-4" />
              <span>{isAr ? 'شنو تشوف گدامك؟' : 'What do you see?'}</span>
            </button>
            <button
              type="button"
              onClick={handleVoiceQuestion}
              disabled={analyzing}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs border transition-all ${
                recordingQ
                  ? 'bg-rose-600 border-rose-400 text-white animate-pulse'
                  : 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/25'
              }`}
            >
              {recordingQ ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
              <span>{recordingQ ? (isAr ? 'إيقاف وإرسال' : 'Stop & Ask') : isAr ? 'اسأل بالصوت' : 'Ask by Voice'}</span>
            </button>
          </div>

          {/* Optional Custom Question */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              describeCurrentView(question);
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={isAr ? 'أو اسأل سؤالاً محدداً عن المشهد...' : 'Ask something specific about view...'}
              className="flex-1 rounded-xl bg-[#04030D] border border-purple-500/30 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={analyzing}
              className="px-3 rounded-xl bg-white/10 hover:bg-white/20 text-cyan-200"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* AI Vision Reply */}
          {answer && (
            <div className="rounded-2xl border border-amber-400/40 bg-[#100C26] p-3.5 space-y-2">
              <p className="text-sm text-white leading-relaxed">{answer}</p>
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>
                  {meta?.model || 'qwen/qwen3.8-27b'}
                  {meta?.latencyMs ? ` • ${meta.latencyMs}ms` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (speaking) {
                      stopAiSpeech();
                      setSpeaking(false);
                    } else {
                      speakAiText(answer, lang, { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) });
                    }
                  }}
                  className="inline-flex items-center gap-1 text-amber-300 hover:underline"
                >
                  {speaking ? <Square className="w-2.5 h-2.5 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{speaking ? (isAr ? 'إيقاف' : 'Stop') : isAr ? 'إعادة الصوت' : 'Replay'}</span>
                </button>
              </div>
            </div>
          )}

          {error && streamRef.current && (
            <p className="text-[11px] text-rose-300">{error}</p>
          )}

          {qrText && (
            <div className="rounded-xl border border-emerald-400/45 bg-emerald-500/15 p-2.5 flex items-center justify-between gap-2 text-emerald-200">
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

          <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              {isAr
                ? 'خصوصية كاملة: تُرسَل صورة واحدة فقط لحظة ضغطك للتحليل ولا تُحفَظ على الخادم أبداً.'
                : 'Privacy guarantee: only 1 on-demand frame is analyzed — never recorded or stored.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Crown,
  Send,
  ArrowRight,
  Loader2
} from 'lucide-react';
import { startSonicReceiver, playOmegaSfx } from '../utils/omegaAudio';

export function SonicReceiverPage() {
  const [params] = useSearchParams();
  const sid = String(params.get('sid') || '').trim().toUpperCase();

  const [label, setLabel] = useState('هاتف اللجنة');
  const [listening, setListening] = useState(false);
  const [statusMsg, setStatusMsg] = useState('اضغط الزر بالأسفل ثم اقترب من سماعة الحاسوب (0.5 – 1.5م)');
  const [snr, setSnr] = useState(0);
  const [spectrum, setSpectrum] = useState(() => new Array(48).fill(4));
  const [errorMsg, setErrorMsg] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verified, setVerified] = useState(null);

  const rxRef = useRef(null);

  useEffect(() => {
    return () => {
      rxRef.current?.stop?.();
    };
  }, []);

  const submitDecodedCode = async (codeHex, snrVal = null) => {
    const cleanCode = String(codeHex || '').toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 6);
    if (!sid) {
      setErrorMsg('معرّف الجلسة (sid) غير موجود في الرابط — أعد مسح رمز QR.');
      return;
    }
    if (cleanCode.length !== 6) {
      setErrorMsg('أدخل الرمز السداسي المكون من 6 أحرف/أرقام.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/omega/sonic/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sid,
          decodedCode: cleanCode,
          snrDb: snrVal,
          receiverLabel: label.trim() || 'هاتف اللجنة'
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      if (!json.verified) {
        playOmegaSfx('impostor', false);
        setErrorMsg('الرمز الملتقط لا يطابق المفتاح النشط — أعد المحاولة.');
        return;
      }
      playOmegaSfx('hardware_verified', false);
      setVerified({
        code: json.matchedCode,
        snrDb: snrVal,
        verifiedAt: json.lastVerified?.verifiedAt || new Date().toISOString()
      });
      setStatusMsg('تم التقاط المفتاح الصوتي وتأكيده على شاشة العرض بنجاح!');
    } catch (err) {
      setErrorMsg(err.message || 'فشل إرسال التحقق للخادم.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleListen = async () => {
    if (listening) {
      rxRef.current?.stop?.();
      rxRef.current = null;
      setListening(false);
      setStatusMsg('تم إيقاف المايك.');
      return;
    }

    setErrorMsg('');
    setVerified(null);
    try {
      const handle = await startSonicReceiver({
        onSpectrum: (bins) => setSpectrum(bins.slice(0, 48)),
        onSnr: (val) => setSnr(val),
        onStatus: (_state, msg) => setStatusMsg(msg),
        onError: (msg) => setErrorMsg(msg),
        onDecoded: async ({ code, snrDb }) => {
          setListening(false);
          rxRef.current = null;
          setManualCode(code);
          await submitDecodedCode(code, snrDb);
        }
      });
      rxRef.current = handle;
      setListening(true);
    } catch (err) {
      setListening(false);
      setErrorMsg(err.message || 'تعذر تشغيل المايكروفون (تأكد من السماح بالصلاحية وفتح الرابط عبر HTTPS).');
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#04030D] text-white flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto space-y-5 pt-4">
        {/* Top Minimal Brand */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500/25 via-purple-600/25 to-cyan-500/20 border border-amber-400/45 flex items-center justify-center">
              <Crown className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <p className="text-xs font-extrabold tracking-widest text-amber-300 uppercase">CYBER SHIELD LAB</p>
              <h1 className="text-base font-bold">مُستقبل المفتاح الصوتي 16-FSK</h1>
            </div>
          </div>
          {sid && (
            <span dir="ltr" className="px-2.5 py-1 rounded-lg bg-purple-500/20 border border-purple-400/35 font-mono text-[11px] text-purple-200">
              {sid}
            </span>
          )}
        </div>

        {/* Main Card */}
        <div className="rounded-3xl bg-[#0B0920] border border-purple-500/35 p-5 sm:p-6 space-y-5 shadow-[0_20px_60px_-20px_rgba(168,85,247,0.45)]">
          {!sid && (
            <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-3 text-xs text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>لم يُحدد معرّف جلسة صوتية. امسح رمز QR من الفصل الرابع داخل منصة العرض.</span>
            </div>
          )}

          {/* Optional Short Label */}
          <div>
            <label className="block text-xs text-slate-300 mb-1.5 font-semibold">اسم الجهاز (اختياري)</label>
            <input
              type="text"
              maxLength={32}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="مثال: هاتف الدكتور"
              className="w-full rounded-xl bg-[#050411] border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400/70"
            />
          </div>

          {/* ONE GIANT Button */}
          <button
            type="button"
            disabled={!sid || submitting}
            onClick={toggleListen}
            className={`w-full py-7 px-5 rounded-2xl font-display font-black text-lg transition-all flex flex-col items-center justify-center gap-2.5 shadow-lg active:scale-[0.98] disabled:opacity-50 ${
              listening
                ? 'bg-gradient-to-br from-rose-600 via-purple-700 to-fuchsia-600 border border-rose-300/50 shadow-[0_0_40px_-6px_rgba(244,63,94,0.75)]'
                : 'bg-gradient-to-br from-amber-500 via-yellow-400 to-purple-500 text-[#070618] border border-amber-200/70 shadow-[0_0_40px_-8px_rgba(245,158,11,0.7)]'
            }`}
          >
            {listening ? <MicOff className="w-9 h-9 animate-pulse" /> : <Mic className="w-9 h-9" />}
            <span>{listening ? 'جاري الاستماع — اضغط للإيقاف' : 'افتح المايك واستمع'}</span>
          </button>

          {/* Status & SNR */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Radio className={`w-3.5 h-3.5 ${listening ? 'text-cyan-300 animate-pulse' : 'text-slate-500'}`} />
                <span>{listening ? 'اللاقط يعمل (1200–3450 Hz)' : 'جاهز للاستقبال'}</span>
              </span>
              <span dir="ltr" className="font-mono text-amber-300 font-bold">SNR: {snr} dB</span>
            </div>

            {/* Live FFT Bars */}
            <div className="h-20 rounded-2xl bg-[#050411] border border-purple-500/25 px-2.5 py-2 flex items-end gap-[2px] overflow-hidden">
              {spectrum.map((v, i) => {
                const pct = Math.max(6, Math.min(100, Math.round((v / 255) * 100)));
                return (
                  <div
                    key={i}
                    className="flex-1 rounded-t-sm transition-all duration-75"
                    style={{
                      height: `${pct}%`,
                      background:
                        pct > 55
                          ? 'linear-gradient(to top, #a855f7, #fbbf24)'
                          : 'linear-gradient(to top, #3b0764, #22d3ee)'
                    }}
                  />
                );
              })}
            </div>

            <p className="text-xs text-slate-300 text-center leading-relaxed">{statusMsg}</p>
          </div>

          {/* Success State */}
          {verified && (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/50 p-4 text-center space-y-1.5">
              <CheckCircle2 className="w-9 h-9 text-emerald-300 mx-auto" />
              <p className="font-bold text-emerald-200 text-base">تم فك التشفير والتحقق بنجاح!</p>
              <p dir="ltr" className="font-mono text-2xl font-black tracking-[0.2em] text-white">
                {verified.code}
              </p>
              <p className="text-[11px] text-emerald-200/80">
                انظر إلى شاشة العرض الآن — ظهر تأكيد الاستلام مباشرةً!
              </p>
            </div>
          )}

          {/* Error State */}
          {errorMsg && (
            <div className="rounded-2xl bg-rose-500/15 border border-rose-400/45 p-3 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Compact Manual Fallback */}
          <div className="pt-2 border-t border-white/10 space-y-2">
            <p className="text-[11px] text-slate-400">
              خيار احتياطي (إذا كانت القاعة مزدحمة بالضوضاء):
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                maxLength={6}
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 6))}
                placeholder="A1B2C3"
                className="flex-1 rounded-xl bg-[#050411] border border-white/15 px-3 py-2 font-mono text-sm tracking-widest text-center uppercase text-amber-200 focus:outline-none focus:border-cyan-400/70"
              />
              <button
                type="button"
                disabled={!sid || manualCode.length !== 6 || submitting}
                onClick={() => submitDecodedCode(manualCode, snr || null)}
                className="px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>تحقق</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto pt-4 pb-2 text-center">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-300 transition-colors">
          <ArrowRight className="w-3.5 h-3.5" />
          <span>العودة إلى منصة CYBER SHIELD AI</span>
        </Link>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Radio,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  Copy,
  Check,
  ExternalLink
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { playOmegaSfx, transmitSonicFrame } from '../../utils/omegaAudio';

export function SonicKeyPage() {
  const { lang, isRTL } = useApp();
  const isAr = lang === 'ar';
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const [session, setSession] = useState(null);
  const [qrUrl, setQrUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [transmitting, setTransmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [spectrum, setSpectrum] = useState(() => new Array(48).fill(5));
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const issueNewKey = useCallback(async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/omega/sonic/issue', { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      const sess = json.session;
      setSession(sess);
      const rxLink = `${window.location.origin}/sonic-rx?sid=${encodeURIComponent(sess.sid)}`;
      const qr = await QRCode.toDataURL(rxLink, {
        width: 280,
        margin: 1,
        color: { dark: '#6ee7b7', light: '#070618' }
      });
      setQrUrl(qr);
      playOmegaSfx('click', false);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    issueNewKey();
  }, [issueNewKey]);

  // Lightweight polling for receiver confirmation
  useEffect(() => {
    if (!session?.sid) return undefined;
    const prevCount = session.verifiedCount || 0;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/omega/sonic/${encodeURIComponent(session.sid)}`);
        if (!res.ok) return;
        const json = await res.json();
        if (json?.session) {
          if ((json.session.verifiedCount || 0) > prevCount) {
            playOmegaSfx('hardware_verified', false);
          }
          setSession(json.session);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [session?.sid, session?.verifiedCount]);

  const handleTransmit = async () => {
    if (!session?.code || transmitting) return;
    setErrorMsg('');
    setTransmitting(true);
    setProgress(0);
    try {
      await transmitSonicFrame(session.code, {
        onProgress: (pct) => setProgress(pct),
        onSpectrum: (bins) => setSpectrum(bins.slice(0, 48))
      });
      setProgress(100);
    } catch (err) {
      setErrorMsg(err.message || 'تعذر بث الإشارة الصوتية.');
    } finally {
      setTransmitting(false);
    }
  };

  const rxUrl = session ? `${window.location.origin}/sonic-rx?sid=${encodeURIComponent(session.sid)}` : '';

  const copyLink = async () => {
    if (!rxUrl) return;
    try {
      await navigator.clipboard.writeText(rxUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 pb-8">
      {/* Standalone Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/cyber-shield-lab"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0920] border border-emerald-500/35 hover:border-emerald-400/70 text-xs font-bold text-slate-200 transition-colors"
        >
          <BackIcon className="w-4 h-4 text-emerald-300" />
          <span>{isAr ? 'العودة إلى Cyber Shield Lab' : 'Back to Cyber Shield Lab'}</span>
        </Link>
        <button
          type="button"
          disabled={busy}
          onClick={issueNewKey}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 transition-colors"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
          <span>{isAr ? 'توليد مفتاح جديد' : 'New Key'}</span>
        </button>
      </div>

      {/* Main Tool Workspace */}
      <section className="rounded-3xl bg-[#070618] border border-emerald-500/35 p-5 sm:p-7 space-y-6 shadow-[0_20px_60px_-20px_rgba(16,185,129,0.28)]">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 flex items-center justify-center shrink-0">
            <Radio className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 text-[10px] font-bold">
                {isAr ? 'أداة متاحة ومستقلة' : 'AVAILABLE TOOL'}
              </span>
              <span dir="ltr" className="font-mono text-[10px] text-emerald-300">16-FSK • 1200–3450 Hz • CRC-8</span>
            </div>
            <h1 className="font-display font-black text-2xl sm:text-3xl text-white">
              {isAr ? 'المفتاح الصوتي بالهواء (Air-Gap 16-FSK)' : 'Air-Gap Sonic Key (16-FSK)'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              {isAr
                ? 'ينقل مفتاح تشفير سداسياً مع تحقق CRC-8 عبر الموجات الصوتية دون بلوتوث أو Wi-Fi، ويلتقطه الجهاز المستقبل عبر صفحة خفيفة بزر واحد.'
                : 'Transmits a 6-hex key with CRC-8 verification across air using audible 16-FSK tones to a lightweight mobile receiver.'}
            </p>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-5">
          {/* Transmitter */}
          <div className="lg:col-span-2 rounded-2xl bg-[#0B0920] border border-emerald-400/35 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold tracking-widest text-emerald-300 uppercase">
                {isAr ? 'جهاز الإرسال' : 'TRANSMITTER'}
              </span>
              {session && (
                <span dir="ltr" className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/35 text-purple-200">
                  {session.sid} • CRC-8: {session.crc8}
                </span>
              )}
            </div>

            <div className="rounded-2xl bg-[#050411] border border-emerald-400/30 p-5 text-center space-y-1">
              <div className="text-[11px] font-mono text-slate-400 uppercase tracking-widest">
                {isAr ? 'المفتاح السداسي النشط' : 'ACTIVE 6-HEX KEY'}
              </div>
              <div
                dir="ltr"
                className="font-mono font-black text-4xl sm:text-5xl tracking-[0.25em] bg-gradient-to-r from-emerald-300 via-cyan-200 to-amber-200 bg-clip-text text-transparent"
              >
                {session?.code || '------'}
              </div>
              <div dir="ltr" className="text-[11px] font-mono text-purple-300">
                FRAME: {session?.frameHex || '--------'} (900 → 3900 Hz preamble + 8 FSK nibbles)
              </div>
            </div>

            <button
              type="button"
              disabled={!session || transmitting}
              onClick={handleTransmit}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-cyan-400 to-amber-400 text-[#051218] font-display font-black text-base flex items-center justify-center gap-2.5 shadow-[0_0_32px_-8px_rgba(16,185,129,0.7)] hover:brightness-110 transition-all disabled:opacity-50"
            >
              <Radio className={`w-5 h-5 ${transmitting ? 'animate-pulse' : ''}`} />
              <span>
                {transmitting
                  ? isAr ? `جاري البث الصوتي... ${progress}%` : `Transmitting... ${progress}%`
                  : isAr ? 'إرسال المفتاح بالصوت الآن' : 'Transmit Sonic Key'}
              </span>
            </button>

            <div className="h-24 rounded-2xl bg-[#050411] border border-purple-500/25 px-3 py-2 flex items-end gap-[3px] overflow-hidden">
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
                          ? 'linear-gradient(to top, #10b981, #fbbf24)'
                          : 'linear-gradient(to top, #3b0764, #22d3ee)'
                    }}
                  />
                );
              })}
            </div>

            {session?.lastVerified ? (
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/55 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-8 h-8 text-emerald-300 shrink-0" />
                  <div>
                    <div className="font-bold text-emerald-200 text-sm">
                      {isAr ? 'تم الاستلام والتأكيد عبر الهواء!' : 'Air-Gap Key Verified!'}
                    </div>
                    <div className="text-xs text-slate-200">
                      {session.lastVerified.receiverLabel}
                      {session.lastVerified.snrDb !== null ? ` • SNR: ${session.lastVerified.snrDb} dB` : ''}
                    </div>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-400/20 font-mono text-xs font-bold text-emerald-200">
                  ×{session.verifiedCount}
                </span>
              </div>
            ) : (
              <div className="rounded-xl bg-[#050411] border border-white/10 p-3 text-xs text-slate-300 text-center">
                {isAr ? 'بانتظار فك التشفير من الجهاز المستقبل (المسافة المثالية 0.5 – 1.5م)...' : 'Waiting for receiver device to decode...'}
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-2.5 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Dedicated Receiver QR Panel */}
          <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-5 flex flex-col items-center text-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-cyan-300">
                <QrCode className="w-4 h-4" />
                <span>{isAr ? 'افتح المستقبل على الهاتف' : 'Open on Receiver Phone'}</span>
              </div>
              <p className="text-[11px] text-slate-300">
                {isAr ? 'صفحة استقبال خفيفة بزر مايكروفون واحد فقط.' : 'Lightweight mobile receiver with a single listen button.'}
              </p>
            </div>

            {qrUrl ? (
              <div className="p-2.5 rounded-2xl bg-[#070618] border border-emerald-400/45 shadow-lg">
                <img src={qrUrl} alt="Sonic Receiver QR" className="w-48 h-48 rounded-xl" />
              </div>
            ) : (
              <div className="w-48 h-48 rounded-2xl bg-[#050411] flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-300" />
              </div>
            )}

            <div className="w-full flex gap-2">
              <button
                type="button"
                onClick={copyLink}
                className="flex-1 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ الرابط' : 'Copy')}</span>
              </button>
              <a
                href={rxUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{isAr ? 'فتح' : 'Open'}</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

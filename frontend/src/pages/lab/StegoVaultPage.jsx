import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Lock,
  Unlock,
  Upload,
  Download,
  Sparkles,
  SlidersHorizontal,
  Loader2,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { playOmegaSfx } from '../../utils/omegaAudio';
import {
  generateSampleCoverDataUrl,
  hideSecretInImage,
  revealSecretFromDataUrl
} from '../../utils/stegoVault';

export function StegoVaultPage() {
  const { lang, isRTL } = useApp();
  const isAr = lang === 'ar';
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const [mode, setMode] = useState('hide'); // 'hide' | 'reveal'
  const [coverDataUrl, setCoverDataUrl] = useState('');
  const [coverName, setCoverName] = useState('');
  const [secretText, setSecretText] = useState('رسالة سرية مشفرة محلياً — CYBER SHIELD LAB 2026');
  const [passphrase, setPassphrase] = useState('Iraq2026!');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState(null);
  const [xraySplit, setXraySplit] = useState(50);

  const [revealDataUrl, setRevealDataUrl] = useState('');
  const [revealName, setRevealName] = useState('');
  const [revealPass, setRevealPass] = useState('');
  const [revealBusy, setRevealBusy] = useState(false);
  const [revealError, setRevealError] = useState('');
  const [revealOutput, setRevealOutput] = useState(null);

  const handleSelectCover = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverName(file.name);
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => setCoverDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleUseSample = () => {
    setCoverDataUrl(generateSampleCoverDataUrl());
    setCoverName('cyber-shield-cover-sample.png');
    setErrorMsg('');
    playOmegaSfx('click', false);
  };

  const handleHide = async () => {
    if (!coverDataUrl) {
      setErrorMsg(isAr ? 'ارفع صورة أولاً أو اضغط «صورة العرض الجاهزة».' : 'Upload an image or load the sample cover first.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await hideSecretInImage(coverDataUrl, secretText, passphrase);
      setResult(res);
      setXraySplit(50);
      playOmegaSfx('hardware_verified', false);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickRevealTest = () => {
    if (!result?.stegoDataUrl) return;
    setRevealDataUrl(result.stegoDataUrl);
    setRevealName('stego-vault-output.png');
    setRevealPass(passphrase);
    setRevealOutput(null);
    setRevealError('');
    setMode('reveal');
  };

  const handleSelectRevealFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRevealName(file.name);
    setRevealError('');
    setRevealOutput(null);
    const reader = new FileReader();
    reader.onload = () => setRevealDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleReveal = async () => {
    if (!revealDataUrl) {
      setRevealError(isAr ? 'ارفع صورة PNG مشفرة أولاً.' : 'Upload a stego PNG image first.');
      return;
    }
    setRevealBusy(true);
    setRevealError('');
    setRevealOutput(null);
    try {
      const res = await revealSecretFromDataUrl(revealDataUrl, revealPass);
      setRevealOutput(res);
      playOmegaSfx('match', false);
    } catch (err) {
      setRevealError(err.message);
      playOmegaSfx('impostor', false);
    } finally {
      setRevealBusy(false);
    }
  };

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 pb-8">
      {/* Standalone Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/cyber-shield-lab"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0920] border border-purple-500/35 hover:border-purple-400/70 text-xs font-bold text-slate-200 transition-colors"
        >
          <BackIcon className="w-4 h-4 text-purple-300" />
          <span>{isAr ? 'العودة إلى Cyber Shield Lab' : 'Back to Cyber Shield Lab'}</span>
        </Link>

        <div className="inline-flex rounded-xl bg-[#050411] border border-white/15 p-1">
          <button
            type="button"
            onClick={() => setMode('hide')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
              mode === 'hide' ? 'bg-purple-500 text-white' : 'text-slate-300'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{isAr ? 'إخفاء وتشفير' : 'Hide Secret'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('reveal')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
              mode === 'reveal' ? 'bg-cyan-400 text-[#070618]' : 'text-slate-300'
            }`}
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>{isAr ? 'كشف وفك التشفير' : 'Reveal Secret'}</span>
          </button>
        </div>
      </div>

      {/* Main Tool Workspace */}
      <section className="rounded-3xl bg-[#070618] border border-purple-500/40 p-5 sm:p-7 space-y-6 shadow-[0_20px_60px_-20px_rgba(168,85,247,0.35)]">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-purple-500/15 border border-purple-400/45 text-purple-300 flex items-center justify-center shrink-0">
            <EyeOff className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 text-[10px] font-bold">
                {isAr ? 'أداة متاحة ومستقلة' : 'AVAILABLE TOOL'}
              </span>
              <span dir="ltr" className="font-mono text-[10px] text-purple-300">Web Crypto AES-256-GCM • Local Only</span>
            </div>
            <h1 className="font-display font-black text-2xl sm:text-3xl text-white">
              {isAr ? 'خزنة إخفاء الأسرار بالصور (AES-256 Stego)' : 'AES-256 Image Stego Vault'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              {isAr
                ? 'تشفير حقيقي داخل المتصفح فقط (PBKDF2 100k + AES-256-GCM) وإخفاء داخل البت الأقل أهمية (LSB) بدون رفع صورتك إلى أي خادم.'
                : '100% client-side Web Crypto AES-256-GCM encryption + RGB LSB pixel embedding with an interactive X-Ray diff slider.'}
            </p>
          </div>
        </div>

        {mode === 'hide' ? (
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-[#0B0920] border border-purple-500/35 p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
                <label className="cursor-pointer flex-1 py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/20 text-xs font-bold flex items-center justify-center gap-2">
                  <Upload className="w-4 h-4 text-cyan-300" />
                  <span className="truncate">{coverName || (isAr ? 'ارفع صورة غلاف' : 'Upload Cover Image')}</span>
                  <input type="file" accept="image/*" onChange={handleSelectCover} className="hidden" />
                </label>
                <button
                  type="button"
                  onClick={handleUseSample}
                  className="py-2.5 px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isAr ? 'صورة العرض الجاهزة' : 'Demo Cover'}</span>
                </button>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'الرسالة السرية المراد إخفاؤها' : 'Secret Message'}</label>
                <textarea
                  rows={3}
                  value={secretText}
                  onChange={(e) => setSecretText(e.target.value)}
                  className="w-full rounded-xl bg-[#050411] border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'كلمة سر الخزنة (PBKDF2 + AES-256)' : 'Vault Passphrase'}</label>
                <input
                  dir="ltr"
                  type="text"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  className="w-full rounded-xl bg-[#050411] border border-white/15 px-3.5 py-2.5 font-mono text-sm text-amber-200 focus:outline-none focus:border-purple-400"
                />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleHide}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-500 to-amber-500 text-white font-display font-black text-sm flex items-center justify-center gap-2 disabled:opacity-45 hover:brightness-110 transition-all"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                <span>{isAr ? 'تشفير AES-256 وإخفاء داخل البكسلات' : 'Encrypt & Embed Inside Pixels'}</span>
              </button>

              {errorMsg && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-2.5 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Interactive X-Ray Slider */}
            <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-cyan-200 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>{isAr ? 'عدسة X-Ray (اسحب لمقارنة البكسلات)' : 'Interactive X-Ray Pixel Diff'}</span>
                </span>
                {result && (
                  <span dir="ltr" className="font-mono text-emerald-300 font-bold">
                    PSNR: {result.psnrDb} dB
                  </span>
                )}
              </div>

              {result ? (
                <>
                  <div className="relative rounded-2xl overflow-hidden border border-purple-500/40 select-none bg-[#050411]">
                    <img src={result.stegoDataUrl} alt="Stego Output" className="w-full h-auto block max-h-[290px] object-contain mx-auto" />
                    <div className="absolute inset-0 overflow-hidden pointer-events-none" style={{ clipPath: `inset(0 ${100 - xraySplit}% 0 0)` }}>
                      <img src={result.diffDataUrl} alt="X-Ray Map" className="w-full h-full object-contain bg-[#050411]" />
                    </div>
                    <div
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-0.5 bg-amber-300 shadow-[0_0_12px_#fde047] pointer-events-none"
                      style={{ left: `${xraySplit}%` }}
                    />
                    <span className="absolute top-2 start-2 px-2 py-0.5 rounded bg-[#050411]/90 border border-purple-400/50 text-[10px] font-mono text-amber-200">
                      X-RAY LSB MAP
                    </span>
                    <span className="absolute top-2 end-2 px-2 py-0.5 rounded bg-[#050411]/90 border border-cyan-400/50 text-[10px] font-mono text-cyan-200">
                      STEGO PNG
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={xraySplit}
                    onChange={(e) => setXraySplit(Number(e.target.value))}
                    className="w-full accent-purple-400"
                  />

                  <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
                    <div className="rounded-xl bg-[#050411] p-2">
                      <div className="text-slate-400 text-[10px]">Encrypted</div>
                      <div className="text-amber-200 font-bold">{result.payloadBytes} B</div>
                    </div>
                    <div className="rounded-xl bg-[#050411] p-2">
                      <div className="text-slate-400 text-[10px]">Changed Pixels</div>
                      <div className="text-purple-200 font-bold">{result.changedPct}%</div>
                    </div>
                    <div className="rounded-xl bg-[#050411] p-2">
                      <div className="text-slate-400 text-[10px]">Capacity</div>
                      <div className="text-cyan-200 font-bold">{Math.round(result.capacityBytes / 1024)} KB</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={result.stegoDataUrl}
                      download="CyberShieldLab-StegoVault.png"
                      className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isAr ? 'تحميل PNG' : 'Download PNG'}</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleQuickRevealTest}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Unlock className="w-4 h-4" />
                      <span>{isAr ? 'اختبار فك التشفير' : 'Test Reveal'}</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex-1 min-h-[220px] rounded-2xl bg-[#050411] border border-dashed border-purple-500/30 flex flex-col items-center justify-center text-center p-6 text-slate-400 text-xs gap-2">
                  {coverDataUrl ? (
                    <img src={coverDataUrl} alt="Cover preview" className="max-h-[200px] rounded-xl object-contain" />
                  ) : (
                    <>
                      <EyeOff className="w-8 h-8 text-purple-400/60" />
                      <span>{isAr ? 'ارفع صورة أو اضغط «صورة العرض الجاهزة» ثم ابدأ التشفير' : 'Upload a cover image or load the demo cover'}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-5 sm:p-6 space-y-4">
            <label className="cursor-pointer w-full py-3.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-dashed border-cyan-400/45 text-xs font-bold flex items-center justify-center gap-2">
              <Upload className="w-4 h-4 text-cyan-300" />
              <span>{revealName || (isAr ? 'ارفع صورة PNG تحتوي على خزنة CSO2' : 'Upload Stego PNG Image')}</span>
              <input type="file" accept="image/png,image/*" onChange={handleSelectRevealFile} className="hidden" />
            </label>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'كلمة سر فك التشفير' : 'Decryption Passphrase'}</label>
              <input
                dir="ltr"
                type="text"
                value={revealPass}
                onChange={(e) => setRevealPass(e.target.value)}
                placeholder="Iraq2026!"
                className="w-full rounded-xl bg-[#050411] border border-white/15 px-3.5 py-2.5 font-mono text-sm text-cyan-200 focus:outline-none focus:border-cyan-300"
              />
            </div>

            <button
              type="button"
              disabled={revealBusy}
              onClick={handleReveal}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white font-display font-black text-sm flex items-center justify-center gap-2 disabled:opacity-45"
            >
              {revealBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
              <span>{isAr ? 'استخراج وفك تشفير الرسالة' : 'Extract & Decrypt Secret'}</span>
            </button>

            {revealError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-3 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{revealError}</span>
              </div>
            )}

            {revealOutput && (
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>{isAr ? 'تم فك تشفير الرسالة بنجاح!' : 'Secret Decrypted Successfully'}</span>
                </div>
                <div className="rounded-xl bg-[#050411] border border-emerald-400/35 p-3.5 text-base font-bold text-white leading-relaxed">
                  {revealOutput.secretText}
                </div>
                <p dir="ltr" className="text-[10px] font-mono text-emerald-200/80">
                  CSO2 • AES-256-GCM • {revealOutput.payloadBytes} bytes extracted from {revealOutput.width}×{revealOutput.height}px
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

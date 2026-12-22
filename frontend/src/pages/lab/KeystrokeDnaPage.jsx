import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Fingerprint,
  ArrowRight,
  ArrowLeft,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Volume2,
  Square
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { playOmegaSfx } from '../../utils/omegaAudio';
import { speakAiText, stopAiSpeech } from '../../utils/aiVoice';

const DEFAULT_PHRASE = 'cyber shield iraq 2026';

function KeystrokeWaveCanvas({ baselineDwell = [], baselineFlight = [], attemptDwell = [], attemptFlight = [], verdict = '', isAr = true }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, Math.floor(rect.width));
    const h = 190;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#050411';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(168,85,247,0.16)';
    ctx.lineWidth = 1;
    for (let y = 32; y < h; y += 38) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const base = [...baselineDwell, ...baselineFlight];
    const att = [...attemptDwell, ...attemptFlight];
    const maxVal = Math.max(260, ...base, ...att);

    const drawSeries = (arr, color, fillRgba) => {
      if (arr.length < 2) return;
      const step = (w - 32) / Math.max(1, arr.length - 1);
      ctx.beginPath();
      arr.forEach((v, idx) => {
        const x = 16 + idx * step;
        const y = h - 22 - Math.min(1, v / maxVal) * (h - 46);
        if (idx === 0) ctx.moveTo(x, y);
        else {
          const prevX = 16 + (idx - 1) * step;
          const prevY = h - 22 - Math.min(1, arr[idx - 1] / maxVal) * (h - 46);
          const midX = (prevX + x) / 2;
          ctx.bezierCurveTo(midX, prevY, midX, y, x, y);
        }
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.lineTo(16 + (arr.length - 1) * step, h - 16);
      ctx.lineTo(16, h - 16);
      ctx.closePath();
      ctx.fillStyle = fillRgba;
      ctx.fill();
    };

    if (base.length) drawSeries(base, '#fbbf24', 'rgba(251,191,36,0.12)');
    if (att.length) {
      const attColor = verdict === 'match' ? '#34d399' : verdict === 'borderline' ? '#22d3ee' : '#fb7185';
      const attFill =
        verdict === 'match'
          ? 'rgba(52,211,153,0.14)'
          : verdict === 'borderline'
            ? 'rgba(34,211,238,0.12)'
            : 'rgba(251,113,133,0.14)';
      drawSeries(att, attColor, attFill);
    }

    if (!base.length && !att.length) {
      ctx.fillStyle = 'rgba(203,213,225,0.45)';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        isAr ? 'ابدأ بكتابة العبارة لتظهر موجة التوقيت الحيّة بالميلي ثانية' : 'Type the phrase to visualize live millisecond cadence waves',
        w / 2,
        h / 2
      );
    }
  }, [baselineDwell, baselineFlight, attemptDwell, attemptFlight, verdict, isAr]);

  return <canvas ref={canvasRef} className="w-full h-[190px] rounded-2xl border border-purple-500/30" />;
}

function useKeystrokeCapture() {
  const downMapRef = useRef(new Map());
  const lastUpRef = useRef(null);
  const dwellRef = useRef([]);
  const flightRef = useRef([]);

  const reset = useCallback(() => {
    downMapRef.current.clear();
    lastUpRef.current = null;
    dwellRef.current = [];
    flightRef.current = [];
  }, []);

  const onKeyDown = useCallback((e) => {
    if (e.repeat || (e.key.length > 1 && e.key !== ' ')) return;
    const now = performance.now();
    if (!downMapRef.current.has(e.code)) {
      downMapRef.current.set(e.code, now);
      if (lastUpRef.current !== null) {
        const flight = Math.max(0, Math.min(2500, now - lastUpRef.current));
        flightRef.current.push(Number(flight.toFixed(1)));
      }
    }
  }, []);

  const onKeyUp = useCallback((e) => {
    const start = downMapRef.current.get(e.code);
    if (start !== undefined) {
      const now = performance.now();
      const dwell = Math.max(5, Math.min(1800, now - start));
      dwellRef.current.push(Number(dwell.toFixed(1)));
      downMapRef.current.delete(e.code);
      lastUpRef.current = now;
    }
  }, []);

  const getTimings = useCallback(
    () => ({
      dwellMs: [...dwellRef.current],
      flightMs: [...flightRef.current]
    }),
    []
  );

  return { reset, onKeyDown, onKeyUp, getTimings };
}

export function KeystrokeDnaPage() {
  const { lang, isRTL } = useApp();
  const isAr = lang === 'ar';
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const [dnaPhrase, setDnaPhrase] = useState(DEFAULT_PHRASE);
  const [subjectLabel, setSubjectLabel] = useState('صاحب الجهاز');
  const [enrollInput, setEnrollInput] = useState('');
  const [enrollSamples, setEnrollSamples] = useState([]);
  const [dnaProfile, setDnaProfile] = useState(null);
  const [dnaBusy, setDnaBusy] = useState(false);
  const [dnaError, setDnaError] = useState('');
  const [challengerLabel, setChallengerLabel] = useState('المستخدم المختبَر');
  const [duelInput, setDuelInput] = useState('');
  const [duelResult, setDuelResult] = useState(null);
  const [lastAttemptWaves, setLastAttemptWaves] = useState({ dwellMs: [], flightMs: [] });
  const [speaking, setSpeaking] = useState(false);

  const enrollCap = useKeystrokeCapture();
  const duelCap = useKeystrokeCapture();

  useEffect(() => () => stopAiSpeech(), []);

  const handleRecordSample = () => {
    setDnaError('');
    const cleanTyped = enrollInput.trim().toLowerCase().replace(/\s+/g, ' ');
    const cleanTarget = dnaPhrase.trim().toLowerCase().replace(/\s+/g, ' ');
    if (cleanTyped !== cleanTarget) {
      setDnaError(isAr ? 'اكتب نفس العبارة بالضبط بدون أخطاء لتسجيل العينة.' : 'Type the exact phrase to record a sample.');
      return;
    }
    const timings = enrollCap.getTimings();
    if (timings.dwellMs.length < 4 || timings.flightMs.length < 3) {
      setDnaError(isAr ? 'اكتب العبارة يدوياً عبر لوحة المفاتيح (لا تستخدم النسخ واللصق).' : 'Please type manually without pasting.');
      return;
    }
    setEnrollSamples((prev) => [...prev, timings]);
    setEnrollInput('');
    enrollCap.reset();
    playOmegaSfx('click', false);
  };

  const handleEnrollProfile = async () => {
    setDnaBusy(true);
    setDnaError('');
    try {
      const res = await fetch('/api/omega/keystroke/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phrase: dnaPhrase, subjectLabel, samples: enrollSamples })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setDnaProfile(json.profile);
      setDuelResult(null);
      setLastAttemptWaves({ dwellMs: [], flightMs: [] });
      playOmegaSfx('match', false);
    } catch (err) {
      setDnaError(err.message);
    } finally {
      setDnaBusy(false);
    }
  };

  const handleRunDuel = async () => {
    if (!dnaProfile) return;
    setDnaBusy(true);
    setDnaError('');
    const timings = duelCap.getTimings();
    try {
      const res = await fetch('/api/omega/keystroke/duel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: dnaProfile,
          challengerLabel,
          typedText: duelInput,
          dwellMs: timings.dwellMs,
          flightMs: timings.flightMs
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setDuelResult(json.duel);
      setLastAttemptWaves(timings);
      playOmegaSfx(json.duel.verdict === 'match' ? 'match' : 'impostor', false);
      duelCap.reset();
      setDuelInput('');
    } catch (err) {
      setDnaError(err.message);
    } finally {
      setDnaBusy(false);
    }
  };

  const resetAll = () => {
    stopAiSpeech();
    setSpeaking(false);
    setEnrollSamples([]);
    setEnrollInput('');
    setDnaProfile(null);
    setDuelInput('');
    setDuelResult(null);
    setLastAttemptWaves({ dwellMs: [], flightMs: [] });
    setDnaError('');
    enrollCap.reset();
    duelCap.reset();
  };

  const getVerdictCopy = (duel) => {
    if (!duel) return '';
    if (duel.verdict === 'wrong_phrase') {
      return isAr ? 'العبارة المكتوبة لا تطابق النص المطلوب.' : 'The typed phrase did not match the enrolled text.';
    }
    if (duel.verdict === 'match') {
      return isAr
        ? `تطابق سلوكي قوي (${duel.similarityScore}%): إيقاع ضغط المفاتيح والانتقال بينها يطابق صاحب البصمة الأصلي.`
        : `Authentic rhythm match (${duel.similarityScore}%): dwell and flight cadence match the enrolled typist.`;
    }
    if (duel.verdict === 'borderline') {
      return isAr
        ? `تشابه متوسط (${duel.similarityScore}%): نفس النص مع اختلاف ملحوظ في الإيقاع — يُنصح بتحقق إضافي.`
        : `Borderline similarity (${duel.similarityScore}%): noticeable cadence drift detected.`;
    }
    return isAr
      ? `تم رصد منتَحل! رغم كتابة نفس الأحرف بالضبط، كشف إيقاع الأصابع اختلافاً واضحاً (تشابه ${duel.similarityScore}% وخطر انتحال ${duel.impostorRisk}%).`
      : `Impostor detected! Exact text typed, yet keystroke cadence deviated sharply (${duel.similarityScore}% match, ${duel.impostorRisk}% risk).`;
  };

  const toggleSpeak = (text) => {
    if (speaking) {
      stopAiSpeech();
      setSpeaking(false);
      return;
    }
    speakAiText(text, isAr ? 'ar' : 'en', {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false)
    });
  };

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 pb-8">
      {/* Standalone Tool Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/cyber-shield-lab"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0920] border border-purple-500/35 hover:border-amber-400/60 text-xs font-bold text-slate-200 transition-colors"
        >
          <BackIcon className="w-4 h-4 text-amber-300" />
          <span>{isAr ? 'العودة إلى Cyber Shield Lab' : 'Back to Cyber Shield Lab'}</span>
        </Link>
        <button
          type="button"
          onClick={resetAll}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isAr ? 'إعادة التجربة' : 'Reset'}</span>
        </button>
      </div>

      {/* Main Tool Workspace */}
      <section className="rounded-3xl bg-[#070618] border border-amber-400/35 p-5 sm:p-7 space-y-6 shadow-[0_20px_60px_-20px_rgba(245,158,11,0.28)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/45 text-amber-300 flex items-center justify-center shrink-0">
              <Fingerprint className="w-7 h-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 text-[10px] font-bold">
                  {isAr ? 'أداة متاحة ومستقلة' : 'AVAILABLE TOOL'}
                </span>
                <span dir="ltr" className="font-mono text-[10px] text-amber-300">Dwell / Flight • Z-Score</span>
              </div>
              <h1 className="font-display font-black text-2xl sm:text-3xl text-white">
                {isAr ? 'بصمة الأصابع الحركية (Keystroke DNA)' : 'Keystroke DNA Analyzer'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                {isAr
                  ? 'يقيس هذا المحرك زمن الضغط على كل مفتاح (Dwell) وزمن الانتقال بين المفاتيح (Flight) بالميلي ثانية لبناء بصمة سلوكية تكشف المنتحل حتى مع نفس النص.'
                  : 'Measures real millisecond key Dwell and Flight timings to build a behavioral cadence signature and detect impostors.'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-5">
          {/* Step 1: Enroll */}
          <div className="rounded-2xl bg-[#0B0920] border border-amber-400/35 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold tracking-wider text-amber-300 uppercase">
                {isAr ? 'الخطوة 1 • تسجيل بصمة صاحب الجهاز' : 'Step 1 • Enroll Baseline'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-200 font-mono text-xs font-bold">
                {enrollSamples.length} / 3
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'اسم صاحب الجهاز' : 'Subject Name'}</label>
                <input
                  value={subjectLabel}
                  onChange={(e) => setSubjectLabel(e.target.value)}
                  disabled={Boolean(dnaProfile)}
                  className="w-full rounded-xl bg-[#050411] border border-white/15 px-3 py-2 text-sm text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'العبارة الاختبارية' : 'Enrollment Phrase'}</label>
                <input
                  dir="ltr"
                  value={dnaPhrase}
                  onChange={(e) => setDnaPhrase(e.target.value)}
                  disabled={enrollSamples.length > 0 || Boolean(dnaProfile)}
                  className="w-full rounded-xl bg-[#050411] border border-white/15 px-3 py-2 text-sm font-mono text-amber-200 disabled:opacity-60"
                />
              </div>
            </div>

            {!dnaProfile ? (
              <>
                <div className="space-y-2">
                  <div className="text-xs text-slate-300">
                    {isAr ? 'اكتب العبارة التالية بإيقاعك الطبيعي (3 مرات):' : 'Type this phrase naturally (3 times):'}
                    <span dir="ltr" className="ms-2 px-2 py-0.5 rounded bg-purple-500/20 border border-purple-400/35 font-mono text-amber-200">
                      {dnaPhrase}
                    </span>
                  </div>
                  <input
                    dir="ltr"
                    type="text"
                    value={enrollInput}
                    onKeyDown={(e) => {
                      enrollCap.onKeyDown(e);
                      if (e.key === 'Enter') handleRecordSample();
                    }}
                    onKeyUp={enrollCap.onKeyUp}
                    onChange={(e) => setEnrollInput(e.target.value)}
                    onPaste={(e) => e.preventDefault()}
                    placeholder={dnaPhrase}
                    className="w-full rounded-xl bg-[#050411] border border-amber-400/45 px-4 py-3 font-mono text-sm text-white focus:outline-none focus:border-amber-300"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleRecordSample}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/50 text-amber-200 text-xs font-bold transition-colors"
                  >
                    {isAr ? `تسجيل العينة #${enrollSamples.length + 1}` : `Capture Sample #${enrollSamples.length + 1}`}
                  </button>
                  <button
                    type="button"
                    disabled={enrollSamples.length < 2 || dnaBusy}
                    onClick={handleEnrollProfile}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-purple-600 text-[#070618] font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    {dnaBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>{isAr ? 'بناء البصمة الحركية' : 'Build DNA Profile'}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/45 p-4 space-y-2">
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>{isAr ? `تم حفظ بصمة ${dnaProfile.subjectLabel} بنجاح!` : `${dnaProfile.subjectLabel} DNA Enrolled`}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs pt-1">
                  <div className="rounded-xl bg-[#050411] p-2">
                    <div className="text-slate-400 text-[10px]">Dwell Avg</div>
                    <div className="text-amber-200 font-bold">{dnaProfile.avgDwellMs} ms</div>
                  </div>
                  <div className="rounded-xl bg-[#050411] p-2">
                    <div className="text-slate-400 text-[10px]">Flight Avg</div>
                    <div className="text-cyan-200 font-bold">{dnaProfile.avgFlightMs} ms</div>
                  </div>
                  <div className="rounded-xl bg-[#050411] p-2">
                    <div className="text-slate-400 text-[10px]">Samples</div>
                    <div className="text-emerald-200 font-bold">{dnaProfile.samplesCount}</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Verify */}
          <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold tracking-wider text-cyan-300 uppercase">
                {isAr ? 'الخطوة 2 • اختبار التحقق وكشف المنتحل' : 'Step 2 • Identity Verification Duel'}
              </span>
              <span className="text-[11px] text-slate-400">{isAr ? 'النسخ معطّل' : 'No Paste'}</span>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'اسم المختبَر الآن' : 'Challenger Name'}</label>
              <input
                value={challengerLabel}
                onChange={(e) => setChallengerLabel(e.target.value)}
                disabled={!dnaProfile}
                className="w-full rounded-xl bg-[#050411] border border-white/15 px-3 py-2 text-sm text-white disabled:opacity-50"
              />
            </div>

            <input
              dir="ltr"
              type="text"
              disabled={!dnaProfile}
              value={duelInput}
              onKeyDown={(e) => {
                duelCap.onKeyDown(e);
                if (e.key === 'Enter' && dnaProfile) handleRunDuel();
              }}
              onKeyUp={duelCap.onKeyUp}
              onChange={(e) => setDuelInput(e.target.value)}
              onPaste={(e) => e.preventDefault()}
              placeholder={dnaProfile ? dnaPhrase : isAr ? 'سجّل البصمة في الخطوة 1 أولاً...' : 'Complete Step 1 first...'}
              className="w-full rounded-xl bg-[#050411] border border-cyan-400/45 px-4 py-3 font-mono text-sm text-white focus:outline-none focus:border-cyan-300 disabled:opacity-45"
            />

            <button
              type="button"
              disabled={!dnaProfile || duelInput.trim().length < 5 || dnaBusy}
              onClick={handleRunDuel}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-500 to-purple-600 text-white font-display font-black text-sm flex items-center justify-center gap-2 disabled:opacity-40 hover:brightness-110 transition-all"
            >
              {dnaBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{isAr ? 'تحقق من الهوية الآن' : 'Verify Identity Now'}</span>
            </button>

            {dnaError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-2.5 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{dnaError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Dual-Wave Canvas & Results */}
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="font-bold">
              {isAr ? 'مقارنة موجات التوقيت الحية (ذهبي = الأصل، متلوّن = المختبَر)' : 'Live Timing Waveform (Gold = Baseline)'}
            </span>
            {duelResult && (
              <button
                type="button"
                onClick={() => toggleSpeak(getVerdictCopy(duelResult))}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-purple-500/20 border border-purple-400/40 text-purple-200 hover:bg-purple-500/30"
              >
                {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{isAr ? 'قراءة النتيجة بالصوت' : 'Read Verdict'}</span>
              </button>
            )}
          </div>

          <KeystrokeWaveCanvas
            baselineDwell={dnaProfile?.dwellMean || []}
            baselineFlight={dnaProfile?.flightMean || []}
            attemptDwell={lastAttemptWaves.dwellMs}
            attemptFlight={lastAttemptWaves.flightMs}
            verdict={duelResult?.verdict || ''}
            isAr={isAr}
          />

          {duelResult && (
            <div
              className={`rounded-2xl border p-5 space-y-3 ${
                duelResult.verdict === 'match'
                  ? 'bg-emerald-500/15 border-emerald-400/50'
                  : duelResult.verdict === 'borderline'
                    ? 'bg-amber-500/15 border-amber-400/50'
                    : 'bg-rose-500/15 border-rose-400/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display font-black text-lg text-white">
                  {duelResult.verdict === 'match' ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-300" />
                  ) : (
                    <AlertTriangle className="w-6 h-6 text-rose-300" />
                  )}
                  <span>
                    {duelResult.verdict === 'match'
                      ? isAr ? 'هوية موثّقة ✓' : 'AUTHENTIC MATCH'
                      : duelResult.verdict === 'borderline'
                        ? isAr ? 'تشابه متوسط' : 'BORDERLINE'
                        : isAr ? 'تم كشف المنتحل!' : 'IMPOSTOR DETECTED'}
                  </span>
                </div>
                <span dir="ltr" className="font-mono text-2xl font-black text-white">
                  {duelResult.similarityScore}%
                </span>
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">{getVerdictCopy(duelResult)}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono text-xs pt-1">
                <div className="rounded-xl bg-[#050411] p-2.5">
                  <div className="text-slate-400 text-[10px]">Dwell Match</div>
                  <div className="text-amber-200 font-bold">{duelResult.dwellSimilarity}%</div>
                </div>
                <div className="rounded-xl bg-[#050411] p-2.5">
                  <div className="text-slate-400 text-[10px]">Flight Match</div>
                  <div className="text-cyan-200 font-bold">{duelResult.flightSimilarity}%</div>
                </div>
                <div className="rounded-xl bg-[#050411] p-2.5">
                  <div className="text-slate-400 text-[10px]">Cosine Rhythm</div>
                  <div className="text-purple-200 font-bold">{duelResult.rhythmCosine}</div>
                </div>
                <div className="rounded-xl bg-[#050411] p-2.5">
                  <div className="text-slate-400 text-[10px]">Weighted Z-Score</div>
                  <div className="text-rose-200 font-bold">{duelResult.weightedZ}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

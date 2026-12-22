import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Square,
  Sparkles,
  Keyboard,
  Smartphone,
  Activity,
  ShieldCheck,
  ShieldAlert,
  Download,
  FileText,
  Trophy,
  Info
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { playOmegaSfx } from '../../utils/omegaAudio';
import { speakAiText, stopAiSpeech } from '../../utils/aiVoice';
import { downloadJsonReport, downloadTextReport } from '../../utils/downloadReport';

const DEFAULT_PHRASE = 'cyber shield iraq 2026';
const PRESET_PHRASES = [
  'cyber shield iraq 2026',
  'درع العراق السيبراني',
  'al mustaqbal security'
];

function isArabicText(s = '') {
  return /[\u0600-\u06FF]/.test(String(s || ''));
}

const IGNORED_KEYS = new Set([
  'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock',
  'Tab', 'Escape', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete', 'ContextMenu'
]);

function normalizeText(raw = '') {
  return String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

// 1) Animated Biometric Match Score Ring
function MatchScoreRing({ score = 0, verdict = '' }) {
  const r = 46;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, Number(score) || 0));
  const offset = circ - (pct / 100) * circ;
  const stroke =
    verdict === 'match' ? '#34d399' : verdict === 'borderline' ? '#fbbf24' : '#fb7185';
  const glow =
    verdict === 'match'
      ? 'drop-shadow(0 0 12px rgba(52,211,153,0.65))'
      : verdict === 'borderline'
        ? 'drop-shadow(0 0 12px rgba(251,191,36,0.6))'
        : 'drop-shadow(0 0 12px rgba(251,113,133,0.65))';

  return (
    <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
      <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90" style={{ filter: glow }}>
        <circle cx="56" cy="56" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="9" />
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 650ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span dir="ltr" className="font-mono font-black text-2xl text-white">{pct}%</span>
        <span className="text-[9px] font-mono tracking-widest uppercase text-slate-400">MATCH</span>
      </div>
    </div>
  );
}

// 2) Dual-Wave Live Timing Canvas
function KeystrokeWaveCanvas({
  baselineDwell = [],
  baselineFlight = [],
  attemptDwell = [],
  attemptFlight = [],
  liveDwell = [],
  liveFlight = [],
  verdict = '',
  isAr = true
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, Math.floor(rect.width));
    const h = 200;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#050411';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(168,85,247,0.14)';
    ctx.lineWidth = 1;
    for (let y = 32; y < h; y += 38) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const base = [...baselineDwell, ...baselineFlight];
    const att = [...attemptDwell, ...attemptFlight];
    const live = [...liveDwell, ...liveFlight];
    const maxVal = Math.max(240, ...base, ...att, ...live);

    const drawSeries = (arr, color, fillRgba, dashed = false) => {
      if (arr.length < 2) return;
      const step = (w - 32) / Math.max(1, arr.length - 1);
      ctx.save();
      if (dashed) ctx.setLineDash([5, 4]);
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
      ctx.setLineDash([]);

      if (!dashed) {
        ctx.lineTo(16 + (arr.length - 1) * step, h - 16);
        ctx.lineTo(16, h - 16);
        ctx.closePath();
        ctx.fillStyle = fillRgba;
        ctx.fill();
      }
      ctx.restore();
    };

    if (base.length) drawSeries(base, '#fbbf24', 'rgba(251,191,36,0.14)');
    if (att.length) {
      const attColor = verdict === 'match' ? '#34d399' : verdict === 'borderline' ? '#fbbf24' : '#fb7185';
      const attFill =
        verdict === 'match'
          ? 'rgba(52,211,153,0.14)'
          : verdict === 'borderline'
            ? 'rgba(251,191,36,0.12)'
            : 'rgba(251,113,133,0.16)';
      drawSeries(att, attColor, attFill);
    } else if (live.length >= 2) {
      drawSeries(live, '#22d3ee', 'rgba(34,211,238,0.12)', base.length > 0);
    }

    if (!base.length && !att.length && live.length < 2) {
      ctx.fillStyle = 'rgba(203,213,225,0.48)';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        isAr ? 'ابدأ بالكتابة لتظهر موجات إيقاع أصابعك الحيّة بالميلي ثانية' : 'Start typing to watch live millisecond cadence waves',
        w / 2,
        h / 2
      );
    }
  }, [baselineDwell, baselineFlight, attemptDwell, attemptFlight, liveDwell, liveFlight, verdict, isAr]);

  return <canvas ref={canvasRef} className="w-full h-[200px] rounded-2xl border border-purple-500/30" />;
}

// 3) Live Character-by-Character Phrase Guide (supports both English LTR and Arabic RTL cleanly)
function PhraseTracker({ target = '', typed = '' }) {
  const rtlPhrase = isArabicText(target);
  return (
    <div
      dir={rtlPhrase ? 'rtl' : 'ltr'}
      className="rounded-xl bg-[#050411] border border-white/10 px-3.5 py-2.5 font-mono text-sm sm:text-base tracking-wide flex flex-wrap gap-y-1"
    >
      {Array.from(target).map((ch, idx) => {
        const typedCh = Array.from(typed)[idx];
        const isCurrent = idx === Array.from(typed).length;
        const ok = typedCh !== undefined && typedCh.toLowerCase() === ch.toLowerCase();
        const bad = typedCh !== undefined && !ok;
        const displayCh = ch === ' ' ? '·' : ch;
        return (
          <span
            key={idx}
            className={`px-[1px] rounded transition-colors ${
              ok
                ? 'text-emerald-300 bg-emerald-500/15'
                : bad
                  ? 'text-rose-200 bg-rose-500/35'
                  : isCurrent
                    ? 'text-amber-200 underline decoration-amber-400 decoration-2 underline-offset-4'
                    : 'text-slate-500'
            }`}
          >
            {displayCh}
          </span>
        );
      })}
    </div>
  );
}

// 4) Unified Hardware Keyboard + Mobile Touch Keystroke Capturer (fixes Backspace & Unidentified!)
function useKeystrokeCapture() {
  const downMapRef = useRef(new Map());
  const lastUpRef = useRef(null);
  const lastInputTsRef = useRef(null);
  const dwellRef = useRef([]);
  const flightRef = useRef([]);
  const prevLenRef = useRef(0);
  const touchDetectedRef = useRef(false);
  const recentKeysRef = useRef([]);

  const [snapshot, setSnapshot] = useState({ dwellCount: 0, flightCount: 0, lastDwell: null, lastFlight: null, mode: 'keyboard', recent: [] });

  const emitSnapshot = useCallback(() => {
    const d = dwellRef.current;
    const f = flightRef.current;
    setSnapshot({
      dwellCount: d.length,
      flightCount: f.length,
      lastDwell: d.length ? d[d.length - 1] : null,
      lastFlight: f.length ? f[f.length - 1] : null,
      mode: touchDetectedRef.current || (f.length >= 3 && d.length < 2) ? 'touch' : 'keyboard',
      recent: [...recentKeysRef.current].slice(-8)
    });
  }, []);

  const reset = useCallback(() => {
    downMapRef.current.clear();
    lastUpRef.current = null;
    lastInputTsRef.current = null;
    dwellRef.current = [];
    flightRef.current = [];
    prevLenRef.current = 0;
    touchDetectedRef.current = false;
    recentKeysRef.current = [];
    setSnapshot({ dwellCount: 0, flightCount: 0, lastDwell: null, lastFlight: null, mode: 'keyboard', recent: [] });
  }, []);

  const onKeyDown = useCallback((e) => {
    if (e.repeat) return;
    const now = performance.now();

    if (e.key === 'Backspace') {
      if (dwellRef.current.length) dwellRef.current.pop();
      if (flightRef.current.length) flightRef.current.pop();
      if (recentKeysRef.current.length) recentKeysRef.current.pop();
      emitSnapshot();
      return;
    }

    if (IGNORED_KEYS.has(e.key)) return;

    // Android / Mobile virtual keyboard often emits e.key === 'Unidentified' with empty e.code
    if (e.key === 'Unidentified' || (!e.code && e.key.length > 1)) {
      touchDetectedRef.current = true;
      return;
    }

    const token = e.code || e.key;
    if (!downMapRef.current.has(token)) {
      downMapRef.current.set(token, { time: now, label: e.key === ' ' ? 'SPACE' : e.key });
      if (lastUpRef.current !== null) {
        const flight = Math.max(0, Math.min(2500, now - lastUpRef.current));
        flightRef.current.push(Number(flight.toFixed(1)));
      }
    }
  }, [emitSnapshot]);

  const onKeyUp = useCallback((e) => {
    const token = e.code || e.key;
    const entry = downMapRef.current.get(token);
    if (entry !== undefined) {
      const now = performance.now();
      const dwell = Math.max(8, Math.min(1800, now - entry.time));
      dwellRef.current.push(Number(dwell.toFixed(1)));
      downMapRef.current.delete(token);
      lastUpRef.current = now;
      recentKeysRef.current.push({
        label: entry.label,
        dwell: Math.round(dwell),
        flight: flightRef.current.length ? Math.round(flightRef.current[flightRef.current.length - 1]) : null
      });
      emitSnapshot();
    }
  }, [emitSnapshot]);

  // Fallback for mobile touch keyboards where keydown/keyup lack real key codes
  const onTextChange = useCallback((newVal) => {
    const now = performance.now();
    const prevLen = prevLenRef.current;
    prevLenRef.current = newVal.length;

    if (newVal.length === 0) {
      reset();
      return;
    }

    // Only trigger touch fallback when NO real hardware keydown/keyup events are active (avoids rollover false positives!)
    const noHardwareKeysActive = downMapRef.current.size === 0 && dwellRef.current.length === 0;
    if (newVal.length > prevLen && (touchDetectedRef.current || (noHardwareKeysActive && newVal.length >= 3))) {
      touchDetectedRef.current = true;
      if (lastInputTsRef.current !== null) {
        const dt = Math.max(15, Math.min(2500, now - lastInputTsRef.current));
        flightRef.current.push(Number(dt.toFixed(1)));
        recentKeysRef.current.push({
          label: newVal[newVal.length - 1] === ' ' ? 'SPACE' : newVal[newVal.length - 1],
          dwell: null,
          flight: Math.round(dt)
        });
      }
      lastInputTsRef.current = now;
      emitSnapshot();
    } else if (newVal.length < prevLen && touchDetectedRef.current) {
      if (flightRef.current.length) flightRef.current.pop();
      if (recentKeysRef.current.length) recentKeysRef.current.pop();
      lastInputTsRef.current = now;
      emitSnapshot();
    } else {
      lastInputTsRef.current = now;
    }
  }, [emitSnapshot, reset]);

  const flushHeldKeys = useCallback(() => {
    const now = performance.now();
    for (const [token, entry] of downMapRef.current.entries()) {
      const dwell = Math.max(8, Math.min(1800, now - entry.time));
      dwellRef.current.push(Number(dwell.toFixed(1)));
      downMapRef.current.delete(token);
      lastUpRef.current = now;
    }
  }, []);

  const getTimings = useCallback(() => {
    flushHeldKeys();
    const dwellMs = [...dwellRef.current];
    const flightMs = [...flightRef.current];
    const mode = touchDetectedRef.current || dwellMs.length < 3 ? 'touch' : 'keyboard';
    return { dwellMs, flightMs, mode };
  }, [flushHeldKeys]);

  const getLiveArrays = useCallback(() => ({
    dwellMs: [...dwellRef.current],
    flightMs: [...flightRef.current]
  }), []);

  return { reset, onKeyDown, onKeyUp, onTextChange, getTimings, getLiveArrays, snapshot };
}

export function KeystrokeDnaPage() {
  const { lang, isRTL } = useApp();
  const isAr = lang === 'ar';
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const [modeTab, setModeTab] = useState('duel'); // 'duel' | 'monitor'
  const [dnaPhrase, setDnaPhrase] = useState(DEFAULT_PHRASE);
  const [subjectLabel, setSubjectLabel] = useState('صاحب الجهاز');
  const [enrollInput, setEnrollInput] = useState('');
  const [enrollSamples, setEnrollSamples] = useState([]);
  const [enrollModeDetected, setEnrollModeDetected] = useState('keyboard');
  const [dnaProfile, setDnaProfile] = useState(null);
  const [dnaBusy, setDnaBusy] = useState(false);
  const [enrollError, setEnrollError] = useState('');
  const [duelError, setDuelError] = useState('');

  const [challengerLabel, setChallengerLabel] = useState('المتحدّي #1');
  const [duelInput, setDuelInput] = useState('');
  const [duelResult, setDuelResult] = useState(null);
  const [duelHistory, setDuelHistory] = useState([]);
  const [lastAttemptWaves, setLastAttemptWaves] = useState({ dwellMs: [], flightMs: [] });
  const [speaking, setSpeaking] = useState(false);
  const [showExplainer, setShowExplainer] = useState(true);

  // Continuous Free-Text Cadence Monitor state
  const [freeText, setFreeText] = useState('');
  const [freeStats, setFreeStats] = useState({ intervals: [], baselineAvg: null, currentAvg: null, driftPct: 0, wpm: 0, status: 'learning' });
  const freeLastTsRef = useRef(null);

  const enrollCap = useKeystrokeCapture();
  const duelCap = useKeystrokeCapture();

  useEffect(() => () => stopAiSpeech(), []);

  const submitEnrollSamplesToBackend = async (samplesList, timingMode) => {
    setDnaBusy(true);
    setEnrollError('');
    try {
      const res = await fetch('/api/omega/keystroke/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phrase: dnaPhrase,
          subjectLabel: subjectLabel.trim() || 'Subject A',
          samples: samplesList,
          timingMode
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setDnaProfile(json.profile);
      setDuelResult(null);
      setLastAttemptWaves({ dwellMs: [], flightMs: [] });
      playOmegaSfx('match', false);
    } catch (err) {
      setEnrollError(err.message);
    } finally {
      setDnaBusy(false);
    }
  };

  const handleRecordSample = async () => {
    setEnrollError('');
    const cleanTyped = normalizeText(enrollInput);
    const cleanTarget = normalizeText(dnaPhrase);
    if (cleanTyped !== cleanTarget) {
      setEnrollError(
        isAr
          ? 'العبارة غير مطابقة — راجع الحروف الملوّنة بالأحمر بالأعلى ثم حاول مرة أخرى.'
          : 'Phrase mismatch — check the red highlighted characters above and try again.'
      );
      return;
    }

    const timings = enrollCap.getTimings();
    if (timings.flightMs.length < 3) {
      setEnrollError(
        isAr
          ? 'لم يتم التقاط إيقاع كافٍ — اكتب العبارة يدوياً حرفاً بحرف (لا تستخدم اللصق أو الإكمال التلقائي).'
          : 'Not enough timing captured — please type manually without paste or autocomplete.'
      );
      return;
    }

    const effectiveMode = timings.mode === 'touch' || enrollModeDetected === 'touch' ? 'touch' : 'keyboard';
    setEnrollModeDetected(effectiveMode);

    const updated = [...enrollSamples, { dwellMs: timings.dwellMs, flightMs: timings.flightMs }];
    setEnrollSamples(updated);
    setEnrollInput('');
    enrollCap.reset();
    playOmegaSfx('click', false);

    // Auto-build DNA Profile right after Sample #3 for effortless stage flow!
    if (updated.length >= 3) {
      await submitEnrollSamplesToBackend(updated, effectiveMode);
    }
  };

  const handleRunDuel = async () => {
    if (!dnaProfile) return;
    setDuelError('');
    const typedSnapshot = duelInput;
    if (typedSnapshot.trim().length < 4) {
      setDuelError(isAr ? 'اكتب العبارة كاملة أولاً ثم اضغط التحقق.' : 'Please type the phrase first.');
      return;
    }

    setDnaBusy(true);
    const timings = duelCap.getTimings();
    try {
      const res = await fetch('/api/omega/keystroke/duel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: dnaProfile,
          challengerLabel: challengerLabel.trim() || 'Challenger',
          typedText: typedSnapshot,
          dwellMs: timings.dwellMs,
          flightMs: timings.flightMs
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setDuelResult(json.duel);
      setDuelHistory((prev) => [json.duel, ...prev].slice(0, 8));
      setLastAttemptWaves({ dwellMs: timings.dwellMs, flightMs: timings.flightMs });
      playOmegaSfx(json.duel.verdict === 'match' ? 'match' : 'impostor', false);
      duelCap.reset();
      setDuelInput('');
      setChallengerLabel((prev) => {
        const m = /^المتحدّي #(\d+)$/.exec(prev);
        return m ? `المتحدّي #${Number(m[1]) + 1}` : prev;
      });
    } catch (err) {
      setDuelError(err.message);
    } finally {
      setDnaBusy(false);
    }
  };

  const resetAll = () => {
    stopAiSpeech();
    setSpeaking(false);
    setEnrollSamples([]);
    setEnrollInput('');
    setEnrollModeDetected('keyboard');
    setDnaProfile(null);
    setDuelInput('');
    setDuelResult(null);
    setDuelHistory([]);
    setLastAttemptWaves({ dwellMs: [], flightMs: [] });
    setEnrollError('');
    setDuelError('');
    enrollCap.reset();
    duelCap.reset();
  };

  // Continuous Free-Text Cadence Monitor handler
  const handleFreeTextChange = (e) => {
    const val = e.target.value;
    const now = performance.now();
    setFreeText(val);

    if (!val.length) {
      freeLastTsRef.current = null;
      setFreeStats({ intervals: [], baselineAvg: null, currentAvg: null, driftPct: 0, wpm: 0, status: 'learning' });
      return;
    }

    if (freeLastTsRef.current !== null && val.length > freeText.length) {
      const dt = Math.max(25, Math.min(1800, now - freeLastTsRef.current));
      setFreeStats((prev) => {
        const intervals = [...prev.intervals, dt].slice(-40);
        const baselineSlice = intervals.slice(0, Math.min(12, intervals.length));
        const recentSlice = intervals.slice(-8);
        const avg = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
        const baselineAvg = intervals.length >= 12 ? Math.round(avg(baselineSlice)) : null;
        const currentAvg = Math.round(avg(recentSlice));
        const wpm = currentAvg > 0 ? Math.round(60000 / (currentAvg * 5)) : 0;
        const driftPct = baselineAvg ? Math.round((Math.abs(currentAvg - baselineAvg) / baselineAvg) * 100) : 0;
        const status =
          !baselineAvg
            ? 'learning'
            : driftPct >= 42
              ? 'anomaly'
              : driftPct >= 24
                ? 'drift'
                : 'stable';
        return { intervals, baselineAvg, currentAvg, driftPct, wpm, status };
      });
    }
    freeLastTsRef.current = now;
  };

  const getVerdictCopy = (duel) => {
    if (!duel) return '';
    if (duel.verdict === 'wrong_phrase') {
      return isAr ? 'النص المكتوب لا يطابق العبارة المسجلة أصلاً.' : 'The typed phrase did not match the enrolled text.';
    }
    if (duel.verdict === 'match') {
      return isAr
        ? `هوية متطابقة بنسبة ${duel.similarityScore}%! إيقاع الأصابع يطابق صاحب البصمة الأصلي (${duel.baselineLabel}).`
        : `Authentic match (${duel.similarityScore}%)! Typing rhythm matches ${duel.baselineLabel}.`;
    }
    if (duel.verdict === 'borderline') {
      return isAr
        ? `منطقة رمادية (${duel.similarityScore}%): نفس الكلمات لكن إيقاع الأصابع متغير عن البصمة الأصلية.`
        : `Borderline match (${duel.similarityScore}%): noticeable rhythm drift from baseline.`;
    }
    return isAr
      ? `صادوه منتحل! حتى لو كتب نفس الحروف بالضبط، إيقاع أصابعه فضحه بتشابه ${duel.similarityScore}% فقط وخطر انتحال ${duel.impostorRisk}%.`
      : `IMPOSTOR CAUGHT! Exact phrase typed, yet cadence betrayed them (${duel.similarityScore}% match, ${duel.impostorRisk}% risk).`;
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

  const activeLiveWaves = useMemo(() => {
    return dnaProfile ? duelCap.getLiveArrays() : enrollCap.getLiveArrays();
  }, [dnaProfile, duelCap.snapshot, enrollCap.snapshot]); // eslint-disable-line react-hooks/exhaustive-deps

  const exportDuelReport = () => {
    if (!duelResult) return;
    const txt = [
      'CYBER SHIELD LAB — KEYSTROKE DNA VERIFICATION REPORT',
      `Duel ID: ${duelResult.id}`,
      `Baseline Subject: ${duelResult.baselineLabel}`,
      `Challenger: ${duelResult.challengerLabel}`,
      `Timing Mode: ${duelResult.timingMode}`,
      `Verdict: ${duelResult.verdict.toUpperCase()}`,
      `Similarity Score: ${duelResult.similarityScore}%`,
      `Impostor Risk: ${duelResult.impostorRisk}%`,
      `Dwell Similarity: ${duelResult.dwellSimilarity ?? 'N/A (touch)'}%`,
      `Flight Similarity: ${duelResult.flightSimilarity}%`,
      `Cosine Rhythm: ${duelResult.rhythmCosine}`,
      `Weighted Z-Score: ${duelResult.weightedZ}`,
      `Timestamp: ${duelResult.timestamp}`
    ].join('\n');
    downloadTextReport(`KeystrokeDNA-${duelResult.id}.txt`, txt);
  };

  const deltasToShow = duelResult?.dwellDeltas?.length
    ? duelResult.dwellDeltas
    : duelResult?.flightDeltas || [];

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 pb-10">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/cyber-shield-lab"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0920] border border-purple-500/35 hover:border-amber-400/60 text-xs font-bold text-slate-200 transition-colors"
        >
          <BackIcon className="w-4 h-4 text-amber-300" />
          <span>{isAr ? 'العودة إلى Cyber Shield Lab' : 'Back to Cyber Shield Lab'}</span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowExplainer((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/40 text-xs font-semibold text-purple-200"
          >
            <Info className="w-3.5 h-3.5" />
            <span>{showExplainer ? (isAr ? 'إخفاء الشرح المصوّر' : 'Hide Guide') : (isAr ? 'كيف تشتغل؟' : 'How it works')}</span>
          </button>
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isAr ? 'إعادة التجربة' : 'Reset'}</span>
          </button>
        </div>
      </div>

      {/* CINEMATIC HERO BANNER WITH CUSTOM 3D ILLUSTRATION */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-400/40 bg-[#04030D] shadow-[0_24px_70px_-22px_rgba(245,158,11,0.45)]">
        <img
          src="/lab/keystroke-dna-hero.jpg"
          alt="Keystroke DNA Biometric Artwork"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-l from-[#04030D]/95 via-[#070618]/80 to-[#04030D]/40 rtl:bg-gradient-to-l ltr:bg-gradient-to-r"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#04030D] via-transparent to-transparent" />

        <div className="relative p-6 sm:p-9 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 text-[10px] sm:text-[11px] font-extrabold tracking-widest uppercase backdrop-blur-sm">
                <Sparkles className="w-3.5 h-3.5" />
                <span>BEHAVIORAL BIOMETRICS</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[10px] font-bold backdrop-blur-sm">
                <Keyboard className="w-3.5 h-3.5" />
                <span>{isAr ? 'حاسوب + موبايل' : 'Desktop + Mobile'}</span>
              </span>
            </div>

            <h1 className="font-display font-black text-3xl sm:text-4xl text-white leading-tight">
              <span className="bg-gradient-to-r from-amber-200 via-yellow-300 to-cyan-200 bg-clip-text text-transparent">
                Keystroke DNA
              </span>{' '}
              — {isAr ? 'بصمة الأصابع الحركية' : 'Typing Cadence Biometrics'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {isAr
                ? 'كلمة المرور وحدها ممكن تنسرق… بس إيقاع أصابعك على الكيبورد ما يتقلّد! الأداة تقيس كل ضغطة وانتقالة بالميلي ثانية لكشف المنتحل حتى لو كتب نفس النص بالضبط.'
                : 'Passwords can be stolen, muscle memory cannot. Measures millisecond dwell & flight timing to expose impostors even when typing the exact same phrase.'}
            </p>
          </div>

          {/* Mode Switcher */}
          <div className="inline-flex rounded-2xl bg-[#070618]/90 border border-purple-500/40 p-1.5 backdrop-blur-md self-start lg:self-end shrink-0">
            <button
              type="button"
              onClick={() => setModeTab('duel')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                modeTab === 'duel'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-[#070618] shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Fingerprint className="w-4 h-4" />
              <span>{isAr ? 'مبارزة كشف المنتحل' : 'Identity Duel'}</span>
            </button>
            <button
              type="button"
              onClick={() => setModeTab('monitor')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                modeTab === 'monitor'
                  ? 'bg-gradient-to-r from-cyan-500 to-purple-500 text-white shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>{isAr ? 'مراقبة الإيقاع الحر' : 'Live Drift Monitor'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Visual Concept Explainer with Custom Isometric Diagram */}
      {showExplainer && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 overflow-hidden grid md:grid-cols-5">
          <div className="md:col-span-2 relative bg-[#050411] min-h-[170px]">
            <img
              src="/lab/keystroke-dna-diagram.jpg"
              alt="Dwell and Flight timing visual diagram"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-3 p-5 sm:p-6 flex flex-col justify-center gap-3">
            <h2 className="font-display font-bold text-base sm:text-lg text-white">
              {isAr ? 'شلون يكتشف النظام إنك إنت أو شخص ثاني؟ (ببساطة في ثانيتين)' : 'How Dwell & Flight Timing Identify You'}
            </h2>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl bg-[#0B0920] border border-amber-400/35 p-3.5 space-y-1">
                <div className="font-bold text-amber-300 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span>{isAr ? 'زمن الضغط (Dwell Time)' : 'Dwell Time (Hold)'}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {isAr
                    ? 'كم ميلي ثانية يبقى إصبعك ضاغط على نفس المفتاح قبل ما ترفعه. (يعمل على الكيبورد الحقيقي).'
                    : 'How many milliseconds a key is held down before release.'}
                </p>
              </div>
              <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-3.5 space-y-1">
                <div className="font-bold text-cyan-300 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                  <span>{isAr ? 'زمن الانتقال (Flight Time)' : 'Flight Time (Gap)'}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {isAr
                    ? 'الفترة بين حرف وحرف متتاليين. هذا التوقيت يعمل حتى على لوحة لمس الموبايل!'
                    : 'Milliseconds elapsed between consecutive keypresses (works on mobile too!).'}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ==================== MODE 1: FIXED PHRASE IDENTITY DUEL ==================== */}
      {modeTab === 'duel' ? (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-5">
            {/* STEP 1: ENROLL */}
            <div className="rounded-3xl bg-[#070618] border border-amber-400/40 p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold tracking-wider text-amber-300 uppercase flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-amber-400 text-[#070618] flex items-center justify-center font-mono text-xs font-black">1</span>
                  <span>{isAr ? 'تسجيل بصمة صاحب الجهاز' : 'Enroll Baseline Subject'}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className={`w-3 h-3 rounded-full border transition-all ${
                        enrollSamples.length >= n
                          ? 'bg-emerald-400 border-emerald-200 shadow-[0_0_8px_#34d399]'
                          : 'bg-white/5 border-white/25'
                      }`}
                    />
                  ))}
                  <span className="ms-1 font-mono text-xs font-bold text-amber-200">{enrollSamples.length}/3</span>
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
                  <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'العبارة الاختبارية (إنجليزي أو عربي)' : 'Enrollment Phrase'}</label>
                  <input
                    dir={isArabicText(dnaPhrase) ? 'rtl' : 'ltr'}
                    value={dnaPhrase}
                    onChange={(e) => setDnaPhrase(e.target.value)}
                    disabled={enrollSamples.length > 0 || Boolean(dnaProfile)}
                    className="w-full rounded-xl bg-[#050411] border border-white/15 px-3 py-2 text-sm font-mono text-amber-200 disabled:opacity-60"
                  />
                </div>
              </div>

              {!dnaProfile && enrollSamples.length === 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_PHRASES.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setDnaPhrase(p)}
                      className={`px-2.5 py-1 rounded-lg font-mono text-[10px] border transition-colors ${
                        dnaPhrase === p
                          ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}

              {!dnaProfile ? (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>{isAr ? 'اكتب هذه العبارة بنفسك (أخضر = صح، أحمر = خطأ):' : 'Type this phrase manually:'}</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-cyan-300">
                        {enrollCap.snapshot.mode === 'touch' ? <Smartphone className="w-3 h-3" /> : <Keyboard className="w-3 h-3" />}
                        {enrollCap.snapshot.mode === 'touch' ? (isAr ? 'وضع اللمس' : 'Touch mode') : (isAr ? 'كيبورد دقيق' : 'Keyboard mode')}
                      </span>
                    </div>

                    <PhraseTracker target={dnaPhrase} typed={enrollInput} />

                    <input
                      dir={isArabicText(dnaPhrase) ? 'rtl' : 'ltr'}
                      type="text"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={enrollInput}
                      onKeyDown={(e) => {
                        enrollCap.onKeyDown(e);
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleRecordSample();
                        }
                      }}
                      onKeyUp={enrollCap.onKeyUp}
                      onChange={(e) => {
                        setEnrollInput(e.target.value);
                        enrollCap.onTextChange(e.target.value);
                      }}
                      onPaste={(e) => e.preventDefault()}
                      placeholder={dnaPhrase}
                      className="w-full rounded-xl bg-[#050411] border border-amber-400/50 px-4 py-3 font-mono text-sm text-white focus:outline-none focus:border-amber-300 focus:ring-2 focus:ring-amber-400/30"
                    />

                    {/* Smart Keyboard Language Mismatch Warning */}
                    {isArabicText(enrollInput) && !isArabicText(dnaPhrase) && (
                      <div className="rounded-xl bg-amber-500/15 border border-amber-400/45 px-3 py-2 text-[11px] text-amber-200 flex items-center gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isAr
                            ? 'لوحة مفاتيحك حالياً بالعربية والعبارة بالإنكليزية! حوّلها إنكليزي (Alt+Shift) أو اختر عبارة «درع العراق السيبراني».'
                            : 'Your keyboard is Arabic while the phrase is English. Switch layout or pick the Arabic preset.'}
                        </span>
                      </div>
                    )}
                    {!isArabicText(enrollInput) && enrollInput.length > 0 && isArabicText(dnaPhrase) && (
                      <div className="rounded-xl bg-amber-500/15 border border-amber-400/45 px-3 py-2 text-[11px] text-amber-200 flex items-center gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isAr ? 'لوحة مفاتيحك حالياً بالإنكليزية والعبارة عربية — حوّلها إلى العربية.' : 'Switch keyboard layout to Arabic to match the phrase.'}
                        </span>
                      </div>
                    )}

                    {/* Live Keystroke Telemetry Chips */}
                    {enrollCap.snapshot.recent.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {enrollCap.snapshot.recent.map((k, idx) => (
                          <span
                            key={idx}
                            dir="ltr"
                            className="px-2 py-0.5 rounded-md bg-purple-500/15 border border-purple-400/30 font-mono text-[10px] text-slate-200"
                          >
                            <strong className="text-amber-300">{k.label}</strong>
                            {k.dwell !== null ? ` D:${k.dwell}` : ''}
                            {k.flight !== null ? ` F:${k.flight}` : ''}ms
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {enrollError && (
                    <div className="rounded-xl bg-rose-500/15 border border-rose-400/50 p-3 text-xs text-rose-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{enrollError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={dnaBusy}
                      onClick={handleRecordSample}
                      className="flex-1 py-3 px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/55 text-amber-200 text-xs font-bold transition-colors disabled:opacity-45"
                    >
                      {isAr ? `تسجيل العينة #${enrollSamples.length + 1} (أو Enter)` : `Record Sample #${enrollSamples.length + 1}`}
                    </button>
                    {enrollSamples.length >= 2 && (
                      <button
                        type="button"
                        disabled={dnaBusy}
                        onClick={() => submitEnrollSamplesToBackend(enrollSamples, enrollModeDetected)}
                        className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-purple-600 text-[#070618] font-black text-xs flex items-center justify-center gap-1.5"
                      >
                        {dnaBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                        <span>{isAr ? 'بناء البصمة الآن' : 'Build Profile Now'}</span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/50 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                      <ShieldCheck className="w-5 h-5" />
                      <span>{isAr ? `تم قفل بصمة ${dnaProfile.subjectLabel}` : `${dnaProfile.subjectLabel} DNA Locked`}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-white/10 font-mono text-[10px] text-emerald-200 uppercase">
                      {dnaProfile.timingMode}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                    <div className="rounded-xl bg-[#050411] p-2.5">
                      <div className="text-slate-400 text-[10px]">Dwell Avg</div>
                      <div className="text-amber-200 font-bold">{dnaProfile.timingMode === 'touch' ? 'Touch' : `${dnaProfile.avgDwellMs} ms`}</div>
                    </div>
                    <div className="rounded-xl bg-[#050411] p-2.5">
                      <div className="text-slate-400 text-[10px]">Flight Avg</div>
                      <div className="text-cyan-200 font-bold">{dnaProfile.avgFlightMs} ms</div>
                    </div>
                    <div className="rounded-xl bg-[#050411] p-2.5">
                      <div className="text-slate-400 text-[10px]">Samples</div>
                      <div className="text-emerald-200 font-bold">{dnaProfile.samplesCount}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* STEP 2: CHALLENGER DUEL */}
            <div className="rounded-3xl bg-[#070618] border border-cyan-400/40 p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold tracking-wider text-cyan-300 uppercase flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-cyan-400 text-[#070618] flex items-center justify-center font-mono text-xs font-black">2</span>
                  <span>{isAr ? 'مبارزة التحقق وكشف المنتحل' : 'Challenger Identity Duel'}</span>
                </span>
                <span className="text-[11px] text-slate-400">{isAr ? 'النسخ معطّل' : 'No Paste'}</span>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'من يكتب الآن؟ (مثلاً: دكتور علي / نفس الشخص)' : 'Challenger Name'}</label>
                <input
                  value={challengerLabel}
                  onChange={(e) => setChallengerLabel(e.target.value)}
                  disabled={!dnaProfile}
                  className="w-full rounded-xl bg-[#050411] border border-white/15 px-3 py-2 text-sm text-white disabled:opacity-50"
                />
              </div>

              {dnaProfile && <PhraseTracker target={dnaProfile.phrase} typed={duelInput} />}

              <input
                dir={dnaProfile && isArabicText(dnaProfile.phrase) ? 'rtl' : 'ltr'}
                type="text"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={!dnaProfile}
                value={duelInput}
                onKeyDown={(e) => {
                  duelCap.onKeyDown(e);
                  if (e.key === 'Enter' && dnaProfile) {
                    e.preventDefault();
                    handleRunDuel();
                  }
                }}
                onKeyUp={duelCap.onKeyUp}
                onChange={(e) => {
                  setDuelInput(e.target.value);
                  duelCap.onTextChange(e.target.value);
                }}
                onPaste={(e) => e.preventDefault()}
                placeholder={dnaProfile ? dnaProfile.phrase : isAr ? 'أكمل الخطوة 1 أولاً...' : 'Finish Step 1 first...'}
                className="w-full rounded-xl bg-[#050411] border border-cyan-400/50 px-4 py-3 font-mono text-sm text-white focus:outline-none focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 disabled:opacity-45"
              />

              {dnaProfile && isArabicText(duelInput) && !isArabicText(dnaProfile.phrase) && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-400/45 px-3 py-2 text-[11px] text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{isAr ? 'لوحة مفاتيحك بالعربية والعبارة بالإنكليزية — حوّل اللغة (Alt+Shift).' : 'Switch keyboard layout to English.'}</span>
                </div>
              )}

              {duelError && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/50 p-3 text-xs text-rose-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{duelError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={!dnaProfile || duelInput.trim().length < 4 || dnaBusy}
                onClick={handleRunDuel}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-500 to-purple-600 text-white font-display font-black text-sm flex items-center justify-center gap-2 disabled:opacity-40 hover:brightness-110 transition-all shadow-[0_0_24px_-6px_rgba(34,211,238,0.6)]"
              >
                {dnaBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                <span>{isAr ? 'اكشف الهوية الآن!' : 'Verify Identity Now'}</span>
              </button>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                {isAr
                  ? 'للتجربة القوية أمام اللجنة: سجّل البصمة بنفسك أولاً، بعدها اطلب من دكتور أو زميل يكتب نفس العبارة بالضبط على نفس الجهاز.'
                  : 'For maximum stage impact: enroll yourself first, then invite a judge to type the exact same phrase on the same device.'}
              </p>
            </div>
          </div>

          {/* LIVE DUAL-WAVE VISUALIZER */}
          <div className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <div className="flex flex-wrap items-center gap-3 font-bold">
                <span>{isAr ? 'مقارنة موجات البصمة الحركية الحيّة' : 'Live Biometric Waveform'}</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> {isAr ? 'الأصل' : 'Baseline'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> {isAr ? 'المحاولة الحالية' : 'Attempt'}
                </span>
              </div>
              {duelResult && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSpeak(getVerdictCopy(duelResult))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500/20 border border-purple-400/40 text-purple-200 hover:bg-purple-500/30"
                  >
                    {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{isAr ? 'قراءة صوتية' : 'Speak'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportDuelReport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/15 text-slate-200 hover:bg-white/10"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadJsonReport(`KeystrokeDNA-${duelResult.id}.json`, duelResult)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>JSON</span>
                  </button>
                </div>
              )}
            </div>

            <KeystrokeWaveCanvas
              baselineDwell={dnaProfile?.dwellMean || []}
              baselineFlight={dnaProfile?.flightMean || []}
              attemptDwell={lastAttemptWaves.dwellMs}
              attemptFlight={lastAttemptWaves.flightMs}
              liveDwell={activeLiveWaves.dwellMs}
              liveFlight={activeLiveWaves.flightMs}
              verdict={duelResult?.verdict || ''}
              isAr={isAr}
            />

            {/* VERDICT CARD WITH SCORE RING & DELTA HEATMAP */}
            {duelResult && (
              <div
                className={`rounded-2xl border p-5 space-y-5 ${
                  duelResult.verdict === 'match'
                    ? 'bg-emerald-500/10 border-emerald-400/50'
                    : duelResult.verdict === 'borderline'
                      ? 'bg-amber-500/10 border-amber-400/50'
                      : 'bg-rose-500/10 border-rose-400/50'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  <MatchScoreRing score={duelResult.similarityScore} verdict={duelResult.verdict} />
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 font-display font-black text-xl text-white">
                      {duelResult.verdict === 'match' ? (
                        <ShieldCheck className="w-6 h-6 text-emerald-300" />
                      ) : (
                        <ShieldAlert className="w-6 h-6 text-rose-300" />
                      )}
                      <span>
                        {duelResult.verdict === 'match'
                          ? isAr ? `تطابق موثّق — أهلاً ${duelResult.challengerLabel}!` : 'AUTHENTIC MATCH'
                          : duelResult.verdict === 'borderline'
                            ? isAr ? 'نتيجة رمادية — تحتاج تحقق إضافي' : 'BORDERLINE MATCH'
                            : isAr ? `تحذير: ${duelResult.challengerLabel} منتَحل!` : 'IMPOSTOR DETECTED!'}
                      </span>
                    </div>
                    <p className="text-sm text-slate-100 leading-relaxed">{getVerdictCopy(duelResult)}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono text-xs pt-1">
                      <div className="rounded-xl bg-[#050411] p-2.5">
                        <div className="text-slate-400 text-[10px]">Dwell Match</div>
                        <div className="text-amber-200 font-bold">
                          {duelResult.dwellSimilarity !== null ? `${duelResult.dwellSimilarity}%` : 'Touch'}
                        </div>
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
                        <div className="text-slate-400 text-[10px]">Z-Score Drift</div>
                        <div className="text-rose-200 font-bold">{duelResult.weightedZ}</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Per-Key Deviation Heatmap */}
                {deltasToShow.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <div className="text-[11px] font-bold text-slate-300">
                      {isAr ? 'خريطة انحراف كل ضغطة عن البصمة الأصلية (أخضر = مطابق، أحمر = فرق كبير):' : 'Per-Keystroke Deviation Heatmap (Z-Score):'}
                    </div>
                    <div className="flex items-end gap-1.5 h-16 px-2 py-1.5 rounded-xl bg-[#050411] overflow-x-auto">
                      {deltasToShow.map((d) => {
                        const hPct = Math.max(18, Math.min(100, Math.round((d.z / 3.2) * 100)));
                        const barColor = d.z < 1.1 ? 'bg-emerald-400' : d.z < 2 ? 'bg-amber-400' : 'bg-rose-500';
                        return (
                          <div
                            key={d.idx}
                            title={`#${d.idx + 1}: Base ${d.baseline}ms vs Try ${d.attempt}ms (z=${d.z})`}
                            className="flex-1 min-w-[10px] h-full flex flex-col justify-end"
                          >
                            <div className={`w-full rounded-t ${barColor} transition-all`} style={{ height: `${hPct}%` }} />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Duel History Leaderboard */}
          {duelHistory.length > 0 && (
            <div className="rounded-3xl bg-[#070618] border border-white/10 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-amber-300 flex items-center gap-2">
                <Trophy className="w-4 h-4" />
                <span>{isAr ? 'سجل محاولات التحقق في هذه الجلسة' : 'Session Duel Log'}</span>
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {duelHistory.map((h) => (
                  <div key={h.id} className="rounded-2xl bg-[#0B0920] border border-white/10 p-3 space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-white truncate">{h.challengerLabel}</span>
                      <span className={h.verdict === 'match' ? 'text-emerald-300 font-mono' : h.verdict === 'borderline' ? 'text-amber-300 font-mono' : 'text-rose-300 font-mono'}>
                        {h.similarityScore}%
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 flex justify-between">
                      <span>{h.verdict.toUpperCase()}</span>
                      <span>Z:{h.weightedZ}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ==================== MODE 2: CONTINUOUS FREE-TEXT DRIFT MONITOR ==================== */
        <section className="rounded-3xl bg-[#070618] border border-cyan-400/40 p-5 sm:p-7 space-y-5 shadow-xl">
          <div className="space-y-1">
            <h2 className="font-display font-black text-xl sm:text-2xl text-white flex items-center gap-2.5">
              <Activity className="w-6 h-6 text-cyan-300" />
              <span>{isAr ? 'مراقبة الإيقاع الحرّ (Continuous Cadence Monitor)' : 'Continuous Free-Text Drift Monitor'}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              {isAr
                ? 'اكتب أي نص حر — يتعلّم النظام سرعتك من أول 12 ضغطة، ثم يراقب لحظياً إذا شخص ثاني قعد يكمل الكتابة بدالك أو تغير إيقاعك فجأة!'
                : 'Type any free text — learns your baseline from the first 12 keystrokes, then flags real-time rhythm drift or potential handover.'}
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-center font-mono">
            <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
              <div className="text-[10px] text-slate-400">{isAr ? 'السرعة الحالية' : 'Current WPM'}</div>
              <div className="text-2xl font-black text-cyan-300 mt-1">{freeStats.wpm} WPM</div>
            </div>
            <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
              <div className="text-[10px] text-slate-400">{isAr ? 'متوسط الإيقاع الأساسي' : 'Baseline Gap'}</div>
              <div className="text-2xl font-black text-amber-300 mt-1">
                {freeStats.baselineAvg ? `${freeStats.baselineAvg} ms` : `${freeStats.intervals.length}/12`}
              </div>
            </div>
            <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
              <div className="text-[10px] text-slate-400">{isAr ? 'نسبة الانحراف' : 'Cadence Drift'}</div>
              <div className="text-2xl font-black text-purple-300 mt-1">{freeStats.driftPct}%</div>
            </div>
            <div
              className={`rounded-2xl border p-4 ${
                freeStats.status === 'anomaly'
                  ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                  : freeStats.status === 'drift'
                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                    : freeStats.status === 'stable'
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : 'bg-[#0B0920] border-white/10 text-slate-300'
              }`}
            >
              <div className="text-[10px] opacity-80">{isAr ? 'الحالة اللحظية' : 'Live State'}</div>
              <div className="text-lg font-black mt-1.5 font-sans">
                {freeStats.status === 'learning'
                  ? isAr ? 'يتعلّم إيقاعك...' : 'Learning...'
                  : freeStats.status === 'stable'
                    ? isAr ? 'مستقر ✓' : 'Stable ✓'
                    : freeStats.status === 'drift'
                      ? isAr ? 'تغيّر ملحوظ' : 'Drift'
                      : isAr ? 'شذوذ بالإيقاع!' : 'Anomaly!'}
              </div>
            </div>
          </div>

          <textarea
            rows={4}
            value={freeText}
            onChange={handleFreeTextChange}
            placeholder={
              isAr
                ? 'ابدأ بكتابة أي جملة طبيعية هنا… بعدها جرّب تكتب بسرعة مختلفة جداً أو خلّي شخص ثاني يكمل الجملة وشاهد الحالة تتغير فوراً!'
                : 'Type any natural sentence here, then switch typists or abruptly change your typing tempo...'
            }
            className="w-full rounded-2xl bg-[#050411] border border-cyan-400/45 px-4 py-3.5 text-sm text-white focus:outline-none focus:border-cyan-300"
          />

          {/* Live Interval Spark Bars */}
          <div className="h-24 rounded-2xl bg-[#050411] border border-white/10 px-3 py-2 flex items-end gap-1 overflow-hidden">
            {freeStats.intervals.length === 0 ? (
              <div className="w-full text-center text-xs text-slate-500 my-auto">
                {isAr ? 'أعمدة التوقيت اللحظية ستظهر هنا مع كل ضغطة...' : 'Live keystroke intervals appear here...'}
              </div>
            ) : (
              freeStats.intervals.map((ms, i) => {
                const pct = Math.max(8, Math.min(100, Math.round((ms / 500) * 100)));
                const isOff = freeStats.baselineAvg && Math.abs(ms - freeStats.baselineAvg) / freeStats.baselineAvg > 0.45;
                return (
                  <div
                    key={i}
                    className={`flex-1 rounded-t transition-all duration-150 ${isOff ? 'bg-rose-500' : 'bg-cyan-400'}`}
                    style={{ height: `${pct}%` }}
                  />
                );
              })
            )}
          </div>
        </section>
      )}
    </div>
  );
}

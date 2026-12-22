import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Crown,
  Fingerprint,
  ScanSearch,
  EyeOff,
  Radio,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  HelpCircle,
  X,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Loader2,
  FileDown,
  Upload,
  Download,
  Lock,
  Unlock,
  QrCode,
  Copy,
  Check,
  ExternalLink,
  Square,
  SlidersHorizontal
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { playOmegaSfx, transmitSonicFrame } from '../utils/omegaAudio';
import { speakAiText, stopAiSpeech } from '../utils/aiVoice';
import { AiMessageContent } from '../components/AiMessageContent';
import {
  generateSampleCoverDataUrl,
  hideSecretInImage,
  hideSecretInImageFile,
  revealSecretFromDataUrl,
  revealSecretFromImageFile
} from '../utils/stegoVault';

const DEFAULT_PHRASE = 'cyber shield iraq 2026';
const EICAR_SHA256 = '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';

const ACTS = [
  { id: 1, key: 'dna', icon: Fingerprint, ar: 'بصمة الأصابع DNA', en: 'Keystroke DNA', tag: 'ACT 01' },
  { id: 2, key: 'inspector', icon: ScanSearch, ar: 'المحقّق الذكي 360°', en: 'AI 360° Inspector', tag: 'ACT 02' },
  { id: 3, key: 'stego', icon: EyeOff, ar: 'خزنة الصور AES-256', en: 'AES-256 Stego Vault', tag: 'ACT 03' },
  { id: 4, key: 'sonic', icon: Radio, ar: 'مفتاح صوتي 16-FSK', en: 'Air-Gap Sonic Key', tag: 'ACT 04' }
];

// Dual-Wave Keystroke Dynamics Canvas
function KeystrokeWaveCanvas({ baselineDwell = [], baselineFlight = [], attemptDwell = [], attemptFlight = [], verdict = '' }) {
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

    // Subtle horizontal grid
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

      // Soft area fill
      ctx.lineTo(16 + (arr.length - 1) * step, h - 16);
      ctx.lineTo(16, h - 16);
      ctx.closePath();
      ctx.fillStyle = fillRgba;
      ctx.fill();
    };

    if (base.length) {
      drawSeries(base, '#fbbf24', 'rgba(251,191,36,0.12)');
    }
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
      ctx.fillText('ابدأ بكتابة العبارة لتظهر موجة التوقيت الحيّة بالميلي ثانية', w / 2, h / 2);
    }
  }, [baselineDwell, baselineFlight, attemptDwell, attemptFlight, verdict]);

  return <canvas ref={canvasRef} className="w-full h-[190px] rounded-2xl border border-purple-500/30" />;
}

// Interactive Relationship Graph Canvas for AI 360° Inspector
function InspectorGraphCanvas({ graph, selectedId, onSelect }) {
  const canvasRef = useRef(null);
  const layoutRef = useRef([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const nodes = graph?.nodes || [];
    const edges = graph?.edges || [];
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = 320;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    // Background radial glow
    ctx.fillStyle = '#050411';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.min(w, h) * 0.55);
    g.addColorStop(0, 'rgba(168,85,247,0.22)');
    g.addColorStop(0.55, 'rgba(34,211,238,0.08)');
    g.addColorStop(1, 'rgba(5,4,17,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Orbit guides
    const rx = Math.min(w * 0.36, 210);
    const ry = Math.min(h * 0.34, 112);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(251,191,36,0.18)';
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);

    const positions = new Map();
    const outer = nodes.filter((n) => n.id !== 'target');
    const core = nodes.find((n) => n.id === 'target');
    const placed = [];

    if (core) {
      const p = { ...core, x: cx, y: cy, r: 34 };
      positions.set(core.id, p);
      placed.push(p);
    }

    outer.forEach((n, idx) => {
      const angle = (idx / Math.max(1, outer.length)) * Math.PI * 2 - Math.PI / 2;
      const p = {
        ...n,
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        r: 25
      };
      positions.set(n.id, p);
      placed.push(p);
    });
    layoutRef.current = placed;

    // Edges
    edges.forEach((e) => {
      const a = positions.get(e.from);
      const b = positions.get(e.to);
      if (!a || !b) return;
      const lineGrad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      lineGrad.addColorStop(0, 'rgba(251,191,36,0.6)');
      lineGrad.addColorStop(1, 'rgba(34,211,238,0.5)');
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    });

    const toneColors = {
      good: { fill: '#064e3b', stroke: '#34d399', text: '#a7f3d0' },
      warn: { fill: '#451a03', stroke: '#fbbf24', text: '#fde68a' },
      bad: { fill: '#4c0519', stroke: '#fb7185', text: '#fecdd3' },
      info: { fill: '#083344', stroke: '#22d3ee', text: '#a5f3fc' }
    };

    placed.forEach((n) => {
      const c = toneColors[n.tone] || toneColors.info;
      const isSelected = selectedId === n.id;

      if (isSelected) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 7, 0, Math.PI * 2);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = c.fill;
      ctx.fill();
      ctx.strokeStyle = c.stroke;
      ctx.lineWidth = n.id === 'target' ? 3 : 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = n.id === 'target' ? 'bold 11px monospace' : 'bold 10.5px system-ui, sans-serif';
      const label = String(n.label || '').length > 16 ? `${String(n.label).slice(0, 14)}…` : String(n.label || '');
      ctx.fillText(label, n.x, n.y + n.r + 15);

      ctx.fillStyle = c.text;
      ctx.font = '600 9.5px monospace';
      ctx.fillText(n.id === 'target' ? 'CORE' : String(n.kind || '').toUpperCase(), n.x, n.y + 3);
    });
  }, [graph, selectedId]);

  const handleClick = (evt) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    const hit = layoutRef.current.find((n) => Math.hypot(x - n.x, y - n.y) <= n.r + 16);
    if (hit) onSelect?.(hit.id);
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      className="w-full h-[320px] rounded-2xl border border-purple-500/30 cursor-pointer"
    />
  );
}

// Reusable Live Keystroke Capturer Input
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
    if (e.repeat || e.key.length > 1 && e.key !== ' ') return;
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

  const getTimings = useCallback(() => ({
    dwellMs: [...dwellRef.current],
    flightMs: [...flightRef.current]
  }), []);

  return { reset, onKeyDown, onKeyUp, getTimings };
}

export function ProjectOmegaPage() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [activeAct, setActiveAct] = useState(1);
  const [stageMode, setStageMode] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  // ---------- ACT 01: KEYSTROKE DNA ----------
  const [dnaPhrase, setDnaPhrase] = useState(DEFAULT_PHRASE);
  const [subjectLabel, setSubjectLabel] = useState('صاحب الجهاز');
  const [enrollInput, setEnrollInput] = useState('');
  const [enrollSamples, setEnrollSamples] = useState([]);
  const [dnaProfile, setDnaProfile] = useState(null);
  const [dnaBusy, setDnaBusy] = useState(false);
  const [dnaError, setDnaError] = useState('');
  const [challengerLabel, setChallengerLabel] = useState('متحدّي من اللجنة');
  const [duelInput, setDuelInput] = useState('');
  const [duelResult, setDuelResult] = useState(null);
  const [lastAttemptWaves, setLastAttemptWaves] = useState({ dwellMs: [], flightMs: [] });
  const enrollCap = useKeystrokeCapture();
  const duelCap = useKeystrokeCapture();

  // ---------- ACT 02: AI 360° INSPECTOR ----------
  const [inspectTarget, setInspectTarget] = useState('uomus.edu.iq');
  const [inspectStyle, setInspectStyle] = useState('iraqi');
  const [inspectBusy, setInspectBusy] = useState(false);
  const [inspectError, setInspectError] = useState('');
  const [inspectReport, setInspectReport] = useState(null);
  const [selectedNodeId, setSelectedNodeId] = useState('target');
  const [pdfBusy, setPdfBusy] = useState(false);

  // ---------- ACT 03: AES-256 STEGO VAULT ----------
  const [stegoMode, setStegoMode] = useState('hide'); // hide | reveal
  const [coverDataUrl, setCoverDataUrl] = useState('');
  const [coverName, setCoverName] = useState('');
  const [secretText, setSecretText] = useState('سري للغاية — CYBER SHIELD AI 2026: كل بكسل يخفي رسالة مشفرة بـ AES-256');
  const [stegoPass, setStegoPass] = useState('Iraq2026!');
  const [stegoBusy, setStegoBusy] = useState(false);
  const [stegoError, setStegoError] = useState('');
  const [stegoResult, setStegoResult] = useState(null);
  const [xraySplit, setXraySplit] = useState(50);

  const [revealDataUrl, setRevealDataUrl] = useState('');
  const [revealName, setRevealName] = useState('');
  const [revealPass, setRevealPass] = useState('');
  const [revealBusy, setRevealBusy] = useState(false);
  const [revealError, setRevealError] = useState('');
  const [revealOutput, setRevealOutput] = useState(null);

  // ---------- ACT 04: AIR-GAPPED SONIC KEY ----------
  const [sonicSession, setSonicSession] = useState(null);
  const [sonicQrUrl, setSonicQrUrl] = useState('');
  const [sonicBusy, setSonicBusy] = useState(false);
  const [sonicTransmitting, setSonicTransmitting] = useState(false);
  const [sonicProgress, setSonicProgress] = useState(0);
  const [sonicSpectrum, setSonicSpectrum] = useState(() => new Array(48).fill(5));
  const [sonicError, setSonicError] = useState('');
  const [copiedSonic, setCopiedSonic] = useState(false);

  const rootRef = useRef(null);

  // Keyboard shortcuts: 1-4 switch acts, M mutes SFX
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
      if (['1', '2', '3', '4'].includes(e.key)) {
        const next = Number(e.key);
        setActiveAct(next);
        playOmegaSfx('click', muted);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [muted]);

  useEffect(() => {
    return () => {
      stopAiSpeech();
    };
  }, []);

  const toggleStageMode = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
        setStageMode(true);
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setStageMode(false);
      } else {
        setStageMode((s) => !s);
      }
    } catch {
      setStageMode((s) => !s);
    }
  };

  useEffect(() => {
    const onFs = () => setStageMode(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const speakText = (text) => {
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

  // ---------- ACT 01 Handlers ----------
  const handleRecordEnrollSample = () => {
    setDnaError('');
    const cleanTyped = enrollInput.trim().toLowerCase().replace(/\s+/g, ' ');
    const cleanTarget = dnaPhrase.trim().toLowerCase().replace(/\s+/g, ' ');
    if (cleanTyped !== cleanTarget) {
      setDnaError(isAr ? 'اكتب نفس العبارة بالضبط بدون أخطاء لتسجيل العينة.' : 'Type the exact phrase to record a sample.');
      return;
    }
    const timings = enrollCap.getTimings();
    if (timings.dwellMs.length < 4 || timings.flightMs.length < 3) {
      setDnaError(isAr ? 'اكتب العبارة يدوياً لوحة المفاتيح (لا تستخدم النسخ واللصق).' : 'Please type manually (do not paste).');
      return;
    }
    const updated = [...enrollSamples, timings];
    setEnrollSamples(updated);
    setEnrollInput('');
    enrollCap.reset();
    playOmegaSfx('click', muted);
  };

  const handleEnrollProfile = async () => {
    setDnaBusy(true);
    setDnaError('');
    try {
      const res = await fetch('/api/omega/keystroke/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phrase: dnaPhrase,
          subjectLabel,
          samples: enrollSamples
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setDnaProfile(json.profile);
      setDuelResult(null);
      setLastAttemptWaves({ dwellMs: [], flightMs: [] });
      playOmegaSfx('match', muted);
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
      playOmegaSfx(json.duel.verdict === 'match' ? 'match' : 'impostor', muted);
      duelCap.reset();
      setDuelInput('');
    } catch (err) {
      setDnaError(err.message);
    } finally {
      setDnaBusy(false);
    }
  };

  const resetDna = () => {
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

  const getDuelVerdictCopy = (duel) => {
    if (!duel) return '';
    if (duel.verdict === 'wrong_phrase') {
      return isAr ? 'العبارة نفسها غلط! حتى الكلمة ما تطابقت ويه بصمة صاحب الجهاز.' : 'The typed phrase itself did not match.';
    }
    if (duel.verdict === 'match') {
      return isAr
        ? `تطابق حركي قوي (${duel.similarityScore}%)! هذا نفس صاحب الأصابع الأصلي، إيقاع الضغط والانتقال مطابق للبصمة.`
        : `Authentic rhythm match (${duel.similarityScore}%) — dwell and flight timing match the enrolled typist.`;
    }
    if (duel.verdict === 'borderline') {
      return isAr
        ? `نتيجة رمادية (${duel.similarityScore}%) — نفس الكلمة بس الإيقاع بيه فرق ملحوظ، نحتاج تحقق إضافي!`
        : `Borderline match (${duel.similarityScore}%) — noticeable timing drift detected.`;
    }
    return isAr
      ? `صادوه منتحل! مع إنه كتب نفس الحروف بالضبط، إيقاع أصابعه فضحه بنسبة تشابه ${duel.similarityScore}% فقط وخطر انتحال ${duel.impostorRisk}%.`
      : `IMPOSTOR CAUGHT! Exact characters typed, yet muscle-memory cadence betrayed them (${duel.similarityScore}% match, ${duel.impostorRisk}% risk).`;
  };

  // ---------- ACT 02 Handlers ----------
  const handleRunInspector = async (overrideTarget) => {
    const tgt = (overrideTarget ?? inspectTarget).trim();
    if (!tgt) return;
    setInspectTarget(tgt);
    setInspectBusy(true);
    setInspectError('');
    try {
      const res = await fetch('/api/omega/inspector/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: tgt,
          lang: isAr ? 'ar' : 'en',
          style: inspectStyle
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setInspectReport(json.report);
      setSelectedNodeId('target');
      playOmegaSfx('match', muted);
    } catch (err) {
      setInspectError(err.message);
      playOmegaSfx('impostor', muted);
    } finally {
      setInspectBusy(false);
    }
  };

  const handleDownloadInspectorPdf = async () => {
    if (!inspectReport) return;
    setPdfBusy(true);
    try {
      const res = await fetch('/api/omega/inspector/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report: inspectReport })
      });
      if (!res.ok) throw new Error('PDF export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CyberShieldAI-OMEGA360-${inspectReport.reportId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setInspectError(err.message || 'تعذر تصدير PDF');
    } finally {
      setPdfBusy(false);
    }
  };

  const selectedNode = inspectReport?.graph?.nodes?.find((n) => n.id === selectedNodeId) || inspectReport?.graph?.nodes?.[0];

  // ---------- ACT 03 Handlers ----------
  const handleSelectCoverFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverName(file.name);
    setStegoError('');
    const reader = new FileReader();
    reader.onload = () => setCoverDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleUseSampleCover = () => {
    const sample = generateSampleCoverDataUrl();
    setCoverDataUrl(sample);
    setCoverName('cyber-shield-cover-sample.png');
    setStegoError('');
    playOmegaSfx('click', muted);
  };

  const handleHideSecret = async () => {
    if (!coverDataUrl) {
      setStegoError(isAr ? 'ارفع صورة أولاً أو اضغط «صورة العرض الجاهزة».' : 'Upload an image or load the sample cover first.');
      return;
    }
    setStegoBusy(true);
    setStegoError('');
    try {
      const res = await hideSecretInImage(coverDataUrl, secretText, stegoPass);
      setStegoResult(res);
      setXraySplit(50);
      playOmegaSfx('hardware_verified', muted);
    } catch (err) {
      setStegoError(err.message);
    } finally {
      setStegoBusy(false);
    }
  };

  const handleQuickTestReveal = () => {
    if (!stegoResult?.stegoDataUrl) return;
    setRevealDataUrl(stegoResult.stegoDataUrl);
    setRevealName('stego-vault-live.png');
    setRevealPass(stegoPass);
    setRevealOutput(null);
    setRevealError('');
    setStegoMode('reveal');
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

  const handleRevealSecret = async () => {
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
      playOmegaSfx('match', muted);
    } catch (err) {
      setRevealError(err.message);
      playOmegaSfx('impostor', muted);
    } finally {
      setRevealBusy(false);
    }
  };

  // Suppress unused import warnings cleanly (file helpers kept available for direct File flows)
  void hideSecretInImageFile;
  void revealSecretFromImageFile;

  // ---------- ACT 04 Handlers ----------
  const issueNewSonic = useCallback(async () => {
    setSonicBusy(true);
    setSonicError('');
    try {
      const res = await fetch('/api/omega/sonic/issue', { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      const sess = json.session;
      setSonicSession(sess);
      const url = `${window.location.origin}/sonic-rx?sid=${encodeURIComponent(sess.sid)}`;
      const qr = await QRCode.toDataURL(url, {
        width: 280,
        margin: 1,
        color: { dark: '#fde68a', light: '#070618' }
      });
      setSonicQrUrl(qr);
      playOmegaSfx('click', muted);
    } catch (err) {
      setSonicError(err.message);
    } finally {
      setSonicBusy(false);
    }
  }, [muted]);

  useEffect(() => {
    if (activeAct === 4 && !sonicSession && !sonicBusy) {
      issueNewSonic();
    }
  }, [activeAct, sonicSession, sonicBusy, issueNewSonic]);

  // Lightweight polling ONLY while on Act 4
  useEffect(() => {
    if (activeAct !== 4 || !sonicSession?.sid) return undefined;
    const prevCount = sonicSession.verifiedCount || 0;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/omega/sonic/${encodeURIComponent(sonicSession.sid)}`);
        if (!res.ok) return;
        const json = await res.json();
        if (json?.session) {
          if ((json.session.verifiedCount || 0) > prevCount) {
            playOmegaSfx('hardware_verified', muted);
          }
          setSonicSession(json.session);
        }
      } catch {
        // Ignore transient poll error
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [activeAct, sonicSession?.sid, sonicSession?.verifiedCount, muted]);

  const handleTransmitSonic = async () => {
    if (!sonicSession?.code || sonicTransmitting) return;
    setSonicError('');
    setSonicTransmitting(true);
    setSonicProgress(0);
    try {
      await transmitSonicFrame(sonicSession.code, {
        onProgress: (pct) => setSonicProgress(pct),
        onSpectrum: (bins) => setSonicSpectrum(bins.slice(0, 48))
      });
      setSonicProgress(100);
    } catch (err) {
      setSonicError(err.message || 'تعذر بث الإشارة الصوتية.');
    } finally {
      setSonicTransmitting(false);
    }
  };

  const sonicRxUrl = sonicSession ? `${window.location.origin}/sonic-rx?sid=${encodeURIComponent(sonicSession.sid)}` : '';

  const copySonicLink = async () => {
    if (!sonicRxUrl) return;
    try {
      await navigator.clipboard.writeText(sonicRxUrl);
      setCopiedSonic(true);
      setTimeout(() => setCopiedSonic(false), 1800);
    } catch {
      // Ignore
    }
  };

  const guideTips = [
    {
      act: 1,
      title: '1. بصمة الأصابع (Keystroke DNA)',
      text: 'اكتب العبارة 3 مرات بسرعة طبيعية، اضغط «بناء البصمة»، بعدها اطلب من أي دكتور يكتب نفس العبارة بالضبط — الخوارزمية راح تكشفه من إيقاع أصابعه!'
    },
    {
      act: 2,
      title: '2. المحقق الذكي 360°',
      text: 'دوس زر uomus.edu.iq أو 8.8.8.8 حتى ينرسم المخطط الحي + ملخص الذكاء الاصطناعي بالعراقي مع زر الصوت وPDF!'
    },
    {
      act: 3,
      title: '3. خزنة الصور AES-256 + X-Ray',
      text: 'اضغط «صورة العرض الجاهزة» ثم «تشفير وإخفاء»، واسحب مؤشر X-Ray أمام اللجنة لتُثبت أن كل بكسل يخفي رسالة مشفرة حقيقية!'
    },
    {
      act: 4,
      title: '4. المفتاح الصوتي بالهواء (16-FSK)',
      text: 'خلّي دكتور يمسح QR ويضغط زر المايك الوحيد، وبعدها دوس «إرسال المفتاح بالصوت» — الترددات تعبر الهواء ويطلع التأكيد الأخضر مباشرةً!'
    }
  ];

  const gradeColor = (grade = '') => {
    if (/^A/i.test(grade)) return 'text-emerald-300 border-emerald-400/60 bg-emerald-500/15';
    if (/^B/i.test(grade)) return 'text-cyan-300 border-cyan-400/60 bg-cyan-500/15';
    if (/^C/i.test(grade)) return 'text-amber-300 border-amber-400/60 bg-amber-500/15';
    return 'text-rose-300 border-rose-400/60 bg-rose-500/15';
  };

  return (
    <div
      ref={rootRef}
      dir={isAr ? 'rtl' : 'ltr'}
      className={`min-h-screen bg-[#04030D] text-white space-y-5 ${stageMode ? 'p-4 sm:p-6 overflow-y-auto' : 'pb-10'}`}
    >
      {/* Top Sovereign Command Header */}
      <header className="relative overflow-hidden rounded-3xl border border-amber-400/35 bg-[#070618] bg-gradient-to-br from-[#120A2C] via-[#070618] to-[#08132B] p-5 sm:p-6 shadow-[0_20px_60px_-20px_rgba(168,85,247,0.45)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -end-24 w-72 h-72 rounded-full bg-amber-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -start-24 w-72 h-72 rounded-full bg-purple-600/20 blur-3xl"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500/25 via-purple-600/25 to-cyan-500/20 border border-amber-400/50 flex items-center justify-center shrink-0 shadow-[0_0_24px_-6px_rgba(251,191,36,0.65)]">
              <Crown className="w-7 h-7 text-amber-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/45 text-[10px] font-extrabold tracking-widest text-amber-300 uppercase">
                  PROJECT OMEGA v2
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-bold text-emerald-300">
                  {isAr ? '4 عروض حقيقية جاهزة للمسرح' : '4 Live Stage Proofs'}
                </span>
              </div>
              <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight text-white">
                {isAr ? 'غرفة العمليات السيادية الحيّة' : 'Live Sovereign Operations Room'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                {isAr
                  ? 'بصمة الأصابع DNA • المحقق الذكي 360° • خزنة الصور AES-256 + X-Ray • المفتاح الصوتي بالهواء'
                  : 'Keystroke DNA • AI 360° Inspector • AES-256 Stego Vault • Air-Gapped Sonic 16-FSK'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-amber-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
              <span>{isAr ? 'دليل العرض السريع' : 'Quick Demo Guide'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              title="M"
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
              <span>{muted ? (isAr ? 'صامت' : 'Muted') : (isAr ? 'الصوت' : 'SFX')}</span>
            </button>
            <button
              type="button"
              onClick={toggleStageMode}
              className="px-3.5 py-2 rounded-xl bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/45 text-purple-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              {stageMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span>{stageMode ? (isAr ? 'إنهاء المسرح' : 'Exit Stage') : (isAr ? 'وضع المسرح' : 'Stage Mode')}</span>
            </button>
          </div>
        </div>

        {/* 4 Clean Chapter Tabs */}
        <div className="relative grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-5">
          {ACTS.map((act) => {
            const Icon = act.icon;
            const active = activeAct === act.id;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  setActiveAct(act.id);
                  playOmegaSfx('click', muted);
                }}
                className={`group rounded-2xl p-3 text-start transition-all border flex items-center gap-3 ${
                  active
                    ? 'bg-gradient-to-r from-amber-500/25 via-purple-600/30 to-cyan-500/20 border-amber-300/70 shadow-[0_0_25px_-8px_rgba(251,191,36,0.7)]'
                    : 'bg-[#050411] border-white/10 hover:border-purple-400/45 hover:bg-purple-500/10'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    active
                      ? 'bg-amber-400 text-[#070618] border-amber-200'
                      : 'bg-purple-500/15 text-purple-200 border-purple-400/30'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className={`text-[10px] font-mono font-bold ${active ? 'text-amber-300' : 'text-slate-400'}`}>
                    {act.tag} • [{act.id}]
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-white truncate">
                    {isAr ? act.ar : act.en}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </header>

      {/* Optional Quick Presenter Guide Drawer */}
      {showGuide && (
        <div className="rounded-3xl bg-[#0B0920] border border-amber-400/40 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-amber-300 flex items-center gap-2 text-sm sm:text-base">
              <Sparkles className="w-4 h-4" />
              <span>{isAr ? 'شنو تكول وتضغط گدام اللجنة؟ (اختصارات 1–4)' : 'Presenter Cue Card (Keys 1–4)'}</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="p-1 rounded-lg hover:bg-white/10 text-slate-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {guideTips.map((g) => (
              <div
                key={g.act}
                onClick={() => setActiveAct(g.act)}
                className="cursor-pointer rounded-2xl bg-[#050411] border border-purple-500/30 hover:border-amber-400/55 p-3.5 space-y-1.5 transition-colors"
              >
                <div className="text-xs font-bold text-amber-200">{g.title}</div>
                <p className="text-xs text-slate-300 leading-relaxed">{g.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== ACT 01: KEYSTROKE DNA ==================== */}
      {activeAct === 1 && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-black text-xl sm:text-2xl text-white flex items-center gap-2.5">
                <Fingerprint className="w-6 h-6 text-amber-300" />
                <span>{isAr ? 'الفصل الأول: بصمة الأصابع الحركية (Keystroke DNA)' : 'ACT 01: Keystroke DNA Duel'}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {isAr
                  ? 'نفس كلمة المرور مو كافية — النظام يقيس زمن ضغط المفتاح (Dwell) وزمن الانتقال بين الحروف (Flight) بالميلي ثانية لكشف المنتحل.'
                  : 'Measures real millisecond Dwell & Flight timing with Z-Score and Cosine similarity to detect impostors even with the exact phrase.'}
              </p>
            </div>
            <button
              type="button"
              onClick={resetDna}
              className="self-start px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isAr ? 'إعادة التجربة' : 'Reset'}</span>
            </button>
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
                  <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'العبارة السرية (للاختبار)' : 'Enrollment Phrase'}</label>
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
                      {isAr ? 'اكتب العبارة التالية بإيقاعك الطبيعي (3 مرات):' : 'Type this exact phrase naturally (3 times):'}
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
                        if (e.key === 'Enter') handleRecordEnrollSample();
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
                      onClick={handleRecordEnrollSample}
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

            {/* Step 2: Duel */}
            <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold tracking-wider text-cyan-300 uppercase">
                  {isAr ? 'الخطوة 2 • مبارزة كشف المنتحل' : 'Step 2 • Challenger Duel'}
                </span>
                <span className="text-[11px] text-slate-400">{isAr ? 'لا يمكن اللصق' : 'No Paste'}</span>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'من يكتب الآن؟' : 'Challenger Name'}</label>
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
                <span>{isAr ? 'اكشف الهوية الآن!' : 'Verify Identity Now'}</span>
              </button>

              {dnaError && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-2.5 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{dnaError}</span>
                </div>
              )}
            </div>
          </div>

          {/* Dual-Wave Visualization + Verdict */}
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-bold">{isAr ? 'مقارنة موجات التوقيت الحية (ذهبي = الأصل، متلون = المتحدّي)' : 'Live Timing Waveform (Gold = Baseline)'}</span>
              {duelResult && (
                <button
                  type="button"
                  onClick={() => speakText(getDuelVerdictCopy(duelResult))}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-purple-500/20 border border-purple-400/40 text-purple-200 hover:bg-purple-500/30"
                >
                  {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{isAr ? 'اسمع الحكم بالصوت' : 'Read Verdict'}</span>
                </button>
              )}
            </div>
            <KeystrokeWaveCanvas
              baselineDwell={dnaProfile?.dwellMean || []}
              baselineFlight={dnaProfile?.flightMean || []}
              attemptDwell={lastAttemptWaves.dwellMs}
              attemptFlight={lastAttemptWaves.flightMs}
              verdict={duelResult?.verdict || ''}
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
                          ? isAr ? 'تشابه متوسط — تحقّق إضافي' : 'BORDERLINE'
                          : isAr ? 'تم كشف المنتحل!' : 'IMPOSTOR DETECTED'}
                    </span>
                  </div>
                  <span dir="ltr" className="font-mono text-2xl font-black text-white">
                    {duelResult.similarityScore}%
                  </span>
                </div>
                <p className="text-sm text-slate-100 leading-relaxed">{getDuelVerdictCopy(duelResult)}</p>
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
      )}

      {/* ==================== ACT 02: AI 360° INSPECTOR ==================== */}
      {activeAct === 2 && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-7 space-y-6">
          <div>
            <h2 className="font-display font-black text-xl sm:text-2xl text-white flex items-center gap-2.5">
              <ScanSearch className="w-6 h-6 text-cyan-300" />
              <span>{isAr ? 'الفصل الثاني: المحقّق السيبراني الشامل 360°' : 'ACT 02: AI 360° Live Inspector'}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              {isAr
                ? 'حقل ذكي واحد يكتشف نوع الهدف (موقع HTTPS أو IP أو بصمة ملف SHA-256)، يفحصه بمحركات المنصة الحقيقية، يرسم مخطط العلاقات، ويشرح النتيجة بالذكاء الاصطناعي.'
                : 'Single auto-detecting target input running live engines, drawing an interactive relationship graph, speaking an AI briefing, and exporting an Arabic PDF.'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#0B0920] border border-purple-500/35 p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                dir="ltr"
                value={inspectTarget}
                onChange={(e) => setInspectTarget(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleRunInspector()}
                placeholder="uomus.edu.iq  /  8.8.8.8  /  SHA-256"
                className="flex-1 rounded-xl bg-[#050411] border border-cyan-400/45 px-4 py-3 font-mono text-sm text-white focus:outline-none focus:border-amber-300"
              />
              <select
                value={inspectStyle}
                onChange={(e) => setInspectStyle(e.target.value)}
                className="rounded-xl bg-[#050411] border border-white/15 px-3 py-3 text-xs font-bold text-amber-200"
              >
                <option value="iraqi">{isAr ? 'لهجة عراقية مرحة' : 'Iraqi Dialect'}</option>
                <option value="formal">{isAr ? 'عربي رسمي أكاديمي' : 'Formal Executive'}</option>
              </select>
              <button
                type="button"
                disabled={inspectBusy || !inspectTarget.trim()}
                onClick={() => handleRunInspector()}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-purple-600 text-[#070618] font-display font-black text-sm flex items-center justify-center gap-2 disabled:opacity-45 shrink-0"
              >
                {inspectBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanSearch className="w-4 h-4" />}
                <span>{isAr ? 'فحص 360°' : 'Scan 360°'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">{isAr ? 'اختبار سريع:' : 'Quick Presets:'}</span>
              {[
                { label: 'uomus.edu.iq', value: 'uomus.edu.iq' },
                { label: '8.8.8.8 (DNS)', value: '8.8.8.8' },
                { label: '1.1.1.1 (Cloudflare)', value: '1.1.1.1' },
                { label: 'EICAR Test Hash', value: EICAR_SHA256 }
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => handleRunInspector(p.value)}
                  className="px-2.5 py-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/30 border border-purple-400/35 font-mono text-[11px] text-purple-200 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {inspectError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-3 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{inspectError}</span>
              </div>
            )}
          </div>

          {inspectReport && (
            <div className="space-y-5">
              {/* Grade Ring + KPIs */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className={`rounded-2xl border p-4 flex flex-col items-center justify-center ${gradeColor(inspectReport.grade)}`}>
                  <span className="text-[10px] font-mono uppercase tracking-widest opacity-80">SECURITY GRADE</span>
                  <span className="font-display font-black text-4xl mt-1">{inspectReport.grade || 'N/A'}</span>
                  <span className="font-mono text-xs mt-0.5">{inspectReport.score ?? 'N/A'} / 100</span>
                </div>
                <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-400">{isAr ? 'الهدف المكتشف' : 'Detected Target'}</span>
                  <span dir="ltr" className="font-mono text-sm font-bold text-white truncate mt-1">{inspectReport.target}</span>
                  <span className="text-[11px] text-cyan-300 uppercase font-mono mt-0.5">{inspectReport.targetType}</span>
                </div>
                <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-400">{isAr ? 'التقييم العام' : 'Verdict'}</span>
                  <span className="font-bold text-sm text-amber-200 mt-1">{inspectReport.verdict}</span>
                </div>
                <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-400">{isAr ? 'عناصر سليمة / ملاحظات' : 'Passed / Findings'}</span>
                  <span className="font-mono text-lg font-black mt-1">
                    <span className="text-emerald-300">{inspectReport.passedCount}</span>
                    <span className="text-slate-500 mx-1.5">/</span>
                    <span className="text-rose-300">{inspectReport.findingsCount}</span>
                  </span>
                </div>
                <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 flex flex-col justify-center gap-2">
                  <button
                    type="button"
                    disabled={pdfBusy}
                    onClick={handleDownloadInspectorPdf}
                    className="w-full py-2 px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/50 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    {pdfBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                    <span>{isAr ? 'تقرير PDF' : 'Export PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => speakText(inspectReport.aiBrief)}
                    className="w-full py-2 px-3 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/45 text-purple-200 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{isAr ? 'اسمع الملخص' : 'Read Brief'}</span>
                  </button>
                </div>
              </div>

              {/* Graph + Live AI Brief */}
              <div className="grid lg:grid-cols-2 gap-5">
                <div className="rounded-2xl bg-[#0B0920] border border-purple-500/30 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-cyan-200">{isAr ? 'مخطط العلاقات التفاعلي (اضغط أي عقدة)' : 'Interactive Graph (Click Nodes)'}</span>
                    <span className="font-mono text-[10px] text-slate-400">{inspectReport.reportId}</span>
                  </div>
                  <InspectorGraphCanvas
                    graph={inspectReport.graph}
                    selectedId={selectedNodeId}
                    onSelect={setSelectedNodeId}
                  />
                  {selectedNode && (
                    <div className="rounded-xl bg-[#050411] border border-cyan-400/35 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">{selectedNode.label}</span>
                        <span className="font-mono text-[10px] text-amber-300 uppercase">{selectedNode.sub}</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed">{selectedNode.details}</p>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-[#0B0920] border border-amber-400/35 p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                        <Sparkles className="w-4 h-4" />
                        <span>{isAr ? 'الملخص التنفيذي بالذكاء الاصطناعي' : 'Live AI Executive Briefing'}</span>
                      </span>
                      <span dir="ltr" className="px-2 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/35 font-mono text-[10px] text-purple-200">
                        {inspectReport.aiModel}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-[#050411] border border-white/10 p-4 text-sm text-slate-100">
                      <AiMessageContent text={inspectReport.aiBrief} />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {isAr
                      ? 'كل المعلومات مستخرجة مباشرةً من فحص حقيقي بدون بيانات وهمية.'
                      : 'Grounded strictly in real engine telemetry with zero synthetic claims.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ==================== ACT 03: AES-256 STEGO VAULT ==================== */}
      {activeAct === 3 && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-black text-xl sm:text-2xl text-white flex items-center gap-2.5">
                <EyeOff className="w-6 h-6 text-purple-300" />
                <span>{isAr ? 'الفصل الثالث: خزنة إخفاء الأسرار بالصور (AES-256 + X-Ray)' : 'ACT 03: AES-256 Stego Vault'}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {isAr
                  ? 'تشفير حقيقي داخل المتصفح فقط (AES-256-GCM + PBKDF2 100k) وإخفاء داخل البت الأقل أهمية (LSB) بدون رفع صورتك لأي خادم.'
                  : '100% browser-side Web Crypto AES-256-GCM + RGB LSB steganography with an interactive X-Ray Pixel Diff slider.'}
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-[#050411] border border-white/15 p-1">
              <button
                type="button"
                onClick={() => setStegoMode('hide')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                  stegoMode === 'hide' ? 'bg-amber-400 text-[#070618]' : 'text-slate-300'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isAr ? 'إخفاء وتشفير' : 'Hide Secret'}</span>
              </button>
              <button
                type="button"
                onClick={() => setStegoMode('reveal')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                  stegoMode === 'reveal' ? 'bg-cyan-400 text-[#070618]' : 'text-slate-300'
                }`}
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>{isAr ? 'كشف وفك التشفير' : 'Reveal Secret'}</span>
              </button>
            </div>
          </div>

          {stegoMode === 'hide' ? (
            <div className="space-y-5">
              <div className="grid lg:grid-cols-2 gap-5">
                <div className="rounded-2xl bg-[#0B0920] border border-purple-500/35 p-5 space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <label className="cursor-pointer flex-1 py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/20 text-xs font-bold flex items-center justify-center gap-2">
                      <Upload className="w-4 h-4 text-cyan-300" />
                      <span>{coverName || (isAr ? 'ارفع صورة غلاف' : 'Upload Cover Image')}</span>
                      <input type="file" accept="image/*" onChange={handleSelectCoverFile} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={handleUseSampleCover}
                      className="py-2.5 px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{isAr ? 'صورة العرض الجاهزة' : 'Load Demo Cover'}</span>
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'الرسالة السرية المراد إخفاؤها' : 'Secret Message'}</label>
                    <textarea
                      rows={3}
                      value={secretText}
                      onChange={(e) => setSecretText(e.target.value)}
                      className="w-full rounded-xl bg-[#050411] border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-300"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">{isAr ? 'كلمة سر الخزنة (PBKDF2 + AES-256)' : 'Vault Passphrase'}</label>
                    <input
                      dir="ltr"
                      type="text"
                      value={stegoPass}
                      onChange={(e) => setStegoPass(e.target.value)}
                      className="w-full rounded-xl bg-[#050411] border border-white/15 px-3.5 py-2.5 font-mono text-sm text-amber-200 focus:outline-none focus:border-amber-300"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={stegoBusy}
                    onClick={handleHideSecret}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-purple-600 text-[#070618] font-display font-black text-sm flex items-center justify-center gap-2 disabled:opacity-45"
                  >
                    {stegoBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                    <span>{isAr ? 'تشفير AES-256 وإخفاء داخل البكسلات' : 'Encrypt & Embed Inside Pixels'}</span>
                  </button>

                  {stegoError && (
                    <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-2.5 text-xs text-rose-200 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{stegoError}</span>
                    </div>
                  )}
                </div>

                {/* Live X-Ray Diff Slider */}
                <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-cyan-200 flex items-center gap-1.5">
                      <SlidersHorizontal className="w-4 h-4" />
                      <span>{isAr ? 'عدسة الأشعة السينية X-Ray (اسحب لمقارنة البكسلات!)' : 'Interactive X-Ray Pixel Diff Slider'}</span>
                    </span>
                    {stegoResult && (
                      <span dir="ltr" className="font-mono text-emerald-300 font-bold">
                        PSNR: {stegoResult.psnrDb} dB
                      </span>
                    )}
                  </div>

                  {stegoResult ? (
                    <>
                      <div className="relative rounded-2xl overflow-hidden border border-purple-500/40 select-none bg-[#050411]">
                        <img
                          src={stegoResult.stegoDataUrl}
                          alt="Stego Output"
                          className="w-full h-auto block max-h-[290px] object-contain mx-auto"
                        />
                        <div
                          className="absolute inset-0 overflow-hidden pointer-events-none"
                          style={{ clipPath: `inset(0 ${100 - xraySplit}% 0 0)` }}
                        >
                          <img
                            src={stegoResult.diffDataUrl}
                            alt="X-Ray LSB Map"
                            className="w-full h-full object-contain bg-[#050411]"
                          />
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
                          STEGO IMAGE
                        </span>
                      </div>

                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={xraySplit}
                        onChange={(e) => setXraySplit(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />

                      <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
                        <div className="rounded-xl bg-[#050411] p-2">
                          <div className="text-slate-400 text-[10px]">Encrypted</div>
                          <div className="text-amber-200 font-bold">{stegoResult.payloadBytes} B</div>
                        </div>
                        <div className="rounded-xl bg-[#050411] p-2">
                          <div className="text-slate-400 text-[10px]">Changed Pixels</div>
                          <div className="text-purple-200 font-bold">{stegoResult.changedPct}%</div>
                        </div>
                        <div className="rounded-xl bg-[#050411] p-2">
                          <div className="text-slate-400 text-[10px]">Capacity</div>
                          <div className="text-cyan-200 font-bold">{Math.round(stegoResult.capacityBytes / 1024)} KB</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <a
                          href={stegoResult.stegoDataUrl}
                          download="CyberShieldAI-StegoVault.png"
                          className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Download className="w-4 h-4" />
                          <span>{isAr ? 'تحميل صورة PNG' : 'Download PNG'}</span>
                        </a>
                        <button
                          type="button"
                          onClick={handleQuickTestReveal}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Unlock className="w-4 h-4" />
                          <span>{isAr ? 'اختبر فك التشفير فوراً' : 'Test Reveal Now'}</span>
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
                          <span>{isAr ? 'اضغط «صورة العرض الجاهزة» ثم «تشفير وإخفاء» لتشاهد مقارنة X-Ray' : 'Load the demo cover and click Encrypt & Embed'}</span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-5 sm:p-6 space-y-4">
              <label className="cursor-pointer w-full py-3.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-dashed border-cyan-400/45 text-xs font-bold flex items-center justify-center gap-2">
                <Upload className="w-4 h-4 text-cyan-300" />
                <span>{revealName || (isAr ? 'ارفع صورة PNG التي تحتوي على رسالة مخفية (CSO2)' : 'Upload Stego PNG Image')}</span>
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
                onClick={handleRevealSecret}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white font-display font-black text-sm flex items-center justify-center gap-2 disabled:opacity-45"
              >
                {revealBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                <span>{isAr ? 'استخراج وفك تشفير الرسالة المخفية' : 'Extract & Decrypt Secret'}</span>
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
      )}

      {/* ==================== ACT 04: AIR-GAPPED SONIC KEY ==================== */}
      {activeAct === 4 && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-black text-xl sm:text-2xl text-white flex items-center gap-2.5">
                <Radio className="w-6 h-6 text-amber-300" />
                <span>{isAr ? 'الفصل الرابع: المفتاح الصوتي بالهواء (16-FSK + CRC-8)' : 'ACT 04: Air-Gapped Sonic Key'}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {isAr
                  ? 'بث مفتاح تشفير حقيقي عبر الموجات الصوتية (1200–3450 Hz) بدون بلوتوث أو Wi-Fi — يلتقطه هاتف الدكتور عبر صفحة خفيفة بزر مايكروفون واحد.'
                  : 'Transmits a real 6-hex key + CRC-8 across air using audible 16-FSK tones (no Bluetooth or Wi-Fi required).'}
              </p>
            </div>
            <button
              type="button"
              disabled={sonicBusy}
              onClick={issueNewSonic}
              className="self-start px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold flex items-center gap-1.5"
            >
              {sonicBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              <span>{isAr ? 'توليد مفتاح جديد' : 'New Key'}</span>
            </button>
          </div>

          <div className="grid lg:grid-cols-3 gap-5">
            {/* Transmitter Panel */}
            <div className="lg:col-span-2 rounded-2xl bg-[#0B0920] border border-amber-400/35 p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold tracking-widest text-amber-300 uppercase">
                  {isAr ? 'جهاز الإرسال (شاشة العرض)' : 'TRANSMITTER'}
                </span>
                {sonicSession && (
                  <span dir="ltr" className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/35 text-purple-200">
                    {sonicSession.sid} • CRC-8: {sonicSession.crc8}
                  </span>
                )}
              </div>

              <div className="rounded-2xl bg-[#050411] border border-amber-400/30 p-5 text-center space-y-1">
                <div className="text-[11px] font-mono text-slate-400 uppercase tracking-widest">
                  {isAr ? 'المفتاح السداسي النشط' : 'ACTIVE 6-HEX KEY'}
                </div>
                <div
                  dir="ltr"
                  className="font-mono font-black text-4xl sm:text-5xl tracking-[0.25em] bg-gradient-to-r from-amber-200 via-yellow-300 to-cyan-200 bg-clip-text text-transparent"
                >
                  {sonicSession?.code || '------'}
                </div>
                <div dir="ltr" className="text-[11px] font-mono text-purple-300">
                  FRAME: {sonicSession?.frameHex || '--------'} (900 → 3900 Hz preamble + 8 FSK nibbles)
                </div>
              </div>

              <button
                type="button"
                disabled={!sonicSession || sonicTransmitting}
                onClick={handleTransmitSonic}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-purple-600 text-[#070618] font-display font-black text-base flex items-center justify-center gap-2.5 shadow-[0_0_32px_-8px_rgba(251,191,36,0.7)] hover:brightness-110 transition-all disabled:opacity-50"
              >
                <Radio className={`w-5 h-5 ${sonicTransmitting ? 'animate-pulse' : ''}`} />
                <span>
                  {sonicTransmitting
                    ? isAr ? `جاري البث الصوتي... ${sonicProgress}%` : `Transmitting... ${sonicProgress}%`
                    : isAr ? 'إرسال المفتاح بالصوت الآن' : 'Transmit Sonic Key'}
                </span>
              </button>

              {/* Live FFT Spectrum */}
              <div className="h-24 rounded-2xl bg-[#050411] border border-purple-500/25 px-3 py-2 flex items-end gap-[3px] overflow-hidden">
                {sonicSpectrum.map((v, i) => {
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

              {/* Live Verified Confirmation */}
              {sonicSession?.lastVerified ? (
                <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/55 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-8 h-8 text-emerald-300 shrink-0" />
                    <div>
                      <div className="font-bold text-emerald-200 text-sm">
                        {isAr ? 'تم الاستلام والتأكيد عبر الهواء!' : 'Air-Gap Key Verified!'}
                      </div>
                      <div className="text-xs text-slate-200">
                        {sonicSession.lastVerified.receiverLabel}
                        {sonicSession.lastVerified.snrDb !== null ? ` • SNR: ${sonicSession.lastVerified.snrDb} dB` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-400/20 font-mono text-xs font-bold text-emerald-200">
                    ×{sonicSession.verifiedCount}
                  </span>
                </div>
              ) : (
                <div className="rounded-xl bg-[#050411] border border-white/10 p-3 text-xs text-slate-300 text-center">
                  {isAr ? 'بانتظار فك التشفير من هاتف اللجنة (المسافة المثالية 0.5 – 1.5م)...' : 'Waiting for receiver phone to decode...'}
                </div>
              )}

              {sonicError && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 p-2.5 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{sonicError}</span>
                </div>
              )}
            </div>

            {/* Dedicated Receiver QR Panel */}
            <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-5 flex flex-col items-center text-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-cyan-300">
                  <QrCode className="w-4 h-4" />
                  <span>{isAr ? 'افتح على هاتف الدكتور' : 'Scan on Receiver Phone'}</span>
                </div>
                <p className="text-[11px] text-slate-300">
                  {isAr ? 'صفحة خفيفة تحتوي زر مايكروفون واحد فقط!' : 'Minimal mobile receiver with one big listen button.'}
                </p>
              </div>

              {sonicQrUrl ? (
                <div className="p-2.5 rounded-2xl bg-[#070618] border border-amber-400/45 shadow-lg">
                  <img src={sonicQrUrl} alt="Sonic Receiver QR" className="w-48 h-48 rounded-xl" />
                </div>
              ) : (
                <div className="w-48 h-48 rounded-2xl bg-[#050411] flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-amber-300" />
                </div>
              )}

              <div className="w-full flex gap-2">
                <button
                  type="button"
                  onClick={copySonicLink}
                  className="flex-1 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  {copiedSonic ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSonic ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ الرابط' : 'Copy')}</span>
                </button>
                <a
                  href={sonicRxUrl}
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
      )}
    </div>
  );
}

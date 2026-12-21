import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Crown,
  Fingerprint,
  Radio,
  Radar,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Unlock,
  Zap,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  FileDown,
  RotateCcw,
  Loader2,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Smartphone,
  Sparkles,
  Megaphone,
  ExternalLink,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { playOmegaSfx, transmitSonicFrame } from '../utils/omegaAudio';

const OMEGA_STORAGE_KEY = 'cs_omega_host_session';

function loadStoredSession() {
  try {
    const raw = sessionStorage.getItem(OMEGA_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// 60fps Live Holographic Radar Canvas
function OmegaRadarCanvas({ nodes = [], lockdownPulse = 0, roomStatus = 'active' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let rafId = null;
    let angle = 0;
    let shockwave = 0;
    let lastPulse = lockdownPulse;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, Math.floor(rect.width));
      const h = Math.max(260, Math.floor(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.42;

      if (lockdownPulse !== lastPulse) {
        lastPulse = lockdownPulse;
        shockwave = 1;
      }

      // Background radial glow
      const isLocked = roomStatus === 'lockdown';
      const bgGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, radius * 1.15);
      if (isLocked) {
        bgGrad.addColorStop(0, 'rgba(244,63,94,0.22)');
        bgGrad.addColorStop(0.55, 'rgba(136,19,55,0.12)');
        bgGrad.addColorStop(1, 'rgba(7,6,24,0)');
      } else {
        bgGrad.addColorStop(0, 'rgba(245,158,11,0.16)');
        bgGrad.addColorStop(0.45, 'rgba(168,85,247,0.14)');
        bgGrad.addColorStop(1, 'rgba(7,6,24,0)');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Concentric rings
      [0.33, 0.66, 1].forEach((f, idx) => {
        ctx.beginPath();
        ctx.arc(cx, cy, radius * f, 0, Math.PI * 2);
        ctx.strokeStyle = isLocked
          ? `rgba(244,63,94,${0.25 + idx * 0.1})`
          : `rgba(168,85,247,${0.22 + idx * 0.08})`;
        ctx.lineWidth = idx === 2 ? 1.8 : 1;
        ctx.setLineDash(idx === 1 ? [6, 6] : []);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Crosshairs
      ctx.strokeStyle = isLocked ? 'rgba(244,63,94,0.18)' : 'rgba(251,191,36,0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - radius, cy);
      ctx.lineTo(cx + radius, cy);
      ctx.moveTo(cx, cy - radius);
      ctx.lineTo(cx, cy + radius);
      ctx.stroke();

      // Rotating radar sweep wedge
      angle += isLocked ? 0.05 : 0.022;
      const sweepGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
      sweepGrad.addColorStop(0, isLocked ? 'rgba(244,63,94,0.02)' : 'rgba(251,191,36,0.02)');
      sweepGrad.addColorStop(1, isLocked ? 'rgba(244,63,94,0.34)' : 'rgba(34,211,238,0.28)');
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, angle - 0.55, angle);
      ctx.closePath();
      ctx.fillStyle = sweepGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      ctx.strokeStyle = isLocked ? 'rgba(251,113,133,0.9)' : 'rgba(34,211,238,0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Shockwave ring on Lockdown
      if (shockwave > 0) {
        const sr = (1.5 - shockwave) * radius * 1.15;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(8, sr), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(244,63,94,${Math.min(1, shockwave)})`;
        ctx.lineWidth = 5 * shockwave;
        ctx.stroke();
        shockwave = Math.max(0, shockwave - 0.015);
      }

      // Draw orbiting judge nodes + energy tethers
      nodes.forEach((node, idx) => {
        const total = Math.max(nodes.length, 1);
        const orbitFactor = 0.48 + ((idx % 3) * 0.2);
        const theta = (idx / total) * Math.PI * 2 - Math.PI / 2 + Math.sin(angle * 0.25 + idx) * 0.04;
        const nx = cx + Math.cos(theta) * radius * orbitFactor;
        const ny = cy + Math.sin(theta) * radius * orbitFactor;

        let color = '#22D3EE';
        if (node.status === 'quarantined' || isLocked) color = '#F43F5E';
        else if (node.webauthn?.verified) color = '#FBBF24';
        else if (node.sonicVerified) color = '#C084FC';
        else if (node.webrtcLeakDetected) color = '#FB923C';

        // Energy beam
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(nx, ny);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = node.webauthn?.verified ? 2.2 : 1.4;
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Pulsing halo
        const pulseR = 11 + Math.sin(angle * 3 + idx) * 3;
        ctx.beginPath();
        ctx.arc(nx, ny, pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Node core
        ctx.beginPath();
        ctx.arc(nx, ny, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();

        // Label
        ctx.font = 'bold 11px Cairo, Inter, sans-serif';
        ctx.fillStyle = '#F8FAFC';
        ctx.textAlign = 'center';
        ctx.fillText(node.displayName.slice(0, 14), nx, ny + 21);
      });

      // Central Omega Core Shield
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fillStyle = isLocked ? '#3B0816' : '#120B2B';
      ctx.fill();
      ctx.strokeStyle = isLocked ? '#FB7185' : '#FBBF24';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = isLocked ? '#FDA4AF' : '#FDE68A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Ω', cx, cy + 1);

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [nodes, lockdownPulse, roomStatus]);

  return <canvas ref={canvasRef} className="w-full h-[300px] sm:h-[360px] rounded-2xl bg-[#050411]" />;
}

// Dual-Wave Keystroke DNA Canvas
function KeystrokeWaveCanvas({ baselineDwell = [], baselineFlight = [], attemptDwell = [], attemptFlight = [] }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.floor(rect.width));
    const h = 150;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Subtle baseline grid
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    [35, 75, 115].forEach((gy) => {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    });

    const baseVec = [...baselineDwell, ...baselineFlight];
    const attVec = [...attemptDwell, ...attemptFlight];
    const maxVal = Math.max(220, ...baseVec, ...attVec);

    const drawSeries = (arr, color, glow) => {
      if (arr.length < 2) return;
      ctx.save();
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = (i / Math.max(arr.length - 1, 1)) * (w - 24) + 12;
        const y = h - 18 - (Math.min(v, maxVal) / maxVal) * (h - 36);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.shadowColor = glow;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.restore();
    };

    drawSeries(baseVec, '#FBBF24', 'rgba(251,191,36,0.85)');
    drawSeries(attVec, '#22D3EE', 'rgba(34,211,238,0.85)');

    if (baseVec.length < 2 && attVec.length < 2) {
      ctx.fillStyle = 'rgba(203,213,225,0.5)';
      ctx.font = '12px Cairo, Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('سجّل إيقاع الكتابة لتظهر موجة الـ DNA الحقيقية بالملي ثانية', w / 2, h / 2);
    }
  }, [baselineDwell, baselineFlight, attemptDwell, attemptFlight]);

  return <canvas ref={canvasRef} className="w-full h-[150px] rounded-xl bg-[#050411] border border-purple-500/25" />;
}

export function ProjectOmegaPage() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  // Host session
  const [hostToken, setHostToken] = useState(() => loadStoredSession()?.hostToken || '');
  const [roomId, setRoomId] = useState(() => loadStoredSession()?.roomId || '');
  const [room, setRoom] = useState(null);
  const [booting, setBooting] = useState(false);
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);

  // Stage controls
  const [activeTab, setActiveTab] = useState('dna'); // 'dna' | 'sonic' | 'radar' | 'ledger'
  const [projectorMode, setProjectorMode] = useState(false);
  const [muted, setMuted] = useState(false);
  const [lockdownPulse, setLockdownPulse] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [showQrModal, setShowQrModal] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  // Chapter 1: Keystroke DNA
  const [phrase, setPhrase] = useState('iraq cyber shield');
  const [subjectLabel, setSubjectLabel] = useState(isAr ? 'د. الحكم الأول' : 'Judge Alpha');
  const [enrollInput, setEnrollInput] = useState('');
  const [enrollSamples, setEnrollSamples] = useState([]);
  const [enrolling, setEnrolling] = useState(false);
  const [challengerLabel, setChallengerLabel] = useState(isAr ? 'المنافس / الحكم الثاني' : 'Judge Beta');
  const [duelInput, setDuelInput] = useState('');
  const [duelResult, setDuelResult] = useState(null);
  const [dueling, setDueling] = useState(false);
  const [lastAttemptWaves, setLastAttemptWaves] = useState({ dwell: [], flight: [] });
  const keyDownMapRef = useRef(new Map());
  const keyLastUpRef = useRef(null);
  const keyDwellRef = useRef([]);
  const keyFlightRef = useRef([]);

  // Chapter 2: Sonic Air-Gap (Host = Transmitter ONLY; Receiver lives on Judge Phone)
  const [sonicTransmitting, setSonicTransmitting] = useState(false);
  const [sonicProgress, setSonicProgress] = useState(0);
  const [sonicSpectrum, setSonicSpectrum] = useState([]);
  const [sonicQrDataUrl, setSonicQrDataUrl] = useState('');

  // Chapter 4: Ledger Tamper & PDF Dossier
  const [tamperIdx, setTamperIdx] = useState(1);
  const [tamperText, setTamperText] = useState('ALTERED_BY_INTRUDER');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [dossierInfo, setDossierInfo] = useState(null);
  const [dossierQrUrl, setDossierQrUrl] = useState('');

  const hostHeaders = useCallback(
    (extra = {}) => ({
      'Content-Type': 'application/json',
      'X-Omega-Host-Token': hostToken,
      ...extra
    }),
    [hostToken]
  );

  const resetCaptureBuffers = () => {
    keyDownMapRef.current.clear();
    keyLastUpRef.current = null;
    keyDwellRef.current = [];
    keyFlightRef.current = [];
  };

  const handleKeyDownCapture = (e) => {
    if (e.key.length !== 1 || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const now = performance.now();
    const code = e.code || e.key;
    if (!keyDownMapRef.current.has(code)) {
      if (keyLastUpRef.current !== null) {
        const flight = Math.max(0, Math.min(2000, now - keyLastUpRef.current));
        keyFlightRef.current.push(Number(flight.toFixed(2)));
      }
      keyDownMapRef.current.set(code, now);
    }
  };

  const handleKeyUpCapture = (e) => {
    if (e.key.length !== 1) return;
    const now = performance.now();
    const code = e.code || e.key;
    const downTs = keyDownMapRef.current.get(code);
    if (downTs !== undefined) {
      const dwell = Math.max(1, Math.min(2000, now - downTs));
      keyDwellRef.current.push(Number(dwell.toFixed(2)));
      keyDownMapRef.current.delete(code);
      keyLastUpRef.current = now;
    }
  };

  const activateNewRoom = async () => {
    setBooting(true);
    setError('');
    try {
      const res = await fetch('/api/omega/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'CYBER SHIELD AI — PROJECT OMEGA LIVE' })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to launch Omega Room');
      sessionStorage.setItem(OMEGA_STORAGE_KEY, JSON.stringify({ roomId: data.room.id, hostToken: data.hostToken }));
      setRoomId(data.room.id);
      setHostToken(data.hostToken);
      setRoom(data.room);
      setEnrollSamples([]);
      setDuelResult(null);
      setDossierInfo(null);
      playOmegaSfx('node_join', muted);
    } catch (err) {
      setError(err.message);
    } finally {
      setBooting(false);
    }
  };

  // Restore existing room from sessionStorage cleanly
  useEffect(() => {
    if (!roomId || !hostToken || room) return;
    setBooting(true);
    fetch(`/api/omega/rooms/${encodeURIComponent(roomId)}`, {
      headers: { 'X-Omega-Host-Token': hostToken }
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('expired');
        const data = await res.json();
        setRoom(data.room);
      })
      .catch(() => {
        sessionStorage.removeItem(OMEGA_STORAGE_KEY);
        setRoomId('');
        setHostToken('');
      })
      .finally(() => setBooting(false));
  }, [roomId, hostToken, room]);

  // Real-time Host WebSocket
  useEffect(() => {
    if (!roomId || !hostToken) return undefined;
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(
      `${proto}://${window.location.host}/ws/omega?roomId=${encodeURIComponent(roomId)}&role=host&token=${encodeURIComponent(hostToken)}`
    );
    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'omega_state' && msg.payload) {
          setRoom((prev) => {
            if (prev && msg.payload.metrics?.hardwareVerifiedNodes > (prev.metrics?.hardwareVerifiedNodes || 0)) {
              playOmegaSfx('hardware_verified', muted);
            } else if (
              prev &&
              (msg.payload.sonicChallenge?.verifiedCount || 0) > (prev.sonicChallenge?.verifiedCount || 0)
            ) {
              playOmegaSfx('match', muted);
            } else if (prev && msg.payload.metrics?.totalNodes > (prev.metrics?.totalNodes || 0)) {
              playOmegaSfx('node_join', muted);
            }
            return msg.payload;
          });
        } else if (msg.type === 'omega_lockdown') {
          setLockdownPulse((p) => p + 1);
          playOmegaSfx('lockdown', muted);
        }
      } catch {
        // Ignore malformed frame
      }
    };
    return () => ws.close();
  }, [roomId, hostToken, muted]);

  const joinUrl = useMemo(() => {
    if (!room?.id || !room?.joinCode) return '';
    return `${window.location.origin}/omega/${room.id}?code=${room.joinCode}`;
  }, [room?.id, room?.joinCode]);

  const sonicJoinUrl = useMemo(() => {
    if (!joinUrl) return '';
    return `${joinUrl}&tab=sonic`;
  }, [joinUrl]);

  useEffect(() => {
    if (!sonicJoinUrl) return;
    QRCode.toDataURL(sonicJoinUrl, {
      width: 280,
      margin: 1,
      color: { dark: '#070618', light: '#FFFFFF' }
    })
      .then(setSonicQrDataUrl)
      .catch(() => {});
  }, [sonicJoinUrl]);

  useEffect(() => {
    if (!joinUrl) return;
    QRCode.toDataURL(joinUrl, {
      width: 360,
      margin: 1,
      color: { dark: '#070618', light: '#FFFFFF' }
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [joinUrl]);

  useEffect(() => {
    if (!dossierInfo?.verifyUrl) return;
    QRCode.toDataURL(dossierInfo.verifyUrl, {
      width: 280,
      margin: 1,
      color: { dark: '#070618', light: '#FFFFFF' }
    })
      .then(setDossierQrUrl)
      .catch(() => {});
  }, [dossierInfo?.verifyUrl]);

  // Silent presentation hotkeys (1-4 tabs, M mute)
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key === '1') setActiveTab('dna');
      else if (e.key === '2') setActiveTab('sonic');
      else if (e.key === '3') setActiveTab('radar');
      else if (e.key === '4') setActiveTab('ledger');
      else if (e.key.toLowerCase() === 'm') setMuted((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const copyText = (val, key) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const speakBriefing = () => {
    if (!window.speechSynthesis || !room) return;
    window.speechSynthesis.cancel();
    const m = room.metrics || {};
    const integrityText = room.chainIntegrity?.valid
      ? 'سلسلة الأدلة التشفيرية سليمة مئة بالمئة وغير متلاعب بها'
      : `تحذير أمني: تم اكتشاف تلاعب عند الكتلة رقم ${room.chainIntegrity?.corruptedIndex}`;
    const text = isAr
      ? `تقرير غرفة عمليات بروجكت أوميغا الحي. عدد عقد اللجنة المتصلة: ${m.totalNodes}. الموثّقة بالبصمة الفيزيائية: ${m.hardwareVerifiedNodes}. حالات الانتحال المكتشفة عبر بصمة الأصابع: ${m.impostorsCaught}. ${integrityText}.`
      : `Project Omega live briefing. Connected nodes: ${m.totalNodes}. Hardware verified: ${m.hardwareVerifiedNodes}. Impostors caught: ${m.impostorsCaught}. Chain integrity: ${room.chainIntegrity?.valid ? 'valid' : 'compromised'}.`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = isAr ? 'ar-SA' : 'en-US';
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  };

  // Keystroke DNA handlers
  const handleRecordEnrollSample = async (e) => {
    e.preventDefault();
    const cleanTyped = enrollInput.trim().toLowerCase().replace(/\s+/g, ' ');
    const targetPhrase = phrase.trim().toLowerCase().replace(/\s+/g, ' ');
    if (cleanTyped !== targetPhrase) {
      setError(isAr ? `اكتب الجملة حرفياً كما هي: "${targetPhrase}"` : `Type the exact phrase: "${targetPhrase}"`);
      return;
    }
    if (keyDwellRef.current.length < 4 || keyFlightRef.current.length < 3) {
      setError(isAr ? 'اكتب الجملة بيدك باستخدام الكيبورد (بدون لصق) لقياس إيقاع الأصابع.' : 'Type manually (no paste) to capture keystroke timings.');
      return;
    }
    setError('');
    const nextSamples = [
      ...enrollSamples,
      { dwellMs: [...keyDwellRef.current], flightMs: [...keyFlightRef.current] }
    ];
    setEnrollSamples(nextSamples);
    setEnrollInput('');
    resetCaptureBuffers();
    playOmegaSfx('click', muted);

    if (nextSamples.length >= 3) {
      setEnrolling(true);
      try {
        const res = await fetch(`/api/omega/rooms/${room.id}/keystroke/enroll`, {
          method: 'POST',
          headers: hostHeaders(),
          body: JSON.stringify({ phrase: targetPhrase, subjectLabel, samples: nextSamples })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Enrollment failed');
        setRoom(data.room);
        playOmegaSfx('match', muted);
      } catch (err) {
        setError(err.message);
      } finally {
        setEnrolling(false);
      }
    }
  };

  const handleRunDuel = async (e) => {
    e.preventDefault();
    if (!room?.keystrokeProfile) return;
    setDueling(true);
    setError('');
    const dwellSnap = [...keyDwellRef.current];
    const flightSnap = [...keyFlightRef.current];
    try {
      const res = await fetch(`/api/omega/rooms/${room.id}/keystroke/duel`, {
        method: 'POST',
        headers: hostHeaders(),
        body: JSON.stringify({
          challengerLabel,
          typedText: duelInput,
          dwellMs: dwellSnap,
          flightMs: flightSnap
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Duel evaluation failed');
      setDuelResult(data.duel);
      setLastAttemptWaves({ dwell: dwellSnap, flight: flightSnap });
      setRoom(data.room);
      setDuelInput('');
      resetCaptureBuffers();
      playOmegaSfx(data.duel.verdict === 'match' ? 'match' : 'impostor', muted);
    } catch (err) {
      setError(err.message);
    } finally {
      setDueling(false);
    }
  };

  // Sonic handlers (Host transmits ONLY; decoding happens on the doctor/judge's phone)
  const handleIssueSonic = async () => {
    setError('');
    try {
      const res = await fetch(`/api/omega/rooms/${room.id}/sonic/issue`, {
        method: 'POST',
        headers: hostHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to issue sonic challenge');
      setRoom(data.room);
      playOmegaSfx('click', muted);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleTransmitSonic = async () => {
    if (!room?.sonicChallenge?.code) return;
    setSonicTransmitting(true);
    setSonicProgress(0);
    setError('');
    try {
      await transmitSonicFrame(room.sonicChallenge.code, {
        onProgress: (p) => setSonicProgress(p),
        onSpectrum: (bins) => setSonicSpectrum(bins)
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSonicTransmitting(false);
      setSonicProgress(100);
    }
  };

  // Ledger & Lockdown handlers
  const handleTamper = async () => {
    setError('');
    try {
      const res = await fetch(`/api/omega/rooms/${room.id}/ledger/tamper`, {
        method: 'POST',
        headers: hostHeaders(),
        body: JSON.stringify({ blockIndex: tamperIdx, alteredText: tamperText })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Tamper test failed');
      setRoom(data.room);
      playOmegaSfx('tamper', muted);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRestoreLedger = async () => {
    setError('');
    try {
      const res = await fetch(`/api/omega/rooms/${room.id}/ledger/restore`, {
        method: 'POST',
        headers: hostHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Restore failed');
      setRoom(data.room);
      playOmegaSfx('match', muted);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLockdown = async () => {
    setError('');
    try {
      const res = await fetch(`/api/omega/rooms/${room.id}/lockdown`, {
        method: 'POST',
        headers: hostHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Lockdown failed');
      setRoom(data.room);
      setLockdownPulse((p) => p + 1);
      playOmegaSfx('lockdown', muted);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExportDossierPdf = async () => {
    setPdfBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/omega/rooms/${room.id}/dossier/pdf`, {
        method: 'POST',
        headers: hostHeaders(),
        body: JSON.stringify({ baseUrl: window.location.origin })
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'PDF generation failed');
      }
      const verifyCode = res.headers.get('X-Omega-Verify-Code') || '';
      const verifyUrl = res.headers.get('X-Omega-Verify-Url') || '';
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CyberShieldAI-OMEGA-${verifyCode || room.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      if (verifyCode) {
        setDossierInfo({ verifyCode, verifyUrl: verifyUrl || `${window.location.origin}/verify/${verifyCode}` });
      }
      playOmegaSfx('hardware_verified', muted);
    } catch (err) {
      setError(err.message);
    } finally {
      setPdfBusy(false);
    }
  };

  // Pre-launch Hero Screen
  if (!room) {
    return (
      <div className="rounded-3xl border border-amber-400/35 bg-[#070618] bg-gradient-to-br from-[#120A2C] via-[#070618] to-[#08132B] p-8 sm:p-12 text-center space-y-6 shadow-2xl">
        <div className="w-24 h-24 mx-auto rounded-3xl bg-gradient-to-br from-amber-500/20 to-purple-600/25 border border-amber-400/50 flex items-center justify-center shadow-[0_0_50px_-10px_rgba(251,191,36,0.65)]">
          <Crown className="w-12 h-12 text-amber-300" />
        </div>
        <div className="space-y-2 max-w-2xl mx-auto">
          <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">CYBER SHIELD AI • FLAGSHIP WAR-ROOM</p>
          <h1 className="font-display text-3xl sm:text-5xl font-black bg-gradient-to-r from-amber-200 via-yellow-300 to-purple-300 bg-clip-text text-transparent">
            PROJECT OMEGA
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            {isAr
              ? 'اضغط لتشغيل غرفة العمليات الحيّة وتوليد سلسلة كتل SHA-256 خاصة بك، ثم قدّم الفصول الأربعة المتتالية أمام لجنة التحكيم بدون أي بيانات وهمية.'
              : 'Launch a fresh cryptographically signed Omega War-Room backed by a real SHA-256 hash-chain, WebSocket sync, acoustic FSK modem, Keystroke DNA, and WebAuthn proofs.'}
          </p>
        </div>
        {error && (
          <div className="max-w-md mx-auto rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}
        <button
          type="button"
          onClick={activateNewRoom}
          disabled={booting}
          className="inline-flex items-center gap-2.5 px-8 py-4 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-purple-500 text-[#070618] font-display font-black text-base shadow-[0_0_38px_-6px_rgba(245,158,11,0.85)] hover:brightness-110 transition-all disabled:opacity-60"
        >
          {booting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Zap className="w-5 h-5 fill-current" />}
          <span>{booting ? (isAr ? 'جاري تهيئة البروتوكول...' : 'Initializing...') : isAr ? 'تفعيل بروتوكول أوميغا الآن' : 'ACTIVATE OMEGA PROTOCOL'}</span>
        </button>
      </div>
    );
  }

  const m = room.metrics || {};
  const chainValid = room.chainIntegrity?.valid !== false;

  const wrapperClass = projectorMode
    ? 'fixed inset-0 z-50 overflow-y-auto bg-[#04030D] p-4 sm:p-6 space-y-5'
    : 'space-y-5';

  return (
    <div className={wrapperClass}>
      {/* Top Sovereign Command Header + Unified KPI Strip */}
      <div className="rounded-3xl border border-amber-400/35 bg-[#070618] bg-gradient-to-r from-[#120A2C] via-[#070618] to-[#08132B] overflow-hidden shadow-2xl">
        <div className="p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-purple-500/20">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/45 text-amber-300 text-[10px] font-black tracking-widest">
                <Crown className="w-3 h-3" />
                <span>PROJECT OMEGA</span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                  wsConnected
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                <span>{wsConnected ? 'WS LIVE' : 'CONNECTING'}</span>
              </span>
              <span className="font-mono text-xs text-purple-200/80">{room.id}</span>
              {room.status === 'lockdown' && (
                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/25 border border-rose-400 text-rose-200 text-[10px] font-black animate-pulse">
                  LOCKDOWN ACTIVE
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-white">
              {isAr ? 'غرفة العمليات السيادية الحية' : 'Sovereign Live War-Room'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={speakBriefing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-cyan-200 text-xs font-bold hover:bg-cyan-500/20"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>{isAr ? 'ملخص صوتي' : 'Voice Brief'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMuted((v) => !v)}
              className="p-2 rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:border-amber-400/40"
              title="Toggle SFX (M)"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
            </button>
            <button
              type="button"
              onClick={() => setProjectorMode((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-purple-400/40 bg-purple-500/15 text-purple-200 text-xs font-bold hover:bg-purple-500/25"
            >
              {projectorMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{projectorMode ? (isAr ? 'خروج من العرض' : 'Exit Stage') : isAr ? 'وضع المسرح' : 'Stage Mode'}</span>
            </button>
            <button
              type="button"
              onClick={activateNewRoom}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 bg-white/5 text-slate-200 text-xs font-bold hover:border-amber-400/40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isAr ? 'غرفة جديدة' : 'New Room'}</span>
            </button>
          </div>
        </div>

        {/* 5-KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 divide-x rtl:divide-x-reverse divide-purple-500/15">
          {[
            { label: isAr ? 'عقد اللجنة' : 'Nodes', value: m.totalNodes || 0, color: 'text-cyan-300' },
            { label: isAr ? 'توقيع WebAuthn' : 'Hardware', value: m.hardwareVerifiedNodes || 0, color: 'text-amber-300' },
            { label: isAr ? 'مصادقة صوتية' : 'Sonic FSK', value: m.sonicVerifiedNodes || 0, color: 'text-purple-300' },
            { label: isAr ? 'انتحال مكتشف' : 'Impostors', value: m.impostorsCaught || 0, color: 'text-rose-300' },
            {
              label: isAr ? 'سلسلة SHA-256' : 'Chain',
              value: chainValid ? (isAr ? 'سليمة' : 'VALID') : isAr ? 'مخترقة' : 'BROKEN',
              color: chainValid ? 'text-emerald-300' : 'text-rose-400 animate-pulse'
            }
          ].map((k) => (
            <div key={k.label} className="p-3.5 text-center">
              <div className="text-[11px] text-slate-400">{k.label}</div>
              <div className={`font-display text-xl sm:text-2xl font-black mt-0.5 ${k.color}`}>{k.value}</div>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/45 bg-[#220912] px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* 4-Chapter Stage Navigation Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          { id: 'dna', num: '01', icon: Fingerprint, title: isAr ? 'كفشة الأصابع DNA' : 'Keystroke DNA', sub: isAr ? 'بصمة سلوكية حية' : 'Behavioral Biometrics' },
          { id: 'sonic', num: '02', icon: Radio, title: isAr ? 'المفتاح الصوتي بالهواء' : 'Air-Gap Sonic Key', sub: '16-FSK + CRC-8' },
          { id: 'radar', num: '03', icon: Radar, title: isAr ? 'رادار اللجنة + WebAuthn' : 'Live Judge Radar', sub: isAr ? 'QR وبصمة فيزيائية' : 'QR + Hardware Proof' },
          { id: 'ledger', num: '04', icon: ShieldCheck, title: isAr ? 'سلسلة SHA-256 والعزل' : 'Hash-Chain & Lockdown', sub: isAr ? 'كشف التزوير وPDF موقّع' : 'Tamper + Signed PDF' }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-2xl p-3.5 text-start border transition-all flex items-center gap-3 ${
                active
                  ? 'border-amber-400/70 bg-[#160F36] shadow-[0_0_24px_-6px_rgba(251,191,36,0.5)]'
                  : 'border-purple-500/25 bg-[#070618] hover:border-purple-400/50'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  active ? 'bg-amber-400 text-[#070618]' : 'bg-purple-500/15 text-purple-300'
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono text-amber-300/80">ACT {tab.num}</div>
                <div className="font-display font-bold text-xs sm:text-sm text-white truncate">{tab.title}</div>
                <div className="text-[10px] text-slate-400 truncate">{tab.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* ACT 01: KEYSTROKE DNA DUEL */}
      {activeTab === 'dna' && (
        <div className="grid lg:grid-cols-2 gap-5">
          {/* Enroll Subject A */}
          <div className="rounded-3xl border border-amber-400/35 bg-[#070618] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-black text-amber-200 flex items-center gap-2">
                <Fingerprint className="w-5 h-5 text-amber-400" />
                <span>{isAr ? 'الخطوة 1: تسجيل بصمة أصابع الحكم الأول' : 'Step 1: Enroll Subject A'}</span>
              </h2>
              <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/35">
                {enrollSamples.length}/3
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">{isAr ? 'اسم صاحب البصمة' : 'Subject Name'}</label>
                <input
                  value={subjectLabel}
                  onChange={(e) => setSubjectLabel(e.target.value)}
                  className="w-full rounded-xl bg-[#04030D] border border-purple-500/30 px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">{isAr ? 'جملة الاختبار غير السرية' : 'Harmless Phrase'}</label>
                <input
                  value={phrase}
                  onChange={(e) => {
                    setPhrase(e.target.value);
                    setEnrollSamples([]);
                    resetCaptureBuffers();
                  }}
                  className="w-full rounded-xl bg-[#04030D] border border-purple-500/30 px-3 py-2 font-mono text-amber-200"
                />
              </div>
            </div>

            <form onSubmit={handleRecordEnrollSample} className="space-y-3">
              <p className="text-xs text-slate-300">
                {isAr
                  ? `اكتب الجملة "${phrase}" يدوياً واضغط Enter ثلاث مرات لبناء موجة الإيقاع الحقيقية (Dwell + Flight):`
                  : `Type "${phrase}" manually and press Enter 3 times to capture dwell & flight timings:`}
              </p>
              <input
                type="text"
                dir="ltr"
                value={enrollInput}
                onChange={(e) => setEnrollInput(e.target.value)}
                onKeyDown={handleKeyDownCapture}
                onKeyUp={handleKeyUpCapture}
                onPaste={(e) => e.preventDefault()}
                placeholder={phrase}
                className="w-full rounded-xl bg-[#04030D] border border-amber-400/45 px-4 py-3 font-mono text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400/40"
              />
              <div className="flex items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={enrolling}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 text-[#070618] font-bold text-xs hover:brightness-110"
                >
                  {enrolling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{enrollSamples.length >= 2 ? (isAr ? 'تسجيل واعتماد البصمة (3/3)' : 'Finalize Profile (3/3)') : isAr ? `حفظ العيّنة (${enrollSamples.length + 1}/3)` : `Capture Sample (${enrollSamples.length + 1}/3)`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEnrollSamples([]);
                    setEnrollInput('');
                    resetCaptureBuffers();
                  }}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  {isAr ? 'إعادة ضبط' : 'Reset'}
                </button>
              </div>
            </form>

            {room.keystrokeProfile && (
              <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isAr ? `تم قفل بصمة ${room.keystrokeProfile.subjectLabel || subjectLabel} بنجاح!` : 'Baseline DNA Profile Locked!'}</span>
                </div>
                <div className="font-mono text-[11px]">
                  AVG DWELL: {room.keystrokeProfile.avgDwellMs}ms • AVG FLIGHT: {room.keystrokeProfile.avgFlightMs}ms • SAMPLES: {room.keystrokeProfile.samplesCount}
                </div>
              </div>
            )}
          </div>

          {/* Duel Arena */}
          <div className="rounded-3xl border border-cyan-400/35 bg-[#070618] p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-black text-cyan-200 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              <span>{isAr ? 'الخطوة 2: المبارزة — حاول تقلّد الدكتور!' : 'Step 2: Impostor Duel Arena'}</span>
            </h2>

            <form onSubmit={handleRunDuel} className="space-y-3">
              <input
                value={challengerLabel}
                onChange={(e) => setChallengerLabel(e.target.value)}
                placeholder={isAr ? 'اسم المتحدي' : 'Challenger name'}
                className="w-full rounded-xl bg-[#04030D] border border-cyan-400/30 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                dir="ltr"
                value={duelInput}
                onChange={(e) => setDuelInput(e.target.value)}
                onKeyDown={handleKeyDownCapture}
                onKeyUp={handleKeyUpCapture}
                onPaste={(e) => e.preventDefault()}
                disabled={!room.keystrokeProfile}
                placeholder={room.keystrokeProfile ? room.keystrokeProfile.phrase : isAr ? 'سجّل البصمة أولاً...' : 'Enroll Subject A first...'}
                className="w-full rounded-xl bg-[#04030D] border border-cyan-400/45 px-4 py-3 font-mono text-sm text-white disabled:opacity-45"
              />
              <button
                type="submit"
                disabled={!room.keystrokeProfile || dueling}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white font-display font-black text-sm disabled:opacity-45"
              >
                {dueling ? (isAr ? 'جاري مقارنة الإيقاع...' : 'Analyzing DNA...') : isAr ? 'اكشف إذا هذا نفسه أم منتحل!' : 'VERIFY IDENTITY DNA'}
              </button>
            </form>

            <KeystrokeWaveCanvas
              baselineDwell={room.keystrokeProfile?.dwellMean || []}
              baselineFlight={room.keystrokeProfile?.flightMean || []}
              attemptDwell={lastAttemptWaves.dwell}
              attemptFlight={lastAttemptWaves.flight}
            />
            <div className="flex items-center justify-center gap-5 text-[11px] text-slate-300">
              <span className="flex items-center gap-1.5"><span className="w-3 h-1 rounded bg-amber-400" />{isAr ? 'بصمة صاحب الجهاز' : 'Baseline'}</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-1 rounded bg-cyan-400" />{isAr ? 'المحاولة الحالية' : 'Challenger'}</span>
            </div>

            {duelResult && (
              <div
                className={`rounded-2xl border-2 p-4 text-center space-y-1.5 ${
                  duelResult.verdict === 'match'
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-500 bg-rose-500/20 text-rose-100'
                }`}
              >
                <div className="font-display text-xl font-black">
                  {duelResult.verdict === 'match'
                    ? isAr ? `✅ تطابق البصمة الحركية! (${duelResult.similarityScore}%)` : `✅ IDENTITY MATCH (${duelResult.similarityScore}%)`
                    : duelResult.verdict === 'wrong_phrase'
                      ? isAr ? '❌ الجملة نفسها غير متطابقة — أعد الكتابة' : '❌ Phrase mismatch'
                      : isAr
                        ? `🚨 موقوف! الكلمة صح 100% بس هاي مو أصابع الدكتور! (انتحال ${duelResult.impostorRisk}%)`
                        : `🚨 IMPOSTOR DETECTED! (${duelResult.impostorRisk}% Risk)`}
                </div>
                <div className="font-mono text-[11px] opacity-90">
                  Dwell: {duelResult.dwellSimilarity}% • Flight: {duelResult.flightSimilarity}% • Cosine: {duelResult.rhythmCosine} • Z: {duelResult.weightedZ}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ACT 02: AIR-GAPPED SONIC KEY */}
      {activeTab === 'sonic' && (
        <div className="rounded-3xl border border-purple-500/35 bg-[#070618] p-5 sm:p-7 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-black text-purple-200 flex items-center gap-2">
                <Radio className="w-6 h-6 text-purple-400" />
                <span>{isAr ? 'نقل مفتاح تشفير سري بالهواء عبر الصوت (16-FSK)' : 'Air-Gapped Sonic Key Transfer (16-FSK)'}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {isAr
                  ? 'بدون إنترنت، بدون بلوتوث، بدون Wi-Fi، وبدون QR: ينقل السيرفر رمزاً عشوائياً + تدقيق CRC-8 عبر موجات صوتية مسموعة (1200–3450 Hz).'
                  : 'Transfers an ephemeral 24-bit nonce + CRC-8 checksum across open air using audible 16-tone FSK modulation.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleIssueSonic}
              className="px-5 py-3 rounded-2xl bg-purple-600 text-white font-bold text-xs sm:text-sm hover:brightness-110 shrink-0"
            >
              {room.sonicChallenge ? (isAr ? 'توليد مفتاح جديد' : 'Rotate Key') : isAr ? 'توليد مفتاح صوتي الآن' : 'Issue Sonic Key'}
            </button>
          </div>

          {room.sonicChallenge && (
            <div className="grid lg:grid-cols-2 gap-5 items-center">
              <div className="rounded-2xl border border-amber-400/40 bg-[#04030D] p-6 text-center space-y-4">
                <div className="text-[11px] font-mono text-purple-300 tracking-widest uppercase">
                  ACTIVE 16-FSK FRAME (CODE + CRC-8)
                </div>
                <div className="font-mono text-4xl sm:text-5xl font-black tracking-[0.22em] text-amber-300" dir="ltr">
                  {room.sonicChallenge.code}
                  <span className="text-purple-400 text-2xl sm:text-3xl ms-2">{room.sonicChallenge.crc8}</span>
                </div>
                <button
                  type="button"
                  onClick={handleTransmitSonic}
                  disabled={sonicTransmitting}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-purple-600 text-[#070618] font-display font-black text-sm shadow-lg disabled:opacity-60"
                >
                  {sonicTransmitting ? `TRANSMITTING... ${sonicProgress}%` : isAr ? '🔊 إرسال المفتاح عبر السماعة الآن' : '🔊 TRANSMIT VIA SPEAKERS'}
                </button>
                <div className="text-[11px] text-slate-400">
                  {isAr ? `الأجهزة التي التقطت المفتاح بنجاح: ${room.sonicChallenge.verifiedCount || 0}` : `Verified captures: ${room.sonicChallenge.verifiedCount || 0}`}
                </div>
              </div>

              <div className="space-y-4">
                {/* Live FFT Spectrum */}
                <div className="h-32 rounded-2xl bg-[#04030D] border border-purple-500/30 p-3 flex items-end gap-0.5">
                  {(sonicSpectrum.length ? sonicSpectrum.slice(0, 64) : new Array(64).fill(6)).map((v, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t bg-gradient-to-t from-purple-700 via-cyan-400 to-amber-300 transition-all duration-75"
                      style={{ height: `${Math.max(4, Math.round((v / 255) * 100))}%` }}
                    />
                  ))}
                </div>

                {/* Doctor's Phone Receiver Panel (NO host mic on presenter screen!) */}
                <div className="rounded-2xl border border-purple-400/35 bg-[#0A0820] p-4 flex flex-col sm:flex-row items-center gap-4">
                  {sonicQrDataUrl && (
                    <div className="p-2 rounded-xl bg-white shrink-0 shadow-[0_0_24px_-6px_rgba(168,85,247,0.65)]">
                      <img src={sonicQrDataUrl} alt="Doctor Sonic Receiver QR" className="w-28 h-28 object-contain" />
                    </div>
                  )}
                  <div className="space-y-2 text-xs text-center sm:text-start flex-1 min-w-0">
                    <div className="font-bold text-amber-200 flex items-center justify-center sm:justify-start gap-1.5">
                      <Smartphone className="w-4 h-4 text-purple-300 shrink-0" />
                      <span>{isAr ? 'الاستقبال يكون على جهاز الدكتور فقط' : 'Receiver Runs on Judge Phone Only'}</span>
                    </div>
                    <ol className="text-[11px] text-slate-300 space-y-1 leading-relaxed">
                      <li>{isAr ? '1. يمسح الدكتور هذا الرمز بهاتفه ويضغط «افتح المايك واستمع».' : '1. Judge scans this QR and taps "Listen" on their phone.'}</li>
                      <li>{isAr ? '2. اضغط زر الإرسال الصوتي هنا من اللابتوب (ثانيتين فقط).' : '2. Click Transmit on this laptop (2-second burst).'}</li>
                      <li>{isAr ? '3. بمجرد ما يفك هاتف الدكتور الإشارة تظهر النتيجة هنا فوراً!' : '3. Verification appears live right here via WebSocket!'}</li>
                    </ol>
                    <button
                      type="button"
                      onClick={() => copyText(sonicJoinUrl, 'sonicUrl')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-white"
                    >
                      {copiedKey === 'sonicUrl' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'sonicUrl' ? (isAr ? 'تم نسخ رابط الاستقبال' : 'Copied!') : isAr ? 'نسخ رابط الاستقبال للهاتف' : 'Copy Sonic Receiver Link'}</span>
                    </button>
                  </div>
                </div>

                {/* Live Capture Confirmation Banner (pushed from Doctor's phone via WebSocket) */}
                {room.sonicChallenge.lastVerifiedBy ? (
                  <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-500/15 p-3.5 text-center space-y-1">
                    <div className="font-display font-black text-sm sm:text-base text-emerald-200">
                      ✅ {isAr
                        ? `التقطه جهاز «${room.sonicChallenge.lastVerifiedBy.nodeLabel}» من الهواء بنجاح!`
                        : `Captured over air by ${room.sonicChallenge.lastVerifiedBy.nodeLabel}!`}
                    </div>
                    <div className="font-mono text-[11px] text-emerald-100/90">
                      CRC-8 VERIFIED{room.sonicChallenge.lastVerifiedBy.snrDb !== null ? ` • SNR: ${room.sonicChallenge.lastVerifiedBy.snrDb} dB` : ''} • CODE: {room.sonicChallenge.code}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-cyan-400/35 bg-cyan-500/5 px-3.5 py-2.5 text-[11px] text-cyan-200/90 text-center">
                    {isAr
                      ? 'بانتظار التقاط هاتف الدكتور للإشارة الصوتية... (تظهر النتيجة هنا لحظياً بدون تحديث الصفحة)'
                      : 'Waiting for judge phone to decode the acoustic burst over air...'}
                  </div>
                )}
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {isAr
                    ? 'أمانة علمية: يعمل البث الصوتي بأفضل دقة على مسافة 0.5 – 1.5 متر وبهدوء نسبي وقت الإرسال (حوالي ثانيتين). يوجد بديل إدخال يدوي في صفحة هاتف الحكم في حال ضوضاء القاعة.'
                    : 'Scientific note: Optimal audible FSK decoding occurs at 0.5–1.5m with low ambient echo during the 2-second burst.'}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ACT 03: LIVE JUDGE RADAR + QR + WEBAUTHN */}
      {activeTab === 'radar' && (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-3xl border border-amber-400/35 bg-[#070618] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-black text-amber-200 flex items-center gap-2">
                <Radar className="w-5 h-5 text-cyan-400" />
                <span>{isAr ? 'رادار هواتف لجنة التحكيم المباشر' : 'Live Judge Phone Radar'}</span>
              </h2>
              <div className="flex flex-wrap gap-2 text-[10px] font-bold">
                <span className="text-amber-300">● WebAuthn</span>
                <span className="text-purple-300">● Sonic</span>
                <span className="text-cyan-300">● Online</span>
                <span className="text-orange-300">● WebRTC Leak</span>
              </div>
            </div>

            <OmegaRadarCanvas nodes={room.nodes || []} lockdownPulse={lockdownPulse} roomStatus={room.status} />

            {/* Live Connected Nodes List */}
            <div className="grid sm:grid-cols-2 gap-3 max-h-64 overflow-y-auto pe-1">
              {(room.nodes || []).length === 0 ? (
                <div className="sm:col-span-2 rounded-2xl border border-dashed border-purple-500/30 p-6 text-center text-xs text-slate-400">
                  {isAr ? 'امسح الـ QR Code بهاتف عضو اللجنة ليشتعل فوراً على الرادار!' : 'Scan the QR code to see judge nodes appear live.'}
                </div>
              ) : (
                room.nodes.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-2xl border p-3.5 text-xs space-y-1.5 ${
                      n.status === 'quarantined'
                        ? 'border-rose-500/60 bg-rose-500/15'
                        : n.webauthn?.verified
                          ? 'border-amber-400/60 bg-amber-500/10'
                          : 'border-purple-500/30 bg-[#04030D]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white truncate">{n.displayName}</span>
                      <span className="font-mono text-[10px] text-amber-300">EXP {n.exposureScore}/100</span>
                    </div>
                    <div className="text-[11px] text-slate-300 truncate">{n.deviceType} • {n.os} • {n.country}</div>
                    <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-bold">
                      {n.webauthn?.verified && <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-200">WebAuthn ✓</span>}
                      {n.sonicVerified && <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-200">Sonic ✓</span>}
                      {n.webrtcLeakDetected && <span className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-200">WebRTC Leak</span>}
                      {n.status === 'quarantined' && <span className="px-2 py-0.5 rounded bg-rose-500/25 text-rose-200">QUARANTINED</span>}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Giant Scannable QR Box */}
          <div className="rounded-3xl border border-purple-500/35 bg-[#070618] p-5 flex flex-col items-center justify-between gap-4 text-center">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-amber-300 font-bold text-xs">
                <QrCode className="w-4 h-4" />
                <span>{isAr ? 'امسح بالكاميرا للانضمام للرادار' : 'Scan to Join Radar'}</span>
              </div>
              <p className="font-mono text-lg font-black text-white tracking-widest">{room.joinCode}</p>
            </div>
            {qrDataUrl && (
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="p-3 rounded-2xl bg-white shadow-[0_0_40px_-8px_rgba(251,191,36,0.65)] hover:scale-105 transition-transform"
              >
                <img src={qrDataUrl} alt="Omega Join QR" className="w-52 h-52 object-contain" />
              </button>
            )}
            <div className="w-full space-y-2">
              <button
                type="button"
                onClick={() => copyText(joinUrl, 'join')}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
              >
                {copiedKey === 'join' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copiedKey === 'join' ? (isAr ? 'تم نسخ الرابط' : 'Copied!') : isAr ? 'نسخ رابط اللجنة' : 'Copy Join URL'}</span>
              </button>
              <a
                href={joinUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-cyan-400/35 text-cyan-200 text-xs font-bold hover:bg-cyan-500/10"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{isAr ? 'تجربة صفحة الهاتف الآن' : 'Open Node Page'}</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ACT 04: SHA-256 HASH-CHAIN + TAMPER + LOCKDOWN + SIGNED PDF */}
      {activeTab === 'ledger' && (
        <div className="space-y-5">
          {/* Action Control Bar */}
          <div className="rounded-3xl border border-amber-400/35 bg-[#070618] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleTamper}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600/85 hover:bg-rose-500 text-white text-xs font-black"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>{isAr ? 'اختبار التلاعب بكتلة واحدة' : 'Simulate 1-Char Tamper'}</span>
              </button>
              {room.hasTamperBackup && (
                <button
                  type="button"
                  onClick={handleRestoreLedger}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black"
                >
                  <Unlock className="w-4 h-4" />
                  <span>{isAr ? 'استعادة السجل الموثّق الأصلي' : 'Restore Authentic Chain'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLockdown}
                disabled={room.status === 'lockdown'}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-700 to-orange-600 text-white text-xs font-black shadow-[0_0_25px_-5px_rgba(244,63,94,0.8)] disabled:opacity-45"
              >
                <Lock className="w-4 h-4" />
                <span>{room.status === 'lockdown' ? (isAr ? 'تم العزل الفوري ✓' : 'LOCKED DOWN') : isAr ? 'OMEGA LOCKDOWN — عزل القاعة' : 'OMEGA LOCKDOWN'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportDossierPdf}
              disabled={pdfBusy}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-[#070618] font-display font-black text-xs sm:text-sm hover:brightness-110 disabled:opacity-50"
            >
              {pdfBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              <span>{isAr ? 'تصدير PDF موقّع بـ HMAC-SHA256' : 'Export Signed PDF Dossier'}</span>
            </button>
          </div>

          {/* Integrity Banner */}
          <div
            className={`rounded-2xl border-2 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              chainValid
                ? 'border-emerald-400/55 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500 bg-rose-500/20 text-rose-100 animate-pulse'
            }`}
          >
            <div className="flex items-center gap-3">
              {chainValid ? <ShieldCheck className="w-7 h-7 text-emerald-400 shrink-0" /> : <ShieldAlert className="w-7 h-7 text-rose-400 shrink-0" />}
              <div>
                <div className="font-display font-black text-base">
                  {chainValid
                    ? isAr ? `سلسلة الأدلة التشفيرية سليمة 100% (${room.chainIntegrity?.totalBlocks} كتلة)` : 'SHA-256 Hash-Chain Authentic & Intact'
                    : isAr
                      ? `🚨 تم كشف التزوير في 1 ملي ثانية! انكسرت السلسلة بدءاً من الكتلة #${room.chainIntegrity?.corruptedIndex}`
                      : `🚨 TAMPER DETECTED! Chain broken at Block #${room.chainIntegrity?.corruptedIndex}`}
                </div>
                <div className="font-mono text-[11px] opacity-85 break-all">
                  ROOT: {room.chainIntegrity?.rootHash}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs shrink-0">
              <input
                type="number"
                min={0}
                max={Math.max(0, (room.chain?.length || 1) - 1)}
                value={tamperIdx}
                onChange={(e) => setTamperIdx(Number(e.target.value))}
                className="w-16 rounded-lg bg-[#04030D] border border-white/20 px-2 py-1 font-mono text-white text-center"
                title="Block index to tamper"
              />
              <input
                type="text"
                value={tamperText}
                onChange={(e) => setTamperText(e.target.value)}
                className="w-36 rounded-lg bg-[#04030D] border border-white/20 px-2 py-1 font-mono text-rose-200"
              />
            </div>
          </div>

          {/* Signed Dossier QR Seal */}
          {dossierInfo && (
            <div className="rounded-3xl border border-amber-400/50 bg-[#0F0B29] p-5 flex flex-col sm:flex-row items-center gap-5">
              {dossierQrUrl && (
                <div className="p-2.5 rounded-xl bg-white shrink-0">
                  <img src={dossierQrUrl} alt="Verify Dossier QR" className="w-28 h-28" />
                </div>
              )}
              <div className="space-y-1.5 text-center sm:text-start">
                <div className="font-bold text-amber-300 text-sm">
                  {isAr ? 'تم إصدار وتوقيع الشهادة بنجاح — امسح الـ QR للتحقق العام:' : 'Signed Dossier Ready — Scan QR to Verify Publicly:'}
                </div>
                <div className="font-mono text-lg font-black text-white">{dossierInfo.verifyCode}</div>
                <a
                  href={dossierInfo.verifyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-mono text-cyan-300 hover:underline break-all"
                >
                  <span>{dossierInfo.verifyUrl}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            </div>
          )}

          {/* Blockchain Visual Grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {(room.chain || []).map((blk) => {
              const evalBlk = (room.chainIntegrity?.blocks || []).find((b) => b.index === blk.index);
              const ok = evalBlk ? evalBlk.valid : true;
              return (
                <div
                  key={blk.index}
                  className={`rounded-2xl border p-4 space-y-2 text-xs font-mono ${
                    ok
                      ? 'border-emerald-400/35 bg-[#070618]'
                      : 'border-rose-500 bg-[#260813] shadow-[0_0_24px_-6px_rgba(244,63,94,0.85)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`font-black ${ok ? 'text-amber-300' : 'text-rose-300'}`}>
                      BLOCK #{blk.index}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/30 text-rose-200'}`}>
                      {ok ? 'INTACT' : 'BROKEN'}
                    </span>
                  </div>
                  <div className="text-white font-bold text-[11px] truncate">{blk.eventType}</div>
                  <div className="text-slate-400 text-[10px] truncate">Actor: {blk.actor}</div>
                  <div className="text-[10px] text-purple-300 truncate">PREV: {String(blk.prevHash || '').slice(0, 18)}...</div>
                  <div className="text-[10px] text-cyan-300 truncate">HASH: {String(blk.hash || '').slice(0, 18)}...</div>
                  {!ok && evalBlk && (
                    <div className="text-[10px] text-rose-200 bg-black/40 p-1.5 rounded truncate">
                      EXP: {String(evalBlk.expectedHash || '').slice(0, 18)}...
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Fullscreen Projector QR Modal */}
      {showQrModal && qrDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-5"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="rounded-3xl bg-[#0B0920] border-2 border-amber-400/60 p-7 text-center space-y-4 max-w-md w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-display text-2xl font-black text-amber-300">
              {isAr ? 'امسح بهاتفك الآن للانضمام!' : 'Scan With Your Phone Now!'}
            </div>
            <div className="p-4 rounded-2xl bg-white inline-block">
              <img src={qrDataUrl} alt="Omega Projector QR" className="w-72 h-72 object-contain" />
            </div>
            <div className="font-mono text-2xl font-black tracking-[0.25em] text-white">{room.joinCode}</div>
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="px-6 py-2 rounded-xl bg-white/15 text-white text-xs font-bold"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

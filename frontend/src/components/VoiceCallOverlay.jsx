import React, { useEffect, useRef, useState, useCallback } from 'react';
import { PhoneOff, Mic, MicOff, Volume2, X, Zap } from 'lucide-react';
import { apiPost } from '../utils/api';
import {
  isSpeechRecognitionSupported,
  startVoiceRecognition,
  speakAiText,
  stopAiSpeech
} from '../utils/aiVoice';

// Hands-free Continuous Live Voice Call Overlay (Listen -> Ultra-fast Reply -> Neural Voice -> Auto Re-listen)
export function VoiceCallOverlay({ open, onClose, lang = 'ar', style = 'iraqi', voice = 'fahad', onTurnCompleted }) {
  const isAr = lang === 'ar';
  const [phase, setPhase] = useState('idle'); // 'listening' | 'thinking' | 'speaking' | 'muted' | 'error'
  const [userCaption, setUserCaption] = useState('');
  const [aiCaption, setAiCaption] = useState('');
  const [latencyMs, setLatencyMs] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedVoice, setSelectedVoice] = useState(voice);
  const [muted, setMuted] = useState(false);

  const activeRef = useRef(false);
  const mutedRef = useRef(false);
  const recRef = useRef(null);
  const historyRef = useRef([]);
  const restartTimerRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    setSelectedVoice(voice);
  }, [voice]);

  const clearTimersAndMedia = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (abortRef.current) {
      try {
        abortRef.current.abort();
      } catch {
        // Ignore
      }
      abortRef.current = null;
    }
    if (recRef.current) {
      try {
        recRef.current.onend = null;
        recRef.current.abort();
      } catch {
        // Ignore
      }
      recRef.current = null;
    }
    stopAiSpeech();
  }, []);

  const beginListening = useCallback(() => {
    if (!activeRef.current || mutedRef.current) {
      setPhase(mutedRef.current ? 'muted' : 'idle');
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setPhase('error');
      setErrorMsg(isAr ? 'المكالمة الصوتية المباشرة تعمل على Google Chrome أو Microsoft Edge.' : 'Live voice call requires Chrome or Edge.');
      return;
    }
    if (recRef.current) {
      try {
        recRef.current.onend = null;
        recRef.current.abort();
      } catch {
        // Ignore
      }
      recRef.current = null;
    }
    setErrorMsg('');
    setPhase('listening');
    setUserCaption('');

    let capturedFinal = false;
    try {
      const rec = startVoiceRecognition({
        lang,
        onInterim: (txt) => {
          setUserCaption(txt);
        },
        onFinal: (finalText) => {
          capturedFinal = true;
          handleUserTurn(finalText);
        },
        onError: (msg) => {
          if (/permission|مايكروفون/i.test(String(msg || ''))) {
            setPhase('error');
            setErrorMsg(msg);
          }
        },
        onEnd: () => {
          recRef.current = null;
          if (!capturedFinal && activeRef.current && !mutedRef.current) {
            // Auto re-arm gently if user paused silently without speaking
            restartTimerRef.current = setTimeout(() => {
              if (activeRef.current && !mutedRef.current) beginListening();
            }, 350);
          }
        }
      });
      recRef.current = rec;
    } catch (err) {
      setPhase('error');
      setErrorMsg(err.message);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, isAr]);

  const handleUserTurn = useCallback(
    async (spokenText) => {
      const clean = String(spokenText || '').trim();
      if (!clean || !activeRef.current) return;
      setUserCaption(clean);
      setPhase('thinking');
      setErrorMsg('');

      const t0 = performance.now();
      try {
        const res = await apiPost('/ai-analyst/chat', {
          message: clean,
          lang,
          style,
          voiceMode: true, // Ultra-fast 1-2 short natural Iraqi sentences!
          provider: 'auto',
          powerMode: 'fast',
          history: historyRef.current.slice(-6)
        });
        if (!activeRef.current) return;

        const reply = String(res.reply || '').trim();
        const totalMs = Math.round(performance.now() - t0);
        setLatencyMs(res.latencyMs || totalMs);
        setAiCaption(reply);

        historyRef.current = [
          ...historyRef.current.slice(-4),
          { role: 'user', text: clean },
          { role: 'assistant', text: reply }
        ];
        onTurnCompleted?.({ user: clean, reply, meta: { live: res.live, model: res.model, latencyMs: res.latencyMs || totalMs } });

        setPhase('speaking');
        speakAiText(reply, lang, {
          voice: selectedVoice,
          onStart: () => {
            if (activeRef.current) setPhase('speaking');
          },
          onEnd: () => {
            if (!activeRef.current) return;
            // Brief acoustic echo guard before re-opening mic
            restartTimerRef.current = setTimeout(() => {
              if (activeRef.current && !mutedRef.current) beginListening();
              else if (mutedRef.current) setPhase('muted');
            }, 260);
          }
        });
      } catch (err) {
        if (!activeRef.current) return;
        setErrorMsg(err.message || (isAr ? 'تعذر الرد حالياً' : 'Reply failed'));
        restartTimerRef.current = setTimeout(() => {
          if (activeRef.current && !mutedRef.current) beginListening();
        }, 1200);
      }
    },
    [lang, style, selectedVoice, beginListening, isAr, onTurnCompleted]
  );

  // Start call automatically when opened; full cleanup on close
  useEffect(() => {
    if (!open) {
      activeRef.current = false;
      clearTimersAndMedia();
      return undefined;
    }
    activeRef.current = true;
    mutedRef.current = false;
    setMuted(false);
    setAiCaption('');
    setUserCaption('');
    setLatencyMs(null);
    setErrorMsg('');

    // Unlock audio context immediately on call open gesture
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        setTimeout(() => ctx.close().catch(() => {}), 200);
      }
    } catch {
      // Ignore
    }

    // Brief warm greeting, then immediately listen!
    const greet = isAr ? 'هلا بيك! دا أسمعك، تفضّل.' : 'Hey! I am listening, go ahead.';
    setAiCaption(greet);
    setPhase('speaking');
    speakAiText(greet, lang, {
      voice: selectedVoice,
      onEnd: () => {
        if (activeRef.current && !mutedRef.current) {
          restartTimerRef.current = setTimeout(beginListening, 220);
        }
      }
    });

    return () => {
      activeRef.current = false;
      clearTimersAndMedia();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleInterrupt = () => {
    if (phase === 'speaking') {
      stopAiSpeech();
      clearTimersAndMedia();
      beginListening();
    } else if (phase === 'muted') {
      mutedRef.current = false;
      setMuted(false);
      beginListening();
    } else if (phase === 'error') {
      beginListening();
    }
  };

  const toggleMute = () => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    if (next) {
      clearTimersAndMedia();
      setPhase('muted');
    } else {
      beginListening();
    }
  };

  const endCall = () => {
    activeRef.current = false;
    clearTimersAndMedia();
    onClose?.();
  };

  const orbClass =
    phase === 'listening'
      ? 'from-emerald-400 via-cyan-400 to-blue-500 shadow-[0_0_90px_-10px_rgba(34,211,238,0.9)] scale-105'
      : phase === 'thinking'
        ? 'from-purple-500 via-fuchsia-500 to-indigo-500 shadow-[0_0_90px_-10px_rgba(168,85,247,0.9)] animate-pulse'
        : phase === 'speaking'
          ? 'from-amber-300 via-yellow-400 to-purple-500 shadow-[0_0_100px_-6px_rgba(251,191,36,0.95)] scale-110'
          : 'from-slate-600 to-slate-800 shadow-none';

  const statusLabel =
    phase === 'listening'
      ? isAr
        ? 'دا أسمعك… احچي هسه'
        : 'Listening… speak now'
      : phase === 'thinking'
        ? isAr
          ? 'ثانية… دا أفكّر'
          : 'Thinking…'
        : phase === 'speaking'
          ? isAr
            ? 'ديرد عليك (اضغط الدائرة للمقاطعة)'
            : 'Speaking (tap orb to interrupt)'
          : phase === 'muted'
            ? isAr
              ? 'المايك مكتوم'
              : 'Microphone muted'
            : isAr
              ? 'اضغط الدائرة لإعادة المحاولة'
              : 'Tap orb to retry';

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="fixed inset-0 z-[70] bg-[#04030D] bg-gradient-to-b from-[#0E0826] via-[#04030D] to-[#060E24] text-white flex flex-col justify-between p-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{isAr ? 'مكالمة صوتية حيّة' : 'LIVE VOICE CALL'}</span>
          </span>
          {latencyMs && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-amber-200 font-mono text-[11px]">
              <Zap className="w-3 h-3" />
              <span>{latencyMs}ms</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={endCall}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-slate-200"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Center Interactive Living Orb */}
      <div className="flex flex-col items-center justify-center text-center space-y-7 max-w-xl mx-auto w-full">
        <button
          type="button"
          onClick={handleInterrupt}
          className={`relative w-44 h-44 sm:w-52 sm:h-52 rounded-full bg-gradient-to-br ${orbClass} transition-all duration-300 flex items-center justify-center focus:outline-none`}
          aria-label="Voice Call Orb"
        >
          <span className="absolute inset-3 rounded-full bg-[#060414]/65 backdrop-blur-md flex items-center justify-center border border-white/20">
            {phase === 'speaking' ? (
              <Volume2 className="w-16 h-16 text-amber-200 animate-pulse" />
            ) : phase === 'muted' ? (
              <MicOff className="w-14 h-14 text-slate-400" />
            ) : (
              <Mic className={`w-14 h-14 ${phase === 'listening' ? 'text-cyan-200 animate-pulse' : 'text-purple-200'}`} />
            )}
          </span>
        </button>

        <div className="space-y-3 min-h-[110px]">
          <p className="text-sm font-bold text-cyan-200 tracking-wide">{statusLabel}</p>
          {userCaption && (
            <p className="text-xs sm:text-sm text-slate-300">
              <span className="text-slate-500 me-1.5">{isAr ? 'أنت:' : 'You:'}</span>
              {userCaption}
            </p>
          )}
          {aiCaption && (
            <p className="font-display text-lg sm:text-xl font-bold text-white leading-relaxed">
              {aiCaption}
            </p>
          )}
          {errorMsg && <p className="text-xs text-rose-300">{errorMsg}</p>}
        </div>

        {/* Voice Tone Quick Pills */}
        {isAr && (
          <div className="flex flex-wrap justify-center gap-2">
            {[
              { id: 'fahad', label: 'فهد' },
              { id: 'sultan', label: 'سلطان' },
              { id: 'lulwa', label: 'لولوة' },
              { id: 'noura', label: 'نورة' }
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVoice(v.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  selectedVoice === v.id
                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Call Controls */}
      <div className="flex items-center justify-center gap-6 pb-2">
        <button
          type="button"
          onClick={toggleMute}
          className={`w-16 h-16 rounded-full flex items-center justify-center border transition-all ${
            muted
              ? 'bg-amber-500/25 border-amber-400 text-amber-200'
              : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
          }`}
          title={muted ? (isAr ? 'فتح المايك' : 'Unmute') : isAr ? 'كتم المايك' : 'Mute'}
        >
          {muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        <button
          type="button"
          onClick={endCall}
          className="w-20 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-[0_0_30px_-4px_rgba(244,63,94,0.9)] transition-all"
          title={isAr ? 'إنهاء المكالمة' : 'End Call'}
        >
          <PhoneOff className="w-7 h-7" />
        </button>
      </div>
    </div>
  );
}

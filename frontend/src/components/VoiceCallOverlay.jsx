import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhoneOff, Mic, MicOff, Volume2, X, Zap, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import {
  isSpeechRecognitionSupported,
  recordAndTranscribeWhisper,
  startVoiceRecognition,
  speakAiText,
  stopAiSpeech
} from '../utils/aiVoice';
import { executeAiAction } from '../utils/aiActionExecutor';

// Ultra-Fast Hands-Free Voice Call powered by Groq Whisper (Iraqi STT) + GPT-OSS-120B + Action Router + Orpheus TTS
export function VoiceCallOverlay({ open, onClose, lang = 'ar', style = 'iraqi', voice = 'fahad', onTurnCompleted }) {
  const isAr = lang === 'ar';
  const navigate = useNavigate();
  const { theme, toggleTheme, toggleLang } = useApp();

  const [phase, setPhase] = useState('idle'); // 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'muted' | 'error'
  const [userCaption, setUserCaption] = useState('');
  const [aiCaption, setAiCaption] = useState('');
  const [lastActionLabel, setLastActionLabel] = useState('');
  const [latencyMs, setLatencyMs] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedVoice, setSelectedVoice] = useState(voice);
  const [muted, setMuted] = useState(false);

  const activeRef = useRef(false);
  const mutedRef = useRef(false);
  const recRef = useRef(null);
  const whisperRef = useRef(null);
  const historyRef = useRef([]);
  const restartTimerRef = useRef(null);

  useEffect(() => {
    setSelectedVoice(voice);
  }, [voice]);

  const clearTimersAndMedia = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (whisperRef.current) {
      try {
        whisperRef.current.cancel();
      } catch {
        // Ignore
      }
      whisperRef.current = null;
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

  const endCall = useCallback(() => {
    activeRef.current = false;
    clearTimersAndMedia();
    onClose?.();
  }, [clearTimersAndMedia, onClose]);

  const handleUserTurn = useCallback(
    async (spokenText) => {
      const clean = String(spokenText || '').trim();
      if (!clean || !activeRef.current) return;
      setUserCaption(clean);
      setPhase('thinking');
      setErrorMsg('');
      setLastActionLabel('');

      const t0 = performance.now();
      try {
        const res = await apiPost('/ai-analyst/chat', {
          message: clean,
          lang,
          style,
          voiceMode: true,
          provider: 'auto',
          powerMode: 'fast',
          history: historyRef.current.slice(-6)
        });
        if (!activeRef.current) return;

        const reply = String(res.reply || '').trim();
        const totalMs = Math.round(performance.now() - t0);
        setLatencyMs(res.latencyMs || totalMs);
        setAiCaption(reply);

        if (res.action) {
          setLastActionLabel(res.action.label?.[lang] || res.action.key);
          executeAiAction(res.action, {
            navigate: (path) => {
              navigate(path);
              // Keep camera open cleanly or close overlay so user sees the requested page immediately!
              if (res.action.type === 'navigate') {
                setTimeout(() => endCall(), 900);
              }
            },
            theme,
            toggleTheme,
            lang,
            toggleLang,
            onEndCall: endCall
          });
          if (res.action.type === 'open_camera') {
            setTimeout(() => endCall(), 750);
          }
        }

        historyRef.current = [
          ...historyRef.current.slice(-4),
          { role: 'user', text: clean },
          { role: 'assistant', text: reply }
        ];
        onTurnCompleted?.({ user: clean, reply, action: res.action, meta: { live: res.live, model: res.model, latencyMs: res.latencyMs || totalMs } });

        setPhase('speaking');
        speakAiText(reply, lang, {
          voice: selectedVoice,
          onStart: () => {
            if (activeRef.current) setPhase('speaking');
          },
          onEnd: () => {
            if (!activeRef.current) return;
            if (res.action?.type === 'navigate' || res.action?.type === 'open_camera' || res.action?.type === 'end_call') {
              return;
            }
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
        }, 1100);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, style, selectedVoice, isAr, navigate, theme, toggleTheme, toggleLang, endCall, onTurnCompleted]
  );

  const beginListening = useCallback(async () => {
    if (!activeRef.current || mutedRef.current) {
      setPhase(mutedRef.current ? 'muted' : 'idle');
      return;
    }
    setErrorMsg('');
    setUserCaption('');
    setPhase('listening');

    // Primary: Groq Whisper Large v3 Turbo (understands Iraqi dialect MUCH better!)
    try {
      const handle = await recordAndTranscribeWhisper({
        lang,
        onStatus: (st) => {
          if (!activeRef.current) return;
          setPhase(st);
        },
        onTranscribed: (text) => {
          whisperRef.current = null;
          if (!activeRef.current || mutedRef.current) return;
          if (text && text.length >= 2) {
            handleUserTurn(text);
          } else {
            restartTimerRef.current = setTimeout(() => {
              if (activeRef.current && !mutedRef.current) beginListening();
            }, 260);
          }
        },
        onError: (msg) => {
          if (/permission|denied/i.test(String(msg || ''))) {
            setPhase('error');
            setErrorMsg(msg);
          }
        }
      });
      whisperRef.current = handle;
      return;
    } catch {
      // Fallback cleanly to Browser SpeechRecognition if MediaRecorder unavailable
    }

    if (!isSpeechRecognitionSupported()) {
      setPhase('error');
      setErrorMsg(isAr ? 'يرجى السماح بصلاحية المايكروفون في Chrome أو Edge.' : 'Allow mic permission in Chrome or Edge.');
      return;
    }

    let capturedFinal = false;
    try {
      const rec = startVoiceRecognition({
        lang,
        onInterim: (txt) => setUserCaption(txt),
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
  }, [lang, isAr, handleUserTurn]);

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
    setLastActionLabel('');
    setLatencyMs(null);
    setErrorMsg('');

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

    const greet = isAr ? 'هلا بيك! دا أسمعك، كولّي شتريد أفتحلك.' : 'Hey! Tell me what you want to open or ask.';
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
      clearTimersAndMedia();
      beginListening();
    } else if (phase === 'listening' && whisperRef.current) {
      // Let user tap orb to finish speaking immediately without waiting for silence!
      whisperRef.current.stop();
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

  const orbClass =
    phase === 'listening'
      ? 'from-emerald-400 via-cyan-400 to-blue-500 shadow-[0_0_90px_-10px_rgba(34,211,238,0.9)] scale-105'
      : phase === 'transcribing' || phase === 'thinking'
        ? 'from-purple-500 via-fuchsia-500 to-indigo-500 shadow-[0_0_90px_-10px_rgba(168,85,247,0.9)] animate-pulse'
        : phase === 'speaking'
          ? 'from-amber-300 via-yellow-400 to-purple-500 shadow-[0_0_100px_-6px_rgba(251,191,36,0.95)] scale-110'
          : 'from-slate-600 to-slate-800 shadow-none';

  const statusLabel =
    phase === 'listening'
      ? isAr ? 'دا أسمعك بوضوح (Whisper عراقي)… اضغط الدائرة عند الانتهاء أو اصمت ثانية' : 'Listening (Whisper)…'
      : phase === 'transcribing'
        ? isAr ? 'دا أحلّل كلامك العراقي...' : 'Transcribing...'
        : phase === 'thinking'
          ? isAr ? 'ثانية… دا أنفّذ وأرد' : 'Thinking...'
          : phase === 'speaking'
            ? isAr ? 'ديرد عليك (اضغط الدائرة للمقاطعة)' : 'Speaking (tap orb to interrupt)'
            : phase === 'muted'
              ? isAr ? 'المايك مكتوم' : 'Muted'
              : isAr ? 'اضغط الدائرة لإعادة المحاولة' : 'Tap to retry';

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="fixed inset-0 z-[70] bg-[#04030D] bg-gradient-to-b from-[#0E0826] via-[#04030D] to-[#060E24] text-white flex flex-col justify-between p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{isAr ? 'مكالمة ذكية بأوامر تنفيذية (Whisper)' : 'LIVE COMMAND CALL'}</span>
          </span>
          {latencyMs && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-amber-200 font-mono text-[11px]">
              <Zap className="w-3 h-3" />
              <span>{latencyMs}ms</span>
            </span>
          )}
        </div>
        <button type="button" onClick={endCall} className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-slate-200" aria-label="Close">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex flex-col items-center justify-center text-center space-y-6 max-w-xl mx-auto w-full">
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

        <div className="space-y-3 min-h-[120px]">
          <p className="text-xs sm:text-sm font-bold text-cyan-200">{statusLabel}</p>
          {lastActionLabel && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isAr ? `تم التنفيذ: ${lastActionLabel}` : `Executed: ${lastActionLabel}`}</span>
            </div>
          )}
          {userCaption && (
            <p className="text-xs sm:text-sm text-slate-300">
              <span className="text-slate-500 me-1.5">{isAr ? 'أنت:' : 'You:'}</span>
              {userCaption}
            </p>
          )}
          {aiCaption && (
            <p className="font-display text-lg sm:text-xl font-bold text-white leading-relaxed">{aiCaption}</p>
          )}
          {errorMsg && <p className="text-xs text-rose-300">{errorMsg}</p>}
        </div>

        {/* Example Commands Hint */}
        <p className="text-[11px] text-slate-400">
          {isAr
            ? 'جرّب تقول: «افتح كاميرا» • «افتح فاحص المواقع» • «افتح خريطة العراق» • «افتح أوميغا» • «حوّل وضع فاتح»'
            : 'Try: "Open camera" • "Open website scanner" • "Open Iraq map" • "Open Omega"'}
        </p>

        {isAr && (
          <div className="flex flex-wrap justify-center gap-2">
            {[{ id: 'fahad', label: 'فهد' }, { id: 'sultan', label: 'سلطان' }, { id: 'lulwa', label: 'لولوة' }, { id: 'noura', label: 'نورة' }].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVoice(v.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border ${
                  selectedVoice === v.id
                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                    : 'border-white/15 bg-white/5 text-slate-300'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-6 pb-2">
        <button
          type="button"
          onClick={toggleMute}
          className={`w-16 h-16 rounded-full flex items-center justify-center border ${
            muted ? 'bg-amber-500/25 border-amber-400 text-amber-200' : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
          }`}
        >
          {muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>
        <button
          type="button"
          onClick={endCall}
          className="w-20 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-[0_0_30px_-4px_rgba(244,63,94,0.9)]"
        >
          <PhoneOff className="w-7 h-7" />
        </button>
      </div>
    </div>
  );
}

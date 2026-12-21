import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhoneOff, Mic, Volume2, X, Zap, CheckCircle2, Square } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import {
  recordAndTranscribeWhisper,
  speakAiText,
  stopAiSpeech
} from '../utils/aiVoice';
import { executeAiAction } from '../utils/aiActionExecutor';

// Bulletproof Voice Call Overlay:
// - ZERO overlapping / repeating audio (generation-guarded stopAiSpeech + AbortController)
// - Defaults to "اضغط وتكلّم" (Tap-to-Talk -> auto-stops on silence OR tap to send!) so speaker echo NEVER loops!
// - Optional "استماع تلقائي مستمر" pill for quiet rooms / headphones.
export function VoiceCallOverlay({ open, onClose, lang = 'ar', style = 'iraqi', voice = 'fahad', onTurnCompleted }) {
  const isAr = lang === 'ar';
  const navigate = useNavigate();
  const { theme, toggleTheme, toggleLang } = useApp();

  const [handsFree, setHandsFree] = useState(false); // Safe default: tap-to-talk (ZERO echo loop!)
  const [phase, setPhase] = useState('ready'); // 'ready' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'error'
  const [micLevel, setMicLevel] = useState(0);
  const [userCaption, setUserCaption] = useState('');
  const [aiCaption, setAiCaption] = useState('');
  const [lastActionLabel, setLastActionLabel] = useState('');
  const [latencyMs, setLatencyMs] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedVoice, setSelectedVoice] = useState(voice);

  const activeRef = useRef(false);
  const handsFreeRef = useRef(false);
  const callGenRef = useRef(0);
  const whisperRef = useRef(null);
  const historyRef = useRef([]);
  const restartTimerRef = useRef(null);

  useEffect(() => {
    setSelectedVoice(voice);
  }, [voice]);

  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);

  const stopAllMedia = useCallback(() => {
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
    setMicLevel(0);
    stopAiSpeech();
  }, []);

  const endCall = useCallback(() => {
    activeRef.current = false;
    callGenRef.current += 1;
    stopAllMedia();
    onClose?.();
  }, [stopAllMedia, onClose]);

  const beginListening = useCallback(async () => {
    if (!activeRef.current) return;
    stopAllMedia();
    const myGen = callGenRef.current;
    setErrorMsg('');
    setUserCaption('');
    setPhase('listening');

    try {
      const handle = await recordAndTranscribeWhisper({
        lang,
        autoStopOnSilence: true,
        maxDurationMs: 9000,
        onLevel: (lvl) => {
          if (myGen === callGenRef.current) setMicLevel(lvl);
        },
        onStatus: (st) => {
          if (myGen === callGenRef.current) setPhase(st);
        },
        onTranscribed: (text) => {
          whisperRef.current = null;
          setMicLevel(0);
          if (!activeRef.current || myGen !== callGenRef.current) return;
          if (text && text.length >= 2) {
            handleUserTurn(text, myGen);
          } else {
            setErrorMsg(isAr ? 'ما سمعت كلام واضح — اضغط الدائرة واحچي قرب المايك.' : 'Didn’t catch that — tap orb and speak clearly.');
            setPhase('ready');
          }
        },
        onError: (msg) => {
          if (myGen !== callGenRef.current) return;
          setPhase('error');
          setErrorMsg(msg);
        }
      });
      if (myGen === callGenRef.current) {
        whisperRef.current = handle;
      } else {
        handle.cancel();
      }
    } catch (err) {
      if (myGen !== callGenRef.current) return;
      setPhase('error');
      setErrorMsg(isAr ? 'يرجى السماح بصلاحية المايكروفون في المتصفح.' : err.message || 'Microphone permission denied.');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, isAr, stopAllMedia]);

  const handleUserTurn = useCallback(
    async (spokenText, myGen) => {
      const clean = String(spokenText || '').trim();
      if (!clean || !activeRef.current || myGen !== callGenRef.current) return;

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
        if (!activeRef.current || myGen !== callGenRef.current) return;

        const reply = String(res.reply || '').trim();
        const totalMs = Math.round(performance.now() - t0);
        setLatencyMs(res.latencyMs || totalMs);
        setAiCaption(reply);

        if (res.action) {
          setLastActionLabel(res.action.label?.[lang] || res.action.key);
          executeAiAction(res.action, {
            navigate: (path) => {
              navigate(path);
              if (res.action.type === 'navigate') {
                setTimeout(() => endCall(), 1100);
              }
            },
            theme,
            toggleTheme,
            lang,
            toggleLang,
            onEndCall: endCall
          });
          if (res.action.type === 'open_camera' || res.action.type === 'describe_camera') {
            setTimeout(() => endCall(), 900);
          }
        }

        historyRef.current = [
          ...historyRef.current.slice(-4),
          { role: 'user', text: clean },
          { role: 'assistant', text: reply }
        ];
        onTurnCompleted?.({
          user: clean,
          reply,
          action: res.action,
          meta: { live: res.live, model: res.model, latencyMs: res.latencyMs || totalMs }
        });

        setPhase('speaking');
        speakAiText(reply, lang, {
          voice: selectedVoice,
          onStart: () => {
            if (activeRef.current && myGen === callGenRef.current) setPhase('speaking');
          },
          onEnd: () => {
            if (!activeRef.current || myGen !== callGenRef.current) return;
            if (
              res.action?.type === 'navigate' ||
              res.action?.type === 'open_camera' ||
              res.action?.type === 'describe_camera' ||
              res.action?.type === 'end_call'
            ) {
              return;
            }
            if (handsFreeRef.current) {
              restartTimerRef.current = setTimeout(() => {
                if (activeRef.current && myGen === callGenRef.current && handsFreeRef.current) {
                  beginListening();
                }
              }, 700);
            } else {
              setPhase('ready');
            }
          }
        });
      } catch (err) {
        if (!activeRef.current || myGen !== callGenRef.current) return;
        setErrorMsg(err.message || (isAr ? 'تعذر الرد حالياً' : 'Reply failed'));
        setPhase('ready');
      }
    },
    [lang, style, selectedVoice, isAr, navigate, theme, toggleTheme, toggleLang, endCall, onTurnCompleted, beginListening]
  );

  useEffect(() => {
    if (!open) {
      activeRef.current = false;
      callGenRef.current += 1;
      stopAllMedia();
      return undefined;
    }
    activeRef.current = true;
    callGenRef.current += 1;
    setAiCaption(isAr ? 'هلا بيك! اضغط الدائرة وگولّي شتريد أفتحلك أو تسألني.' : 'Hey! Tap the orb and speak.');
    setUserCaption('');
    setLastActionLabel('');
    setLatencyMs(null);
    setErrorMsg('');
    setPhase('ready');
    // NO auto-greeting TTS loop on open — ready immediately with zero echo!

    return () => {
      activeRef.current = false;
      callGenRef.current += 1;
      stopAllMedia();
    };
  }, [open, isAr, stopAllMedia]);

  if (!open) return null;

  const handleOrbClick = () => {
    if (phase === 'listening' && whisperRef.current) {
      // Finish & transcribe immediately!
      whisperRef.current.stop();
      return;
    }
    if (phase === 'speaking') {
      // Stop speech & start listening immediately!
      callGenRef.current += 1;
      stopAllMedia();
      beginListening();
      return;
    }
    if (phase === 'ready' || phase === 'error') {
      callGenRef.current += 1;
      beginListening();
    }
  };

  const orbScale = phase === 'listening' ? 1 + micLevel * 0.22 : phase === 'speaking' ? 1.08 : 1;

  const orbClass =
    phase === 'listening'
      ? 'from-emerald-400 via-cyan-400 to-blue-500 shadow-[0_0_95px_-8px_rgba(34,211,238,0.95)]'
      : phase === 'transcribing' || phase === 'thinking'
        ? 'from-purple-500 via-fuchsia-500 to-indigo-500 shadow-[0_0_90px_-10px_rgba(168,85,247,0.9)] animate-pulse'
        : phase === 'speaking'
          ? 'from-amber-300 via-yellow-400 to-purple-500 shadow-[0_0_100px_-6px_rgba(251,191,36,0.95)]'
          : 'from-cyan-500 via-blue-600 to-purple-600 shadow-[0_0_65px_-12px_rgba(56,189,248,0.65)]';

  const statusLabel =
    phase === 'ready'
      ? isAr ? 'اضغط الدائرة واحچي الآن (بدون تكرار أو صدى)' : 'Tap the orb to speak'
      : phase === 'listening'
        ? isAr ? 'دا أسمعك… اضغط الدائرة من تخلّص أو اصمت ثانية' : 'Listening… tap to send'
        : phase === 'transcribing'
          ? isAr ? 'دا أفهم كلامك (Whisper)...' : 'Transcribing...'
          : phase === 'thinking'
            ? isAr ? 'ثانية… دا أنفّذ وأرد' : 'Thinking...'
            : phase === 'speaking'
              ? isAr ? 'ديرد عليك (اضغط الدائرة لإيقاف الصوت والكلام)' : 'Speaking (tap to interrupt)'
              : isAr ? 'اضغط الدائرة لإعادة المحاولة' : 'Tap to retry';

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="fixed inset-0 z-[70] bg-[#04030D] bg-gradient-to-b from-[#0E0826] via-[#04030D] to-[#060E24] text-white flex flex-col justify-between p-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{isAr ? 'المكالمة الصوتية' : 'VOICE CALL'}</span>
          </span>
          <div className="inline-flex rounded-full p-0.5 bg-white/10 border border-white/15 text-[11px]">
            <button
              type="button"
              onClick={() => setHandsFree(false)}
              className={`px-3 py-1 rounded-full font-bold transition-colors ${!handsFree ? 'bg-cyan-400 text-[#04030D]' : 'text-slate-300'}`}
            >
              {isAr ? 'اضغط للتكلم' : 'Tap to Talk'}
            </button>
            <button
              type="button"
              onClick={() => setHandsFree(true)}
              className={`px-3 py-1 rounded-full font-bold transition-colors ${handsFree ? 'bg-amber-400 text-[#04030D]' : 'text-slate-300'}`}
            >
              {isAr ? 'مستمر (سماعات)' : 'Hands-Free'}
            </button>
          </div>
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
          onClick={handleOrbClick}
          style={{ transform: `scale(${orbScale.toFixed(3)})` }}
          className={`relative w-44 h-44 sm:w-52 sm:h-52 rounded-full bg-gradient-to-br ${orbClass} transition-all duration-150 flex items-center justify-center focus:outline-none`}
          aria-label="Voice Orb"
        >
          <span className="absolute inset-3 rounded-full bg-[#060414]/70 backdrop-blur-md flex items-center justify-center border border-white/25">
            {phase === 'speaking' ? (
              <Volume2 className="w-16 h-16 text-amber-200 animate-pulse" />
            ) : phase === 'listening' ? (
              <Square className="w-12 h-12 text-cyan-200 fill-current" />
            ) : (
              <Mic className="w-14 h-14 text-white" />
            )}
          </span>
        </button>

        <div className="space-y-2.5 min-h-[120px]">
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

        <p className="text-[11px] text-slate-400">
          {isAr
            ? 'أوامر سريعة: «افتح كاميرا» • «افتح فاحص المواقع» • «افتح خريطة العراق» • «افتح أوميغا»'
            : 'Commands: "Open camera" • "Open website scanner" • "Open Iraq map" • "Open Omega"'}
        </p>

        {isAr && (
          <div className="flex flex-wrap justify-center gap-2">
            {[{ id: 'fahad', label: 'فهد' }, { id: 'sultan', label: 'سلطان' }, { id: 'lulwa', label: 'لولوة' }, { id: 'noura', label: 'نورة' }].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVoice(v.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border ${
                  selectedVoice === v.id ? 'border-amber-400 bg-amber-400/20 text-amber-200' : 'border-white/15 bg-white/5 text-slate-300'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-center pb-2">
        <button
          type="button"
          onClick={endCall}
          className="px-10 h-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm inline-flex items-center gap-2.5 shadow-[0_0_30px_-4px_rgba(244,63,94,0.9)]"
        >
          <PhoneOff className="w-5 h-5" />
          <span>{isAr ? 'إنهاء المكالمة' : 'End Call'}</span>
        </button>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { executeAiAction } from '../utils/aiActionExecutor';
import {
  Bot,
  X,
  ArrowUp,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  Copy,
  Check,
  Sparkles,
  RotateCcw,
  PhoneCall
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { AiMessageContent } from './AiMessageContent';
import { VoiceCallOverlay } from './VoiceCallOverlay';
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakAiText,
  stopAiSpeech,
  startVoiceRecognition
} from '../utils/aiVoice';

export function FloatingAiChatWidget() {
  const { lang, theme, toggleTheme, toggleLang } = useApp();
  const navigate = useNavigate();
  const isAr = lang === 'ar';

  const [open, setOpen] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [status, setStatus] = useState(null);
  const [dialectStyle, setDialectStyle] = useState('iraqi');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingIdx, setSpeakingIdx] = useState(-1);
  const [copiedIdx, setCopiedIdx] = useState(-1);
  const [voiceErr, setVoiceErr] = useState('');
  const [ttsTermsNotice, setTtsTermsNotice] = useState(false);
  const recRef = useRef(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    if (!status) {
      apiGet('/ai-analyst/status').then(setStatus).catch(() => {});
    }
    setTimeout(() => inputRef.current?.focus(), 180);
    const onEsc = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, status]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, open, loading]);

  useEffect(() => {
    return () => {
      recRef.current?.abort?.();
      stopAiSpeech();
    };
  }, []);

  const handleClose = () => {
    recRef.current?.abort?.();
    stopAiSpeech();
    setListening(false);
    setSpeakingIdx(-1);
    setOpen(false);
  };

  const starterChips = isAr
    ? ['فهمني التصيد بالعراقي', 'شلون أحمي حساباتي؟', 'اشرحلي PROJECT OMEGA']
    : ['Explain phishing simply', 'How do I secure my accounts?', 'What is PROJECT OMEGA?'];

  const sendText = async (rawText, { fromVoice = false } = {}) => {
    const clean = String(rawText || '').trim();
    if (!clean || loading) return;
    const history = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setInput('');
    setLoading(true);
    try {
      const res = await apiPost('/ai-analyst/chat', {
        message: clean,
        lang,
        style: dialectStyle,
        provider: 'auto',
        powerMode: 'fast',
        history
      });
      if (res.action) {
        executeAiAction(res.action, {
          navigate: (path) => {
            navigate(path);
            if (res.action.type === 'navigate') handleClose();
          },
          theme,
          toggleTheme,
          lang,
          toggleLang
        });
        if (res.action.type === 'open_camera') handleClose();
      }
      setMessages((prev) => {
        const next = [
          ...prev,
          { role: 'assistant', text: res.reply, model: res.model, live: res.live, latencyMs: res.latencyMs }
        ];
        if ((autoSpeak || fromVoice) && isSpeechSynthesisSupported()) {
          const idx = next.length - 1;
          speakAiText(res.reply, lang, {
            onStart: () => setSpeakingIdx(idx),
            onEnd: () => setSpeakingIdx(-1),
            onNotice: (code) => {
              if (code === 'GROQ_TTS_TERMS_REQUIRED') setTtsTermsNotice(true);
            }
          });
        }
        return next;
      });
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'assistant', text: err.message || 'Error' }]);
    } finally {
      setLoading(false);
    }
  };

  const toggleMic = () => {
    setVoiceErr('');
    if (listening) {
      recRef.current?.stop?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setVoiceErr(isAr ? 'استخدم Chrome أو Edge للصوت.' : 'Use Chrome or Edge for voice.');
      return;
    }
    stopAiSpeech();
    setSpeakingIdx(-1);
    try {
      recRef.current = startVoiceRecognition({
        lang,
        onInterim: (txt) => setInput(txt),
        onFinal: (finalTxt) => {
          setInput('');
          sendText(finalTxt, { fromVoice: true });
        },
        onError: (msg) => setVoiceErr(msg),
        onEnd: () => {
          recRef.current = null;
          setListening(false);
        }
      });
      setListening(true);
    } catch (err) {
      setVoiceErr(err.message);
    }
  };

  const copyMsg = (text, i) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedIdx(i);
    setTimeout(() => setCopiedIdx(-1), 1500);
  };

  return (
    <>
      {/* Sleek Compact Docked Orb Launcher (Never blocks cards or feels noisy!) */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={isAr ? 'فتح المساعد الذكي' : 'Open AI Assistant'}
          className="group fixed bottom-5 end-5 z-40 w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0E1733] via-[#1B1240] to-[#0E1733] border border-cyan-400/50 text-white shadow-[0_12px_36px_-8px_rgba(34,211,238,0.55),0_0_22px_-6px_rgba(168,85,247,0.65)] flex items-center justify-center transition-all duration-200 hover:scale-105 hover:border-amber-300/70"
        >
          <Bot className="w-6 h-6 text-cyan-300 group-hover:text-amber-200 transition-colors" />
          <span className="absolute -top-1 -end-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-[#050411]" />
          <span className="pointer-events-none hidden sm:block opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all duration-150 absolute bottom-full mb-2.5 end-0 whitespace-nowrap rounded-xl bg-[#0B0920] border border-white/15 px-3 py-1.5 text-[11px] font-bold text-white shadow-xl">
            {isAr ? 'المساعد الذكي AI' : 'AI Assistant'}
          </span>
        </button>
      )}

      {/* Smooth Slide-Over Drawer (Desktop) / Elevated Bottom Sheet (Mobile) */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end items-end sm:items-stretch">
          {/* Soft Click-Outside Backdrop */}
          <div
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={handleClose}
            aria-hidden="true"
          />

          <aside
            role="dialog"
            aria-label="CYBER SHIELD AI Assistant"
            className="relative z-10 w-full sm:w-[430px] h-[86vh] sm:h-full rounded-t-3xl sm:rounded-none sm:border-s border-t sm:border-t-0 border-purple-400/25 bg-[#070618] flex flex-col shadow-[0_0_80px_-10px_rgba(0,0,0,0.9)] overflow-hidden"
          >
            {/* Minimal Luxury Header */}
            <div className="px-4 py-3.5 border-b border-white/10 bg-[#0A0820] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/25 to-purple-600/35 border border-cyan-400/40 flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5 text-cyan-300" />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-white truncate">CYBER SHIELD AI</div>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400 truncate">
                    <span className={`w-1.5 h-1.5 rounded-full ${status?.liveAvailable ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    <span>{status?.liveAvailable ? (isAr ? 'متصل • GPT-OSS 120B' : 'Live • GPT-OSS 120B') : isAr ? 'وضع محلي' : 'Local mode'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    stopAiSpeech();
                    setSpeakingIdx(-1);
                    setCallOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold hover:bg-emerald-500/30"
                  title={isAr ? 'بدء مكالمة صوتية حيّة' : 'Start Live Voice Call'}
                >
                  <PhoneCall className="w-3 h-3" />
                  <span>{isAr ? 'مكالمة' : 'Call'}</span>
                </button>
                {isAr && (
                  <button
                    type="button"
                    onClick={() => setDialectStyle((s) => (s === 'iraqi' ? 'formal' : 'iraqi'))}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-amber-200 transition-colors"
                    title="تبديل اللهجة"
                  >
                    {dialectStyle === 'iraqi' ? 'عراقي' : 'فصحى'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (autoSpeak) {
                      stopAiSpeech();
                      setSpeakingIdx(-1);
                    }
                    setAutoSpeak((v) => !v);
                  }}
                  className={`p-1.5 rounded-lg transition-colors ${autoSpeak ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
                  title={isAr ? 'القراءة التلقائية' : 'Auto read aloud'}
                >
                  {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      stopAiSpeech();
                      setSpeakingIdx(-1);
                      setMessages([]);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
                    title={isAr ? 'محادثة جديدة' : 'New chat'}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <Link
                  to="/app/ai-analyst"
                  onClick={handleClose}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/5"
                  title={isAr ? 'فتح الصفحة الكاملة' : 'Expand full studio'}
                >
                  <Maximize2 className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={handleClose}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Spacious Conversation Body */}
            <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-3 space-y-5">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500/20 via-purple-600/20 to-amber-400/15 border border-cyan-400/35 flex items-center justify-center shadow-[0_0_40px_-10px_rgba(34,211,238,0.5)]">
                    <Sparkles className="w-7 h-7 text-cyan-300" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-display font-bold text-lg text-white">
                      {isAr ? 'هلا بيك! شلون أساعدك اليوم؟' : 'Hey! How can I help today?'}
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
                      {isAr
                        ? 'اسألني كتابة أو بالمايك عن أي موضوع أمن سيبراني — وراح أجاوبك بوضوح وخفّة دم.'
                        : 'Ask by typing or voice about any defensive cybersecurity topic.'}
                    </p>
                  </div>
                  <div className="w-full space-y-2 pt-1">
                    {starterChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => sendText(chip)}
                        className="w-full text-start px-3.5 py-2.5 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] hover:border-cyan-400/40 text-xs text-slate-200 transition-colors"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m, i) =>
                  m.role === 'user' ? (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[82%] rounded-2xl rounded-ee-md px-4 py-2.5 text-xs sm:text-sm bg-gradient-to-r from-blue-600 to-purple-600 text-white leading-relaxed shadow-md">
                        {m.text}
                      </div>
                    </div>
                  ) : (
                    <div key={i} className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0 mt-0.5">
                        <Bot className="w-4 h-4 text-cyan-300" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5 text-xs sm:text-sm text-slate-100">
                        <AiMessageContent text={m.text} />
                        <div className="flex items-center gap-3 pt-1 text-[10px] text-slate-500">
                          <button
                            type="button"
                            onClick={() => {
                              if (speakingIdx === i) {
                                stopAiSpeech();
                                setSpeakingIdx(-1);
                              } else {
                                speakAiText(m.text, lang, { onStart: () => setSpeakingIdx(i), onEnd: () => setSpeakingIdx(-1) });
                              }
                            }}
                            className="inline-flex items-center gap-1 hover:text-cyan-300 transition-colors"
                          >
                            {speakingIdx === i ? <Square className="w-2.5 h-2.5 text-rose-400 fill-current" /> : <Volume2 className="w-3 h-3" />}
                            <span>{speakingIdx === i ? (isAr ? 'إيقاف' : 'Stop') : isAr ? 'استماع' : 'Listen'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => copyMsg(m.text, i)}
                            className="inline-flex items-center gap-1 hover:text-cyan-300 transition-colors"
                          >
                            {copiedIdx === i ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedIdx === i ? (isAr ? 'نُسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                          </button>
                          {m.latencyMs ? <span className="font-mono opacity-60">{(m.latencyMs / 1000).toFixed(2)}s</span> : null}
                        </div>
                      </div>
                    </div>
                  )
                )
              )}

              {loading && (
                <div className="flex items-center gap-2.5 text-xs text-cyan-300 ps-1">
                  <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  </div>
                  <span className="animate-pulse">{isAr ? 'ديفكّر ثواني...' : 'Thinking...'}</span>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {ttsTermsNotice && (
              <div className="mx-4 mb-1 rounded-xl bg-amber-500/15 border border-amber-400/40 px-3 py-1.5 text-[10px] text-amber-200 flex items-center justify-between gap-2">
                <span>{isAr ? 'فعّل الصوت البشري بضغطة وحدة من Groq:' : 'Accept Groq TTS terms:'}</span>
                <a
                  href="https://console.groq.com/playground?model=canopylabs%2Forpheus-arabic-saudi"
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-bold shrink-0"
                >
                  {isAr ? 'تفعيل' : 'Open'}
                </a>
              </div>
            )}
            {voiceErr && (
              <div className="mx-4 mb-1 rounded-xl bg-rose-500/15 border border-rose-400/35 px-3 py-1.5 text-[11px] text-rose-200">
                {voiceErr}
              </div>
            )}

            {/* Sleek Capsule Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendText(input);
              }}
              className="p-3.5 border-t border-white/10 bg-[#050411]"
            >
              <div className="flex items-center gap-2 rounded-2xl bg-[#0E0B24] border border-white/15 focus-within:border-cyan-400/60 px-2 py-1.5 transition-colors">
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                    listening
                      ? 'bg-rose-600 text-white animate-pulse'
                      : 'text-slate-300 hover:text-cyan-300 hover:bg-white/5'
                  }`}
                  title={isAr ? 'تحدث بصوتك' : 'Voice input'}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    listening
                      ? isAr
                        ? 'احچي هسه... دا أسمعك'
                        : 'Listening...'
                      : isAr
                        ? 'اكتب رسالتك هنا...'
                        : 'Message CYBER SHIELD AI...'
                  }
                  className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none py-1.5"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-purple-600 text-[#070618] flex items-center justify-center shrink-0 disabled:opacity-35 hover:brightness-110 transition-all"
                  aria-label="Send"
                >
                  <ArrowUp className="w-4 h-4 stroke-[2.6]" />
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
      <VoiceCallOverlay
        open={callOpen}
        onClose={() => setCallOpen(false)}
        lang={lang}
        style={dialectStyle}
        voice="fahad"
        onTurnCompleted={({ user, reply, meta }) => {
          setMessages((prev) => [
            ...prev,
            { role: 'user', text: user },
            { role: 'assistant', text: reply, model: meta?.model, live: meta?.live, latencyMs: meta?.latencyMs }
          ]);
        }}
      />
    </>
  );
}

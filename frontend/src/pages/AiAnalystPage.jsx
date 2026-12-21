import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  Zap,
  Brain,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  KeyRound,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakAiText,
  stopAiSpeech,
  startVoiceRecognition
} from '../utils/aiVoice';

export function AiAnalystPage() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [status, setStatus] = useState(null);
  const [provider, setProvider] = useState('auto');
  const [powerMode, setPowerMode] = useState('fast'); // 'fast' | 'deep'
  const [dialectStyle, setDialectStyle] = useState('iraqi'); // 'iraqi' | 'formal'
  const [messages, setMessages] = useState(() => [
    {
      role: 'assistant',
      meta: { model: 'CYBER SHIELD AI', live: false, system: true },
      text: isAr
        ? 'يا هلا بيك وحيّاك الله! أنا رفيقك السيبراني الذكي بمنصة CYBER SHIELD AI — أحچي وياك عراقي بطلاقة وضحك خفيف بس بمعلومة مضبوطة 100%! تكدر تكتبلي أو تدوس المايك وتحچي وياي مباشرة… يلا شنو ببالك اليوم؟'
        : 'Welcome to the CYBER SHIELD AI Brain! Fun, sharp, and strictly defensive. Type or tap the mic to chat live!'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(-1);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingIdx, setSpeakingIdx] = useState(-1);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort?.();
      stopAiSpeech();
    };
  }, []);

  useEffect(() => {
    apiGet('/ai-analyst/status')
      .then((res) => setStatus(res))
      .catch(() => setStatus({ liveAvailable: false, providers: [] }));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const quickPrompts = isAr
    ? [
        'فهمني التصيد الإلكتروني بالعراقي وبأسلوب يضحك حتى ما أوكع بالفخ!',
        'شلون أحمي حساباتي وراوتري قبل ما يجي مخترق يشرب چاي على حسابي؟',
        'كيف نحمي تطبيق ويب من SQL Injection و XSS بخطوات سهلة؟',
        'حضّرلي 5 أسئلة ذكية ممكن يسألنيها دكتور المسابقة عن PROJECT OMEGA!'
      ]
    : [
        'How do we harden a web app against SQLi and XSS step by step?',
        'Explain phishing simply for a beginner and how to spot it',
        'Give me a complete router & account security hardening checklist',
        'Suggest 5 tough judge questions and answers for PROJECT OMEGA'
      ];

  const sendMessage = async (textToSend) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;
    const historyToSend = messages
      .filter((m) => !m.meta?.system)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setInput('');
    setLoading(true);
    try {
      const res = await apiPost('/ai-analyst/chat', {
        message: clean,
        lang,
        style: dialectStyle,
        provider,
        powerMode,
        history: historyToSend
      });
      const assistantMsg = {
        role: 'assistant',
        text: res.reply,
        meta: {
          live: Boolean(res.live),
          providerName: res.providerName,
          model: res.model,
          tier: res.tier,
          thinkingLevel: res.thinkingLevel,
          latencyMs: res.latencyMs,
          missingKeys: res.missingKeys
        }
      };
      setMessages((prev) => {
        const next = [...prev, assistantMsg];
        if (autoSpeak && isSpeechSynthesisSupported()) {
          const targetIdx = next.length - 1;
          speakAiText(res.reply, lang, {
            onStart: () => setSpeakingIdx(targetIdx),
            onEnd: () => setSpeakingIdx(-1)
          });
        }
        return next;
      });
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err.message || (isAr ? 'تعذر الاتصال بالمساعد حالياً.' : 'Unable to reach AI service.'),
          meta: { live: false, error: true }
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text, idx) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(-1), 1600);
  };

  const handleToggleMic = () => {
    setVoiceError('');
    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setVoiceError(
        isAr
          ? 'المتصفح الحالي لا يدعم التحدث بالصوت (جرّب Google Chrome أو Microsoft Edge).'
          : 'Voice input requires Chrome or Edge.'
      );
      return;
    }
    stopAiSpeech();
    setSpeakingIdx(-1);
    try {
      const rec = startVoiceRecognition({
        lang,
        onInterim: (txt) => setInput(txt),
        onFinal: (finalTxt) => {
          setInput('');
          sendMessage(finalTxt);
        },
        onError: (msg) => setVoiceError(msg),
        onEnd: () => {
          recognitionRef.current = null;
          setListening(false);
        }
      });
      recognitionRef.current = rec;
      setListening(true);
    } catch (err) {
      setVoiceError(err.message);
    }
  };

  const handleSpeakMessage = (text, idx) => {
    if (speakingIdx === idx) {
      stopAiSpeech();
      setSpeakingIdx(-1);
      return;
    }
    speakAiText(text, lang, {
      onStart: () => setSpeakingIdx(idx),
      onEnd: () => setSpeakingIdx(-1)
    });
  };

  const providers = status?.providers || [];
  const anyLive = Boolean(status?.liveAvailable);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-3xl border border-purple-500/30 bg-white/95 dark:bg-[#070618] dark:bg-gradient-to-r dark:from-[#120A2C] dark:via-[#070618] dark:to-[#08132B] p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-500/15 border border-purple-400/40 text-purple-600 dark:text-purple-200 text-[10px] font-bold tracking-wider">
                <Brain className="w-3.5 h-3.5" />
                <span>MULTI-LLM FREE HUB</span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                  anyLive
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                    : 'border-amber-400/45 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${anyLive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                <span>
                  {anyLive
                    ? isAr
                      ? `${status.liveCount} مزوّد ذكاء اصطناعي متصل`
                      : `${status.liveCount} Live AI Provider(s)`
                    : isAr
                      ? 'بانتظار مفتاح مجاني (وضع محلي شفاف)'
                      : 'Free Key Required (Local Mode)'}
                </span>
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
              <Bot className="w-7 h-7 text-cyan-400" />
              <span>{isAr ? 'العقل السيبراني — CYBER SHIELD AI' : 'CYBER SHIELD AI Brain'}</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {isAr
                ? 'مدعوم بـ Gemini 4 Hydrogen وOpenAI GPT-OSS 120B وQwen 3.8 27B (مجاناً عبر متغيرات الخادم) مع تحويل تلقائي ذكي.'
                : 'Powered by free-tier Gemini 4 Hydrogen, OpenAI GPT-OSS 120B, and Qwen 3.8 27B via secure backend environment variables.'}
            </p>
          </div>

          {/* Dialect & Power Toggles */}
          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            {isAr && (
              <>
                <button
                  type="button"
                  onClick={() => setDialectStyle('iraqi')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                    dialectStyle === 'iraqi'
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-700 dark:text-emerald-200'
                      : 'border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span>عراقي مرح</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDialectStyle('formal')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                    dialectStyle === 'formal'
                      ? 'border-purple-400 bg-purple-500/20 text-purple-700 dark:text-purple-200'
                      : 'border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span>فصحى رسمية</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setPowerMode('fast')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                powerMode === 'fast'
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-700 dark:text-cyan-200'
                  : 'border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{isAr ? 'سريع (Medium)' : 'Fast'}</span>
            </button>
            <button
              type="button"
              onClick={() => setPowerMode('deep')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                powerMode === 'deep'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-700 dark:text-amber-200'
                  : 'border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              <span>{isAr ? 'أقصى قوة (xHigh)' : 'Deep (xHigh)'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Sidebar: Providers + Setup + Quick Prompts */}
        <div className="lg:col-span-4 space-y-4">
          {/* Model Selector & Real Status */}
          <div className="rounded-2xl border border-slate-200 dark:border-purple-500/25 bg-white/95 dark:bg-[#070618] p-4 space-y-3">
            <div className="text-xs font-bold text-slate-800 dark:text-amber-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>{isAr ? 'اختر محرّك الذكاء الاصطناعي' : 'Select AI Engine'}</span>
            </div>

            <button
              type="button"
              onClick={() => setProvider('auto')}
              className={`w-full text-start rounded-xl border p-3 text-xs transition-all ${
                provider === 'auto'
                  ? 'border-amber-400 bg-amber-500/15 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0A0820] text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="font-bold flex items-center justify-between">
                <span>{isAr ? 'تلقائي ذكي (الأقوى المتاح)' : 'Auto Smart (Best Available)'}</span>
                <span className="text-[10px] font-mono text-amber-500 dark:text-amber-300">AUTO</span>
              </div>
              <div className="text-[11px] opacity-80 mt-0.5">
                {isAr ? 'يبدأ بـ Gemini 4 Hydrogen ثم GPT-OSS 120B تلقائياً' : 'Tries Gemini 4 Hydrogen, then GPT-OSS 120B'}
              </div>
            </button>

            <div className="space-y-2">
              {providers.map((p) => {
                const selected = provider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProvider(p.id)}
                    className={`w-full text-start rounded-xl border p-3 text-xs transition-all ${
                      selected
                        ? 'border-cyan-400 bg-cyan-500/15 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0A0820] text-slate-700 dark:text-slate-300 hover:border-purple-400/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate">{p.shortName}</span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                          p.configured
                            ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                            : p.tier === 'free'
                              ? 'bg-purple-500/20 text-purple-600 dark:text-purple-200'
                              : 'bg-slate-500/20 text-slate-500 dark:text-slate-300'
                        }`}
                      >
                        {p.configured ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertCircle className="w-3 h-3" />
                        )}
                        <span>{p.configured ? (isAr ? 'متصل' : 'LIVE') : p.tier === 'free' ? (isAr ? 'مجاني' : 'FREE') : isAr ? 'اختياري' : 'OPT'}</span>
                      </span>
                    </div>
                    <div className="font-mono text-[10px] opacity-70 mt-0.5 truncate">{p.model}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Honest Free Key Setup Guide (shown when free key missing) */}
          {!anyLive && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-50 dark:bg-[#140E26] p-4 space-y-2.5 text-xs">
              <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <KeyRound className="w-4 h-4" />
                <span>{isAr ? 'تفعيل الذكاء المجاني بدقيقة واحدة' : 'Activate Free AI in 1 Minute'}</span>
              </div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-[11px]">
                {isAr
                  ? 'لا نضع أي مفتاح سري داخل كود الواجهة لحماية موقعك. خذ مفتاحاً مجانياً بدون بطاقة وأضفه في Render → Environment:'
                  : 'For security, API keys live only in Render Environment Variables. Grab a free key (no credit card):'}
              </p>
              <div className="space-y-1.5 text-[11px]">
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-white dark:bg-[#070618] border border-amber-400/30 text-blue-700 dark:text-cyan-300 font-semibold hover:underline"
                >
                  <span className="font-mono">GEMINI_API_KEY</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href="https://console.groq.com/keys"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-white dark:bg-[#070618] border border-purple-400/30 text-purple-700 dark:text-purple-200 font-semibold hover:underline"
                >
                  <span className="font-mono">GROQ_API_KEY</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          {/* Quick Prompts */}
          <div className="rounded-2xl border border-slate-200 dark:border-purple-500/25 bg-white/95 dark:bg-[#070618] p-4 space-y-2.5">
            <div className="text-xs font-bold text-cyan-600 dark:text-cyan-300">
              {isAr ? 'أسئلة سريعة جاهزة' : 'Quick Prompts'}
            </div>
            <div className="space-y-2">
              {quickPrompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => sendMessage(p)}
                  className="w-full text-start px-3 py-2.5 rounded-xl text-[11px] sm:text-xs border border-slate-200 dark:border-white/10 hover:border-cyan-400/50 bg-slate-50 dark:bg-[#0A0820] text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Main Chat Workspace */}
        <div className="lg:col-span-8 rounded-3xl border border-slate-200 dark:border-purple-500/30 bg-white/95 dark:bg-[#070618] p-4 sm:p-5 flex flex-col h-[600px] shadow-xl">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200 dark:border-white/10">
            <div className="text-xs font-mono text-slate-500 dark:text-purple-200 truncate">
              MODE: {powerMode === 'deep' ? 'DEEP REASONING (xHigh)' : 'FAST RESPONSE (Medium)'}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (autoSpeak) {
                    stopAiSpeech();
                    setSpeakingIdx(-1);
                  }
                  setAutoSpeak((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                  autoSpeak
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-600 dark:text-cyan-200'
                    : 'border-slate-300 dark:border-white/15 text-slate-500 dark:text-slate-400'
                }`}
              >
                {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{isAr ? (autoSpeak ? 'الرد الصوتي مفعّل' : 'الرد الصوتي مغلق') : autoSpeak ? 'Auto Voice ON' : 'Auto Voice OFF'}</span>
              </button>
              {speakingIdx >= 0 && (
                <button
                  type="button"
                  onClick={() => {
                    stopAiSpeech();
                    setSpeakingIdx(-1);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-500 dark:text-rose-200 text-[11px] font-bold"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>{isAr ? 'إيقاف' : 'Stop'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  stopAiSpeech();
                  setSpeakingIdx(-1);
                  setMessages((prev) => [prev[0]]);
                }}
                className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'مسح' : 'Clear'}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3.5 pe-1">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                      : 'bg-slate-100 dark:bg-[#0D0A24] border border-slate-200 dark:border-purple-500/25 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                  {msg.role === 'assistant' && !msg.meta?.system && (
                    <div className="pt-1.5 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      <span>
                        {msg.meta?.live ? 'LIVE' : 'LOCAL'} • {msg.meta?.model || 'playbook'}
                        {msg.meta?.thinkingLevel ? ` (${msg.meta.thinkingLevel})` : ''}
                        {msg.meta?.latencyMs ? ` • ${msg.meta.latencyMs}ms` : ''}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleSpeakMessage(msg.text, i)}
                          className="inline-flex items-center gap-1 hover:text-amber-400"
                        >
                          {speakingIdx === i ? <Square className="w-3 h-3 text-rose-400 fill-current" /> : <Volume2 className="w-3 h-3" />}
                          <span>{speakingIdx === i ? (isAr ? 'إيقاف' : 'Stop') : isAr ? 'استماع' : 'Listen'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.text, i)}
                          className="inline-flex items-center gap-1 hover:text-cyan-400"
                        >
                          {copiedIdx === i ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedIdx === i ? (isAr ? 'نُسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-cyan-500 dark:text-cyan-300 px-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isAr ? 'جاري التحليل وتوليد الإجابة...' : 'Analyzing with AI engine...'}</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {voiceError && (
            <div className="mt-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-600 dark:text-rose-200">
              {voiceError}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="mt-3 pt-3 border-t border-slate-200 dark:border-white/10 flex gap-2"
          >
            <button
              type="button"
              onClick={handleToggleMic}
              className={`px-3.5 py-3 rounded-xl border transition-all flex items-center justify-center shrink-0 ${
                listening
                  ? 'bg-rose-600 border-rose-400 text-white animate-pulse shadow-[0_0_20px_-4px_rgba(244,63,94,0.9)]'
                  : 'bg-slate-100 dark:bg-[#0D0A24] border-slate-200 dark:border-purple-500/35 text-cyan-600 dark:text-cyan-300 hover:border-cyan-400'
              }`}
              title={isAr ? 'تحدث بصوتك' : 'Speak with voice'}
              aria-label={isAr ? 'تسجيل صوتي' : 'Voice input'}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                listening
                  ? isAr
                    ? '🎤 جاري الاستماع... تحدث الآن'
                    : '🎤 Listening... speak now'
                  : isAr
                    ? 'اكتب سؤالك أو اضغط المايك للتحدث...'
                    : 'Ask a question or tap mic to speak...'
              }
              className="flex-1 px-4 py-3 rounded-xl bg-slate-100 dark:bg-[#04030D] border border-slate-200 dark:border-purple-500/35 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/45"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white text-sm font-bold hover:brightness-110 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{isAr ? 'إرسال' : 'Send'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

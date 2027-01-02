import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  ArrowUp,
  Sparkles,
  Copy,
  Check,
  RotateCcw,
  ExternalLink,
  Loader2,
  KeyRound,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  SlidersHorizontal,
  ShieldCheck,
  Wifi,
  Bug,
  GraduationCap,
  PhoneCall
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { useNavigate } from 'react-router-dom';
import { AiMessageContent } from '../components/AiMessageContent';
import { VoiceCallOverlay } from '../components/VoiceCallOverlay';
import { executeAiAction } from '../utils/aiActionExecutor';
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakAiText,
  stopAiSpeech,
  startVoiceRecognition
} from '../utils/aiVoice';

export function AiAnalystPage() {
  const { lang, theme, toggleTheme, toggleLang } = useApp();
  const navigate = useNavigate();
  const isAr = lang === 'ar';

  const [status, setStatus] = useState(null);
  const [provider, setProvider] = useState('auto');
  const [powerMode, setPowerMode] = useState('fast');
  const [dialectStyle, setDialectStyle] = useState('iraqi');
  const [ttsVoice, setTtsVoice] = useState('fahad');
  const [showSettings, setShowSettings] = useState(false);
  const [callOpen, setCallOpen] = useState(false);

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Autonomous Multi-Tool Investigator Mode
  const [aiMode, setAiMode] = useState('chat'); // 'chat' | 'investigator'
  const [invQuery, setInvQuery] = useState('');
  const [invLoading, setInvLoading] = useState(false);
  const [invError, setInvError] = useState('');
  const [invResult, setInvResult] = useState(null);

  const runInvestigator = async (e) => {
    e.preventDefault();
    if (!invQuery.trim() || invLoading) return;
    setInvLoading(true);
    setInvError('');
    setInvResult(null);
    try {
      const data = await apiPost('/ai-analyst/investigate', { query: invQuery.trim(), lang });
      setInvResult(data);
    } catch (err) {
      setInvError(err.message);
    } finally {
      setInvLoading(false);
    }
  };
  const [copiedIdx, setCopiedIdx] = useState(-1);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingIdx, setSpeakingIdx] = useState(-1);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [ttsTermsNotice, setTtsTermsNotice] = useState(false);
  const recognitionRef = useRef(null);
  const textareaRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    apiGet('/ai-analyst/status')
      .then((res) => setStatus(res))
      .catch(() => setStatus({ liveAvailable: false, providers: [] }));
    return () => {
      recognitionRef.current?.abort?.();
      stopAiSpeech();
    };
  }, []);

  useEffect(() => {
    if (messages.length > 0) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, loading]);

  const starterCards = isAr
    ? [
        {
          icon: ShieldCheck,
          title: 'كشف التصيد ببساطة',
          prompt: 'فهمني التصيد الإلكتروني بالعراقي وبأسلوب يضحك حتى ما أوكع بالفخ!'
        },
        {
          icon: Wifi,
          title: 'تأمين حساباتي وراوتري',
          prompt: 'شلون أحمي حساباتي وراوتري قبل ما يجي مخترق يشرب چاي على حسابي؟'
        },
        {
          icon: Bug,
          title: 'حماية تطبيقات الويب',
          prompt: 'كيف نحمي موقع ويب من SQL Injection و XSS بخطوات مرتبة وسهلة؟'
        },
        {
          icon: GraduationCap,
          title: 'تدريب لجنة التحكيم',
          prompt: 'حضّرلي 5 أسئلة ذكية ممكن يسألنيها دكتور المسابقة عن PROJECT OMEGA مع أجوبتها المختصرة!'
        }
      ]
    : [
        { icon: ShieldCheck, title: 'Spot Phishing Fast', prompt: 'Explain phishing simply for a beginner and how to spot it.' },
        { icon: Wifi, title: 'Harden Router & Accounts', prompt: 'Give me a practical router and account security checklist.' },
        { icon: Bug, title: 'OWASP Web Hardening', prompt: 'How do we prevent SQL Injection and XSS step by step?' },
        { icon: GraduationCap, title: 'Competition Prep', prompt: 'Give me 5 sharp judge questions and short answers for PROJECT OMEGA.' }
      ];

  const sendMessage = async (textToSend, { fromVoice = false } = {}) => {
    const clean = String(textToSend || '').trim();
    if (!clean || loading) return;
    const historyToSend = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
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
          model: res.model,
          thinkingLevel: res.thinkingLevel,
          latencyMs: res.latencyMs,
          actionLabel: res.action?.label?.[lang] || null
        }
      };
      if (res.action) {
        executeAiAction(res.action, { navigate, theme, toggleTheme, lang, toggleLang });
      }
      setMessages((prev) => {
        const next = [...prev, assistantMsg];
        if ((autoSpeak || fromVoice) && isSpeechSynthesisSupported()) {
          const targetIdx = next.length - 1;
          speakAiText(res.reply, lang, {
            voice: ttsVoice,
            onStart: () => setSpeakingIdx(targetIdx),
            onEnd: () => setSpeakingIdx(-1),
            onNotice: (code) => {
              if (code === 'GROQ_TTS_TERMS_REQUIRED') setTtsTermsNotice(true);
            }
          });
        }
        return next;
      });
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: err.message || (isAr ? 'تعذر الاتصال حالياً.' : 'Connection failed.'), meta: { error: true } }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleMic = () => {
    setVoiceError('');
    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setVoiceError(isAr ? 'المتصفح الحالي لا يدعم الصوت (جرّب Chrome أو Edge).' : 'Voice input requires Chrome or Edge.');
      return;
    }
    stopAiSpeech();
    setSpeakingIdx(-1);
    try {
      recognitionRef.current = startVoiceRecognition({
        lang,
        onInterim: (txt) => setInput(txt),
        onFinal: (finalTxt) => {
          setInput('');
          sendMessage(finalTxt, { fromVoice: true });
        },
        onError: (msg) => setVoiceError(msg),
        onEnd: () => {
          recognitionRef.current = null;
          setListening(false);
        }
      });
      setListening(true);
    } catch (err) {
      setVoiceError(err.message);
    }
  };

  const handleSpeak = (text, idx) => {
    if (speakingIdx === idx) {
      stopAiSpeech();
      setSpeakingIdx(-1);
      return;
    }
    speakAiText(text, lang, {
      voice: ttsVoice,
      onStart: () => setSpeakingIdx(idx),
      onEnd: () => setSpeakingIdx(-1),
      onNotice: (code) => {
        if (code === 'GROQ_TTS_TERMS_REQUIRED') setTtsTermsNotice(true);
      }
    });
  };

  const handleCopy = (text, idx) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(-1), 1500);
  };

  const providers = status?.providers || [];
  const anyLive = Boolean(status?.liveAvailable);

  return (
    <div className="max-w-4xl mx-auto flex flex-col min-h-[calc(100vh-11rem)]">
      {/* Mode Switcher: AI Chat vs Autonomous Multi-Tool Investigator */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button
          type="button"
          onClick={() => setAiMode('chat')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold border transition ${
            aiMode === 'chat'
              ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
              : 'border-slate-300/60 dark:border-white/10 bg-white/60 dark:bg-white/5 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          <span>{isAr ? 'المحادثة الذكية والمكالمة الصوتية' : 'AI Chat & Voice Call'}</span>
        </button>
        <button
          type="button"
          onClick={() => setAiMode('investigator')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold border transition ${
            aiMode === 'investigator'
              ? 'border-amber-400/60 bg-gradient-to-r from-amber-500/20 to-purple-600/20 text-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.2)]'
              : 'border-slate-300/60 dark:border-white/10 bg-white/60 dark:bg-white/5 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>{isAr ? 'المحقق السيبراني المستقل (يشغّل الأدوات الحقيقية)' : 'Autonomous Tool-Calling Investigator'}</span>
        </button>
      </div>

      {aiMode === 'investigator' && (
        <div className="space-y-5 pb-10">
          <div className="rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#071026] via-[#0d112d] to-[#140d26] p-5 sm:p-6 space-y-4 shadow-xl">
            <div>
              <div className="text-[11px] font-mono font-bold text-amber-300 uppercase tracking-wider">
                AUTONOMOUS SOC ORCHESTRATOR • LIVE TOOL CALLING
              </div>
              <h2 className="text-xl font-extrabold text-white mt-1">
                {isAr ? 'المحقق السيبراني المستقل المتحكم بأدوات المنصة' : 'Autonomous Multi-Tool Cyber Investigator'}
              </h2>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {isAr
                  ? 'اكتب أي رابط أو نطاق أو عنوان IP (أو عدة أهداف معاً في جملة واحدة)، وسيستخرج الوكيل الأهداف تلقائياً ويشغّل محرك التصيد + رادار النطاقات المنتحلة + فاحص سمعة IP بالتوازي ويعطيك خلاصة موثّقة بدون هلوسة.'
                  : 'Enter any URL, domain, or IP (or multiple targets together). The agent automatically extracts artifacts, runs Phishing Intel + Brand Hunter + IP Reputation in parallel, and synthesizes an evidence-grounded dossier.'}
              </p>
            </div>

            <form onSubmit={runInvestigator} className="space-y-3">
              <textarea
                rows={3}
                value={invQuery}
                onChange={(e) => setInvQuery(e.target.value)}
                placeholder={
                  isAr
                    ? 'مثال: حققلي في uomus.edu.iq وافحص الرابط https://uomus.edu.iq والعنوان 1.1.1.1'
                    : 'Example: Investigate uomus.edu.iq, https://uomus.edu.iq, and 1.1.1.1'
                }
                className="w-full rounded-2xl border border-white/15 bg-black/45 p-3.5 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={invLoading || !invQuery.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg transition disabled:opacity-45"
              >
                {invLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {invLoading
                  ? (isAr ? 'جارٍ تشغيل أدوات المنصة وربط الأدلة...' : 'Executing live tools & correlating...')
                  : (isAr ? 'بدء التحقيق الآلي المتكامل' : 'Launch Autonomous Investigation')}
              </button>
            </form>

            {invError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
                {invError}
              </div>
            )}
          </div>

          {invResult && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-cyan-400/30 bg-[#081024] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-cyan-300 font-bold">{invResult.caseId}</span>
                    <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-mono font-bold text-amber-300">
                      Risk: {invResult.overallRiskScore}/100 ({invResult.verdict})
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {isAr ? `الأدوات المنفّذة: ${invResult.toolsSucceeded}/${invResult.toolsExecuted}` : `Tools succeeded: ${invResult.toolsSucceeded}/${invResult.toolsExecuted}`}
                  </span>
                </div>
                <div className="text-sm text-slate-100 whitespace-pre-wrap leading-relaxed">
                  {invResult.aiBriefing}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(invResult.steps || []).map((st, idx) => (
                  <div key={idx} className="rounded-2xl border border-white/10 bg-[#0a132b] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-cyan-200 truncate">
                        {isAr ? st.labelAr : st.labelEn}
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">{st.durationMs}ms</span>
                    </div>
                    {st.status === 'error' ? (
                      <div className="text-xs text-rose-300">{st.error}</div>
                    ) : (
                      <pre className="rounded-xl bg-black/45 p-2.5 text-[11px] font-mono text-slate-300 overflow-x-auto" dir="ltr">
                        {JSON.stringify(st.summary, null, 2)}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {aiMode === 'chat' && (
      <>
      {/* Ultra-Clean Single-Row Studio Toolbar */}
      <div className="relative flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-cyan-500/20 via-purple-600/25 to-amber-400/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-cyan-500 dark:text-cyan-300" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display font-black text-lg sm:text-xl text-slate-900 dark:text-white truncate">
                {isAr ? 'العقل السيبراني AI' : 'CYBER SHIELD AI'}
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                  anyLive
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${anyLive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                <span>{anyLive ? 'LIVE' : isAr ? 'محلي' : 'Local'}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {provider === 'auto'
                ? isAr
                  ? 'وضع تلقائي ذكي • GPT-OSS 120B / Gemini 4'
                  : 'Auto Smart • GPT-OSS 120B / Gemini 4'
                : providers.find((p) => p.id === provider)?.shortName || provider}
            </p>
          </div>
        </div>

        {/* Calm Compact Action Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stopAiSpeech();
              setSpeakingIdx(-1);
              setCallOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-[#04030D] text-xs font-black shadow-[0_0_20px_-4px_rgba(16,185,129,0.7)] hover:brightness-110 transition-all"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>{isAr ? 'مكالمة صوتية' : 'Voice Call'}</span>
          </button>
          {isAr && (
            <div className="inline-flex rounded-xl p-0.5 bg-slate-200/80 dark:bg-white/[0.06] border border-slate-300/60 dark:border-white/10">
              <button
                type="button"
                onClick={() => setDialectStyle('iraqi')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  dialectStyle === 'iraqi'
                    ? 'bg-white dark:bg-[#191336] text-slate-900 dark:text-amber-200 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                عراقي مرح
              </button>
              <button
                type="button"
                onClick={() => setDialectStyle('formal')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  dialectStyle === 'formal'
                    ? 'bg-white dark:bg-[#191336] text-slate-900 dark:text-purple-200 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                فصحى
              </button>
            </div>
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
            className={`p-2 rounded-xl border transition-colors ${
              autoSpeak
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                : 'border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-500 dark:text-slate-300'
            }`}
            title={isAr ? 'القراءة الصوتية التلقائية للردود' : 'Auto-speak replies'}
          >
            {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className={`p-2 rounded-xl border transition-colors ${
              showSettings
                ? 'border-purple-400 bg-purple-500/15 text-purple-600 dark:text-purple-200'
                : 'border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-500 dark:text-slate-300'
            }`}
            title={isAr ? 'اختيار المحرّك وقوة التفكير' : 'Model settings'}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopAiSpeech();
                setSpeakingIdx(-1);
                setMessages([]);
              }}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-500 dark:text-slate-300 hover:text-rose-400"
              title={isAr ? 'محادثة جديدة' : 'New chat'}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Clean Collapsible Settings Popover */}
        {showSettings && (
          <div className="absolute top-full mt-2 end-0 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 dark:border-purple-500/35 bg-white dark:bg-[#0B0920] p-4 shadow-2xl space-y-3 text-xs">
            <div className="font-bold text-slate-900 dark:text-white">{isAr ? 'اختيار المحرّك' : 'AI Engine'}</div>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setProvider('auto')}
                className={`w-full text-start px-3 py-2 rounded-xl border font-semibold ${
                  provider === 'auto'
                    ? 'border-amber-400 bg-amber-500/15 text-slate-900 dark:text-amber-200'
                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                }`}
              >
                {isAr ? 'تلقائي ذكي (الأسرع والأقوى المتاح)' : 'Auto Smart (Recommended)'}
              </button>
              {providers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setProvider(p.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border ${
                    provider === p.id
                      ? 'border-cyan-400 bg-cyan-500/15 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span className="font-semibold truncate">{p.shortName}</span>
                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${p.configured ? 'bg-emerald-500/20 text-emerald-500 dark:text-emerald-300' : 'bg-slate-500/15 text-slate-400'}`}>
                    {p.configured ? 'LIVE' : p.tier === 'free' ? 'FREE' : 'OPT'}
                  </span>
                </button>
              ))}
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-300 font-semibold">{isAr ? 'مستوى التفكير' : 'Thinking'}</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setPowerMode('fast')}
                  className={`px-2.5 py-1 rounded-lg font-bold ${powerMode === 'fast' ? 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-200' : 'text-slate-500'}`}
                >
                  {isAr ? 'سريع' : 'Fast'}
                </button>
                <button
                  type="button"
                  onClick={() => setPowerMode('deep')}
                  className={`px-2.5 py-1 rounded-lg font-bold ${powerMode === 'deep' ? 'bg-amber-500/20 text-amber-600 dark:text-amber-200' : 'text-slate-500'}`}
                >
                  xHigh
                </button>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-300 font-semibold">{isAr ? 'نبرة الصوت العربي' : 'Arabic Voice'}</span>
                <span className="text-[10px] font-mono text-cyan-500 dark:text-cyan-300">
                  {status?.tts?.activeProvider === 'azure-ar-iq' ? 'ar-IQ' : 'Neural'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'fahad', label: isAr ? 'فهد (رجالي)' : 'Fahad (M)' },
                  { id: 'sultan', label: isAr ? 'سلطان (رجالي)' : 'Sultan (M)' },
                  { id: 'lulwa', label: isAr ? 'لولوة (نسائي)' : 'Lulwa (F)' },
                  { id: 'noura', label: isAr ? 'نورة (نسائي)' : 'Noura (F)' }
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setTtsVoice(v.id)}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold ${
                      ttsVoice === v.id
                        ? 'border-amber-400 bg-amber-500/15 text-slate-900 dark:text-amber-200'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            {!anyLive && (
              <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-1.5 text-[11px] text-amber-600 dark:text-amber-300">
                <div className="flex items-center gap-1.5 font-bold"><KeyRound className="w-3.5 h-3.5" /><span>{isAr ? 'أضف مفتاحاً مجانياً في Render:' : 'Add a free key in Render:'}</span></div>
                <div className="flex gap-2">
                  <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">Groq <ExternalLink className="w-3 h-3" /></a>
                  <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">Gemini <ExternalLink className="w-3 h-3" /></a>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Open Conversation Area (Zero Box Clutter!) */}
      <div className="flex-1 py-6 space-y-6 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="min-h-[46vh] flex flex-col items-center justify-center text-center space-y-7 px-2">
            <div className="space-y-3 max-w-xl">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-cyan-500/20 via-purple-600/25 to-amber-400/20 border border-cyan-400/35 flex items-center justify-center shadow-[0_0_55px_-12px_rgba(34,211,238,0.6)]">
                <Sparkles className="w-8 h-8 text-cyan-500 dark:text-cyan-300" />
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                {isAr ? 'هلا بيك يا بطل… شتريد نحلّل اليوم؟' : 'What are we securing today?'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'اكتب سؤالك أو اضغط المايك واحچي مباشرة — عراقي مرح أو فصحى رسمية بضغطة زر.'
                  : 'Type or speak directly — clear, fast, and strictly defensive cybersecurity guidance.'}
              </p>
            </div>

            <div className="w-full max-w-2xl grid sm:grid-cols-2 gap-3">
              {starterCards.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => sendMessage(card.prompt)}
                    className="group text-start rounded-2xl border border-slate-200 dark:border-white/10 bg-white/85 dark:bg-[#0B0920] hover:border-cyan-400/50 dark:hover:border-cyan-400/45 p-4 transition-all hover:-translate-y-0.5 shadow-sm"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-cyan-300 transition-colors">
                      <Icon className="w-4 h-4 text-cyan-500 dark:text-cyan-400 shrink-0" />
                      <span>{card.title}</span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                      {card.prompt}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          messages.map((msg, i) =>
            msg.role === 'user' ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[82%] sm:max-w-[70%] rounded-3xl rounded-ee-md px-5 py-3 text-sm bg-gradient-to-r from-blue-600 to-purple-600 text-white leading-relaxed shadow-lg shadow-purple-900/20">
                  {msg.text}
                </div>
              </div>
            ) : (
              <div key={i} className="flex items-start gap-3.5 max-w-3xl">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-600/25 border border-cyan-400/35 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-cyan-500 dark:text-cyan-300" />
                </div>
                <div className="min-w-0 flex-1 space-y-2 text-sm text-slate-800 dark:text-slate-100">
                  <AiMessageContent text={msg.text} />
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => handleSpeak(msg.text, i)}
                      className="inline-flex items-center gap-1 hover:text-cyan-500 dark:hover:text-cyan-300 transition-colors"
                    >
                      {speakingIdx === i ? <Square className="w-3 h-3 text-rose-400 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{speakingIdx === i ? (isAr ? 'إيقاف' : 'Stop') : isAr ? 'استماع' : 'Listen'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.text, i)}
                      className="inline-flex items-center gap-1 hover:text-cyan-500 dark:hover:text-cyan-300 transition-colors"
                    >
                      {copiedIdx === i ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedIdx === i ? (isAr ? 'نُسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                    </button>
                    {msg.meta?.model && (
                      <span className="font-mono text-[10px] opacity-65">
                        {msg.meta.model}
                        {msg.meta.latencyMs ? ` • ${(msg.meta.latencyMs / 1000).toFixed(2)}s` : ''}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          )
        )}

        {loading && (
          <div className="flex items-center gap-3 text-sm text-cyan-600 dark:text-cyan-300">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
            <span className="animate-pulse">{isAr ? 'ثواني… دا أجهّزلك أحلى رد!' : 'Crafting a response...'}</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Floating Glass Capsule Composer */}
      <div className="sticky bottom-3 pt-2">
        {ttsTermsNotice && (
          <div className="mb-2 rounded-xl border border-amber-400/45 bg-amber-50 dark:bg-[#1A1328] px-3.5 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              {isAr
                ? 'لتفعيل الصوت البشري العصبي من Groq (بدل الصوت الآلي)، وافق لمرة واحدة على شروط النموذج:'
                : 'Accept one-time terms in Groq Console to activate neural Arabic voice:'}
            </span>
            <a
              href="https://console.groq.com/playground?model=canopylabs%2Forpheus-arabic-saudi"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-bold underline shrink-0"
            >
              <span>{isAr ? 'موافقة من Groq Console' : 'Open Groq Console'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
        {voiceError && (
          <div className="mb-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-600 dark:text-rose-200">
            {voiceError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="rounded-3xl bg-white dark:bg-[#0B0920] border border-slate-300/80 dark:border-purple-400/30 focus-within:border-cyan-400 shadow-[0_14px_45px_-16px_rgba(0,0,0,0.6)] p-2 flex items-end gap-2 transition-colors"
        >
          <button
            type="button"
            onClick={handleToggleMic}
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-all ${
              listening
                ? 'bg-rose-600 text-white animate-pulse shadow-[0_0_20px_-4px_rgba(244,63,94,0.9)]'
                : 'text-slate-600 dark:text-cyan-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
            title={isAr ? 'تحدث بصوتك' : 'Speak'}
            aria-label={isAr ? 'تسجيل صوتي' : 'Voice input'}
          >
            {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 132)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder={
              listening
                ? isAr
                  ? 'احچي هسه… دا أسمعك بالمايك'
                  : 'Listening… speak now'
                : isAr
                  ? 'اسألني أي سؤال عن الأمن السيبراني...'
                  : 'Ask anything about cybersecurity...'
            }
            className="flex-1 resize-none bg-transparent py-2.5 px-1 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none max-h-[132px]"
          />

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-purple-600 text-[#070618] flex items-center justify-center shrink-0 disabled:opacity-35 hover:brightness-110 transition-all shadow-md"
            aria-label={isAr ? 'إرسال' : 'Send'}
          >
            <ArrowUp className="w-5 h-5 stroke-[2.6]" />
          </button>
        </form>

        <p className="text-center text-[10px] text-slate-400 mt-2">
          {isAr
            ? 'CYBER SHIELD AI • إرشادات دفاعية وأخلاقية فقط • يدعم الكتابة والصوت والمكالمة الحية'
            : 'CYBER SHIELD AI • Defensive guidance only • Text, Voice & Live Call'}
        </p>
      </div>
      </>
      )}

      <VoiceCallOverlay
        open={callOpen}
        onClose={() => setCallOpen(false)}
        lang={lang}
        style={dialectStyle}
        voice={ttsVoice}
        onTurnCompleted={({ user, reply, meta }) => {
          setMessages((prev) => [
            ...prev,
            { role: 'user', text: user },
            { role: 'assistant', text: reply, meta }
          ]);
        }}
      />
    </div>
  );
}

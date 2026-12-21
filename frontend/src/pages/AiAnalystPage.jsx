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
  KeyRound
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';

export function AiAnalystPage() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [status, setStatus] = useState(null);
  const [provider, setProvider] = useState('auto');
  const [powerMode, setPowerMode] = useState('fast'); // 'fast' | 'deep'
  const [messages, setMessages] = useState(() => [
    {
      role: 'assistant',
      meta: { model: 'CYBER SHIELD AI', live: false, system: true },
      text: isAr
        ? 'أهلاً بك في العقل السيبراني الذكي لمنصة CYBER SHIELD AI. يدعم Gemini 4 Hydrogen وOpenAI GPT-OSS 120B وQwen 3.8 27B (عبر Groq مجاناً بدون بطاقة) بالإضافة إلى OpenAI اختيارياً. اختر النموذج أو اتركه على «تلقائي» وابدأ سؤالك!'
        : 'Welcome to the CYBER SHIELD AI Brain. Supports free-tier Gemini 4 Hydrogen, OpenAI GPT-OSS 120B & Qwen 3.8 27B (via Groq), plus optional OpenAI API. Pick a model or stay on Auto and ask away!'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(-1);
  const endRef = useRef(null);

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
        'كيف نحمي تطبيق ويب من SQL Injection و XSS بخطوات عملية؟',
        'اشرح لي كطالب مبتدئ كيف تعمل هجمات التصيد وكيف أكشفها؟',
        'ما أفضل خطة لحماية حسابي الجامعي وراوتر المنزل؟',
        'أعطني 5 أسئلة قوية ممكن يسألني إياها دكتور الأمن السيبراني عن PROJECT OMEGA مع أجوبتها'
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
        provider,
        powerMode,
        history: historyToSend
      });
      setMessages((prev) => [
        ...prev,
        {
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
        }
      ]);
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

          {/* Power Level Toggle */}
          <div className="flex items-center gap-2 self-start lg:self-auto">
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
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-white/10">
            <div className="text-xs font-mono text-slate-500 dark:text-purple-200">
              MODE: {powerMode === 'deep' ? 'DEEP REASONING (xHigh)' : 'FAST RESPONSE (Medium)'}
            </div>
            <button
              type="button"
              onClick={() =>
                setMessages((prev) => [prev[0]])
              }
              className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-rose-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isAr ? 'مسح المحادثة' : 'Clear'}</span>
            </button>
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
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.text, i)}
                        className="inline-flex items-center gap-1 hover:text-cyan-400"
                      >
                        {copiedIdx === i ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedIdx === i ? (isAr ? 'نُسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                      </button>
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

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="mt-4 pt-3 border-t border-slate-200 dark:border-white/10 flex gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isAr ? 'اسأل عن أي موضوع أمن سيبراني دفاعي...' : 'Ask any defensive cybersecurity question...'}
              className="flex-1 px-4 py-3 rounded-xl bg-slate-100 dark:bg-[#04030D] border border-slate-200 dark:border-purple-500/35 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/45"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white text-sm font-bold hover:brightness-110 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{isAr ? 'إرسال' : 'Send'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, X, Send, Loader2, Maximize2, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';

export function FloatingAiChatWidget() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: isAr
        ? 'مرحباً! أنا مساعد CYBER SHIELD AI (يدعم Gemini 4 Hydrogen وGPT-OSS 120B مجاناً). اسألني أي سؤال أمني!'
        : 'Hi! I am the CYBER SHIELD AI assistant (Gemini 4 Hydrogen & GPT-OSS 120B ready). Ask me anything about cybersecurity!'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    if (!open || status) return;
    apiGet('/ai-analyst/status')
      .then(setStatus)
      .catch(() => {});
  }, [open, status]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, open, loading]);

  const send = async (e) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || loading) return;
    const history = messages.slice(-4).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setInput('');
    setLoading(true);
    try {
      const res = await apiPost('/ai-analyst/chat', {
        message: clean,
        lang,
        provider: 'auto',
        powerMode: 'fast',
        history
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.reply, model: res.model, live: res.live }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'assistant', text: err.message || 'Error' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-4 end-4 sm:bottom-6 sm:end-6 z-40">
      {open ? (
        <div className="w-[calc(100vw-2rem)] sm:w-[370px] h-[470px] max-h-[75vh] rounded-3xl border border-purple-400/45 bg-[#070618] shadow-[0_24px_70px_-15px_rgba(168,85,247,0.65)] flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-[#120A2C] to-[#08132B] border-b border-purple-500/25 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-500 to-purple-600 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-xs text-white truncate">
                  {isAr ? 'العقل السيبراني AI' : 'CYBER SHIELD AI'}
                </div>
                <div className="text-[10px] font-mono text-cyan-300 truncate">
                  {status?.liveAvailable
                    ? `LIVE • ${status.liveCount} Provider(s)`
                    : isAr
                      ? 'وضع محلي — أضف مفتاح مجاني للتفعيل الكامل'
                      : 'Local mode — add free key'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Link
                to="/app/ai-analyst"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-200"
                title={isAr ? 'فتح الصفحة الكاملة' : 'Open full AI page'}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
                aria-label="Close AI chat"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-gradient-to-r from-cyan-500 to-purple-600 text-white'
                      : 'bg-[#100C28] border border-purple-500/25 text-slate-100'
                  }`}
                >
                  {m.text}
                  {m.model && (
                    <div className="mt-1 pt-1 border-t border-white/10 text-[9px] font-mono text-slate-400">
                      {m.live ? 'LIVE' : 'LOCAL'} • {m.model}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-1.5 text-[11px] text-cyan-300 px-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{isAr ? 'جاري الرد...' : 'Thinking...'}</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={send} className="p-3 border-t border-purple-500/20 bg-[#050411] flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isAr ? 'اكتب سؤالك هنا...' : 'Ask a question...'}
              className="flex-1 rounded-xl bg-[#0D0A24] border border-purple-500/35 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white font-bold text-xs disabled:opacity-45"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 text-white font-display font-bold text-xs sm:text-sm shadow-[0_10px_34px_-6px_rgba(168,85,247,0.85)] border border-cyan-300/40 hover:scale-105 transition-all"
        >
          <Bot className="w-5 h-5" />
          <span>{isAr ? 'شات الذكاء الاصطناعي' : 'AI Chat'}</span>
          <Sparkles className="w-3.5 h-3.5 text-amber-200" />
        </button>
      )}
    </div>
  );
}

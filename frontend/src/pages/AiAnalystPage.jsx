import React, { useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import { SimulatedBadge } from '../components/SimulatedBadge';

export function AiAnalystPage() {
  const { lang, t } = useApp();
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text:
        lang === 'ar'
          ? 'مرحباً! أنا محلل الأمان بالذكاء الاصطناعي (وضع العرض التجريبي). اسألني عن ثغرات OWASP، الاستجابة للحوادث، أمان الراوتر، أو حماية الهوية.'
          : 'Hello! I am the CYBER SHIELD AI Security Analyst (Demo Mode). Ask me about OWASP mitigation, incident triage, router hardening, or identity security.'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const quickPrompts =
    lang === 'ar'
      ? [
          'كيف نحمي التطبيق من ثغرات SQL Injection و XSS؟',
          'ما هي خطوات تحصين الراوتر المنزلي؟',
          'كيف أتعامل مع حادثة تصيد إلكتروني؟',
          'أفضل ممارسات كلمات المرور والمصادقة الثنائية'
        ]
      : [
          'How do we prevent OWASP SQLi and XSS?',
          'Give me a router security hardening checklist',
          'Walk me through a phishing incident triage playbook',
          'What are modern password and MFA best practices?'
        ];

  const sendMessage = async (textToSend) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;
    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setInput('');
    setLoading(true);
    try {
      const res = await apiPost('/ai-analyst/chat', { message: clean, lang });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.reply }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'assistant', text: err.message }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
              <Bot className="w-7 h-7 text-cyan-400" />
              <span>{t.nav.aiAnalyst}</span>
            </h1>
            <SimulatedBadge />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            {lang === 'ar'
              ? 'مساعد ذكي تفاعلي للاستشارات الدفاعية وتحليل التنبيهات في البيئة التجريبية.'
              : 'Interactive defensive SOC copilot providing structured security guidance in demonstration mode.'}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-3">
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-cyan-400">
              <Sparkles className="w-4 h-4" />
              <span>{lang === 'ar' ? 'أسئلة سريعة' : 'Suggested Prompts'}</span>
            </div>
            <div className="space-y-2">
              {quickPrompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => sendMessage(p)}
                  className="w-full text-start px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border border-slate-200 dark:border-white/10 hover:border-blue-500 dark:hover:border-cyan-400/50 bg-white/60 dark:bg-navy-900/50 transition-colors"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 glass-panel rounded-2xl p-5 flex flex-col h-[520px]">
          <div className="flex-1 overflow-y-auto space-y-3 pe-1">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white'
                      : 'bg-slate-100 dark:bg-navy-900/90 border border-slate-200 dark:border-cyan-400/20 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="text-xs text-cyan-500 dark:text-cyan-300 animate-pulse">{t.common.loading}</div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="mt-4 pt-4 border-t border-slate-200 dark:border-white/10 flex gap-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.dashboard.aiPanelPlaceholder}
              className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-sm font-semibold hover:brightness-110 disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{t.dashboard.aiSend}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

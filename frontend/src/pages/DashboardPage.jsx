import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowLeft, Activity, ShieldAlert, Bot, Send, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { ServiceIcon } from '../components/ServiceIcon';
import { GlowingServiceCard } from '../components/GlowingServiceCard';
import { SimulatedBadge } from '../components/SimulatedBadge';

export function DashboardPage() {
  const { lang, t, isRTL } = useApp();
  const [data, setData] = useState(null);
  const [aiInput, setAiInput] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  useEffect(() => {
    apiGet('/dashboard')
      .then((res) => setData(res))
      .catch(() => {});
  }, []);

  const handleQuickAi = async (e) => {
    e.preventDefault();
    if (!aiInput.trim()) return;
    setAiLoading(true);
    try {
      const res = await apiPost('/ai-analyst/chat', { message: aiInput, lang });
      setAiReply(res.reply);
    } catch (err) {
      setAiReply(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const severityStyles = {
    critical: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
    high: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30',
    medium: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
    low: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-bold">{t.dashboard.title}</h1>
            <SimulatedBadge />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t.dashboard.subtitle}</p>
        </div>
      </div>

      {/* Security Overview Statistics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {(data?.stats || []).map((stat) => (
          <div key={stat.id} className="glass-panel rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{stat.label[lang]}</span>
              <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-600 dark:text-cyan-300 font-mono">
                {stat.delta}
              </span>
            </div>
            <div className="font-display text-3xl font-bold mt-3 text-slate-900 dark:text-white">{stat.value}</div>
          </div>
        ))}
      </section>

      {/* Eight Premium Service Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold">{t.dashboard.modulesTitle}</h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{t.dashboard.modulesSubtitle}</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(data?.services || []).map((svc, idx) => (
            <GlowingServiceCard key={svc.id} to={svc.route} index={idx}>
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="w-11 h-11 rounded-xl bg-navy-900 dark:bg-navy-800 border border-cyan-400/25 flex items-center justify-center group-hover:shadow-glow transition-shadow">
                    <ServiceIcon name={svc.icon} className="w-6 h-6" />
                  </div>
                  {svc.status === 'live' ? (
                    <span className="px-2 py-0.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 text-emerald-500 text-[10px] font-semibold">
                      LIVE
                    </span>
                  ) : (
                    <SimulatedBadge compact />
                  )}
                </div>
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-cyan-300 transition-colors">
                  {svc.title[lang]}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                  {svc.shortDesc[lang]}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-xs font-semibold text-blue-600 dark:text-cyan-400">
                <span>{t.dashboard.openModule}</span>
                <ArrowIcon className="w-4 h-4 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
              </div>
            </GlowingServiceCard>
          ))}
        </div>
      </section>

      {/* Lower Grid: Recent Scan Activity + Threat Monitoring + AI Assistant Panel */}
      <section className="grid lg:grid-cols-12 gap-6">
        {/* Recent Scan Activity */}
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-blue-500 dark:text-cyan-400" />
              <h2 className="font-display font-bold text-lg">{t.dashboard.recentScansTitle}</h2>
            </div>
            <SimulatedBadge compact />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/10 text-start">
                  <th className="py-2.5 text-start font-medium">{t.dashboard.tableTarget}</th>
                  <th className="py-2.5 text-start font-medium">{t.dashboard.tableModule}</th>
                  <th className="py-2.5 text-start font-medium">{t.dashboard.tableScore}</th>
                  <th className="py-2.5 text-start font-medium">{t.dashboard.tableTime}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                {(data?.recentScans || []).map((scan) => (
                  <tr key={scan.id} className="hover:bg-slate-100/60 dark:hover:bg-white/5 transition-colors">
                    <td className="py-3 font-mono text-xs text-slate-800 dark:text-cyan-200">{scan.target}</td>
                    <td className="py-3 text-slate-600 dark:text-slate-300">{scan.module[lang]}</td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        {scan.score >= 85 ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        )}
                        {scan.score}/100
                      </span>
                    </td>
                    <td className="py-3 text-xs text-slate-500 dark:text-slate-400">{scan.timestamp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Threat Monitoring Panel */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-cyan-500 dark:text-cyan-400" />
              <h2 className="font-display font-bold text-lg">{t.dashboard.threatPanelTitle}</h2>
            </div>
            <SimulatedBadge compact />
          </div>

          <div className="space-y-3 flex-1">
            {(data?.threatFeed || []).map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-navy-900/60 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${severityStyles[item.severity] || severityStyles.low}`}>
                    {item.severity}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">{item.mitre} • {item.timeAgo[lang]}</span>
                </div>
                <div className="font-semibold text-xs sm:text-sm mt-1.5 text-slate-800 dark:text-slate-100">
                  {lang === 'ar' ? item.vectorAr : item.vector}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between">
                  <span className="font-mono">{item.target}</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">{item.action[lang]}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI Assistant Panel */}
      <section className="hybrid-navy-surface rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center">
              <Bot className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-white">{t.dashboard.aiPanelTitle}</h2>
              <p className="text-xs text-cyan-200/75">
                {lang === 'ar' ? 'استشر المحلل التجريبي مباشرة أو افتح مساحة المحادثة الكاملة' : 'Query the demo SOC assistant directly or open the full AI workspace'}
              </p>
            </div>
          </div>
          <Link
            to="/app/incident-response"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
          >
            <span>{t.dashboard.openModule}</span>
            <ArrowIcon className="w-4 h-4" />
          </Link>
        </div>

        <form onSubmit={handleQuickAi} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={aiInput}
            onChange={(e) => setAiInput(e.target.value)}
            placeholder={t.dashboard.aiPanelPlaceholder}
            className="flex-1 px-4 py-2.5 rounded-xl bg-white/10 border border-cyan-400/25 text-white placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400/50"
          />
          <button
            type="submit"
            disabled={aiLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-sm font-semibold hover:brightness-110 disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            <span>{aiLoading ? t.common.loading : t.dashboard.aiSend}</span>
          </button>
        </form>

        {aiReply && (
          <div className="mt-4 rounded-xl bg-white/5 border border-cyan-400/20 p-4 text-xs sm:text-sm text-cyan-100 leading-relaxed">
            {aiReply}
          </div>
        )}
      </section>
    </div>
  );
}

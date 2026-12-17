import React, { useEffect, useState } from 'react';
import { Network, Server, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { SimulatedBadge } from '../components/SimulatedBadge';

export function NetworkSecurityPage() {
  const { lang, t } = useApp();
  const [network, setNetwork] = useState(null);
  const [ruleForm, setRuleForm] = useState({ source: 'ANY', destination: 'DB-Subnet', action: 'ALLOW', port: 5432 });
  const [auditResult, setAuditResult] = useState(null);

  useEffect(() => {
    apiGet('/network/overview')
      .then((res) => setNetwork(res))
      .catch(() => {});
  }, []);

  const handleAuditRule = async (e) => {
    e.preventDefault();
    const res = await apiPost('/network/audit-rule', ruleForm);
    setAuditResult(res);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
            <Network className="w-7 h-7 text-cyan-400" />
            <span>{t.nav.networkSecurity}</span>
          </h1>
          <SimulatedBadge />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          {lang === 'ar'
            ? 'عرض محاكى لطوبولوجيا الشبكة والمنافذ المفتوحة وتدقيق سياسات الجدار الناري.'
            : 'Simulated network segmentation visibility, port exposure review, and firewall rule audit.'}
        </p>
      </div>

      {/* Topology Nodes */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {(network?.nodes || []).map((node) => (
          <div key={node.id} className="glass-panel rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <Server className="w-5 h-5 text-cyan-400" />
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                  node.status === 'warning'
                    ? 'bg-amber-500/15 text-amber-500'
                    : 'bg-emerald-500/15 text-emerald-500'
                }`}
              >
                {node.status}
              </span>
            </div>
            <div className="font-display font-bold text-sm">{node.name}</div>
            <div className="text-xs font-mono text-slate-500 dark:text-cyan-300/80">{node.ip}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex justify-between pt-1 border-t border-slate-200/70 dark:border-white/10">
              <span>{node.zone}</span>
              <span>{node.load} • {node.latency}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Port Exposure Table */}
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6">
          <h2 className="font-display font-bold text-lg mb-4">
            {lang === 'ar' ? 'تقييم المنافذ (محاكاة)' : 'Simulated Port Posture'}
          </h2>
          <div className="space-y-3">
            {(network?.ports || []).map((p) => (
              <div
                key={p.port}
                className="rounded-xl border border-slate-200/80 dark:border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="font-mono text-sm font-semibold text-blue-600 dark:text-cyan-300">
                    {p.protocol}/{p.port} — {p.service}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{p.note[lang]}</div>
                </div>
                <span className="self-start sm:self-center text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10">
                  {p.exposure}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Firewall Rule Simulator */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-cyan-400" />
            <span>{lang === 'ar' ? 'مدقق قواعد الجدار الناري' : 'Firewall Policy Simulator'}</span>
          </h2>
          <form onSubmit={handleAuditRule} className="space-y-3 text-sm">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Source</label>
              <input
                type="text"
                value={ruleForm.source}
                onChange={(e) => setRuleForm({ ...ruleForm, source: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 font-mono text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Port</label>
                <input
                  type="number"
                  value={ruleForm.port}
                  onChange={(e) => setRuleForm({ ...ruleForm, port: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Action</label>
                <select
                  value={ruleForm.action}
                  onChange={(e) => setRuleForm({ ...ruleForm, action: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 font-mono text-xs"
                >
                  <option value="ALLOW">ALLOW</option>
                  <option value="DENY">DENY</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold text-sm hover:brightness-110"
            >
              {t.common.runDemo}
            </button>
          </form>

          {auditResult && (
            <div
              className={`rounded-xl p-3.5 text-xs sm:text-sm border ${
                auditResult.verdict === 'high-risk'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {auditResult.recommendation[lang]}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

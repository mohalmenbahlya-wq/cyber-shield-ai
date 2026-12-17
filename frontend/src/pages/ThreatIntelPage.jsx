import React, { useEffect, useState } from 'react';
import { Radar, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet } from '../utils/api';
import { SimulatedBadge } from '../components/SimulatedBadge';

export function ThreatIntelPage() {
  const { lang, t } = useApp();
  const [severity, setSeverity] = useState('all');
  const [items, setItems] = useState([]);

  useEffect(() => {
    apiGet(`/threat-intel/feed?severity=${severity}`)
      .then((res) => setItems(res.items || []))
      .catch(() => {});
  }, [severity]);

  const filters = ['all', 'critical', 'high', 'medium'];

  const badgeClass = {
    critical: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
    high: 'bg-orange-500/15 text-orange-500 border-orange-500/30',
    medium: 'bg-amber-500/15 text-amber-500 border-amber-500/30'
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
              <Radar className="w-7 h-7 text-cyan-400" />
              <span>{t.nav.threatIntel}</span>
            </h1>
            <SimulatedBadge />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            {lang === 'ar'
              ? 'نشرات استخباراتية محاكاة للثغرات الحرجة وتصنيفات MITRE ATT&CK وتوصيات المعالجة.'
              : 'Simulated CVE advisories, MITRE ATT&CK techniques, and defensive mitigations for demonstration.'}
          </p>
        </div>

        <div className="flex gap-2">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setSeverity(f)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold uppercase border transition-colors ${
                severity === f
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white border-transparent'
                  : 'glass-panel hover:border-cyan-400/50'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {items.map((item) => (
          <div key={item.id} className="glass-panel rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold text-cyan-600 dark:text-cyan-300">{item.id}</span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-slate-400">CVSS {item.cvss}</span>
                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${badgeClass[item.severity] || ''}`}>
                  {item.severity}
                </span>
              </div>
            </div>

            <h2 className="font-display font-bold text-base sm:text-lg flex items-start gap-2">
              <ShieldAlert className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <span>{item.title[lang]}</span>
            </h2>

            <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-3 font-mono">
              <span>MITRE: {item.mitre}</span>
              <span>Sector: {item.sector}</span>
              <span>Actor: {item.actor}</span>
            </div>

            <div className="rounded-xl bg-[#040B1D] text-cyan-200 px-3.5 py-2 text-xs font-mono border border-cyan-400/20" dir="ltr">
              Demo IOC: {item.ioc}
            </div>

            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 pt-1">
              <strong className="text-blue-600 dark:text-cyan-300">{lang === 'ar' ? 'التوصية: ' : 'Mitigation: '}</strong>
              {item.mitigation[lang]}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

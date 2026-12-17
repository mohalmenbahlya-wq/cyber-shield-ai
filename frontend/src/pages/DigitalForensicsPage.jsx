import React, { useEffect, useState } from 'react';
import { FileSearch, Hash, Clock, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { SimulatedBadge } from '../components/SimulatedBadge';

export function DigitalForensicsPage() {
  const { lang, t } = useApp();
  const [cases, setCases] = useState([]);
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [iocInput, setIocInput] = useState('c2-sim.example.invalid');
  const [iocResult, setIocResult] = useState(null);

  useEffect(() => {
    apiGet('/forensics/cases')
      .then((res) => {
        const list = res.cases || [];
        setCases(list);
        if (list[0]) setSelectedCaseId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const activeCase = cases.find((c) => c.id === selectedCaseId) || cases[0];

  const inspectIoc = async (e) => {
    e.preventDefault();
    if (!iocInput.trim()) return;
    const res = await apiPost('/forensics/analyze-ioc', { ioc: iocInput });
    setIocResult(res);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
            <FileSearch className="w-7 h-7 text-cyan-400" />
            <span>{t.nav.digitalForensics}</span>
          </h1>
          <SimulatedBadge />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          {lang === 'ar'
            ? 'استعراض خطوط زمنية محاكاة للحوادث، وسلسلة الحيازة الرقمية، وفحص مؤشرات الاختراق.'
            : 'Explore simulated incident timelines, chain-of-custody artifact hashes, and demo IOC inspection.'}
        </p>
      </div>

      {/* Case Selector */}
      <div className="flex flex-wrap gap-3">
        {cases.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedCaseId(c.id)}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
              activeCase?.id === c.id
                ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white border-transparent shadow-glow-blue'
                : 'glass-panel hover:border-cyan-400/50'
            }`}
          >
            {c.id} — {c.title[lang]}
          </button>
        ))}
      </div>

      {activeCase && (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Timeline */}
          <div className="lg:col-span-6 glass-panel rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Clock className="w-5 h-5 text-cyan-400" />
                <span>{lang === 'ar' ? 'الخط الزمني للحادث (محاكاة)' : 'Simulated Incident Timeline'}</span>
              </h2>
              <span className="text-xs font-mono text-cyan-500">{activeCase.status[lang]}</span>
            </div>
            <div className="space-y-3">
              {activeCase.timeline.map((ev, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200/80 dark:border-white/10 p-3.5 bg-slate-50/70 dark:bg-navy-900/60">
                  <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-300">{ev.time}</div>
                  <div className="text-xs sm:text-sm mt-1">{ev.event[lang]}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Evidence Artifacts & IOC Inspector */}
          <div className="lg:col-span-6 space-y-6">
            <div className="glass-panel rounded-2xl p-6 space-y-3">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Shield className="w-5 h-5 text-blue-500 dark:text-cyan-400" />
                <span>{lang === 'ar' ? 'سجل الأدلة وبصمات SHA-256' : 'Chain-of-Custody Artifacts'}</span>
              </h2>
              {activeCase.artifacts.map((art) => (
                <div key={art.name} className="rounded-xl border border-slate-200 dark:border-white/10 p-3.5 space-y-1">
                  <div className="flex items-center justify-between text-xs sm:text-sm font-semibold">
                    <span className="font-mono">{art.name}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-300">{art.custody}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all" dir="ltr">
                    SHA-256: {art.sha256}
                  </div>
                </div>
              ))}
            </div>

            <div className="glass-panel rounded-2xl p-6 space-y-3">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Hash className="w-5 h-5 text-cyan-400" />
                <span>{lang === 'ar' ? 'فاحص مؤشرات الاختراق (IOC)' : 'Demo IOC Hash Inspector'}</span>
              </h2>
              <form onSubmit={inspectIoc} className="flex gap-2">
                <input
                  type="text"
                  value={iocInput}
                  onChange={(e) => setIocInput(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 font-mono text-xs"
                  dir="ltr"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs sm:text-sm font-semibold"
                >
                  {t.common.runDemo}
                </button>
              </form>
              {iocResult && (
                <div className="rounded-xl bg-navy-900/90 text-cyan-100 p-3.5 text-xs space-y-1 border border-cyan-400/25">
                  <div className="font-semibold">{iocResult.summary[lang]}</div>
                  <div className="font-mono text-[11px] text-cyan-300/80 break-all" dir="ltr">
                    SHA-256: {iocResult.normalizedSha256}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

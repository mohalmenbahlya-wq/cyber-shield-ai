import React, { useEffect, useState } from 'react';
import {
  Terminal,
  Trophy,
  CheckCircle2,
  XCircle,
  Play,
  ShieldCheck,
  Lightbulb,
  RotateCcw,
  Loader2,
  AlertTriangle,
  Code2,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { SimulatedBadge } from '../components/SimulatedBadge';

export function EthicalLabPage() {
  const { lang, t, isRTL } = useApp();
  const [challenges, setChallenges] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [progress, setProgress] = useState({ solvedIds: [], solvedCount: 0, totalCount: 4, totalXp: 0, maxXp: 500 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Clean 2-Step Workspace Tab ('sandbox' | 'defense')
  const [activeLabTab, setActiveLabTab] = useState('sandbox');

  // Step 1: Sandbox Simulator state
  const [sandboxInput, setSandboxInput] = useState('');
  const [simMode, setSimMode] = useState('vulnerable');
  const [simResult, setSimResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);

  // Step 2: Quiz / Verification state
  const [selectedOptions, setSelectedOptions] = useState({});
  const [evalResults, setEvalResults] = useState({});
  const [evalLoading, setEvalLoading] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const NextArrow = isRTL ? ArrowLeft : ArrowRight;

  const loadLab = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiGet('/ethical-lab/challenges');
      const list = res.challenges || [];
      setChallenges(list);
      if (res.progress) setProgress(res.progress);
      if (list[0]) {
        setActiveId((prev) => (prev && list.some((c) => c.id === prev) ? prev : list[0].id));
        if (!sandboxInput && list[0].sampleInputs?.[1]) {
          setSandboxInput(list[0].sampleInputs[1].value);
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to load Ethical Hacking Lab.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLab();
  }, []);

  const activeChallenge = challenges.find((c) => c.id === activeId) || challenges[0] || null;

  const selectChallenge = (ch) => {
    setActiveId(ch.id);
    setActiveLabTab('sandbox');
    setShowHint(false);
    setSimResult(null);
    setSimMode('vulnerable');
    setSandboxInput(ch.sampleInputs?.[1]?.value || ch.sampleInputs?.[0]?.value || '');
    setError('');
  };

  const runSandbox = async (modeOverride) => {
    if (!activeChallenge) return;
    const modeToRun = modeOverride || simMode;
    setSimMode(modeToRun);
    setSimLoading(true);
    setError('');
    try {
      const res = await apiPost('/ethical-lab/simulate', {
        challengeId: activeChallenge.id,
        input: sandboxInput,
        mode: modeToRun
      });
      setSimResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setSimLoading(false);
    }
  };

  const verifyFix = async () => {
    if (!activeChallenge) return;
    const optionId = selectedOptions[activeChallenge.id];
    if (!optionId) {
      setError(lang === 'ar' ? 'يرجى اختيار أحد الحلول أولاً.' : 'Please select an answer option first.');
      return;
    }
    setEvalLoading(true);
    setError('');
    try {
      const res = await apiPost('/ethical-lab/evaluate', {
        challengeId: activeChallenge.id,
        optionId
      });
      setEvalResults((prev) => ({ ...prev, [activeChallenge.id]: res }));
      if (res.progress) setProgress(res.progress);
      if (res.correct) {
        setSimMode('patched');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setEvalLoading(false);
    }
  };

  const handleReset = async () => {
    try {
      const res = await apiPost('/ethical-lab/reset', {});
      if (res.progress) setProgress(res.progress);
      setEvalResults({});
      setSimResult(null);
      setSimMode('vulnerable');
      setActiveLabTab('sandbox');
    } catch (err) {
      setError(err.message);
    }
  };

  const progressPct = progress.totalCount > 0 ? Math.round((progress.solvedCount / progress.totalCount) * 100) : 0;
  const activeEval = activeChallenge ? evalResults[activeChallenge.id] : null;
  const isSolved = activeChallenge ? progress.solvedIds?.includes(activeChallenge.id) : false;

  return (
    <div className="space-y-5">
      {/* Compact Executive Header + Integrated XP Bar */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/95 dark:bg-[#070B1E] dark:bg-gradient-to-b dark:from-[#0A1128] dark:to-[#050816] backdrop-blur-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
              <Terminal className="w-6 h-6 text-cyan-400" />
              <span>{t.nav.ethicalLab}</span>
            </h1>
            <SimulatedBadge compact label={lang === 'ar' ? 'مختبر تعليمي آمن' : 'SAFE SANDBOX'} />
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {lang === 'ar'
              ? 'اختر تحدياً، جرّب الثغرة في المحاكي الآمن، ثم انتقل لاختيار الحل الدفاعي الصحيح وكسب نقاط XP.'
              : 'Pick a challenge, test the flaw inside the safe sandbox, then verify the secure fix to earn XP.'}
          </p>
        </div>

        <div className="rounded-2xl border border-cyan-400/25 bg-navy-900/90 text-white px-4 py-3 flex items-center gap-3.5 shrink-0">
          <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="min-w-[150px]">
            <div className="flex items-center justify-between text-[11px] text-cyan-200/80">
              <span>{lang === 'ar' ? 'التقدم' : 'Progress'}</span>
              <span className="font-mono font-bold text-white">
                {progress.solvedCount}/{progress.totalCount} • {progress.totalXp} XP
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/10 mt-1.5 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={handleReset}
            title={lang === 'ar' ? 'إعادة ضبط التقدم' : 'Reset Lab Progress'}
            className="p-2 rounded-xl border border-white/15 text-slate-300 hover:text-white hover:bg-white/10"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-500 font-medium">
          {error}
        </div>
      )}

      {loading ? (
        <div className="glass-panel rounded-2xl p-10 flex items-center justify-center gap-3 text-sm text-cyan-400">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>{t.common.loading}</span>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Clean Left Challenge Selector */}
          <div className="lg:col-span-4 space-y-2.5">
            {challenges.map((ch) => {
              const solved = progress.solvedIds?.includes(ch.id);
              const isActive = activeChallenge?.id === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => selectChallenge(ch)}
                  className={`w-full text-start rounded-2xl p-4 border transition-all flex items-start justify-between gap-3 ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600/90 to-cyan-500/80 text-white border-transparent shadow-glow-blue'
                      : 'glass-panel hover:border-cyan-400/50'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className={`text-[11px] font-mono ${isActive ? 'text-cyan-100' : 'text-cyan-500'}`}>
                      #{ch.order} • {ch.category}
                    </div>
                    <div className="font-display font-bold text-sm leading-snug">{ch.title[lang]}</div>
                    <div className={`text-[11px] ${isActive ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                      {ch.difficulty[lang]} • {ch.points} XP
                    </div>
                  </div>
                  {solved ? (
                    <CheckCircle2 className={`w-5 h-5 shrink-0 ${isActive ? 'text-white' : 'text-emerald-400'}`} />
                  ) : (
                    <span
                      className={`w-5 h-5 rounded-full border shrink-0 flex items-center justify-center text-[10px] font-mono ${
                        isActive ? 'border-white/60 text-white' : 'border-slate-400/50 text-slate-400'
                      }`}
                    >
                      {ch.order}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Unified Single-Card 2-Tab Challenge Workspace (Zero Vertical Sprawl!) */}
          {activeChallenge && (
            <div className="lg:col-span-8 rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/85 dark:bg-[#070B1E]/95 backdrop-blur-2xl shadow-xl overflow-hidden">
              {/* Challenge Title Bar */}
              <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-white/10 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-cyan-300 text-xs font-bold">
                      {activeChallenge.category}
                    </span>
                    {isSolved && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-xs font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {lang === 'ar' ? 'مكتمل' : 'Solved'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-amber-400/35 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/20"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>{showHint ? (lang === 'ar' ? 'إخفاء التلميح' : 'Hide Hint') : lang === 'ar' ? 'تلميح' : 'Hint'}</span>
                  </button>
                </div>

                <h2 className="font-display text-lg sm:text-xl font-bold">{activeChallenge.title[lang]}</h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeChallenge.scenario[lang]}
                </p>

                {showHint && (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                    {activeChallenge.hint[lang]}
                  </div>
                )}
              </div>

              {/* Clean 2-Step Segmented Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1.5 bg-slate-100/80 dark:bg-[#040714] border-b border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setActiveLabTab('sandbox')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
                    activeLabTab === 'sandbox'
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Code2 className="w-4 h-4" />
                  <span>{lang === 'ar' ? '1. الكود والمحاكي التفاعلي' : '1. Code & Live Sandbox'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLabTab('defense')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
                    activeLabTab === 'defense'
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{lang === 'ar' ? `2. اختيار الحل الدفاعي (+${activeChallenge.points} XP)` : `2. Verify Fix (+${activeChallenge.points} XP)`}</span>
                </button>
              </div>

              {/* Tab Body */}
              <div className="p-5 sm:p-6">
                {activeLabTab === 'sandbox' ? (
                  <div className="space-y-4">
                    <div>
                      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                        {lang === 'ar' ? 'الكود المصاب بالثغرة:' : 'Vulnerable Code:'}
                      </div>
                      <pre className="rounded-xl bg-[#040B1D] text-cyan-200 p-3.5 text-xs font-mono overflow-x-auto border border-cyan-400/20" dir="ltr">
                        {activeChallenge.vulnerableSnippet}
                      </pre>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Play className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{lang === 'ar' ? 'اختبر المدخلات في المحاكي المعزول:' : 'Test input in safe sandbox:'}</span>
                      </span>
                      <div className="flex gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => runSandbox('vulnerable')}
                          className={`px-3 py-1 rounded-lg font-semibold border ${
                            simMode === 'vulnerable'
                              ? 'bg-rose-500/20 border-rose-400/50 text-rose-500'
                              : 'border-slate-300 dark:border-white/10 text-slate-500'
                          }`}
                        >
                          {lang === 'ar' ? 'نسخة مصابة' : 'Vulnerable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => runSandbox('patched')}
                          className={`px-3 py-1 rounded-lg font-semibold border ${
                            simMode === 'patched'
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-500'
                              : 'border-slate-300 dark:border-white/10 text-slate-500'
                          }`}
                        >
                          {lang === 'ar' ? 'نسخة محصّنة' : 'Patched'}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={sandboxInput}
                        onChange={(e) => setSandboxInput(e.target.value)}
                        placeholder={lang === 'ar' ? 'اكتب قيمة تجريبية هنا...' : 'Enter test input...'}
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 font-mono text-xs sm:text-sm"
                        dir="ltr"
                      />
                      <button
                        type="button"
                        onClick={() => runSandbox()}
                        disabled={simLoading}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs sm:text-sm font-bold hover:brightness-110 disabled:opacity-60"
                      >
                        {simLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                        <span>{lang === 'ar' ? 'تشغيل التجربة' : 'Run Test'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs">
                      {(activeChallenge.sampleInputs || []).map((preset) => (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => setSandboxInput(preset.value)}
                          className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/5 hover:border-cyan-400/40 border border-transparent text-[11px]"
                        >
                          {preset.label}: <code className="font-mono text-cyan-600 dark:text-cyan-300" dir="ltr">{preset.value}</code>
                        </button>
                      ))}
                    </div>

                    {simResult && (
                      <div
                        className={`rounded-xl border p-4 space-y-2 text-xs sm:text-sm ${
                          simResult.mode === 'patched'
                            ? 'border-emerald-500/35 bg-emerald-500/10'
                            : 'border-amber-500/35 bg-amber-500/10'
                        }`}
                      >
                        <pre className="font-mono text-xs text-slate-800 dark:text-cyan-100 whitespace-pre-wrap break-all" dir="ltr">
                          {simResult.trace}
                        </pre>
                        <div className="flex items-start gap-2 font-medium pt-1">
                          {simResult.mode === 'patched' ? (
                            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          )}
                          <span>{simResult.outcome[lang]}</span>
                        </div>
                      </div>
                    )}

                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setActiveLabTab('defense')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-xs font-bold text-blue-600 dark:text-cyan-200 transition-colors"
                      >
                        <span>{lang === 'ar' ? 'الانتقال لاختيار الحل الدفاعي' : 'Proceed to Secure Fix'}</span>
                        <NextArrow className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      {activeChallenge.options.map((opt) => (
                        <label
                          key={opt.id}
                          className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs sm:text-sm cursor-pointer transition-colors ${
                            selectedOptions[activeChallenge.id] === opt.id
                              ? 'border-cyan-400 bg-cyan-500/10'
                              : 'border-slate-200 dark:border-white/10 hover:border-blue-400/50'
                          }`}
                        >
                          <input
                            type="radio"
                            name={activeChallenge.id}
                            value={opt.id}
                            checked={selectedOptions[activeChallenge.id] === opt.id}
                            onChange={() => setSelectedOptions((prev) => ({ ...prev, [activeChallenge.id]: opt.id }))}
                            className="mt-0.5 accent-cyan-500"
                          />
                          <span>{opt.label[lang]}</span>
                        </label>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={verifyFix}
                      disabled={evalLoading || !selectedOptions[activeChallenge.id]}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-sm font-bold hover:brightness-110 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                    >
                      {evalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{lang === 'ar' ? 'تحقق من الحل واجمع النقاط' : 'Verify Defense & Earn XP'}</span>
                    </button>

                    {activeEval && (
                      <div className="space-y-3">
                        <div
                          className={`rounded-xl p-4 text-xs sm:text-sm border flex items-start gap-2.5 ${
                            activeEval.correct
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {activeEval.correct ? (
                            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-bold">
                              {activeEval.correct
                                ? lang === 'ar'
                                  ? `إجابة صحيحة! (+${activeEval.pointsEarned} XP)`
                                  : `Correct! (+${activeEval.pointsEarned} XP)`
                                : lang === 'ar'
                                  ? 'حاول مرة أخرى'
                                  : 'Not quite — try again'}
                            </div>
                            <p className="mt-1">{activeEval.explanation[lang]}</p>
                          </div>
                        </div>

                        {activeEval.patchedSnippet && (
                          <div>
                            <div className="text-xs font-semibold text-emerald-500 mb-1">
                              {lang === 'ar' ? 'الكود المحصّن:' : 'Verified Secure Code:'}
                            </div>
                            <pre className="rounded-xl bg-[#040B1D] text-emerald-300 p-3.5 text-xs font-mono overflow-x-auto border border-emerald-400/25" dir="ltr">
                              {activeEval.patchedSnippet}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

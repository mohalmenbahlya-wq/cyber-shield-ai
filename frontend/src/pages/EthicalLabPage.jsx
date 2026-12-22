import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Flag,
  Columns2,
  Copy,
  Download,
  ArrowLeft,
  ArrowRight,
  Send
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet, apiPost } from '../utils/api';
import { SimulatedBadge } from '../components/SimulatedBadge';
import { downloadTextReport } from '../utils/downloadReport';

const LAB_STORAGE_KEY = 'cs_ethical_lab_progress_v2';

function loadLocalLabProgress() {
  try {
    const raw = localStorage.getItem(LAB_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed) return { solvedIds: [], capturedFlags: [] };
    return {
      solvedIds: Array.isArray(parsed.solvedIds) ? parsed.solvedIds : [],
      capturedFlags: Array.isArray(parsed.capturedFlags) ? parsed.capturedFlags : []
    };
  } catch {
    return { solvedIds: [], capturedFlags: [] };
  }
}

function saveLocalLabProgress(solvedIds, capturedFlags) {
  try {
    localStorage.setItem(LAB_STORAGE_KEY, JSON.stringify({ solvedIds, capturedFlags }));
  } catch {
    // Ignore storage quota issues
  }
}

function computeClientRank(combinedXp, maxCombinedXp, isAr) {
  const pct = maxCombinedXp > 0 ? combinedXp / maxCombinedXp : 0;
  if (pct >= 0.99) return isAr ? 'أسطورة الدرع السيبراني' : 'Cyber Shield Legend';
  if (pct >= 0.7) return isAr ? 'خبير OWASP' : 'OWASP Master';
  if (pct >= 0.4) return isAr ? 'صائد ثغرات' : 'Bug Hunter';
  if (pct >= 0.15) return isAr ? 'محلل أمني' : 'Security Analyst';
  return isAr ? 'متدرب سيبراني' : 'Cadet';
}

export function EthicalLabPage() {
  const { lang, t, isRTL } = useApp();
  const isAr = lang === 'ar';

  const [challenges, setChallenges] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [levelFilter, setLevelFilter] = useState('all'); // all | beginner | intermediate | advanced
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Client-persistent merged progress (survives server restarts!)
  const [solvedIds, setSolvedIds] = useState(() => loadLocalLabProgress().solvedIds);
  const [capturedFlags, setCapturedFlags] = useState(() => loadLocalLabProgress().capturedFlags);

  // 3-Tab Cyber Range Workspace ('sandbox' | 'terminal' | 'defense')
  const [activeLabTab, setActiveLabTab] = useState('sandbox');

  // Step 1: Live Attack vs Defense Sandbox
  const [sandboxInput, setSandboxInput] = useState('');
  const [simMode, setSimMode] = useState('vulnerable');
  const [simResult, setSimResult] = useState(null);
  const [compareResult, setCompareResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);

  // Step 2: Interactive Virtual Terminal
  const [termInput, setTermInput] = useState('');
  const [termLines, setTermLines] = useState([]);
  const [termBusy, setTermBusy] = useState(false);
  const termEndRef = useRef(null);

  // Step 3: CTF Flag + Blue Team Fix Verification
  const [flagInput, setFlagInput] = useState('');
  const [flagFeedback, setFlagFeedback] = useState({});
  const [flagBusy, setFlagBusy] = useState(false);
  const [selectedOptions, setSelectedOptions] = useState({});
  const [evalResults, setEvalResults] = useState({});
  const [evalLoading, setEvalLoading] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState('');

  const NextArrow = isRTL ? ArrowLeft : ArrowRight;

  const mergeServerProgress = (serverProgress) => {
    if (!serverProgress) return;
    setSolvedIds((prev) => {
      const merged = Array.from(new Set([...prev, ...(serverProgress.solvedIds || [])]));
      setCapturedFlags((prevFlags) => {
        const mergedFlags = Array.from(new Set([...prevFlags, ...(serverProgress.capturedFlags || [])]));
        saveLocalLabProgress(merged, mergedFlags);
        return mergedFlags;
      });
      return merged;
    });
  };

  const loadLab = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiGet('/ethical-lab/challenges');
      const list = res.challenges || [];
      setChallenges(list);
      mergeServerProgress(res.progress);
      if (list[0]) {
        setActiveId((prev) => (prev && list.some((c) => c.id === prev) ? prev : list[0].id));
        const defaultVal = list[0].sampleInputs?.[1]?.value || list[0].sampleInputs?.[0]?.value || '';
        setSandboxInput((prev) => prev || defaultVal);
        setTermLines([
          { type: 'system', text: `CYBER SHIELD AI — Safe OWASP CTF Range v2.0 (${list.length} virtual targets)` },
          { type: 'hint', text: 'Type "help" for available commands: ls | cat | scan <payload> | compare <payload> | submit <CS{...}> | hint | clear' }
        ]);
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

  useEffect(() => {
    termEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [termLines]);

  const filteredChallenges = useMemo(() => {
    if (levelFilter === 'all') return challenges;
    return challenges.filter((c) => c.levelKey === levelFilter);
  }, [challenges, levelFilter]);

  const activeChallenge = challenges.find((c) => c.id === activeId) || challenges[0] || null;

  const stats = useMemo(() => {
    const defenseXp = challenges
      .filter((c) => solvedIds.includes(c.id))
      .reduce((sum, c) => sum + (c.points || 0), 0);
    const maxDefenseXp = challenges.reduce((sum, c) => sum + (c.points || 0), 0);
    const flagXp = capturedFlags.length * 50;
    const maxFlagXp = challenges.length * 50;
    const combinedXp = defenseXp + flagXp;
    const maxCombinedXp = maxDefenseXp + maxFlagXp;
    return {
      solvedCount: solvedIds.filter((id) => challenges.some((c) => c.id === id)).length,
      flagsCount: capturedFlags.filter((id) => challenges.some((c) => c.id === id)).length,
      totalCount: challenges.length,
      combinedXp,
      maxCombinedXp,
      pct: maxCombinedXp > 0 ? Math.round((combinedXp / maxCombinedXp) * 100) : 0,
      rank: computeClientRank(combinedXp, maxCombinedXp, isAr)
    };
  }, [challenges, solvedIds, capturedFlags, isAr]);

  const selectChallenge = (ch) => {
    setActiveId(ch.id);
    setActiveLabTab('sandbox');
    setShowHint(false);
    setSimResult(null);
    setCompareResult(null);
    setFlagInput('');
    setSimMode('vulnerable');
    setSandboxInput(ch.sampleInputs?.[1]?.value || ch.sampleInputs?.[0]?.value || '');
    setError('');
    setTermLines((prev) => [
      ...prev.slice(-18),
      { type: 'system', text: `── Switched target → #${ch.order} ${ch.id} (${ch.fileName || 'sandbox.js'}) ──` }
    ]);
  };

  const runSandbox = async (modeOverride) => {
    if (!activeChallenge) return;
    const modeToRun = modeOverride || simMode;
    setSimMode(modeToRun);
    setCompareResult(null);
    setSimLoading(true);
    setError('');
    try {
      const res = await apiPost('/ethical-lab/simulate', {
        challengeId: activeChallenge.id,
        input: sandboxInput,
        mode: modeToRun
      });
      setSimResult(res);
      if (res.flagCaptured) {
        setFlagInput(res.flagCaptured);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSimLoading(false);
    }
  };

  const runCompare = async () => {
    if (!activeChallenge) return;
    setSimLoading(true);
    setError('');
    try {
      const res = await apiPost('/ethical-lab/compare', {
        challengeId: activeChallenge.id,
        input: sandboxInput
      });
      setCompareResult(res);
      setSimResult(null);
      if (res.vulnerable?.flagCaptured) {
        setFlagInput(res.vulnerable.flagCaptured);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSimLoading(false);
    }
  };

  const handleCopyFlag = async (flag) => {
    try {
      await navigator.clipboard.writeText(flag);
      setCopiedFlag(flag);
      setTimeout(() => setCopiedFlag(''), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const submitFlag = async (flagOverride) => {
    if (!activeChallenge) return;
    const clean = String(flagOverride ?? flagInput).trim();
    if (!clean) return;
    setFlagBusy(true);
    setError('');
    try {
      const res = await apiPost('/ethical-lab/submit-flag', {
        challengeId: activeChallenge.id,
        flag: clean
      });
      setFlagFeedback((prev) => ({ ...prev, [activeChallenge.id]: res }));
      if (res.matched) {
        setCapturedFlags((prev) => {
          const next = Array.from(new Set([...prev, activeChallenge.id]));
          saveLocalLabProgress(solvedIds, next);
          return next;
        });
      }
      return res;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setFlagBusy(false);
    }
  };

  const verifyFix = async () => {
    if (!activeChallenge) return;
    const optionId = selectedOptions[activeChallenge.id];
    if (!optionId) {
      setError(isAr ? 'يرجى اختيار أحد الحلول أولاً.' : 'Please select an answer option first.');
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
      if (res.correct) {
        setSimMode('patched');
        setSolvedIds((prev) => {
          const next = Array.from(new Set([...prev, activeChallenge.id]));
          saveLocalLabProgress(next, capturedFlags);
          return next;
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setEvalLoading(false);
    }
  };

  const handleReset = async () => {
    try {
      await apiPost('/ethical-lab/reset', {});
    } catch {
      // still clear local state cleanly
    }
    saveLocalLabProgress([], []);
    setSolvedIds([]);
    setCapturedFlags([]);
    setEvalResults({});
    setFlagFeedback({});
    setFlagInput('');
    setSimResult(null);
    setCompareResult(null);
    setSimMode('vulnerable');
    setActiveLabTab('sandbox');
  };

  const handleExportSummary = () => {
    const lines = [
      'CYBER SHIELD AI — Ethical Hacking Lab & CTF Range Report',
      `Generated: ${new Date().toISOString()}`,
      `Rank: ${stats.rank}`,
      `Total XP: ${stats.combinedXp} / ${stats.maxCombinedXp} (${stats.pct}%)`,
      `Red Team Flags Captured: ${stats.flagsCount} / ${stats.totalCount}`,
      `Blue Team Fixes Verified: ${stats.solvedCount} / ${stats.totalCount}`,
      '',
      'Challenge Breakdown:',
      ...challenges.map((c) => {
        const f = capturedFlags.includes(c.id) ? 'FLAG_OK' : 'FLAG_PENDING';
        const d = solvedIds.includes(c.id) ? 'FIX_OK' : 'FIX_PENDING';
        return `- #${c.order} ${c.id} [${c.category}] — ${f} | ${d} (${c.points} XP + 50 Flag Bonus)`;
      }),
      '',
      'Note: All lab exercises ran in a 100% isolated virtual sandbox for authorized education.'
    ];
    downloadTextReport('CyberShieldAI-CTF-Lab-Progress.txt', lines.join('\n'));
  };

  // ---------- Interactive Virtual Terminal Handler ----------
  const handleTerminalSubmit = async (e) => {
    e?.preventDefault();
    const raw = termInput.trim();
    if (!raw || !activeChallenge) return;
    setTermInput('');
    const pushLine = (type, text) => setTermLines((prev) => [...prev.slice(-60), { type, text }]);
    pushLine('cmd', `cybershield@${activeChallenge.id}:~$ ${raw}`);

    const lower = raw.toLowerCase();
    if (lower === 'clear') {
      setTermLines([{ type: 'system', text: `Terminal cleared. Active target: ${activeChallenge.id}` }]);
      return;
    }
    if (lower === 'help') {
      pushLine('out', [
        'Available sandbox commands:',
        '  ls                     List virtual target files & presets',
        '  cat                    Inspect active vulnerable source code',
        '  hint                   Show hint for current challenge',
        '  scan <payload>         Run payload on VULNERABLE virtual target',
        '  patch <payload>        Run payload on PATCHED virtual target',
        '  compare <payload>      Run side-by-side Vulnerable vs Patched',
        '  submit <CS{...}>       Verify captured Red Team CTF flag (+50 XP)',
        '  clear                  Clear terminal output'
      ].join('\n'));
      return;
    }
    if (lower === 'ls') {
      const presets = (activeChallenge.sampleInputs || []).map((p) => `  • ${p.label}: ${p.value}`).join('\n');
      pushLine('out', `Target file: ${activeChallenge.fileName || 'app.js'}\nPresets:\n${presets}`);
      return;
    }
    if (lower === 'cat' || lower.startsWith('cat ')) {
      pushLine('code', `// ${activeChallenge.fileName || 'vulnerable.js'}\n${activeChallenge.vulnerableSnippet}`);
      return;
    }
    if (lower === 'hint') {
      pushLine('hint', `[HINT] ${activeChallenge.hint[lang]}`);
      return;
    }
    if (lower.startsWith('submit ')) {
      const candidate = raw.slice(7).trim();
      setTermBusy(true);
      const res = await submitFlag(candidate);
      setTermBusy(false);
      if (res) pushLine(res.matched ? 'ok' : 'err', res.message[lang]);
      return;
    }
    if (lower.startsWith('compare ')) {
      const payload = raw.slice(8).trim();
      setTermBusy(true);
      try {
        const res = await apiPost('/ethical-lab/compare', { challengeId: activeChallenge.id, input: payload });
        pushLine('err', `[VULNERABLE HTTP ${res.vulnerable.httpStatus}]\n${res.vulnerable.trace}`);
        pushLine('ok', `[PATCHED HTTP ${res.patched.httpStatus}]\n${res.patched.trace}`);
        if (res.vulnerable.flagCaptured) {
          setFlagInput(res.vulnerable.flagCaptured);
          pushLine('flag', `★ FLAG CAPTURED: ${res.vulnerable.flagCaptured}  (type: submit ${res.vulnerable.flagCaptured})`);
        }
      } catch (err) {
        pushLine('err', err.message);
      } finally {
        setTermBusy(false);
      }
      return;
    }
    if (lower.startsWith('scan ') || lower.startsWith('patch ')) {
      const isPatch = lower.startsWith('patch ');
      const payload = raw.slice(isPatch ? 6 : 5).trim();
      setTermBusy(true);
      try {
        const res = await apiPost('/ethical-lab/simulate', {
          challengeId: activeChallenge.id,
          input: payload,
          mode: isPatch ? 'patched' : 'vulnerable'
        });
        pushLine(isPatch ? 'ok' : (res.flagCaptured ? 'err' : 'out'), `[${isPatch ? 'PATCHED' : 'VULNERABLE'} HTTP ${res.httpStatus}]\n${res.trace}`);
        pushLine(isPatch ? 'ok' : 'hint', res.outcome[lang]);
        if (res.flagCaptured) {
          setFlagInput(res.flagCaptured);
          pushLine('flag', `★ FLAG CAPTURED: ${res.flagCaptured}  (type: submit ${res.flagCaptured})`);
        }
      } catch (err) {
        pushLine('err', err.message);
      } finally {
        setTermBusy(false);
      }
      return;
    }

    pushLine('err', `Unknown command "${raw}". Type "help" for valid sandbox commands.`);
  };

  const activeEval = activeChallenge ? evalResults[activeChallenge.id] : null;
  const activeFlagFb = activeChallenge ? flagFeedback[activeChallenge.id] : null;
  const isSolved = activeChallenge ? solvedIds.includes(activeChallenge.id) : false;
  const isFlagCaptured = activeChallenge ? capturedFlags.includes(activeChallenge.id) : false;

  const levelChips = [
    { key: 'all', ar: 'الكل', en: 'All' },
    { key: 'beginner', ar: 'مبتدئ', en: 'Beginner' },
    { key: 'intermediate', ar: 'متوسط', en: 'Intermediate' },
    { key: 'advanced', ar: 'متقدم', en: 'Advanced' }
  ];

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-5 pb-8">
      {/* Executive Cyber Range Header */}
      <header className="relative overflow-hidden rounded-3xl border border-cyan-400/35 bg-[#070B1E] bg-gradient-to-br from-[#0B122C] via-[#070B1E] to-[#120A2A] p-5 sm:p-6 shadow-[0_20px_60px_-20px_rgba(34,211,238,0.3)] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -top-20 -end-20 w-64 h-64 rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="relative flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-black flex items-center gap-2.5">
                <Terminal className="w-7 h-7 text-cyan-300" />
                <span>{t.nav.ethicalLab}</span>
              </h1>
              <SimulatedBadge compact label={isAr ? 'مختبر CTF معزول وآمن' : 'SAFE CTF RANGE'} />
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/45 text-[10px] font-bold text-amber-200">
                {stats.rank}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              {isAr
                ? '8 تحديات OWASP حقيقية في بيئة معزولة 100%: التقط أعلام الفريق الأحمر (CS{...}) عبر المحاكي أو الطرفية، ثم ثبّت الحل الدفاعي الصحيح للفريق الأزرق.'
                : '8 sandboxed OWASP targets: capture Red Team CS{...} flags in the live simulator or terminal, then verify the Blue Team code patch.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-cyan-400/25 bg-[#040714]/90 px-4 py-3 flex items-center gap-4">
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="min-w-[170px] space-y-1">
                <div className="flex items-center justify-between text-[11px] text-cyan-200/85 font-mono">
                  <span className="flex items-center gap-1"><Flag className="w-3 h-3 text-rose-400" /> {stats.flagsCount}/{stats.totalCount}</span>
                  <span className="flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-emerald-400" /> {stats.solvedCount}/{stats.totalCount}</span>
                  <span className="text-amber-300 font-bold">{stats.combinedXp} XP</span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-400 via-cyan-400 to-emerald-400 transition-all duration-300"
                    style={{ width: `${stats.pct}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={handleExportSummary}
                title={isAr ? 'تصدير شهادة وتقرير التقدم' : 'Export Progress Report'}
                className="p-2 rounded-xl border border-cyan-400/30 text-cyan-200 hover:bg-cyan-500/20"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                title={isAr ? 'إعادة ضبط التقدم' : 'Reset Lab Progress'}
                className="p-2 rounded-xl border border-white/15 text-slate-300 hover:text-white hover:bg-white/10"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-400 font-medium">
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
          {/* Left Challenge Range List + Difficulty Filters */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {levelChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setLevelFilter(chip.key)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                    levelFilter === chip.key
                      ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300'
                      : 'border-slate-300/60 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-cyan-400/40'
                  }`}
                >
                  {isAr ? chip.ar : chip.en}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {filteredChallenges.map((ch) => {
                const solved = solvedIds.includes(ch.id);
                const flagged = capturedFlags.includes(ch.id);
                const isActive = activeChallenge?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => selectChallenge(ch)}
                    className={`w-full text-start rounded-2xl p-3.5 border transition-all flex items-start justify-between gap-2.5 ${
                      isActive
                        ? 'bg-gradient-to-r from-blue-600/90 to-cyan-500/80 text-white border-transparent shadow-glow-blue'
                        : 'glass-panel hover:border-cyan-400/50'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className={`text-[10px] font-mono truncate ${isActive ? 'text-cyan-100' : 'text-cyan-500'}`}>
                        #{ch.order} • {ch.category}
                      </div>
                      <div className="font-display font-bold text-sm leading-snug">{ch.title[lang]}</div>
                      <div className={`text-[11px] flex items-center gap-2 ${isActive ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'}`}>
                        <span>{ch.difficulty[lang]}</span>
                        <span className="font-mono">• {ch.points}+{ch.flagBonus || 50} XP</span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {flagged && <Flag className={`w-4 h-4 ${isActive ? 'text-amber-200' : 'text-rose-400'}`} />}
                      {solved ? (
                        <CheckCircle2 className={`w-4 h-4 ${isActive ? 'text-white' : 'text-emerald-400'}`} />
                      ) : (
                        !flagged && (
                          <span className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] font-mono ${isActive ? 'border-white/60 text-white' : 'border-slate-400/40 text-slate-400'}`}>
                            {ch.order}
                          </span>
                        )
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right 3-Tab Cyber Range Workspace */}
          {activeChallenge && (
            <div className="lg:col-span-8 rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/90 dark:bg-[#070B1E]/95 backdrop-blur-2xl shadow-xl overflow-hidden">
              {/* Target Title Bar */}
              <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-white/10 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-cyan-300 text-xs font-bold">
                      {activeChallenge.category}
                    </span>
                    {isFlagCaptured && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400 text-xs font-bold">
                        <Flag className="w-3 h-3" /> {isAr ? 'العلم ملتقط' : 'Flag Captured'}
                      </span>
                    )}
                    {isSolved && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-bold">
                        <CheckCircle2 className="w-3 h-3" /> {isAr ? 'محصّن' : 'Patched'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-amber-400/35 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/20"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>{showHint ? (isAr ? 'إخفاء التلميح' : 'Hide Hint') : isAr ? 'تلميح' : 'Hint'}</span>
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

              {/* 3-Tab Switcher */}
              <div className="grid grid-cols-3 gap-1 p-1.5 bg-slate-100/80 dark:bg-[#040714] border-b border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setActiveLabTab('sandbox')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all ${
                    activeLabTab === 'sandbox' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Code2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">{isAr ? '1. المحاكي المباشر' : '1. Sandbox'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLabTab('terminal')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all ${
                    activeLabTab === 'terminal' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Terminal className="w-4 h-4 shrink-0" />
                  <span className="truncate">{isAr ? '2. الطرفية الحية' : '2. Terminal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLabTab('defense')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all ${
                    activeLabTab === 'defense' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span className="truncate">{isAr ? '3. العلم والحل' : '3. Flag & Fix'}</span>
                </button>
              </div>

              {/* Tab Body */}
              <div className="p-5 sm:p-6">
                {/* ===== TAB 1: LIVE SANDBOX & SIDE-BY-SIDE COMPARE ===== */}
                {activeLabTab === 'sandbox' && (
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                        <span>{isAr ? 'الكود المصاب بالثغرة:' : 'Vulnerable Code:'}</span>
                        <span className="font-mono text-cyan-400">{activeChallenge.fileName}</span>
                      </div>
                      <pre className="rounded-xl bg-[#040B1D] text-cyan-200 p-3.5 text-xs font-mono overflow-x-auto border border-cyan-400/20" dir="ltr">
                        {activeChallenge.vulnerableSnippet}
                      </pre>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={sandboxInput}
                        onChange={(e) => setSandboxInput(e.target.value)}
                        placeholder={isAr ? 'اكتب حمولة الاختبار هنا...' : 'Enter test payload...'}
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/25 font-mono text-xs sm:text-sm"
                        dir="ltr"
                      />
                      <button
                        type="button"
                        onClick={() => runSandbox(simMode)}
                        disabled={simLoading}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-bold hover:brightness-110 disabled:opacity-60"
                      >
                        {simLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                        <span>{isAr ? 'تشغيل' : 'Run'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={runCompare}
                        disabled={simLoading}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/45 text-purple-200 text-xs font-bold disabled:opacity-60"
                      >
                        <Columns2 className="w-4 h-4" />
                        <span>{isAr ? 'مقارنة جنباً لجنب' : 'Compare Both'}</span>
                      </button>
                    </div>

                    {/* Mode Toggle + Presets */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {(activeChallenge.sampleInputs || []).map((preset) => (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() => setSandboxInput(preset.value)}
                            className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/5 hover:border-cyan-400/45 border border-transparent text-[11px]"
                          >
                            {preset.label}: <code className="font-mono text-cyan-600 dark:text-cyan-300" dir="ltr">{preset.value.length > 28 ? preset.value.slice(0, 28) + '…' : preset.value}</code>
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => runSandbox('vulnerable')}
                          className={`px-3 py-1 rounded-lg font-semibold border ${simMode === 'vulnerable' ? 'bg-rose-500/20 border-rose-400/50 text-rose-400' : 'border-slate-300 dark:border-white/10 text-slate-500'}`}
                        >
                          {isAr ? 'مصاب' : 'Vulnerable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => runSandbox('patched')}
                          className={`px-3 py-1 rounded-lg font-semibold border ${simMode === 'patched' ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-400' : 'border-slate-300 dark:border-white/10 text-slate-500'}`}
                        >
                          {isAr ? 'محصّن' : 'Patched'}
                        </button>
                      </div>
                    </div>

                    {/* Single Result Card */}
                    {simResult && (
                      <div className={`rounded-xl border p-4 space-y-2.5 text-xs sm:text-sm ${simResult.mode === 'patched' ? 'border-emerald-500/35 bg-emerald-500/10' : simResult.flagCaptured ? 'border-rose-500/45 bg-rose-500/10' : 'border-amber-500/35 bg-amber-500/10'}`}>
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="font-bold uppercase">{simResult.mode} • HTTP {simResult.httpStatus || 200}</span>
                          {simResult.flagCaptured && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 font-bold">★ FLAG FOUND</span>
                          )}
                        </div>
                        <pre className="font-mono text-xs text-slate-800 dark:text-cyan-100 whitespace-pre-wrap break-all" dir="ltr">
                          {simResult.trace}
                        </pre>
                        <div className="flex items-start gap-2 font-medium pt-1">
                          {simResult.mode === 'patched' ? <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />}
                          <span>{simResult.outcome[lang]}</span>
                        </div>
                        {simResult.flagCaptured && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                            <code dir="ltr" className="px-2.5 py-1 rounded-lg bg-[#040B1D] text-amber-300 font-mono text-xs font-bold border border-amber-400/35">
                              {simResult.flagCaptured}
                            </code>
                            <button
                              type="button"
                              onClick={() => handleCopyFlag(simResult.flagCaptured)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
                            >
                              <Copy className="w-3 h-3" /> {copiedFlag === simResult.flagCaptured ? '✓' : (isAr ? 'نسخ' : 'Copy')}
                            </button>
                            <button
                              type="button"
                              onClick={() => { setFlagInput(simResult.flagCaptured); setActiveLabTab('defense'); }}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/45 text-xs font-bold text-rose-100"
                            >
                              <Flag className="w-3 h-3" /> {isAr ? 'إرسال العلم (+50 XP)' : 'Submit Flag (+50 XP)'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Side-by-Side Comparison View */}
                    {compareResult && (
                      <div className="grid md:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-rose-500/45 bg-rose-500/10 p-3.5 space-y-2 text-xs">
                          <div className="flex items-center justify-between font-mono font-bold text-rose-300">
                            <span>✕ VULNERABLE</span>
                            <span>HTTP {compareResult.vulnerable.httpStatus}</span>
                          </div>
                          <pre className="font-mono text-[11px] text-rose-100 whitespace-pre-wrap break-all" dir="ltr">
                            {compareResult.vulnerable.trace}
                          </pre>
                          <p className="text-rose-200/90">{compareResult.vulnerable.outcome[lang]}</p>
                        </div>
                        <div className="rounded-xl border border-emerald-500/45 bg-emerald-500/10 p-3.5 space-y-2 text-xs">
                          <div className="flex items-center justify-between font-mono font-bold text-emerald-300">
                            <span>✓ PATCHED</span>
                            <span>HTTP {compareResult.patched.httpStatus}</span>
                          </div>
                          <pre className="font-mono text-[11px] text-emerald-100 whitespace-pre-wrap break-all" dir="ltr">
                            {compareResult.patched.trace}
                          </pre>
                          <p className="text-emerald-200/90">{compareResult.patched.outcome[lang]}</p>
                        </div>
                      </div>
                    )}

                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setActiveLabTab('defense')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-xs font-bold text-blue-600 dark:text-cyan-200"
                      >
                        <span>{isAr ? 'الانتقال لتسليم العلم والحل' : 'Go to Flag & Secure Fix'}</span>
                        <NextArrow className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* ===== TAB 2: INTERACTIVE VIRTUAL TERMINAL ===== */}
                {activeLabTab === 'terminal' && (
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-[#030612] border border-cyan-400/30 p-4 font-mono text-xs h-[320px] overflow-y-auto space-y-2" dir="ltr">
                      {termLines.map((line, i) => (
                        <pre
                          key={i}
                          className={`whitespace-pre-wrap break-all leading-relaxed ${
                            line.type === 'cmd' ? 'text-cyan-300 font-bold'
                            : line.type === 'flag' ? 'text-amber-300 font-bold bg-amber-500/10 border border-amber-400/30 rounded-lg px-2 py-1'
                            : line.type === 'ok' ? 'text-emerald-300'
                            : line.type === 'err' ? 'text-rose-300'
                            : line.type === 'hint' ? 'text-amber-200/90'
                            : line.type === 'code' ? 'text-purple-200 bg-white/5 rounded-lg p-2'
                            : 'text-slate-300'
                          }`}
                        >
                          {line.text}
                        </pre>
                      ))}
                      <div ref={termEndRef} />
                    </div>
                    <form onSubmit={handleTerminalSubmit} className="flex gap-2" dir="ltr">
                      <input
                        value={termInput}
                        onChange={(e) => setTermInput(e.target.value)}
                        placeholder={`scan ${activeChallenge.sampleInputs?.[1]?.value || ''}`}
                        className="flex-1 rounded-xl bg-[#040B1D] border border-cyan-400/40 px-3.5 py-2.5 font-mono text-xs text-cyan-100 focus:outline-none focus:border-amber-300"
                      />
                      <button
                        type="submit"
                        disabled={termBusy}
                        className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#040B1D] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {termBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>Run</span>
                      </button>
                    </form>
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-mono" dir="ltr">
                      {['help', 'ls', 'cat', `compare ${activeChallenge.sampleInputs?.[1]?.value || ''}`, 'hint'].map((cmd) => (
                        <button
                          key={cmd}
                          type="button"
                          onClick={() => setTermInput(cmd)}
                          className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-cyan-500/20 border border-white/15 text-cyan-200"
                        >
                          $ {cmd.length > 32 ? cmd.slice(0, 32) + '…' : cmd}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* ===== TAB 3: RED TEAM FLAG + BLUE TEAM FIX ===== */}
                {activeLabTab === 'defense' && (
                  <div className="space-y-5">
                    {/* Red Team Flag Submission Box */}
                    <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-rose-300 flex items-center gap-2">
                          <Flag className="w-4 h-4" />
                          {isAr ? 'مهمة الفريق الأحمر: تسليم العلم (+50 XP)' : 'Red Team Bonus: Submit Flag (+50 XP)'}
                        </span>
                        {isFlagCaptured && (
                          <span className="text-[11px] font-bold text-emerald-400">✓ {isAr ? 'مكتمل' : 'Captured'}</span>
                        )}
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          dir="ltr"
                          value={flagInput}
                          onChange={(e) => setFlagInput(e.target.value)}
                          placeholder="CS{...}"
                          className="flex-1 rounded-xl bg-[#040B1D] border border-rose-400/35 px-3.5 py-2 font-mono text-xs text-amber-200"
                        />
                        <button
                          type="button"
                          onClick={() => submitFlag()}
                          disabled={flagBusy || !flagInput.trim()}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                        >
                          {flagBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flag className="w-3.5 h-3.5" />}
                          <span>{isAr ? 'تحقق من العلم' : 'Verify Flag'}</span>
                        </button>
                      </div>
                      {activeFlagFb && (
                        <div className={`text-xs font-semibold ${activeFlagFb.matched ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {activeFlagFb.message[lang]}
                        </div>
                      )}
                    </div>

                    {/* Blue Team Defense Fix Quiz */}
                    <div className="space-y-3">
                      <div className="text-xs sm:text-sm font-bold flex items-center gap-2 text-cyan-300">
                        <ShieldCheck className="w-4 h-4" />
                        <span>{isAr ? `مهمة الفريق الأزرق: اختر الإصلاح الآمن (+${activeChallenge.points} XP)` : `Blue Team Fix: Select Secure Patch (+${activeChallenge.points} XP)`}</span>
                      </div>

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
                        <span>{isAr ? 'تحقق من الحل الدفاعي واجمع النقاط' : 'Verify Defense & Earn XP'}</span>
                      </button>

                      {activeEval && (
                        <div className="space-y-3">
                          <div className={`rounded-xl p-4 text-xs sm:text-sm border flex items-start gap-2.5 ${activeEval.correct ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'}`}>
                            {activeEval.correct ? <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" /> : <XCircle className="w-5 h-5 shrink-0 mt-0.5" />}
                            <div>
                              <div className="font-bold">
                                {activeEval.correct
                                  ? isAr ? `إجابة صحيحة! (+${activeEval.pointsEarned} XP)` : `Correct! (+${activeEval.pointsEarned} XP)`
                                  : isAr ? 'حاول مرة أخرى' : 'Not quite — try again'}
                              </div>
                              <p className="mt-1">{activeEval.explanation[lang]}</p>
                            </div>
                          </div>

                          {activeEval.patchedSnippet && (
                            <div>
                              <div className="text-xs font-semibold text-emerald-500 mb-1">
                                {isAr ? 'الكود المحصّن:' : 'Verified Secure Code:'}
                              </div>
                              <pre className="rounded-xl bg-[#040B1D] text-emerald-300 p-3.5 text-xs font-mono overflow-x-auto border border-emerald-400/25" dir="ltr">
                                {activeEval.patchedSnippet}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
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

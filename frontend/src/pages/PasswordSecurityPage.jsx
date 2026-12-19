import React, { useLayoutEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  Lock,
  Search,
  Copy,
  Check,
  RefreshCw,
  FileDown,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  Languages,
  Cpu,
  UserCheck,
  Database,
  KeyRound,
  Info,
  Loader2,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  GitCompareArrows,
  ArrowLeft,
  Wrench
} from 'lucide-react';
import {
  evaluatePasswordLocally,
  checkPasswordBreachKAnonymity,
  generateCryptoPassword,
  generateCryptoPassphrase
} from '../utils/passwordLabEngine';

const RATING_THEME = {
  rose: {
    text: 'text-rose-300',
    badge: 'bg-rose-500/20 text-rose-200 border-rose-500/50',
    bar: 'from-rose-600 via-red-500 to-rose-400',
    glow: 'rgba(244, 63, 94, 0.45)',
    stroke: '#FB7185'
  },
  orange: {
    text: 'text-orange-300',
    badge: 'bg-orange-500/20 text-orange-200 border-orange-500/50',
    bar: 'from-orange-600 via-amber-500 to-orange-400',
    glow: 'rgba(249, 115, 22, 0.42)',
    stroke: '#FB923C'
  },
  amber: {
    text: 'text-amber-300',
    badge: 'bg-amber-500/20 text-amber-200 border-amber-500/50',
    bar: 'from-amber-500 via-yellow-400 to-amber-300',
    glow: 'rgba(245, 158, 11, 0.4)',
    stroke: '#FBBF24'
  },
  sky: {
    text: 'text-sky-300',
    badge: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
    bar: 'from-blue-600 via-sky-500 to-cyan-300',
    glow: 'rgba(56, 189, 248, 0.48)',
    stroke: '#38BDF8'
  },
  emerald: {
    text: 'text-emerald-300',
    badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    bar: 'from-emerald-600 via-teal-400 to-cyan-300',
    glow: 'rgba(16, 185, 129, 0.48)',
    stroke: '#34D399'
  }
};

function ChromeShield3D({ accentStroke = '#38BDF8', auraGlow = 'rgba(56, 189, 248, 0.45)' }) {
  return (
    <div className="pwd-shield-3d-wrap relative w-16 h-16 sm:w-20 sm:h-20 shrink-0 flex items-center justify-center select-none">
      <div
        aria-hidden="true"
        className="absolute inset-1 rounded-full blur-2xl transition-all duration-500"
        style={{
          background: `radial-gradient(circle, ${auraGlow} 0%, rgba(168, 85, 247, 0.24) 55%, transparent 80%)`
        }}
      />
      <div className="pwd-shield-3d-body relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-[0_10px_18px_rgba(2,6,23,0.85)]" fill="none">
          <defs>
            <linearGradient id="pwdChromeOuter" x1="16" y1="8" x2="104" y2="112" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="28%" stopColor="#CBD5E1" />
              <stop offset="56%" stopColor="#64748B" />
              <stop offset="80%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
            <linearGradient id="pwdNavyCore" x1="26" y1="18" x2="94" y2="104" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0F1D3D" />
              <stop offset="55%" stopColor="#060B1E" />
              <stop offset="100%" stopColor="#141133" />
            </linearGradient>
            <linearGradient id="pwdBlueRim" x1="20" y1="12" x2="100" y2="106" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="55%" stopColor={accentStroke} />
              <stop offset="100%" stopColor="#A855F7" />
            </linearGradient>
          </defs>
          <path
            d="M60 11L19 25.5V57.5C19 84.5 36.2 104.2 60 113C83.8 104.2 101 84.5 101 57.5V25.5L60 11Z"
            fill="#020617"
            transform="translate(0, 4)"
            opacity="0.72"
          />
          <path
            d="M60 9L18 23.8V56.5C18 83.8 35.5 103.8 60 112.5C84.5 103.8 102 83.8 102 56.5V23.8L60 9Z"
            fill="url(#pwdNavyCore)"
            stroke="url(#pwdChromeOuter)"
            strokeWidth="4.2"
          />
          <path
            d="M60 18L26.5 29.8V55.8C26.5 78.2 40.6 94.7 60 102.2C79.4 94.7 93.5 78.2 93.5 55.8V29.8L60 18Z"
            fill="url(#pwdBlueRim)"
            fillOpacity="0.12"
            stroke="url(#pwdBlueRim)"
            strokeWidth="1.8"
          />
          <path d="M60 11.5L21 25.5V43C36 33 50 26 60 22V11.5Z" fill="#FFFFFF" fillOpacity="0.1" />
          <rect x="44" y="55" width="32" height="25" rx="6" fill="#0B1633" stroke="url(#pwdChromeOuter)" strokeWidth="2.6" />
          <path
            d="M50 55V46C50 40.5 54.5 36 60 36C65.5 36 70 40.5 70 46V55"
            stroke="url(#pwdChromeOuter)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="60" cy="66" r="3.4" fill={accentStroke} />
          <path d="M60 69.2V74.5" stroke={accentStroke} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

function buildTopThreeReasons(analysis, breachState) {
  if (!analysis) return [];
  const reasons = [];

  if (breachState.status === 'pwned' && breachState.count > 0) {
    reasons.push({
      type: 'bad',
      text: `ظهرت كلمة المرور في تسريبات بيانات حقيقية (${breachState.count.toLocaleString('en-US')} مرة)، مما يجعلها مكشوفة للمهاجمين.`
    });
  } else if (breachState.status === 'clean') {
    reasons.push({
      type: 'good',
      text: 'لم تظهر كلمة المرور في قواعد بيانات التسريبات العالمية (Have I Been Pwned).'
    });
  } else if (breachState.status === 'unavailable') {
    reasons.push({
      type: 'warn',
      text: 'تعذر الاتصال بخدمة فحص التسريبات حالياً (تم الاعتماد على التحليل البنيوي فقط).'
    });
  }

  for (const iss of analysis.issues) {
    if (iss.id === 'hibp_breach') continue;
    if (reasons.length >= 3) break;
    reasons.push({ type: 'bad', text: iss.problemAr });
  }

  // Fill with real positive highlights if password has fewer than 3 issues
  if (reasons.length < 3 && analysis.length >= 14) {
    reasons.push({
      type: 'good',
      text: `طول ممتاز (${analysis.length} خانة) يصعّب التخمين الآلي بشكل كبير.`
    });
  } else if (reasons.length < 3 && analysis.length >= 12) {
    reasons.push({
      type: 'good',
      text: `طول جيد (${analysis.length} خانة) يرفع عدد الاحتمالات الممكنة.`
    });
  }

  if (reasons.length < 3 && analysis.weakPatterns.every((p) => !p.detected)) {
    reasons.push({
      type: 'good',
      text: 'خالية من الأنماط الضعيفة (لا تكرار، لا تسلسلات سهلة، ولا أنماط لوحة مفاتيح).'
    });
  }

  if (reasons.length < 3 && !analysis.arabicPatterns.detected) {
    reasons.push({
      type: 'good',
      text: 'خالية من الأسماء والكلمات العربية أو العربيزي الشائعة سهلة التخمين.'
    });
  }

  if (reasons.length < 3) {
    const fastSim = analysis.crackSimulation.find((s) => s.id === 'offline_slow_hash');
    if (fastSim) {
      reasons.push({
        type: analysis.rating.level >= 3 ? 'good' : 'warn',
        text: `الوقت التقديري لكسرها بتشفير حديث بطيء: ${fastSim.displayAr}.`
      });
    }
  }

  return reasons.slice(0, 3);
}

export function PasswordSecurityPage() {
  // Always open strictly at the very top of the page on both desktop & mobile (never restore previous scroll)
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const html = document.documentElement;
    const prevBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    html.scrollTop = 0;
    document.body.scrollTop = 0;

    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      html.scrollTop = 0;
      document.body.scrollTop = 0;
      html.style.scrollBehavior = prevBehavior;
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      html.style.scrollBehavior = prevBehavior;
    };
  }, []);

  // Progressive Disclosure state: Simple Mode is strictly the default!
  const [mode, setMode] = useState('beginner'); // 'beginner' | 'pro'
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [activeToolTab, setActiveToolTab] = useState('generator'); // 'generator' | 'compare' | 'pdf'

  // Core password inspection state
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [inputError, setInputError] = useState('');
  const [hasScanned, setHasScanned] = useState(false);

  // Real HIBP k-Anonymity state
  const [breachState, setBreachState] = useState({ status: 'idle', count: null });
  const [scanningBreach, setScanningBreach] = useState(false);

  // Arabic PDF report export state
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfMessage, setPdfMessage] = useState('');
  const [pdfError, setPdfError] = useState('');

  // Extra Tool 1: CSPRNG Password Generator
  const [genMode, setGenMode] = useState('random');
  const [genLength, setGenLength] = useState(18);
  const [genUpper, setGenUpper] = useState(true);
  const [genLower, setGenLower] = useState(true);
  const [genNumbers, setGenNumbers] = useState(true);
  const [genSymbols, setGenSymbols] = useState(true);
  const [genExcludeAmbiguous, setGenExcludeAmbiguous] = useState(true);
  const [generatedPassword, setGeneratedPassword] = useState(() =>
    generateCryptoPassword({ length: 18, uppercase: true, lowercase: true, numbers: true, symbols: true, excludeAmbiguous: true })
  );
  const [copiedGen, setCopiedGen] = useState(false);

  // Extra Tool 2: Local Side-by-Side Password Comparison (Zero Storage)
  const [compareFirst, setCompareFirst] = useState('');
  const [compareSecond, setCompareSecond] = useState('');
  const [showComparePasswords, setShowComparePasswords] = useState(false);

  // Real local zxcvbn + Arabic pattern analysis (password NEVER leaves browser)
  const analysis = useMemo(() => {
    if (!password) return null;
    const confirmedBreachCount = breachState.status === 'pwned' ? breachState.count : null;
    return evaluatePasswordLocally(password, { breachCount: confirmedBreachCount });
  }, [password, breachState]);

  const compareFirstResult = useMemo(() => (compareFirst ? evaluatePasswordLocally(compareFirst) : null), [compareFirst]);
  const compareSecondResult = useMemo(() => (compareSecond ? evaluatePasswordLocally(compareSecond) : null), [compareSecond]);

  const activeTheme = analysis ? RATING_THEME[analysis.rating.color] || RATING_THEME.sky : RATING_THEME.sky;
  const topReasons = useMemo(() => buildTopThreeReasons(analysis, breachState), [analysis, breachState]);
  const activeWeakCount = analysis ? analysis.weakPatterns.filter((p) => p.detected).length : 0;

  // Determine clear safety status: Safe vs Needs Improvement
  const isSafeVerdict = Boolean(
    analysis && analysis.rating.level >= 3 && breachState.status !== 'pwned'
  );

  const handleModeChange = (nextMode) => {
    setMode(nextMode);
    if (nextMode === 'pro') {
      setDetailsOpen(true);
    } else {
      setDetailsOpen(false);
    }
  };

  const handlePasswordChange = (val) => {
    setPassword(val);
    setInputError('');
    setPdfMessage('');
    setPdfError('');
    setBreachState({ status: 'idle', count: null });
    if (!val) {
      setHasScanned(false);
    }
  };

  const runFullSecurityScan = async (targetPwd = password) => {
    const pwd = String(targetPwd || '');
    if (!pwd) {
      setInputError('يرجى كتابة كلمة مرور أولاً ثم الضغط على «افحص كلمة المرور».');
      return;
    }
    setInputError('');
    setHasScanned(true);
    setScanningBreach(true);
    setBreachState({ status: 'loading', count: null });

    const hibpResult = await checkPasswordBreachKAnonymity(pwd);
    setBreachState(hibpResult);
    setScanningBreach(false);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    runFullSecurityScan(password);
  };

  const handleGenerateNew = () => {
    const next =
      genMode === 'passphrase'
        ? generateCryptoPassphrase(4)
        : generateCryptoPassword({
            length: genLength,
            uppercase: genUpper,
            lowercase: genLower,
            numbers: genNumbers,
            symbols: genSymbols,
            excludeAmbiguous: genExcludeAmbiguous
          });
    setGeneratedPassword(next);
    setCopiedGen(false);
  };

  const handleCopyGenerated = async () => {
    if (!generatedPassword) return;
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setCopiedGen(true);
      setTimeout(() => setCopiedGen(false), 2200);
    } catch {
      setCopiedGen(false);
    }
  };

  const handleTestGeneratedInLab = () => {
    if (!generatedPassword) return;
    setPassword(generatedPassword);
    setInputError('');
    setPdfMessage('');
    setPdfError('');
    runFullSecurityScan(generatedPassword);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTool = (tab) => {
    setActiveToolTab(tab);
    setToolsOpen(true);
    if (tab === 'compare' && password && !compareFirst) {
      setCompareFirst(password);
    }
  };

  const handleDownloadArabicPdf = async () => {
    if (!analysis) return;
    setPdfLoading(true);
    setPdfError('');
    setPdfMessage('');

    try {
      const sanitizedPayload = {
        analyzedAt: analysis.analyzedAt,
        length: analysis.length,
        score: analysis.score,
        zxcvbnScore: analysis.zxcvbnScore,
        rating: analysis.rating,
        plainSummaryAr: analysis.plainSummaryAr,
        weakPatterns: analysis.weakPatterns,
        arabicPatterns: analysis.arabicPatterns,
        crackSimulation: analysis.crackSimulation,
        issues: analysis.issues,
        recommendationsAr: analysis.recommendationsAr,
        breach: {
          status: breachState.status,
          count: breachState.count,
          source: breachState.source || 'Have I Been Pwned (k-Anonymity)'
        }
      };

      const res = await fetch('/api/password/report/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report: sanitizedPayload })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'تعذر إنشاء ملف PDF حالياً.');
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'CyberShieldAI-Password-Security-Report.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setPdfMessage('تم تحميل التقرير الأمني العربي (PDF) بنجاح دون تضمين كلمة المرور الأصلية.');
    } catch (err) {
      setPdfError(err.message || 'تعذر تحميل تقرير PDF حالياً.');
    } finally {
      setPdfLoading(false);
    }
  };

  const directAdviceAr = useMemo(() => {
    if (!analysis) return '';
    if (breachState.status === 'pwned' && breachState.count > 0) {
      return 'غيّر كلمة المرور هذه فوراً في جميع حساباتك، واستخدم «مولّد كلمات المرور» داخل الأدوات الإضافية لإنشاء كلمة جديدة وفريدة.';
    }
    if (analysis.issues.length > 0) {
      return analysis.issues[0].fixAr;
    }
    return 'كلمة مرورك ممتازة! احفظها في مدير كلمات مرور آمن، ولا تستخدمها في أكثر من موقع، وفعّل المصادقة الثنائية (2FA).';
  }, [analysis, breachState]);

  return (
    <div dir="rtl" className="max-w-5xl mx-auto space-y-5 pb-10 text-slate-100">
      {/* =====================================================================
          STAGE 1: CLEAN, FOCUSED PRIMARY INTERFACE (ZERO CLUTTER)
      ====================================================================== */}
      <section className="pwd-lab-shell relative rounded-[28px] p-5 sm:p-8 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-10 h-px bg-gradient-to-r from-transparent via-sky-300/60 to-transparent"
        />

        {/* Compact Luxury Header + Simple/Advanced Mode Toggle */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-300/15">
          <div className="flex items-center gap-4">
            <ChromeShield3D accentStroke={activeTheme.stroke} auraGlow={activeTheme.glow} />
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold tracking-wider uppercase border border-sky-400/35 bg-sky-500/10 text-sky-200">
                <Lock className="w-3 h-3 text-sky-300" />
                <span>CYBER SHIELD AI – PASSWORD SECURITY LAB</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold bg-gradient-to-l from-white via-slate-100 to-sky-200 bg-clip-text text-transparent">
                افحص قوة كلمة مرورك
              </h1>
              <p className="text-xs sm:text-sm text-slate-300">
                اكتشف خلال ثوانٍ إن كانت كلمة مرورك آمنة أم تحتاج إلى تحسين — بخصوصية كاملة دون تخزينها.
              </p>
            </div>
          </div>

          {/* Simple (Default) vs Advanced Details Mode Switch */}
          <div
            role="group"
            aria-label="وضع العرض"
            className="inline-flex self-start md:self-center p-1 rounded-2xl bg-[#040713]/90 border border-slate-400/25 shrink-0"
          >
            <button
              type="button"
              onClick={() => handleModeChange('beginner')}
              aria-pressed={mode === 'beginner'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                mode === 'beginner'
                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-sky-900/40'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>الوضع البسيط</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('pro')}
              aria-pressed={mode === 'pro'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                mode === 'pro'
                  ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-md shadow-purple-900/40'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>التفاصيل المتقدمة</span>
            </button>
          </div>
        </div>

        {/* Single Clean Password Input + Show/Hide + Primary Action Button */}
        <form onSubmit={handleFormSubmit} className="mt-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 flex items-center">
              <KeyRound className="w-5 h-5 text-sky-400 absolute start-4 pointer-events-none" />
              <input
                id="pwd-lab-input"
                type={visible ? 'text' : 'password'}
                value={password}
                onChange={(e) => handlePasswordChange(e.target.value)}
                autoComplete="off"
                spellCheck="false"
                dir="auto"
                placeholder="أدخل كلمة المرور هنا (عربي أو إنكليزي)..."
                aria-label="حقل إدخال كلمة المرور"
                className="w-full ps-12 pe-28 py-4 rounded-2xl bg-[#050918]/95 border border-slate-400/30 text-white placeholder:text-slate-400 text-base font-mono focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/30 transition-all"
              />
              <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute end-2.5 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800/85 border border-slate-500/30 text-slate-200 hover:border-sky-400/50 hover:text-white transition-colors"
              >
                {visible ? <EyeOff className="w-4 h-4 text-sky-300" /> : <Eye className="w-4 h-4 text-sky-300" />}
                <span>{visible ? 'إخفاء' : 'إظهار'}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={scanningBreach}
              className="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-2xl text-sm sm:text-base font-extrabold bg-gradient-to-r from-blue-600 via-sky-500 to-purple-600 text-white shadow-[0_10px_28px_rgba(56,189,248,0.3)] hover:brightness-110 disabled:opacity-60 transition-all shrink-0"
            >
              {scanningBreach ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>جاري الفحص...</span>
                </>
              ) : (
                <>
                  <Search className="w-5 h-5" />
                  <span>افحص كلمة المرور</span>
                </>
              )}
            </button>
          </div>

          {inputError && (
            <p className="text-xs sm:text-sm text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{inputError}</span>
            </p>
          )}

          {/* Visual 5-Level Strength Indicator */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 font-semibold">مؤشر القوة الفوري:</span>
              {analysis ? (
                <span className={`font-bold ${activeTheme.text}`}>
                  {analysis.rating.labelAr} • <span className="font-mono" dir="ltr">{analysis.score}/100</span>
                </span>
              ) : (
                <span className="text-slate-500">ابدأ الكتابة لمعاينة القوة</span>
              )}
            </div>

            <div className="grid grid-cols-5 gap-2">
              {['ضعيفة جداً', 'ضعيفة', 'متوسطة', 'قوية', 'قوية جداً'].map((label, idx) => {
                const active = analysis && analysis.rating.level >= idx;
                return (
                  <div key={label} className="space-y-1">
                    <div className="h-2.5 rounded-full bg-slate-800/90 overflow-hidden border border-slate-700/60">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          active ? `bg-gradient-to-l ${activeTheme.bar}` : 'w-0'
                        }`}
                        style={{
                          width: active ? '100%' : '0%',
                          boxShadow: active ? `0 0 12px ${activeTheme.glow}` : 'none'
                        }}
                      />
                    </div>
                    <div
                      className={`text-[10px] sm:text-[11px] text-center font-semibold ${
                        analysis && analysis.rating.level === idx ? activeTheme.text : 'text-slate-500'
                      }`}
                    >
                      {label}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Privacy Assurance Footer Line */}
          <div className="flex items-center gap-2 text-[11px] sm:text-xs text-slate-400 pt-1">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              التحليل يعمل محلياً داخل جهازك ولا نخزّن كلمة مرورك أبداً؛ وفحص التسريبات يرسل أول 5 أحرف فقط من البصمة المشفرة.
            </span>
          </div>
        </form>
      </section>

      {/* =====================================================================
          STAGE 2: CONCISE, CLEAR RESULT SUMMARY (ONLY 4 ESSENTIAL ANSWERS)
      ====================================================================== */}
      {analysis && (
        <section
          aria-live="polite"
          className="pwd-lab-card rounded-[24px] p-5 sm:p-6 space-y-5 border-sky-400/30"
        >
          {/* 1 & 2. Password Strength + Safe or Needs Improvement Verdict */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-400/15">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                  breachState.status === 'pwned'
                    ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                    : isSafeVerdict
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                      : 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                }`}
              >
                {breachState.status === 'pwned' ? (
                  <ShieldAlert className="w-6 h-6" />
                ) : isSafeVerdict ? (
                  <ShieldCheck className="w-6 h-6" />
                ) : (
                  <AlertTriangle className="w-6 h-6" />
                )}
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-3 py-0.5 rounded-full text-xs sm:text-sm font-extrabold border ${activeTheme.badge}`}>
                    {analysis.rating.labelAr}
                  </span>
                  <span className="text-xs text-slate-400">({analysis.rating.riskAr})</span>
                  {scanningBreach && (
                    <span className="inline-flex items-center gap-1 text-xs text-sky-300">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>جاري فحص التسريبات...</span>
                    </span>
                  )}
                </div>

                <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                  {breachState.status === 'pwned'
                    ? 'غير آمنة — ظهرت في تسريبات حقيقية ويجب تغييرها فوراً'
                    : isSafeVerdict
                      ? hasScanned && breachState.status === 'clean'
                        ? 'كلمة مرورك آمنة وقوية للاستخدام'
                        : 'كلمة مرورك قوية — اضغط «افحص كلمة المرور» لتأكيد خلوّها من التسريبات'
                      : 'كلمة مرورك تحتاج إلى تحسين لحماية حسابك بشكل أفضل'}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
              <div className="rounded-xl bg-[#060B1D] border border-slate-500/25 px-4 py-2 text-center">
                <div className="text-[10px] text-slate-400">التقييم</div>
                <div className={`font-mono text-lg font-extrabold ${activeTheme.text}`} dir="ltr">
                  {analysis.score}/100
                </div>
              </div>
            </div>
          </div>

          {/* 3. Top 3 Reasons Affecting the Result */}
          <div className="space-y-2.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-200">أهم 3 أسباب أثّرت على النتيجة:</h3>
            <div className="space-y-2">
              {topReasons.map((reason, i) => (
                <div
                  key={`${reason.type}-${i}`}
                  className={`flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 border text-xs sm:text-sm ${
                    reason.type === 'bad'
                      ? 'border-rose-500/35 bg-rose-950/30 text-rose-100'
                      : reason.type === 'warn'
                        ? 'border-amber-500/35 bg-amber-950/25 text-amber-100'
                        : 'border-emerald-500/30 bg-emerald-950/25 text-emerald-100'
                  }`}
                >
                  {reason.type === 'bad' ? (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  ) : reason.type === 'warn' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <span className="leading-relaxed">{reason.text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 4. Direct Actionable Advice + Clear Next Step Buttons */}
          <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-extrabold text-sky-300">الخطوة التالية الموصى بها:</div>
              <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">{directAdviceAr}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isSafeVerdict ? (
                <button
                  type="button"
                  onClick={() => handleOpenTool('generator')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 transition-all"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>أنشئ كلمة مرور قوية الآن</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleOpenTool('pdf')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-sky-500/20 border border-sky-400/45 text-sky-100 hover:bg-sky-500/30 transition-colors"
                >
                  <FileDown className="w-4 h-4 text-sky-300" />
                  <span>حفظ التقرير الأمني (PDF)</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          STAGE 3: EXPANDABLE SECTION 1 — «عرض تفاصيل الفحص» (Closed by Default)
      ====================================================================== */}
      <section className="pwd-lab-card rounded-[24px] overflow-hidden">
        <button
          type="button"
          onClick={() => setDetailsOpen((o) => !o)}
          aria-expanded={detailsOpen}
          className="w-full px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-3 text-start hover:bg-white/[0.02] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm sm:text-base text-white flex flex-wrap items-center gap-2">
                <span>عرض تفاصيل الفحص</span>
                {analysis && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800 border border-slate-600/60 text-sky-200">
                    {activeWeakCount > 0 ? `${activeWeakCount} أنماط ضعيفة` : 'فحص بنيوي سليم'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                تحليل الأنماط والتكرار، الكلمات الشائعة والعربية، فحص التسريبات، تقدير وقت التخمين، والتوصيات التفصيلية.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-sky-400/30 bg-sky-500/10 text-sky-200 shrink-0">
            <span>{detailsOpen ? 'إخفاء' : 'عرض'}</span>
            {detailsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {detailsOpen && (
          <div className="px-5 sm:px-6 pb-6 pt-2 space-y-6 border-t border-slate-400/15">
            {!analysis ? (
              <div className="rounded-xl border border-dashed border-slate-600/50 bg-[#050918]/70 p-6 text-center text-xs sm:text-sm text-slate-400">
                أدخل كلمة مرور في الحقل أعلاه واضغط <strong className="text-sky-300">«افحص كلمة المرور»</strong> لعرض جميع تفاصيل الفحص هنا.
              </div>
            ) : (
              <>
                {/* 3.1 Breach Check (HIBP k-Anonymity) + Arabic Patterns */}
                <div className="grid lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 rounded-2xl border border-slate-400/20 bg-[#060B1D]/90 p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Database className="w-4 h-4 text-sky-300" />
                        <h3 className="font-bold text-sm sm:text-base text-white">فحص التسريبات (Have I Been Pwned)</h3>
                      </div>
                      {breachState.status !== 'loading' && (
                        <button
                          type="button"
                          onClick={() => runFullSecurityScan(password)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-sky-400/40 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>فحص الآن</span>
                        </button>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      <strong className="text-slate-200">ما معنى k-Anonymity؟</strong> طريقة حماية ذكية تحوّل كلمة مرورك لبصمة مشفرة داخل جهازك وترسل أول 5 أحرف فقط للتحقق، فلا يمكن للخادم معرفة كلمة مرورك أبداً.
                    </p>

                    {breachState.status === 'idle' && (
                      <div className="rounded-xl border border-slate-500/25 bg-[#080E24] p-3.5 text-xs text-slate-300">
                        اضغط زر <strong className="text-sky-300">«افحص كلمة المرور»</strong> لإجراء فحص التسريبات الحقيقي.
                      </div>
                    )}
                    {breachState.status === 'loading' && (
                      <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 p-3.5 flex items-center gap-2.5 text-xs text-sky-100">
                        <Loader2 className="w-4 h-4 animate-spin text-sky-300 shrink-0" />
                        <span>جاري التحقق من قواعد بيانات التسريبات العالمية...</span>
                      </div>
                    )}
                    {breachState.status === 'pwned' && (
                      <div className="rounded-xl border border-rose-500/50 bg-rose-950/45 p-3.5 space-y-1.5">
                        <div className="text-xs sm:text-sm font-extrabold text-rose-200 flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                          <span>ظهرت في تسريبات حقيقية ({breachState.count.toLocaleString('en-US')} مرة)!</span>
                        </div>
                        <p className="text-xs text-rose-100/90 leading-relaxed">
                          المهاجمون يختبرون كلمات المرور المسربة تلقائياً. يجب استبدالها فوراً في كل حساب.
                        </p>
                      </div>
                    )}
                    {breachState.status === 'clean' && (
                      <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 p-3.5 space-y-1">
                        <div className="text-xs sm:text-sm font-bold text-emerald-200 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>لم يُعثر عليها في قواعد التسريبات المعروفة (0 تسريبات).</span>
                        </div>
                      </div>
                    )}
                    {breachState.status === 'unavailable' && (
                      <div className="rounded-xl border border-amber-500/45 bg-amber-950/35 p-3.5 space-y-1">
                        <div className="text-xs sm:text-sm font-bold text-amber-200 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>خدمة فحص التسريبات غير متاحة حالياً</span>
                        </div>
                        <p className="text-xs text-amber-100/85">
                          {breachState.errorAr || 'تعذر الاتصال بالخدمة. لم يتم افتراض سلامة كلمة المرور.'}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Arabic Pattern Analysis */}
                  <div className="lg:col-span-5 rounded-2xl border border-slate-400/20 bg-[#060B1D]/90 p-4 sm:p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Languages className="w-4 h-4 text-purple-300" />
                      <h3 className="font-bold text-sm sm:text-base text-white">فحص الأنماط العربية والعراقية</h3>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      يكشف الأسماء العربية والمدن والعربيزي وأنماط لوحة المفاتيح العربية وأرقام الهواتف.
                    </p>

                    {analysis.arabicPatterns.detected ? (
                      <div className="space-y-2">
                        {analysis.arabicPatterns.findings.map((f) => (
                          <div key={f.type} className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 space-y-1">
                            <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span>{f.labelAr}</span>
                            </div>
                            <p className="text-[11px] text-slate-200 leading-relaxed">{f.detailAr}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3.5 text-xs text-emerald-200 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>سليمة من الكلمات والأسماء العربية والعربيزي الشائعة.</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3.2 Patterns, Repetition, Common Words & Sequences */}
                <div className="space-y-3">
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-white">تحليل الأنماط والتكرار والكلمات الشائعة والتسلسلات</h3>
                    <p className="text-xs text-slate-400">
                      فحص 5 أنماط رئيسية تجعل كلمة المرور سهلة التخمين إذا وُجدت.
                    </p>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {analysis.weakPatterns.map((pat) => (
                      <div
                        key={pat.id}
                        className={`rounded-xl p-3.5 border space-y-1.5 ${
                          pat.detected
                            ? 'border-rose-500/45 bg-rose-950/35'
                            : 'border-emerald-500/30 bg-emerald-950/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">{pat.titleAr}</span>
                          {pat.detected ? (
                            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">{pat.explanationAr}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3.3 Cracking Time Simulation */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-sky-300" />
                    <h3 className="font-bold text-sm sm:text-base text-white">تقدير وقت التخمين (وفق افتراضات معلنة)</h3>
                  </div>
                  <p className="text-xs text-slate-400">
                    <strong className="text-slate-200">توضيح مبسّط:</strong> «الهجوم عبر الإنترنت» يعني محاولة الدخول المباشر للموقع، بينما «دون اتصال» يعني سرقة قاعدة البيانات ومحاولة كسرها بأجهزة فائقة السرعة.
                  </p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {analysis.crackSimulation.map((sc) => {
                      const sevColor =
                        sc.severity === 'critical'
                          ? 'border-rose-500/45 bg-rose-950/30 text-rose-300'
                          : sc.severity === 'high'
                            ? 'border-orange-500/40 bg-orange-950/25 text-orange-300'
                            : sc.severity === 'medium'
                              ? 'border-amber-500/35 bg-amber-950/20 text-amber-300'
                              : 'border-emerald-500/35 bg-emerald-950/20 text-emerald-300';
                      return (
                        <div key={sc.id} className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${sevColor}`}>
                          <div className="space-y-1">
                            <div className="text-xs font-bold text-white">{sc.titleAr}</div>
                            <div className="text-[11px] font-mono text-sky-300">{sc.rateLabelAr}</div>
                          </div>
                          <div className="text-base sm:text-lg font-extrabold">{sc.displayAr}</div>
                          <p className="text-[11px] text-slate-300 leading-relaxed border-t border-white/10 pt-2">
                            {sc.assumptionAr}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3.4 Detailed Recommendations (Problem -> Why -> Risk -> Fix) */}
                <div className="space-y-3">
                  <h3 className="font-bold text-sm sm:text-base text-white">التوصيات التفصيلية وشرح نقاط الضعف</h3>
                  {analysis.issues.length === 0 ? (
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4 text-xs sm:text-sm text-emerald-200 flex items-center gap-2.5">
                      <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                      <span>ممتاز! لم تُكتشف نقاط ضعف هيكلية في كلمة المرور هذه.</span>
                    </div>
                  ) : (
                    <div className="grid md:grid-cols-2 gap-3.5">
                      {analysis.issues.map((iss) => (
                        <div key={iss.id} className="rounded-xl border border-slate-400/20 bg-[#060B1D]/90 p-4 space-y-2">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              iss.severity === 'critical'
                                ? 'bg-rose-500/20 text-rose-200 border-rose-500/45'
                                : iss.severity === 'high'
                                  ? 'bg-orange-500/20 text-orange-200 border-orange-500/45'
                                  : 'bg-amber-500/20 text-amber-200 border-amber-500/45'
                            }`}
                          >
                            {iss.riskAr}
                          </span>
                          <div className="text-xs sm:text-sm font-bold text-white">
                            <span className="text-rose-300">ما المشكلة؟ </span>
                            {iss.problemAr}
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            <strong className="text-slate-100">لماذا تعتبر مشكلة؟ </strong>
                            {iss.whyAr}
                          </p>
                          <div className="rounded-lg bg-sky-500/10 border border-sky-400/25 p-2.5 text-xs text-sky-100">
                            <strong className="text-sky-300">كيف تصلحها؟ </strong>
                            {iss.fixAr}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rounded-xl border border-purple-400/25 bg-purple-950/20 p-4 space-y-2">
                    <div className="text-xs sm:text-sm font-bold text-purple-200">قائمة التحسين العملية:</div>
                    <ul className="space-y-1.5 text-xs text-slate-200">
                      {analysis.recommendationsAr.map((rec, idx) => (
                        <li key={rec} className="flex items-start gap-2">
                          <span className="w-5 h-5 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* 3.5 Security Analysis Technical Details (with plain Arabic term explanations) */}
                <div className="rounded-2xl border border-purple-400/30 bg-[#06091B]/95 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-purple-300" />
                      <h3 className="font-bold text-sm sm:text-base text-white">تفاصيل التحليل الأمني التقني (zxcvbn)</h3>
                    </div>
                    <span className="text-[11px] text-purple-200/80">مع شرح مبسط لكل مصطلح تقني</span>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-xl bg-[#0A1026] border border-slate-500/20 p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-300">تقييم zxcvbn</div>
                      <div className="font-mono text-lg font-extrabold text-sky-300" dir="ltr">
                        {analysis.zxcvbnScore} / 4
                      </div>
                      <div className="text-[10px] text-slate-400">مقياس عالمي من 0 (ضعيف) إلى 4 (ممتاز)</div>
                    </div>

                    <div className="rounded-xl bg-[#0A1026] border border-slate-500/20 p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-300">عدد المحاولات المقدّر</div>
                      <div className="font-mono text-lg font-extrabold text-purple-300" dir="ltr">
                        10^{analysis.guessesLog10}
                      </div>
                      <div className="text-[10px] text-slate-400">عدد التخمينات اللازمة للوصول للكلمة</div>
                    </div>

                    <div className="rounded-xl bg-[#0A1026] border border-slate-500/20 p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-300">الإنتروبيا (العشوائية)</div>
                      <div className="font-mono text-sm sm:text-base font-extrabold text-white" dir="ltr">
                        {analysis.effectiveEntropyBits} / {analysis.charsetEntropyBits} bits
                      </div>
                      <div className="text-[10px] text-slate-400">كلما ارتفعت القيمة زادت صعوبة الكسر</div>
                    </div>

                    <div className="rounded-xl bg-[#0A1026] border border-slate-500/20 p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-300">بادئة k-Anonymity</div>
                      <div className="font-mono text-sm sm:text-base font-extrabold text-emerald-300" dir="ltr">
                        {breachState.prefix ? `${breachState.prefix}*****` : 'لم يُفحص بعد'}
                      </div>
                      <div className="text-[10px] text-slate-400">أول 5 أحرف فقط من البصمة المشفرة</div>
                    </div>
                  </div>

                  {mode === 'pro' && analysis.proTokens.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-slate-500/20">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-900/90 text-slate-300 border-b border-slate-500/20">
                          <tr>
                            <th className="text-start py-2 px-3">#</th>
                            <th className="text-start py-2 px-3">نوع المقطع (Pattern)</th>
                            <th className="text-start py-2 px-3">القاموس</th>
                            <th className="text-start py-2 px-3">الطول</th>
                            <th className="text-start py-2 px-3">التخمينات المقدّرة</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-700/40 bg-[#050918]/80 font-mono">
                          {analysis.proTokens.map((tok) => (
                            <tr key={tok.index}>
                              <td className="py-2 px-3 text-slate-400">{tok.index}</td>
                              <td className="py-2 px-3 text-sky-300 font-bold">{tok.pattern}</td>
                              <td className="py-2 px-3 text-purple-200">{tok.dictionaryName || '—'}</td>
                              <td className="py-2 px-3 text-white" dir="ltr">
                                {tok.length} chars
                              </td>
                              <td className="py-2 px-3 text-amber-300" dir="ltr">
                                {tok.guesses.toLocaleString('en-US')} (10^{tok.guessesLog10})
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* =====================================================================
          STAGE 4: EXPANDABLE SECTION 2 — «أدوات إضافية» (Closed by Default)
          Contains: Password Generator • Password Comparison • Arabic PDF Report
      ====================================================================== */}
      <section className="pwd-lab-card rounded-[24px] overflow-hidden">
        <button
          type="button"
          onClick={() => setToolsOpen((o) => !o)}
          aria-expanded={toolsOpen}
          className="w-full px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-3 text-start hover:bg-white/[0.02] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-400/35 flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5 text-purple-300" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm sm:text-base text-white">أدوات إضافية</div>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                مولّد كلمات المرور التشفيري، مقارنة كلمتي مرور، وإعداد التقرير الأمني بصيغة PDF عربية.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-purple-400/35 bg-purple-500/15 text-purple-200 shrink-0">
            <span>{toolsOpen ? 'إغلاق' : 'فتح الأدوات'}</span>
            {toolsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {toolsOpen && (
          <div className="px-5 sm:px-6 pb-6 pt-3 space-y-5 border-t border-slate-400/15">
            {/* Clean 3-Tool Tab Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setActiveToolTab('generator')}
                className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                  activeToolTab === 'generator'
                    ? 'border-sky-400/60 bg-sky-500/20 text-white shadow-md shadow-sky-900/30'
                    : 'border-slate-600/35 bg-[#060B1D] text-slate-300 hover:text-white'
                }`}
              >
                <Sparkles className="w-4 h-4 text-sky-300" />
                <span>مولّد كلمات المرور</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenTool('compare')}
                className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                  activeToolTab === 'compare'
                    ? 'border-purple-400/60 bg-purple-500/20 text-white shadow-md shadow-purple-900/30'
                    : 'border-slate-600/35 bg-[#060B1D] text-slate-300 hover:text-white'
                }`}
              >
                <GitCompareArrows className="w-4 h-4 text-purple-300" />
                <span>مقارنة كلمة المرور</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveToolTab('pdf')}
                className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                  activeToolTab === 'pdf'
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-white shadow-md shadow-emerald-900/30'
                    : 'border-slate-600/35 bg-[#060B1D] text-slate-300 hover:text-white'
                }`}
              >
                <FileDown className="w-4 h-4 text-emerald-300" />
                <span>إعداد تقرير PDF</span>
              </button>
            </div>

            {/* Extra Tool Tab 1: CSPRNG Password Generator */}
            {activeToolTab === 'generator' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-300">
                    ينشئ كلمات مرور عشوائية حقيقية عبر مولّد العشوائية التشفيري في جهازك (<span className="font-mono text-sky-300">Web Crypto CSPRNG</span>).
                  </p>
                  <div className="inline-flex p-1 rounded-xl bg-[#050918] border border-slate-500/25">
                    <button
                      type="button"
                      onClick={() => {
                        setGenMode('random');
                        setGeneratedPassword(
                          generateCryptoPassword({
                            length: genLength,
                            uppercase: genUpper,
                            lowercase: genLower,
                            numbers: genNumbers,
                            symbols: genSymbols,
                            excludeAmbiguous: genExcludeAmbiguous
                          })
                        );
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${
                        genMode === 'random' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      عشوائية قوية
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGenMode('passphrase');
                        setGeneratedPassword(generateCryptoPassphrase(4));
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${
                        genMode === 'passphrase' ? 'bg-purple-500 text-white' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      عبارة سهلة التذكر
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-sky-400/35 bg-[#050918]/95 p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div
                    dir="ltr"
                    className="font-mono text-base sm:text-lg font-bold text-sky-200 tracking-wide break-all select-all text-center sm:text-left px-2"
                  >
                    {generatedPassword}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyGenerated}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-500/20 border border-sky-400/45 text-sky-100 hover:bg-sky-500/30"
                    >
                      {copiedGen ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedGen ? 'تم النسخ' : 'نسخ'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateNew}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:brightness-110"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>توليد جديد</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleTestGeneratedInLab}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>افحصها الآن</span>
                    </button>
                  </div>
                </div>

                {genMode === 'random' && (
                  <div className="grid md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                        <span>الطول المطلوب:</span>
                        <span className="font-mono text-sky-300">{genLength} خانة</span>
                      </div>
                      <input
                        type="range"
                        min={12}
                        max={32}
                        value={genLength}
                        onChange={(e) => {
                          const nextLen = Number(e.target.value);
                          setGenLength(nextLen);
                          setGeneratedPassword(
                            generateCryptoPassword({
                              length: nextLen,
                              uppercase: genUpper,
                              lowercase: genLower,
                              numbers: genNumbers,
                              symbols: genSymbols,
                              excludeAmbiguous: genExcludeAmbiguous
                            })
                          );
                        }}
                        aria-label="طول كلمة المرور المولدة"
                        className="w-full accent-sky-400 cursor-pointer"
                      />
                    </div>
                    <div className="md:col-span-7 flex flex-wrap gap-2 text-xs">
                      {[
                        { key: 'uppercase', label: 'أحرف كبيرة (A-Z)', val: genUpper, set: setGenUpper },
                        { key: 'lowercase', label: 'أحرف صغيرة (a-z)', val: genLower, set: setGenLower },
                        { key: 'numbers', label: 'أرقام (0-9)', val: genNumbers, set: setGenNumbers },
                        { key: 'symbols', label: 'رموز (!@#)', val: genSymbols, set: setGenSymbols },
                        { key: 'excludeAmbiguous', label: 'بدون متشابهة (0O1l)', val: genExcludeAmbiguous, set: setGenExcludeAmbiguous }
                      ].map((opt) => (
                        <label
                          key={opt.key}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border cursor-pointer ${
                            opt.val
                              ? 'border-sky-400/45 bg-sky-500/15 text-sky-100'
                              : 'border-slate-600/40 bg-[#060B1D] text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={opt.val}
                            onChange={(e) => {
                              const nextVal = e.target.checked;
                              opt.set(nextVal);
                              setGeneratedPassword(
                                generateCryptoPassword({
                                  length: genLength,
                                  uppercase: genUpper,
                                  lowercase: genLower,
                                  numbers: genNumbers,
                                  symbols: genSymbols,
                                  excludeAmbiguous: genExcludeAmbiguous,
                                  [opt.key]: nextVal
                                })
                              );
                              setCopiedGen(false);
                            }}
                            className="accent-sky-400"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Extra Tool Tab 2: Local Side-by-Side Password Comparison */}
            {activeToolTab === 'compare' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-300">
                    قارن بين كلمتي مرور محلياً داخل جهازك لمعرفة أيهما أكثر أماناً (مفيد عند استبدال كلمة مرور قديمة بجديدة).
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowComparePasswords((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-500/35 bg-slate-800/70 text-slate-200 hover:text-white"
                  >
                    {showComparePasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showComparePasswords ? 'إخفاء الكلمات' : 'إظهار الكلمات'}</span>
                  </button>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  {/* Password A */}
                  <div className="rounded-2xl border border-slate-500/25 bg-[#060B1D]/90 p-4 space-y-3">
                    <label htmlFor="compare-pwd-a" className="block text-xs font-bold text-slate-200">
                      كلمة المرور الأولى (مثلاً: القديمة)
                    </label>
                    <input
                      id="compare-pwd-a"
                      type={showComparePasswords ? 'text' : 'password'}
                      value={compareFirst}
                      onChange={(e) => setCompareFirst(e.target.value)}
                      dir="auto"
                      autoComplete="off"
                      placeholder="أدخل كلمة المرور الأولى..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#040714] border border-slate-500/30 text-sm font-mono text-white focus:outline-none focus:border-sky-400"
                    />
                    {compareFirstResult && (
                      <div className="space-y-1.5 pt-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">القوة:</span>
                          <span className={`font-bold ${(RATING_THEME[compareFirstResult.rating.color] || RATING_THEME.sky).text}`}>
                            {compareFirstResult.rating.labelAr} (<span dir="ltr">{compareFirstResult.score}/100</span>)
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">وقت الكسر (تشفير بطيء):</span>
                          <span className="font-semibold text-white">
                            {compareFirstResult.crackSimulation.find((s) => s.id === 'offline_slow_hash')?.displayAr}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">الأنماط الضعيفة:</span>
                          <span className="font-mono text-amber-300">
                            {compareFirstResult.weakPatterns.filter((p) => p.detected).length} / 5
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Password B */}
                  <div className="rounded-2xl border border-slate-500/25 bg-[#060B1D]/90 p-4 space-y-3">
                    <label htmlFor="compare-pwd-b" className="block text-xs font-bold text-slate-200">
                      كلمة المرور الثانية (مثلاً: الجديدة المقترحة)
                    </label>
                    <input
                      id="compare-pwd-b"
                      type={showComparePasswords ? 'text' : 'password'}
                      value={compareSecond}
                      onChange={(e) => setCompareSecond(e.target.value)}
                      dir="auto"
                      autoComplete="off"
                      placeholder="أدخل كلمة المرور الثانية..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#040714] border border-slate-500/30 text-sm font-mono text-white focus:outline-none focus:border-purple-400"
                    />
                    {compareSecondResult && (
                      <div className="space-y-1.5 pt-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">القوة:</span>
                          <span className={`font-bold ${(RATING_THEME[compareSecondResult.rating.color] || RATING_THEME.sky).text}`}>
                            {compareSecondResult.rating.labelAr} (<span dir="ltr">{compareSecondResult.score}/100</span>)
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">وقت الكسر (تشفير بطيء):</span>
                          <span className="font-semibold text-white">
                            {compareSecondResult.crackSimulation.find((s) => s.id === 'offline_slow_hash')?.displayAr}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">الأنماط الضعيفة:</span>
                          <span className="font-mono text-amber-300">
                            {compareSecondResult.weakPatterns.filter((p) => p.detected).length} / 5
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {compareFirstResult && compareSecondResult && (
                  <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 p-3.5 text-xs sm:text-sm text-sky-100 flex items-center gap-2.5">
                    <Info className="w-4 h-4 text-sky-300 shrink-0" />
                    <span>
                      {compareSecondResult.score > compareFirstResult.score
                        ? `كلمة المرور الثانية أقوى بوضوح (+${compareSecondResult.score - compareFirstResult.score} نقطة) وتوفّر حماية أعلى لحسابك.`
                        : compareFirstResult.score > compareSecondResult.score
                          ? `كلمة المرور الأولى أقوى (+${compareFirstResult.score - compareSecondResult.score} نقطة) من الكلمة الثانية.`
                          : 'الكلمتان متساويتان تقريباً في القوة؛ ننصح بزيادة الطول والتنوّع لتحقيق فرق أمني واضح.'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Extra Tool Tab 3: Arabic PDF Security Report */}
            {activeToolTab === 'pdf' && (
              <div className="rounded-2xl border border-slate-400/20 bg-[#060B1D]/90 p-5 space-y-4">
                <div className="space-y-1.5">
                  <h3 className="font-bold text-sm sm:text-base text-white">تصدير التقرير الأمني باللغة العربية (PDF)</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    يتضمن التقرير نتيجة الفحص، مستوى الخطورة، حالة فحص التسريبات، أسباب الضعف، التوصيات العملية، وتاريخ الفحص — <strong className="text-emerald-300">ولا يتضمن كلمة المرور الأصلية أبداً حفاظاً على خصوصيتك.</strong>
                  </p>
                </div>

                {!analysis ? (
                  <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-400/30 rounded-xl p-3.5">
                    قم بفحص كلمة مرور في الأعلى أولاً لتفعيل زر تحميل التقرير الأمني.
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleDownloadArabicPdf}
                      disabled={pdfLoading}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold bg-gradient-to-r from-emerald-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-60 transition-all"
                    >
                      {pdfLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                      <span>تحميل التقرير الأمني (PDF عربي)</span>
                    </button>
                  </div>
                )}

                {pdfMessage && (
                  <div className="text-xs text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{pdfMessage}</span>
                  </div>
                )}
                {pdfError && (
                  <div className="text-xs text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{pdfError}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

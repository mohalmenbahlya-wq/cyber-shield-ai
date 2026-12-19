import React, { useMemo, useState } from 'react';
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
  Loader2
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
    <div className="pwd-shield-3d-wrap relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 flex items-center justify-center select-none">
      <div
        aria-hidden="true"
        className="absolute inset-1 rounded-full blur-2xl transition-all duration-500"
        style={{
          background: `radial-gradient(circle, ${auraGlow} 0%, rgba(168, 85, 247, 0.25) 55%, transparent 80%)`
        }}
      />
      <div className="pwd-shield-3d-body relative w-full h-full flex items-center justify-center">
        <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-[0_12px_20px_rgba(2,6,23,0.85)]" fill="none">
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
          {/* Back 3D Extrusion Depth Shadow */}
          <path
            d="M60 11L19 25.5V57.5C19 84.5 36.2 104.2 60 113C83.8 104.2 101 84.5 101 57.5V25.5L60 11Z"
            fill="#020617"
            transform="translate(0, 4)"
            opacity="0.72"
          />
          {/* Main Metallic Chrome Beveled Shield */}
          <path
            d="M60 9L18 23.8V56.5C18 83.8 35.5 103.8 60 112.5C84.5 103.8 102 83.8 102 56.5V23.8L60 9Z"
            fill="url(#pwdNavyCore)"
            stroke="url(#pwdChromeOuter)"
            strokeWidth="4.2"
          />
          {/* Electric Blue & Purple Inner Energy Contour */}
          <path
            d="M60 18L26.5 29.8V55.8C26.5 78.2 40.6 94.7 60 102.2C79.4 94.7 93.5 78.2 93.5 55.8V29.8L60 18Z"
            fill="url(#pwdBlueRim)"
            fillOpacity="0.12"
            stroke="url(#pwdBlueRim)"
            strokeWidth="1.8"
          />
          {/* Specular Top-Left Chrome Glint */}
          <path d="M60 11.5L21 25.5V43C36 33 50 26 60 22V11.5Z" fill="#FFFFFF" fillOpacity="0.1" />
          {/* Sculpted 3D Metallic Lock Core */}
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

export function PasswordSecurityPage() {
  const [mode, setMode] = useState('beginner'); // 'beginner' | 'pro'
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [inputError, setInputError] = useState('');

  // Full scan + HIBP k-Anonymity state
  const [hasRunFullScan, setHasRunFullScan] = useState(false);
  const [breachState, setBreachState] = useState({ status: 'idle', count: null });
  const [scanningBreach, setScanningBreach] = useState(false);

  // PDF Report export state
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfMessage, setPdfMessage] = useState('');
  const [pdfError, setPdfError] = useState('');

  // Cryptographically Secure Password Generator state
  const [genMode, setGenMode] = useState('random'); // 'random' | 'passphrase'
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

  // Real local zxcvbn + Arabic pattern analysis (runs locally in browser, never sends password)
  const analysis = useMemo(() => {
    if (!password) return null;
    const confirmedBreachCount = breachState.status === 'pwned' ? breachState.count : null;
    return evaluatePasswordLocally(password, { breachCount: confirmedBreachCount });
  }, [password, breachState]);

  const activeTheme = analysis ? RATING_THEME[analysis.rating.color] || RATING_THEME.sky : RATING_THEME.sky;

  const handlePasswordChange = (val) => {
    setPassword(val);
    setInputError('');
    setPdfMessage('');
    setPdfError('');
    // Reset HIBP result whenever password text changes so stale breach results are NEVER shown!
    setBreachState({ status: 'idle', count: null });
    setHasRunFullScan(false);
  };

  const runFullSecurityScan = async (targetPwd = password) => {
    const pwd = String(targetPwd || '');
    if (!pwd) {
      setInputError('يرجى كتابة كلمة مرور أولاً قبل بدء الفحص.');
      return;
    }
    setInputError('');
    setHasRunFullScan(true);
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
  };

  const handleDownloadArabicPdf = async () => {
    if (!analysis) return;
    setPdfLoading(true);
    setPdfError('');
    setPdfMessage('');

    try {
      // Strictly send ONLY sanitized metadata — NEVER the raw password!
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
      setPdfMessage('تم تحميل التقرير الأمني العربي (PDF) بنجاح دون تضمين كلمة المرور.');
    } catch (err) {
      setPdfError(err.message || 'تعذر تحميل تقرير PDF حالياً.');
    } finally {
      setPdfLoading(false);
    }
  };

  const activeWeakCount = analysis ? analysis.weakPatterns.filter((p) => p.detected).length : 0;

  return (
    <div dir="rtl" className="space-y-6 pb-8 text-slate-100">
      {/* =====================================================================
          HERO LAB CONTAINER: CYBER SHIELD AI – PASSWORD SECURITY LAB
      ====================================================================== */}
      <section className="pwd-lab-shell relative rounded-[28px] p-5 sm:p-7 lg:p-8 overflow-hidden">
        {/* Subtle decorative chrome top reflection line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-10 h-px bg-gradient-to-r from-transparent via-sky-300/60 to-transparent"
        />

        {/* Top Identity & Mode Switcher Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 border-b border-slate-300/15 pb-6">
          <div className="flex items-center gap-4 sm:gap-5">
            <ChromeShield3D accentStroke={activeTheme.stroke} auraGlow={activeTheme.glow} />

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase border border-sky-400/40 bg-sky-500/10 text-sky-200">
                  <Lock className="w-3 h-3 text-sky-300" />
                  <span>CYBER SHIELD AI – PASSWORD SECURITY LAB</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border border-emerald-400/35 bg-emerald-500/10 text-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>فحص حقيقي • لا نخزّن كلمة مرورك</span>
                </span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold bg-gradient-to-l from-white via-slate-100 to-sky-200 bg-clip-text text-transparent">
                اختبر قوة كلمة مرورك
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                اكتشف مدى حماية كلمة مرورك بخطوات بسيطة وبلغة عربية واضحة، مع فحص حقيقي للتسريبات العالمية دون إرسال كلمة مرورك أبداً.
              </p>
            </div>
          </div>

          {/* Beginner vs Pro Mode Switcher */}
          <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
            <span className="text-[11px] font-semibold text-slate-400 px-1">مستوى عرض النتائج:</span>
            <div
              role="group"
              aria-label="اختيار وضع الاستخدام"
              className="inline-flex p-1 rounded-2xl bg-[#040713]/90 border border-slate-400/25 shadow-inner"
            >
              <button
                type="button"
                onClick={() => setMode('beginner')}
                aria-pressed={mode === 'beginner'}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  mode === 'beginner'
                    ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-lg shadow-sky-900/40'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                <span>وضع المبتدئين</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('pro')}
                aria-pressed={mode === 'pro'}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  mode === 'pro'
                    ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-lg shadow-purple-900/40'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Cpu className="w-4 h-4" />
                <span>وضع المحترفين</span>
              </button>
            </div>
          </div>
        </div>

        {/* ===================================================================
            MAIN PASSWORD INPUT & ANIMATED STRENGTH CONSOLE
        ==================================================================== */}
        <form onSubmit={handleFormSubmit} className="mt-6 space-y-5">
          <div className="space-y-2.5">
            <label htmlFor="pwd-lab-input" className="block text-sm font-bold text-slate-200">
              أدخل كلمة المرور التي تريد فحصها (يمكنك الكتابة بالعربية أو الإنكليزية):
            </label>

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
                  placeholder="اكتب كلمة المرور هنا لاختبار قوتها بأمان..."
                  className="w-full ps-12 pe-28 py-4 rounded-2xl bg-[#050918]/95 border border-slate-400/30 text-white placeholder:text-slate-400 text-base font-mono focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/30 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setVisible((v) => !v)}
                  aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute end-2.5 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800/80 border border-slate-500/30 text-slate-200 hover:border-sky-400/50 hover:text-white transition-colors"
                >
                  {visible ? <EyeOff className="w-4 h-4 text-sky-300" /> : <Eye className="w-4 h-4 text-sky-300" />}
                  <span>{visible ? 'إخفاء' : 'إظهار'}</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={scanningBreach}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl text-sm sm:text-base font-extrabold bg-gradient-to-r from-blue-600 via-sky-500 to-purple-600 text-white shadow-[0_10px_30px_rgba(56,189,248,0.32)] hover:brightness-110 disabled:opacity-60 transition-all shrink-0"
              >
                {scanningBreach ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>جاري الفحص...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-5 h-5" />
                    <span>بدء الفحص</span>
                  </>
                )}
              </button>
            </div>

            {inputError && (
              <p className="text-xs sm:text-sm text-rose-300 flex items-center gap-1.5 pt-1">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{inputError}</span>
              </p>
            )}

            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>
                خصوصيتك محمية بالكامل: يتم تحليل القوة والأنماط محلياً على جهازك، وعند فحص التسريبات نرسل أول 5 أحرف فقط من البصمة المشفرة (k-Anonymity) ولا نرسل كلمة المرور أبداً.
              </span>
            </p>
          </div>

          {/* Animated 5-Level Visual Strength Meter & Plain-Language Result Box */}
          <div className="rounded-2xl border border-slate-400/20 bg-[#070C1F]/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-sm font-bold text-slate-300">مستوى قوة كلمة المرور:</span>
                {analysis ? (
                  <>
                    <span className={`px-3.5 py-1 rounded-full text-sm font-extrabold border ${activeTheme.badge}`}>
                      {analysis.rating.labelAr}
                    </span>
                    <span className="text-xs font-semibold text-slate-400">({analysis.rating.riskAr})</span>
                  </>
                ) : (
                  <span className="text-xs text-slate-400">بانتظار إدخال كلمة مرور...</span>
                )}
              </div>

              {analysis && (
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400">الطول: <strong className="text-white font-mono">{analysis.length}</strong> خانة</span>
                  <span className={`font-mono text-lg font-extrabold ${activeTheme.text}`}>{analysis.score}/100</span>
                </div>
              )}
            </div>

            {/* 5-Stage Animated Segmented Meter */}
            <div className="grid grid-cols-5 gap-2">
              {['ضعيفة جداً', 'ضعيفة', 'متوسطة', 'قوية', 'قوية جداً'].map((label, idx) => {
                const active = analysis && analysis.rating.level >= idx;
                return (
                  <div key={label} className="space-y-1.5">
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
                      className={`text-[10px] sm:text-xs text-center font-semibold transition-colors ${
                        analysis && analysis.rating.level === idx ? activeTheme.text : 'text-slate-500'
                      }`}
                    >
                      {label}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Plain-Arabic Reason Explanation */}
            {analysis ? (
              <div className="rounded-xl border border-sky-400/20 bg-sky-500/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-sm sm:text-base text-slate-100 leading-relaxed font-medium">
                  {analysis.plainSummaryAr}
                </p>

                <button
                  type="button"
                  onClick={handleDownloadArabicPdf}
                  disabled={pdfLoading}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-sky-400/45 bg-sky-500/15 text-sky-100 hover:bg-sky-500/25 disabled:opacity-60 transition-colors shrink-0"
                >
                  {pdfLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4 text-sky-300" />}
                  <span>تحميل التقرير الأمني (PDF)</span>
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-600/50 bg-[#050918]/70 p-4 text-xs sm:text-sm text-slate-400 text-center">
                اكتب أي كلمة مرور في الحقل أعلاه واضغط <strong className="text-sky-300">«بدء الفحص»</strong> لتحصل على تحليل شامل، فحص تسريبات حقيقي عبر Have I Been Pwned، وتقرير PDF عربي جاهز للتحميل.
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
        </form>
      </section>

      {/* =====================================================================
          TOOL 1 & TOOL 3 ROW: BREACH CHECK (HIBP K-ANONYMITY) + ARABIC PATTERNS
      ====================================================================== */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* 1. Have I Been Pwned k-Anonymity Breach Check */}
        <section className="lg:col-span-7 pwd-lab-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center">
                <Database className="w-5 h-5 text-sky-300" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg text-white">1. فحص التسريبات العالمية</h2>
                <p className="text-xs text-slate-400">Have I Been Pwned — بطريقة k-Anonymity الآمنة</p>
              </div>
            </div>

            {password && breachState.status !== 'loading' && (
              <button
                type="button"
                onClick={() => runFullSecurityScan(password)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-sky-400/40 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{hasRunFullScan ? 'إعادة فحص التسريبات' : 'فحص التسريبات الآن'}</span>
              </button>
            )}
          </div>

          {breachState.status === 'idle' && (
            <div className="rounded-xl border border-slate-500/25 bg-[#060B1D]/80 p-4 space-y-2">
              <div className="text-sm font-semibold text-slate-200">
                {password
                  ? 'اضغط على «بدء الفحص» للتحقق من ظهور كلمة المرور في قواعد بيانات التسريبات العالمية.'
                  : 'أدخل كلمة مرور واضغط «بدء الفحص» للتحقق من تسريبها عالمياً.'}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                كيف نضمن أمانك؟ يقوم متصفحك بتشفير كلمة المرور محلياً (SHA-1) ويرسل أول 5 أحرف فقط من البصمة إلى خدمة Have I Been Pwned، وتتم المقارنة على جهازك دون كشف كلمة المرور إطلاقاً.
              </p>
            </div>
          )}

          {breachState.status === 'loading' && (
            <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 p-4 flex items-center gap-3 text-sm text-sky-100">
              <Loader2 className="w-5 h-5 text-sky-300 animate-spin shrink-0" />
              <span>جاري التحقق من قاعدة Have I Been Pwned باستخدام k-Anonymity (إرسال 5 أحرف فقط من البصمة)...</span>
            </div>
          )}

          {breachState.status === 'pwned' && (
            <div className="rounded-xl border border-rose-500/50 bg-rose-950/45 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-rose-200 font-extrabold text-sm sm:text-base">
                <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
                <span>
                  تحذير حرج: تم العثور على كلمة المرور في تسريبات حقيقية ({breachState.count.toLocaleString('en-US')} مرة)!
                </span>
              </div>
              <p className="text-xs sm:text-sm text-rose-100/90 leading-relaxed">
                ظهور كلمة المرور في تسريبات سابقة يعني أن المخترقين يملكونها بالفعل في قوائم الاختراق الآلية. لا تستخدم هذه الكلمة لأي حساب أبداً وقم بتغييرها فوراً.
              </p>
            </div>
          )}

          {breachState.status === 'clean' && (
            <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/35 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-200 font-bold text-sm sm:text-base">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <span>لم يُعثر عليها في قواعد التسريبات المعروفة</span>
              </div>
              <p className="text-xs sm:text-sm text-emerald-100/85 leading-relaxed">
                نتيجة فحص Have I Been Pwned المباشر: 0 تسريبات مطابقة. مع ذلك تأكد من قوة بنية كلمة المرور وعدم احتوائها على أنماط سهلة.
              </p>
            </div>
          )}

          {breachState.status === 'unavailable' && (
            <div className="rounded-xl border border-amber-500/50 bg-amber-950/40 p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-200 font-bold text-sm">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                <span>فحص التسريبات غير متاح حالياً</span>
              </div>
              <p className="text-xs sm:text-sm text-amber-100/85 leading-relaxed">
                {breachState.errorAr || 'تعذر الاتصال بخدمة Have I Been Pwned حالياً. لا يفترض المختبر أن كلمة المرور سليمة عند فشل الاتصال.'}
              </p>
            </div>
          )}
        </section>

        {/* 7. Arabic Patterns Inspector */}
        <section className="lg:col-span-5 pwd-lab-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-400/35 flex items-center justify-center">
              <Languages className="w-5 h-5 text-purple-300" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-white">2. فحص الأنماط العربية والعراقية</h2>
              <p className="text-xs text-slate-400">كشف الأسماء والمدن والكلمات العربية والعربيزي</p>
            </div>
          </div>

          {!analysis ? (
            <div className="rounded-xl border border-slate-500/20 bg-[#060B1D]/75 p-4 text-xs sm:text-sm text-slate-400 leading-relaxed">
              يكتشف المختبر تلقائياً الكلمات والأسماء العربية الشائعة (سواء مكتوبة بالعربية أو بحروف إنكليزية مثل أسماء المدن والأشخاص)، وأنماط لوحة المفاتيح العربية، وصيغ أرقام الهواتف العراقية.
            </div>
          ) : analysis.arabicPatterns.detected ? (
            <div className="space-y-2.5">
              {analysis.arabicPatterns.findings.map((f) => (
                <div key={f.type} className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 space-y-1">
                  <div className="text-xs sm:text-sm font-bold text-amber-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{f.labelAr}</span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{f.detailAr}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4 space-y-1.5">
              <div className="text-sm font-bold text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>سليمة من الأنماط العربية الشائعة</span>
              </div>
              <p className="text-xs text-emerald-100/80 leading-relaxed">
                لم يتم اكتشاف كلمات أو أسماء عربية شائعة أو عربيزي أو تسلسل مفاتيح عربية داخل كلمة المرور.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* =====================================================================
          TOOL 2: WEAK PATTERNS DETECTION (5 CLEAR CARDS)
      ====================================================================== */}
      <section className="pwd-lab-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg text-white">3. اكتشاف الأنماط الضعيفة</h2>
            <p className="text-xs sm:text-sm text-slate-400">
              يفحص المختبر 5 أنماط رئيسية يعتمد عليها المهاجمون لاختراق كلمات المرور بسرعة.
            </p>
          </div>
          {analysis && (
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                activeWeakCount === 0
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                  : 'bg-amber-500/15 text-amber-200 border-amber-400/40'
              }`}
            >
              {activeWeakCount === 0 ? 'لم تُكتشف أنماط ضعيفة' : `تم اكتشاف ${activeWeakCount} من 5 أنماط ضعيفة`}
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {(analysis?.weakPatterns || [
            { id: 'repeat', detected: false, titleAr: 'تكرار الأحرف', explanationAr: 'مثل aaa أو 1111 أو تكرار نفس المقطع.' },
            { id: 'sequence', detected: false, titleAr: 'التسلسلات السهلة', explanationAr: 'مثل 123456 أو abcd أو أبتث.' },
            { id: 'dictionary', detected: false, titleAr: 'الكلمات الشائعة', explanationAr: 'الكلمات والأسماء الموجودة في قواميس التخمين.' },
            { id: 'date', detected: false, titleAr: 'تواريخ الميلاد والأنماط المتوقعة', explanationAr: 'مثل 1998 أو 2025 أو أرقام الهواتف.' },
            { id: 'spatial', detected: false, titleAr: 'أنماط لوحة المفاتيح', explanationAr: 'مثل qwerty أو asdf أو ضصثق.' }
          ]).map((pat) => (
            <div
              key={pat.id}
              className={`rounded-xl p-4 border transition-colors space-y-2 ${
                !analysis
                  ? 'border-slate-500/20 bg-[#060B1D]/70'
                  : pat.detected
                    ? 'border-rose-500/45 bg-rose-950/35'
                    : 'border-emerald-500/30 bg-emerald-950/20'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-white">{pat.titleAr}</span>
                {!analysis ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-600 shrink-0" />
                ) : pat.detected ? (
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{pat.explanationAr}</p>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================================
          TOOL 4: CRACKING TIME SIMULATION (EXPLICIT ASSUMPTIONS)
      ====================================================================== */}
      <section className="pwd-lab-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-400/35 flex items-center justify-center">
              <Clock className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-white">4. محاكاة زمن التخمين (وفق افتراضات معلنة)</h2>
              <p className="text-xs text-slate-400">
                تقدير علمي مبني على عدد التخمينات المحسوب عبر <span className="font-mono text-sky-300">zxcvbn</span> حسب نوع الهجوم وقوة التشفير.
              </p>
            </div>
          </div>
        </div>

        {!analysis ? (
          <div className="rounded-xl border border-slate-500/20 bg-[#060B1D]/70 p-4 text-xs sm:text-sm text-slate-400">
            أدخل كلمة مرور لعرض المدة التقديرية لكسرها في 4 سيناريوهات مختلفة (عبر الإنترنت ودون اتصال بخوارزميات بطيئة أو سريعة).
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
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
                <div key={sc.id} className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${sevColor}`}>
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-white">{sc.titleAr}</div>
                    <div className="text-[11px] font-mono text-sky-300">{sc.rateLabelAr}</div>
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold">{sc.displayAr}</div>
                  <p className="text-[11px] text-slate-300 leading-relaxed border-t border-white/10 pt-2">
                    {sc.assumptionAr}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* =====================================================================
          TOOL 5: IMPROVEMENT DIAGNOSTICS (PROBLEM -> WHY -> RISK -> FIX)
      ====================================================================== */}
      {analysis && (
        <section className="pwd-lab-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg text-white">5. تحليل نقاط الضعف وكيفية التحسين</h2>
            <p className="text-xs sm:text-sm text-slate-400">
              شرح مبسط لكل مشكلة: ما هي؟ لماذا تشكل خطراً؟ وكيف تصلحها فوراً؟
            </p>
          </div>

          {analysis.issues.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-5 flex items-start gap-3">
              <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-sm sm:text-base font-bold text-emerald-200">
                  ممتاز! لم يتم رصد نقاط ضعف هيكلية في كلمة المرور هذه.
                </div>
                <p className="text-xs sm:text-sm text-emerald-100/85">
                  احرص على حفظها في مدير كلمات مرور آمن، وعدم تكرارها في أي موقع آخر، مع تفعيل المصادقة الثنائية (2FA).
                </p>
              </div>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {analysis.issues.map((iss) => (
                <div
                  key={iss.id}
                  className="rounded-2xl border border-slate-400/20 bg-[#070C1F]/90 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        iss.severity === 'critical'
                          ? 'bg-rose-500/20 text-rose-200 border-rose-500/45'
                          : iss.severity === 'high'
                            ? 'bg-orange-500/20 text-orange-200 border-orange-500/45'
                            : 'bg-amber-500/20 text-amber-200 border-amber-500/45'
                      }`}
                    >
                      {iss.riskAr}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white">
                    <span className="text-rose-300">ما المشكلة؟ </span>
                    {iss.problemAr}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    <strong className="text-slate-100">لماذا تعتبر مشكلة؟ </strong>
                    {iss.whyAr}
                  </p>
                  <div className="rounded-xl bg-sky-500/10 border border-sky-400/25 p-3 text-xs text-sky-100 leading-relaxed">
                    <strong className="text-sky-300">كيف تصلحها؟ </strong>
                    {iss.fixAr}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Prioritized Practical Checklist */}
          <div className="rounded-xl border border-purple-400/25 bg-purple-950/20 p-4 space-y-2.5">
            <div className="text-sm font-bold text-purple-200">نصائح عملية فورية لتقوية حمايتك:</div>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-200">
              {analysis.recommendationsAr.map((rec, idx) => (
                <li key={rec} className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* =====================================================================
          TOOL 6: CRYPTOGRAPHICALLY SECURE PASSWORD GENERATOR (CSPRNG)
      ====================================================================== */}
      <section className="pwd-lab-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500/25 to-purple-500/25 border border-sky-400/40 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-white">6. مولّد كلمات المرور التشفيري</h2>
              <p className="text-xs text-slate-400">
                يستخدم مولّد العشوائية التشفيري الآمن في جهازك (<span className="font-mono text-sky-300">Web Crypto CSPRNG</span>) دون تحيّز رياضي.
              </p>
            </div>
          </div>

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
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                genMode === 'random' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              عشوائية فائقة القوة
            </button>
            <button
              type="button"
              onClick={() => {
                setGenMode('passphrase');
                setGeneratedPassword(generateCryptoPassphrase(4));
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                genMode === 'passphrase' ? 'bg-purple-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              عبارة مرور سهلة التذكر
            </button>
          </div>
        </div>

        {/* Generated Output Display */}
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
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-sky-500/20 border border-sky-400/45 text-sky-100 hover:bg-sky-500/30 transition-colors"
            >
              {copiedGen ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
              <span>{copiedGen ? 'تم النسخ' : 'نسخ'}</span>
            </button>
            <button
              type="button"
              onClick={handleGenerateNew}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:brightness-110 transition-all"
            >
              <RefreshCw className="w-4 h-4" />
              <span>توليد جديد</span>
            </button>
            <button
              type="button"
              onClick={handleTestGeneratedInLab}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>اختبارها في المختبر</span>
            </button>
          </div>
        </div>

        {/* Generator Controls (Random Mode) */}
        {genMode === 'random' && (
          <div className="grid md:grid-cols-12 gap-4 items-center pt-1">
            <div className="md:col-span-5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                <span>طول كلمة المرور:</span>
                <span className="font-mono text-sky-300 text-sm">{genLength} خانة</span>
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
              <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                <span>12</span>
                <span>18 (موصى به)</span>
                <span>32</span>
              </div>
            </div>

            <div className="md:col-span-7 flex flex-wrap gap-2.5 text-xs">
              {[
                { key: 'uppercase', label: 'أحرف كبيرة (A-Z)', val: genUpper, set: setGenUpper },
                { key: 'lowercase', label: 'أحرف صغيرة (a-z)', val: genLower, set: setGenLower },
                { key: 'numbers', label: 'أرقام (0-9)', val: genNumbers, set: setGenNumbers },
                { key: 'symbols', label: 'رموز خاصة (!@#)', val: genSymbols, set: setGenSymbols },
                { key: 'excludeAmbiguous', label: 'استبعاد المتشابهة (0O1l)', val: genExcludeAmbiguous, set: setGenExcludeAmbiguous }
              ].map((opt) => (
                <label
                  key={opt.key}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${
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
                      const nextCfg = {
                        length: genLength,
                        uppercase: genUpper,
                        lowercase: genLower,
                        numbers: genNumbers,
                        symbols: genSymbols,
                        excludeAmbiguous: genExcludeAmbiguous,
                        [opt.key]: nextVal
                      };
                      setGeneratedPassword(generateCryptoPassword(nextCfg));
                      setCopiedGen(false);
                    }}
                    className="accent-sky-400"
                  />
                  <span className="font-semibold">{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          PRO MODE TECHNICAL TELEMETRY PANEL (Visible Only in Pro Mode)
      ====================================================================== */}
      {mode === 'pro' && (
        <section className="pwd-lab-card rounded-2xl p-5 sm:p-6 space-y-5 border-purple-400/35">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/40 flex items-center justify-center">
                <Cpu className="w-5 h-5 text-purple-300" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg text-white">التحليل التقني المتقدم (وضع المحترفين)</h2>
                <p className="text-xs text-slate-400">
                  مقاييس محرك <span className="font-mono text-purple-300">zxcvbn</span> والإنتروبيا وتفاصيل بروتوكول <span className="font-mono text-sky-300">HIBP k-Anonymity</span>.
                </p>
              </div>
            </div>
          </div>

          {!analysis ? (
            <div className="text-xs text-slate-400 rounded-xl border border-slate-600/30 bg-[#050918]/70 p-4">
              أدخل كلمة مرور لعرض المقاييس التقنية الكاملة (zxcvbn score, guesses, log10, entropy bits, token structure, HIBP prefix).
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#060B1D]/90 border border-slate-500/20 p-3.5">
                  <div className="text-[11px] text-slate-400">zxcvbn Score</div>
                  <div className="font-mono text-xl font-extrabold text-sky-300 mt-1" dir="ltr">
                    {analysis.zxcvbnScore} / 4
                  </div>
                </div>
                <div className="rounded-xl bg-[#060B1D]/90 border border-slate-500/20 p-3.5">
                  <div className="text-[11px] text-slate-400">Estimated Guesses (log10)</div>
                  <div className="font-mono text-xl font-extrabold text-purple-300 mt-1" dir="ltr">
                    10^{analysis.guessesLog10}
                  </div>
                </div>
                <div className="rounded-xl bg-[#060B1D]/90 border border-slate-500/20 p-3.5">
                  <div className="text-[11px] text-slate-400">Effective / Charset Entropy</div>
                  <div className="font-mono text-base sm:text-lg font-extrabold text-white mt-1" dir="ltr">
                    {analysis.effectiveEntropyBits} / {analysis.charsetEntropyBits} bits
                  </div>
                </div>
                <div className="rounded-xl bg-[#060B1D]/90 border border-slate-500/20 p-3.5">
                  <div className="text-[11px] text-slate-400">HIBP k-Anonymity Prefix</div>
                  <div className="font-mono text-base sm:text-lg font-extrabold text-emerald-300 mt-1" dir="ltr">
                    {breachState.prefix ? `${breachState.prefix}*****` : 'Not queried'}
                  </div>
                </div>
              </div>

              {/* Structural Token Breakdown (Sanitized: NEVER echoes raw characters) */}
              {analysis.proTokens.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-500/20">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-900/90 text-slate-300 border-b border-slate-500/20">
                      <tr>
                        <th className="text-start py-2.5 px-3">#</th>
                        <th className="text-start py-2.5 px-3">نوع المقطع (Pattern)</th>
                        <th className="text-start py-2.5 px-3">القاموس (Dictionary)</th>
                        <th className="text-start py-2.5 px-3">طول المقطع</th>
                        <th className="text-start py-2.5 px-3">التخمينات المقدّرة (log10)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/40 bg-[#050918]/80 font-mono">
                      {analysis.proTokens.map((tok) => (
                        <tr key={tok.index}>
                          <td className="py-2.5 px-3 text-slate-400">{tok.index}</td>
                          <td className="py-2.5 px-3 text-sky-300 font-bold">{tok.pattern}</td>
                          <td className="py-2.5 px-3 text-purple-200">{tok.dictionaryName || '—'}</td>
                          <td className="py-2.5 px-3 text-white" dir="ltr">{tok.length} chars</td>
                          <td className="py-2.5 px-3 text-amber-300" dir="ltr">
                            {tok.guesses.toLocaleString('en-US')} (10^{tok.guessesLog10})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

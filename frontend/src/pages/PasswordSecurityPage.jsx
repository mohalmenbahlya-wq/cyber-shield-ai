import React, { useState } from 'react';
import { KeyRound, Eye, EyeOff, CheckCircle2, XCircle, RefreshCw, FileDown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import { SimulatedBadge } from '../components/SimulatedBadge';
import { downloadJsonReport } from '../utils/downloadReport';

export function PasswordSecurityPage() {
  const { lang, t } = useApp();
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [analysis, setAnalysis] = useState(null);

  const analyze = async (val) => {
    setPassword(val);
    if (!val) {
      setAnalysis(null);
      return;
    }
    try {
      const res = await apiPost('/password/analyze', { password: val });
      setAnalysis(res);
    } catch {
      setAnalysis(null);
    }
  };

  const generateStrongPassphrase = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_';
    const arr = new Uint32Array(18);
    window.crypto.getRandomValues(arr);
    const pwd = Array.from(arr, (x) => chars[x % chars.length]).join('');
    analyze(pwd);
  };

  const barColor =
    analysis?.strength === 'strong'
      ? 'bg-emerald-500'
      : analysis?.strength === 'moderate'
      ? 'bg-amber-500'
      : 'bg-rose-500';

  const checkLabels = [
    { key: 'minLength12', en: 'At least 12 characters', ar: '12 خانة على الأقل' },
    { key: 'hasUpper', en: 'Uppercase letters (A-Z)', ar: 'أحرف كبيرة (A-Z)' },
    { key: 'hasLower', en: 'Lowercase letters (a-z)', ar: 'أحرف صغيرة (a-z)' },
    { key: 'hasDigit', en: 'Numeric digits (0-9)', ar: 'أرقام (0-9)' },
    { key: 'hasSymbol', en: 'Special symbols (!@#$...)', ar: 'رموز خاصة (!@#$...)' },
    { key: 'noCommonPattern', en: 'No obvious common dictionary pattern', ar: 'خالٍ من الأنماط الشائعة الواضحة' }
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
            <KeyRound className="w-7 h-7 text-cyan-400" />
            <span>{t.nav.passwordSecurity}</span>
          </h1>
          <SimulatedBadge label={lang === 'ar' ? 'حساب عشوائية حقيقي + فحص تسريب محاكى' : 'REAL ENTROPY + SIMULATED BREACH CHECK'} />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          {lang === 'ar'
            ? 'تحليل رياضي محلي لقوة كلمة المرور وزمن التخمين (لا يتم حفظ أو تخزين أي كلمة مرور).'
            : 'Local mathematical entropy and crack-time estimation. Submitted passwords are never stored or logged.'}
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 glass-panel rounded-2xl p-6 space-y-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-cyan-300/80">
            {lang === 'ar' ? 'أدخل كلمة مرور لاختبارها محلياً' : 'Test Password Strength'}
          </label>
          <div className="relative flex items-center">
            <input
              type={visible ? 'text' : 'password'}
              value={password}
              onChange={(e) => analyze(e.target.value)}
              placeholder={lang === 'ar' ? 'اكتب كلمة مرور تجريبية هنا...' : 'Type a sample password to evaluate...'}
              className="w-full px-4 py-3 pe-12 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/25 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
              dir="ltr"
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              className="absolute end-3 text-slate-400 hover:text-cyan-400"
              aria-label="Toggle visibility"
            >
              {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={generateStrongPassphrase}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs sm:text-sm font-semibold hover:brightness-110"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{lang === 'ar' ? 'توليد كلمة مرور عشوائية قوية (18 خانة)' : 'Generate 18-Char Crypto Random Password'}</span>
            </button>
            {analysis && (
              <button
                type="button"
                onClick={() => downloadJsonReport('password-entropy-report', { ...analysis, note: 'Password never recorded' })}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-cyan-400/35 text-xs sm:text-sm font-semibold hover:bg-cyan-500/10"
              >
                <FileDown className="w-4 h-4 text-cyan-400" />
                <span>{lang === 'ar' ? 'تصدير التقرير' : 'Download Report'}</span>
              </button>
            )}
          </div>

          {analysis && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>
                  {lang === 'ar' ? 'القوة:' : 'Strength:'}{' '}
                  <span className="uppercase text-cyan-500">{analysis.strength}</span>
                </span>
                <span className="font-mono">{analysis.score}/100</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-navy-900 overflow-hidden">
                <div className={`h-full transition-all duration-300 ${barColor}`} style={{ width: `${analysis.score}%` }} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs pt-2">
                <div className="rounded-xl bg-slate-100 dark:bg-white/5 p-3">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'الإنتروبيا' : 'Entropy'}</div>
                  <div className="font-mono font-bold text-base mt-0.5">{analysis.entropyBits} bits</div>
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-white/5 p-3">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'تقدير زمن الكسر' : 'Est. Offline Crack'}</div>
                  <div className="font-mono font-bold text-base mt-0.5">{analysis.crackEstimate[lang]}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 glass-panel rounded-2xl p-6 space-y-3">
          <h2 className="font-display font-bold text-lg">
            {lang === 'ar' ? 'معايير جودة كلمة المرور' : 'Password Hygiene Checklist'}
          </h2>
          {checkLabels.map((item) => {
            const passed = Boolean(analysis?.checks?.[item.key]);
            return (
              <div key={item.key} className="flex items-center gap-3 p-3 rounded-xl bg-slate-100/70 dark:bg-white/5 text-xs sm:text-sm">
                {passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span>{item[lang]}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

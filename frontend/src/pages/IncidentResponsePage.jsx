import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  MailWarning,
  UserX,
  Bug,
  FileWarning,
  Smartphone,
  Sparkles,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Circle,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Info,
  FileDown,
  ArrowUpRight,
  RotateCcw
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import { downloadJsonReport, downloadTextReport } from '../utils/downloadReport';

const PROBLEM_OPTIONS = [
  {
    id: 'suspicious_link',
    icon: MailWarning,
    accent: 'from-sky-500/20 to-cyan-500/10 border-cyan-400/40 text-cyan-300',
    title: { ar: 'رابط أو رسالة مشبوهة', en: 'Suspicious Link or Message' },
    subtitle: {
      ar: 'وصلك رابط غريب أو رسالة تطلب بياناتك أو تبدو احتيالية',
      en: 'Received a strange link, SMS, or message asking for your info'
    },
    questions: [
      {
        key: 'clicked',
        label: { ar: 'هل ضغطت على الرابط أو فتحت المرفق؟', en: 'Did you click the link or open the attachment?' },
        options: [
          { value: 'yes', label: { ar: 'نعم، فتحته', en: 'Yes, I opened it' } },
          { value: 'no', label: { ar: 'لا، لم أفتحه', en: 'No, I did not open it' } }
        ]
      },
      {
        key: 'enteredData',
        label: { ar: 'هل كتبت كلمة المرور أو معلومات بطاقتك في الصفحة؟', en: 'Did you type your password or card details?' },
        options: [
          { value: 'yes', label: { ar: 'نعم، أدخلت بياناتي', en: 'Yes, I entered details' } },
          { value: 'no', label: { ar: 'لا، لم أكتب شيئاً', en: 'No, I typed nothing' } }
        ]
      },
      {
        key: 'downloaded',
        label: { ar: 'هل نزل ملف أو تطبيق على جهازك من الرابط؟', en: 'Was any file or app downloaded from the link?' },
        options: [
          { value: 'yes', label: { ar: 'نعم', en: 'Yes' } },
          { value: 'no', label: { ar: 'لا', en: 'No' } }
        ]
      }
    ]
  },
  {
    id: 'hacked_account',
    icon: UserX,
    accent: 'from-rose-500/20 to-orange-500/10 border-rose-400/40 text-rose-300',
    title: { ar: 'حساب مخترق', en: 'Hacked Account' },
    subtitle: {
      ar: 'دخول شخص غريب لحسابك أو تغيّر كلمة المرور أو إرسال رسائل باسمك',
      en: 'Someone entered your account, changed password, or messaged friends'
    },
    questions: [
      {
        key: 'canAccess',
        label: { ar: 'هل ما زلت تستطيع الدخول إلى حسابك الآن؟', en: 'Can you still log in to your account right now?' },
        options: [
          { value: 'yes', label: { ar: 'نعم، ما زلت داخل الحساب', en: 'Yes, I still have access' } },
          { value: 'no', label: { ar: 'لا، تم إخراجي منه', en: 'No, I am locked out' } }
        ]
      },
      {
        key: 'reusedPassword',
        label: { ar: 'هل تستخدم نفس كلمة المرور في حسابات أخرى؟', en: 'Do you use this same password on other accounts?' },
        options: [
          { value: 'yes', label: { ar: 'نعم', en: 'Yes' } },
          { value: 'no', label: { ar: 'لا', en: 'No' } }
        ]
      },
      {
        key: 'noticedChanges',
        label: { ar: 'هل أُرسلت رسائل من حسابك لأصدقائك أو تغيّر بريدك/رقمك؟', en: 'Were messages sent to friends or recovery info changed?' },
        options: [
          { value: 'yes', label: { ar: 'نعم، لاحظت ذلك', en: 'Yes, I noticed changes' } },
          { value: 'no', label: { ar: 'لا', en: 'No' } }
        ]
      }
    ]
  },
  {
    id: 'malware_virus',
    icon: Bug,
    accent: 'from-amber-500/20 to-orange-500/10 border-amber-400/40 text-amber-300',
    title: { ar: 'فيروس أو برنامج ضار', en: 'Virus or Harmful App' },
    subtitle: {
      ar: 'تثبيت ملف مشبوه، إعلانات مزعجة، أو رسالة تطلب مالاً لفتح ملفاتك',
      en: 'Suspicious download, pop-ups, or a message locking your files'
    },
    questions: [
      {
        key: 'deviceType',
        label: { ar: 'على أي جهاز ظهرت المشكلة؟', en: 'Which device is affected?' },
        options: [
          { value: 'android', label: { ar: 'هاتف أندرويد', en: 'Android Phone' } },
          { value: 'iphone', label: { ar: 'آيفون', en: 'iPhone' } },
          { value: 'windows', label: { ar: 'كمبيوتر (ويندوز)', en: 'Computer (Windows)' } }
        ]
      },
      {
        key: 'ransomware',
        label: { ar: 'هل ظهرت رسالة تطلب مالاً لفك قفل ملفاتك؟', en: 'Is a message demanding money to unlock your files?' },
        options: [
          { value: 'yes', label: { ar: 'نعم', en: 'Yes' } },
          { value: 'no', label: { ar: 'لا', en: 'No' } }
        ]
      },
      {
        key: 'sideloaded',
        label: { ar: 'هل حمّلت تطبيقاً أو ملفاً من خارج المتجر الرسمي مؤخراً؟', en: 'Did you install an app or file from outside the official store?' },
        options: [
          { value: 'yes', label: { ar: 'نعم', en: 'Yes' } },
          { value: 'no', label: { ar: 'لا', en: 'No' } }
        ]
      }
    ]
  },
  {
    id: 'data_leak',
    icon: FileWarning,
    accent: 'from-purple-500/20 to-pink-500/10 border-purple-400/40 text-purple-300',
    title: { ar: 'تسريب معلومات شخصية', en: 'Personal Information Leak' },
    subtitle: {
      ar: 'انكشاف صورك أو رقمك أو كلمة مرورك أو معلومات بطاقتك البنكية',
      en: 'Your passwords, bank card, photos, or personal info were exposed'
    },
    questions: [
      {
        key: 'leakType',
        label: { ar: 'ما نوع المعلومات التي تعتقد أنها تسرّبت؟', en: 'What kind of information was exposed?' },
        options: [
          { value: 'passwords', label: { ar: 'كلمات مرور وحسابات', en: 'Passwords & Accounts' } },
          { value: 'financial', label: { ar: 'بطاقة بنكية أو مالية', en: 'Bank / Financial Card' } },
          { value: 'personal', label: { ar: 'صور أو هوية أو رقم هاتف', en: 'Photos, ID, or Phone' } }
        ]
      },
      {
        key: 'extortion',
        label: { ar: 'هل يتواصل معك شخص يهددك أو يبتزك بهذه المعلومات؟', en: 'Is someone threatening or blackmailing you with it?' },
        options: [
          { value: 'yes', label: { ar: 'نعم، يوجد ابتزاز', en: 'Yes, extortion/threats' } },
          { value: 'no', label: { ar: 'لا', en: 'No' } }
        ]
      }
    ]
  },
  {
    id: 'weird_device',
    icon: Smartphone,
    accent: 'from-emerald-500/20 to-teal-500/10 border-emerald-400/40 text-emerald-300',
    title: { ar: 'نشاط غريب على الجهاز', en: 'Strange Activity on Device' },
    subtitle: {
      ar: 'بطارية تنفد بسرعة، حرارة غير عادية، تطبيقات مجهولة أو شك بمراقبة الجهاز',
      en: 'Fast battery drain, overheating, unknown apps, or suspected monitoring'
    },
    questions: [
      {
        key: 'symptom',
        label: { ar: 'ما أكثر شيء لاحظته على الجهاز؟', en: 'What did you notice most on the device?' },
        options: [
          { value: 'battery', label: { ar: 'سخونة ونفاد بطارية سريع', en: 'Overheating & battery drain' } },
          { value: 'unknown_apps', label: { ar: 'تطبيقات أو رسائل غريبة', en: 'Unfamiliar apps or messages' } },
          { value: 'camera_mic', label: { ar: 'عمل الكاميرا أو الميكروفون أو بطء شديد', en: 'Camera/mic light or severe lag' } }
        ]
      },
      {
        key: 'gaveDeviceOrApp',
        label: { ar: 'هل أمسك شخص آخر جهازك مؤخراً أو ثبّتّ تطبيقاً من رابط خارجي؟', en: 'Did someone else hold your device or install an outside app?' },
        options: [
          { value: 'yes', label: { ar: 'نعم', en: 'Yes' } },
          { value: 'no', label: { ar: 'لا', en: 'No' } }
        ]
      },
      {
        key: 'deviceKind',
        label: { ar: 'ما نوع الجهاز؟', en: 'What type of device is it?' },
        options: [
          { value: 'phone', label: { ar: 'هاتف ذكي', en: 'Smartphone' } },
          { value: 'computer', label: { ar: 'حاسوب', en: 'Computer' } }
        ]
      }
    ]
  }
];

const PRIORITY_BADGES = {
  urgent: {
    ar: 'أولوية قصوى — الآن',
    en: 'Urgent — Do Now',
    cls: 'border-rose-500/45 bg-rose-500/15 text-rose-400 dark:text-rose-200'
  },
  high: {
    ar: 'مهم جداً',
    en: 'High Priority',
    cls: 'border-amber-500/45 bg-amber-500/15 text-amber-600 dark:text-amber-200'
  },
  recommended: {
    ar: 'مهم للوقاية والمتابعة',
    en: 'Recommended Next',
    cls: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-600 dark:text-cyan-200'
  }
};

const STATUS_OPTIONS = [
  {
    value: 'not_started',
    label: { ar: 'لم تنفذ', en: 'Not Done' },
    icon: Circle,
    activeCls: 'border-slate-400/50 bg-slate-500/20 text-slate-700 dark:text-slate-200'
  },
  {
    value: 'in_progress',
    label: { ar: 'قيد التنفيذ', en: 'In Progress' },
    icon: Clock,
    activeCls: 'border-amber-400/60 bg-amber-500/20 text-amber-700 dark:text-amber-200'
  },
  {
    value: 'completed',
    label: { ar: 'مكتملة', en: 'Completed' },
    icon: CheckCircle2,
    activeCls: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-700 dark:text-emerald-200'
  }
];

export function IncidentResponsePage() {
  const { lang } = useApp();
  const [selectedProblemId, setSelectedProblemId] = useState(null);
  const [answers, setAnswers] = useState({});
  const [extraNote, setExtraNote] = useState('');
  const [result, setResult] = useState(null);
  const [stepStatuses, setStepStatuses] = useState({});
  const [showSpecialist, setShowSpecialist] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const selectedProblem = useMemo(
    () => PROBLEM_OPTIONS.find((p) => p.id === selectedProblemId) || null,
    [selectedProblemId]
  );

  const handleSelectProblem = (problemId) => {
    setSelectedProblemId(problemId);
    setAnswers({});
    setExtraNote('');
    setResult(null);
    setStepStatuses({});
    setShowSpecialist(false);
    setError('');
  };

  const handleAnswer = (key, value) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  };

  const handleGetHelp = async (e) => {
    e?.preventDefault();
    if (!selectedProblemId) return;
    setError('');
    setLoading(true);
    try {
      const res = await apiPost('/tools/incident-assistant', {
        incidentType: selectedProblemId,
        answers,
        question: extraNote.trim(),
        lang
      });
      setResult(res);
      const initialStatuses = {};
      (res.steps || []).forEach((s) => {
        initialStatuses[s.id] = 'not_started';
      });
      setStepStatuses(initialStatuses);
      setShowSpecialist(false);
    } catch (err) {
      setError(
        err.message ||
          (lang === 'ar' ? 'تعذر إنشاء خطة الحماية، حاول مرة أخرى.' : 'Could not build your protection plan. Please try again.')
      );
    } finally {
      setLoading(false);
    }
  };

  const progressStats = useMemo(() => {
    const steps = result?.steps || [];
    const total = steps.length;
    if (!total) return { total: 0, completed: 0, inProgress: 0, pending: 0, percent: 0 };
    let completed = 0;
    let inProgress = 0;
    for (const s of steps) {
      const st = stepStatuses[s.id] || 'not_started';
      if (st === 'completed') completed += 1;
      else if (st === 'in_progress') inProgress += 1;
    }
    return {
      total,
      completed,
      inProgress,
      pending: total - completed - inProgress,
      percent: Math.round((completed / total) * 100)
    };
  }, [result, stepStatuses]);

  const exportPlanText = () => {
    if (!result) return;
    const statusLabel = (id) => {
      const val = stepStatuses[id] || 'not_started';
      const opt = STATUS_OPTIONS.find((o) => o.value === val);
      return opt ? opt.label[lang] : val;
    };
    const lines = [
      `# CYBER SHIELD AI — ${result.title[lang]}`,
      `- ${lang === 'ar' ? 'التاريخ' : 'Date'}: ${new Date(result.generatedAt).toLocaleString(lang === 'ar' ? 'ar-IQ' : 'en-US')}`,
      '',
      result.honestyNotice?.[lang] || '',
      '',
      ...(result.steps || []).map(
        (s) =>
          `${s.stepNumber}. [${statusLabel(s.id)}] ${s.title[lang]}\n   - ${lang === 'ar' ? 'ماذا تفعل' : 'What to do'}: ${s.whatToDo[lang]}\n   - ${lang === 'ar' ? 'لماذا' : 'Why'}: ${s.whyItMatters[lang]}`
      )
    ].join('\n');
    downloadTextReport(`cyber-shield-plan-${result.incidentType}.txt`, lines);
  };

  return (
    <div className="space-y-6">
      {/* Friendly Plain-Language Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
            <ShieldCheck className="w-7 h-7 text-cyan-400" />
            <span>{lang === 'ar' ? 'مساعد الاستجابة للحوادث' : 'Personal Security Helper'}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl">
            {lang === 'ar'
              ? 'اختر المشكلة التي تواجهها الآن، أجب عن أسئلة بسيطة، وسنعطيك خطوات واضحة ومرتّبة لحماية نفسك وجهازك بسهولة.'
              : 'Pick what happened, answer a few easy questions, and get a calm, numbered step-by-step plan to protect yourself.'}
          </p>
        </div>

        {selectedProblemId && (
          <button
            type="button"
            onClick={() => handleSelectProblem(null)}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-cyan-400/25 bg-white/70 dark:bg-white/5 text-xs font-semibold hover:border-cyan-400 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
            <span>{lang === 'ar' ? 'اختيار مشكلة أخرى' : 'Start Over'}</span>
          </button>
        )}
      </div>

      {/* STEP 1: Choose Problem Type (5 Simple Visual Cards) */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-cyan-200">
          <span className="w-6 h-6 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-500 dark:text-cyan-300 text-xs font-mono flex items-center justify-center">
            1
          </span>
          <span>{lang === 'ar' ? 'ما هي المشكلة التي تواجهها الآن؟' : 'What problem are you facing right now?'}</span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {PROBLEM_OPTIONS.map((item) => {
            const Icon = item.icon;
            const isSelected = selectedProblemId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectProblem(item.id)}
                className={`text-start rounded-2xl p-4 border transition-all duration-200 flex flex-col justify-between gap-3 ${
                  isSelected
                    ? `bg-gradient-to-br ${item.accent} shadow-glow ring-2 ring-cyan-400/50 scale-[1.01]`
                    : 'glass-panel border-slate-200/80 dark:border-white/10 hover:border-cyan-400/40 hover:bg-white/80 dark:hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center border ${
                      isSelected
                        ? 'bg-white/15 border-white/25 text-white'
                        : 'bg-navy-900/90 border-cyan-400/25 text-cyan-400'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  {isSelected && <CheckCircle2 className="w-5 h-5 text-cyan-300" />}
                </div>
                <div>
                  <div className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                    {item.title[lang]}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {item.subtitle[lang]}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* STEP 2: Simple Tailored Questions */}
      {selectedProblem && (
        <form onSubmit={handleGetHelp} className="hybrid-navy-surface rounded-3xl p-5 sm:p-7 space-y-5 border border-cyan-400/25">
          <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-white">
            <span className="w-6 h-6 rounded-full bg-cyan-500/25 border border-cyan-400/50 text-cyan-300 text-xs font-mono flex items-center justify-center">
              2
            </span>
            <span>
              {lang === 'ar'
                ? `أسئلة بسيطة حول: ${selectedProblem.title.ar}`
                : `Quick questions about: ${selectedProblem.title.en}`}
            </span>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {selectedProblem.questions.map((q) => (
              <div key={q.key} className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
                <div className="text-xs sm:text-sm font-semibold text-slate-100 leading-relaxed flex items-start gap-2">
                  <HelpCircle className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <span>{q.label[lang]}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {q.options.map((opt) => {
                    const active = answers[q.key] === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleAnswer(q.key, opt.value)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                          active
                            ? 'bg-gradient-to-r from-blue-600 to-cyan-500 border-cyan-300/60 text-white shadow-glow'
                            : 'bg-white/5 border-white/15 text-slate-200 hover:border-cyan-400/40 hover:bg-white/10'
                        }`}
                      >
                        {opt.label[lang]}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Optional plain-language note */}
          <div className="space-y-1.5">
            <label htmlFor="incident-note" className="block text-xs text-slate-300">
              {lang === 'ar'
                ? 'هل تريد إضافة أي تفاصيل أخرى بكلماتك العادية؟ (اختياري)'
                : 'Anything else you want to add in your own words? (Optional)'}
            </label>
            <input
              id="incident-note"
              type="text"
              value={extraNote}
              onChange={(e) => setExtraNote(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'مثال: وصلتني رسالة من رقم غريب على واتساب...'
                  : 'e.g. I got a strange message on WhatsApp...'
              }
              className="w-full px-4 py-3 rounded-xl bg-white/10 border border-cyan-400/25 text-white placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400/50"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-300/85">
              {lang === 'ar'
                ? 'لا تحتاج خبرة تقنية — سنرتّب لك الخطوات من الأهم فالأهم مع شرح مبسّط.'
                : 'No technical background needed — we will sort the exact actions by priority.'}
            </p>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold text-sm shadow-glow hover:brightness-110 disabled:opacity-60 transition-all"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>
                {loading
                  ? lang === 'ar'
                    ? 'جاري تجهيز خطة الحماية...'
                    : 'Building your plan...'
                  : lang === 'ar'
                    ? 'احصل على المساعدة وخطة الحماية'
                    : 'Get My Protection Plan'}
              </span>
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs sm:text-sm text-rose-200">
              {error}
            </div>
          )}
        </form>
      )}

      {/* STEP 3: Clear Numbered Action Plan */}
      {result && (
        <div className="space-y-5">
          {/* Reassurance + Progress Bar Card */}
          <div className="glass-panel rounded-3xl p-5 sm:p-6 border border-cyan-400/25 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-cyan-500 dark:text-cyan-300">
                  {lang === 'ar' ? 'خطتك العملية خطوة بخطوة' : 'Your Practical Step-by-Step Plan'}
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  {result.title[lang]}
                </h2>
                {result.reassurance?.[lang] && (
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {result.reassurance[lang]}
                  </p>
                )}
              </div>

              {/* Progress Summary Pill */}
              <div className="shrink-0 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 p-4 min-w-[220px] space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{lang === 'ar' ? 'تقدّم تنفيذ الخطة' : 'Plan Progress'}</span>
                  <span className="font-mono text-cyan-600 dark:text-cyan-300">
                    {progressStats.completed}/{progressStats.total} ({progressStats.percent}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400 transition-all duration-300"
                    style={{ width: `${progressStats.percent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{lang === 'ar' ? `مكتملة: ${progressStats.completed}` : `Done: ${progressStats.completed}`}</span>
                  <span>{lang === 'ar' ? `قيد التنفيذ: ${progressStats.inProgress}` : `Doing: ${progressStats.inProgress}`}</span>
                  <span>{lang === 'ar' ? `لم تنفذ: ${progressStats.pending}` : `Left: ${progressStats.pending}`}</span>
                </div>
              </div>
            </div>

            {result.aiNarrative && (
              <div className="rounded-2xl bg-cyan-500/10 border border-cyan-400/25 px-4 py-3 text-xs sm:text-sm text-slate-800 dark:text-cyan-100 leading-relaxed">
                {result.aiNarrative}
              </div>
            )}

            {/* Honest Scope Notice (Requirement #10) */}
            <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-500 dark:text-amber-300" />
              <span>{result.honestyNotice?.[lang]}</span>
            </div>
          </div>

          {/* Numbered Steps List */}
          <div className="space-y-4">
            {(result.steps || []).map((step) => {
              const currentStatus = stepStatuses[step.id] || 'not_started';
              const priorityMeta = PRIORITY_BADGES[step.priority] || PRIORITY_BADGES.recommended;
              const isCompleted = currentStatus === 'completed';

              return (
                <div
                  key={step.id}
                  className={`rounded-3xl border p-5 sm:p-6 transition-all ${
                    step.isFirstUrgent
                      ? 'bg-gradient-to-br from-rose-500/12 via-[#091533]/95 to-[#061028] border-rose-400/50 shadow-[0_0_30px_rgba(244,63,94,0.16)]'
                      : isCompleted
                        ? 'glass-panel border-emerald-500/40 opacity-85'
                        : 'glass-panel border-slate-200/80 dark:border-white/10'
                  }`}
                >
                  {/* First Urgent Action Highlight Banner */}
                  {step.isFirstUrgent && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500 text-white text-[11px] font-bold mb-3 shadow">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'أول إجراء ضروري — ابدأ بهذه الخطوة فوراً' : 'FIRST ESSENTIAL ACTION — START HERE NOW'}</span>
                    </div>
                  )}

                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 flex-1">
                      {/* Big Step Number Circle */}
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center font-display font-extrabold text-lg shrink-0 ${
                          step.isFirstUrgent
                            ? 'bg-rose-500 text-white shadow-lg'
                            : isCompleted
                              ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-400'
                              : 'bg-cyan-500/15 border border-cyan-400/35 text-cyan-500 dark:text-cyan-300'
                        }`}
                      >
                        {step.stepNumber}
                      </div>

                      <div className="space-y-3 flex-1">
                        <div className="flex items-center flex-wrap gap-2">
                          <h3
                            className={`font-display text-base sm:text-lg font-bold ${
                              step.isFirstUrgent
                                ? 'text-white'
                                : 'text-slate-900 dark:text-white'
                            } ${isCompleted ? 'line-through opacity-75' : ''}`}
                          >
                            {step.title[lang]}
                          </h3>
                          {!step.isFirstUrgent && (
                            <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${priorityMeta.cls}`}>
                              {priorityMeta[lang]}
                            </span>
                          )}
                        </div>

                        {/* What To Do */}
                        <div
                          className={`rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed ${
                            step.isFirstUrgent
                              ? 'bg-white/10 text-slate-100 border border-white/15'
                              : 'bg-slate-100/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-white/10'
                          }`}
                        >
                          <div className="font-bold text-[11px] uppercase tracking-wide text-cyan-500 dark:text-cyan-300 mb-1">
                            {lang === 'ar' ? 'ماذا تفعل؟' : 'What to do:'}
                          </div>
                          {step.whatToDo[lang]}
                        </div>

                        {/* Why It Matters */}
                        <div
                          className={`text-xs sm:text-sm leading-relaxed flex items-start gap-2 ${
                            step.isFirstUrgent ? 'text-rose-100/90' : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <span>
                            <strong className={step.isFirstUrgent ? 'text-white' : 'text-slate-800 dark:text-slate-100'}>
                              {lang === 'ar' ? 'لماذا هذه الخطوة مهمة؟ ' : 'Why this helps: '}
                            </strong>
                            {step.whyItMatters[lang]}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 3-State Follow-up Tracker */}
                    <div className="shrink-0 flex flex-col gap-1.5 lg:min-w-[240px]">
                      <div
                        className={`text-[11px] font-semibold ${
                          step.isFirstUrgent ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {lang === 'ar' ? 'حالة هذه الخطوة:' : 'Step Status:'}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {STATUS_OPTIONS.map((opt) => {
                          const Icon = opt.icon;
                          const active = currentStatus === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setStepStatuses((prev) => ({ ...prev, [step.id]: opt.value }))}
                              className={`px-2 py-2 rounded-xl border text-[11px] font-semibold flex flex-col items-center justify-center gap-1 transition-all ${
                                active
                                  ? opt.activeCls
                                  : step.isFirstUrgent
                                    ? 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                                    : 'border-slate-200 dark:border-white/10 bg-white/40 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 hover:border-cyan-400/35'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span className="text-center leading-tight">{opt.label[lang]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Optional Collapsible Specialist Technical Details (Hidden by default — Requirement #7) */}
          <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowSpecialist((s) => !s)}
              className="w-full px-5 py-4 flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100/60 dark:hover:bg-white/[0.04] transition-colors"
            >
              <span>
                {lang === 'ar'
                  ? 'تفاصيل تقنية للمتخصصين وخيارات حفظ التقرير (اختياري)'
                  : 'Technical Details for Specialists & Report Export (Optional)'}
              </span>
              {showSpecialist ? <ChevronUp className="w-4 h-4 text-cyan-400" /> : <ChevronDown className="w-4 h-4 text-cyan-400" />}
            </button>

            {showSpecialist && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-4 text-xs">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-3.5 space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'ar' ? 'التصنيف التقني' : 'Technical Classification'}
                    </div>
                    <div className="font-mono font-semibold text-slate-800 dark:text-cyan-200">
                      {result.technical?.category}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-3.5 space-y-1">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'ar' ? 'أداة مساعدة مقترحة داخل المنصة' : 'Suggested Helper Tool'}
                    </div>
                    {result.technical?.recommendedTool && (
                      <Link
                        to={result.technical.recommendedTool.route}
                        className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-cyan-300 hover:underline"
                      >
                        <span>
                          {lang === 'ar'
                            ? result.technical.recommendedTool.labelAr
                            : result.technical.recommendedTool.labelEn}
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>

                {result.technical?.indicators?.length > 0 && (
                  <div className="rounded-xl bg-slate-900/90 text-slate-200 p-3.5 space-y-1.5 font-mono text-[11px]" dir="ltr">
                    {result.technical.indicators.map((ind, i) => (
                      <div key={i}>• {ind}</div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={exportPlanText}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-cyan-600 dark:text-cyan-200 font-semibold"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'حفظ الخطة (TXT)' : 'Save Plan (TXT)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadJsonReport(`incident-plan-${result.incidentType}`, result)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white/50 dark:bg-white/5 font-semibold"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>JSON</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

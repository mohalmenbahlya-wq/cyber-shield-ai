import zxcvbn from 'zxcvbn';
import { apiGet } from './api';

export const ARABIC_COMMON_WORDS = [
  'العراق', 'عراق', 'بغداد', 'البصرة', 'بصرة', 'بابل', 'الحلة', 'النجف', 'كربلاء',
  'الموصل', 'نينوى', 'أربيل', 'اربيل', 'كركوك', 'السليمانية', 'دهوك', 'الأنبار', 'ديالى', 'واسط', 'ذي قار', 'ميسان', 'المثنى',
  'محمد', 'علي', 'حسين', 'حسن', 'أحمد', 'احمد', 'عباس', 'مصطفى', 'مهيمن', 'قاسم', 'سلمان', 'عمر', 'عثمان', 'خالد', 'يوسف', 'إبراهيم', 'ابراهيم', 'عبدالله', 'حيدر', 'كرار', 'سجاد', 'مرتضى', 'زينب', 'فاطمة', 'مريم', 'نور', 'زهراء', 'سارة', 'آية',
  'الله', 'الحمدلله', 'سبحان', 'ماشاءالله', 'بسم', 'ياالله', 'ياعلي', 'ياحسين',
  'حبيبي', 'حبيبتي', 'عمري', 'قلبي', 'حياتي', 'روحي', 'ملكي', 'اميري', 'عشق', 'حب',
  'كلمة', 'المرور', 'سري', 'السري', 'مرور', 'حساب', 'مستخدم', 'مدير', 'دخول', 'شبكة', 'واي فاي', 'راوتر',
  'اسد', 'ذيب', 'صقر', 'نسر', 'قمر', 'شمس', 'وطني', 'موطني', 'المستقبل', 'جامعة', 'هندسة', 'سيبراني'
];

export const ARABIZI_COMMON_WORDS = [
  'iraq', 'iraqi', '3raq', 'baghdad', 'basra', 'basrah', 'babil', 'babylon', 'hilla', 'najaf', 'karbala', 'mosul', 'erbil', 'kirkuk',
  'mohammed', 'mohamed', 'muhammad', 'muhaimin', 'm7md', 'ahmad', 'ahmed', 'hussein', 'hussain', 'hassan', 'hasan', 'ali', '3li',
  'abbas', 'mustafa', 'haider', 'karrar', 'sajjad', 'murtadha', 'qasim', 'salman', 'omar', 'youssef', 'ibrahim', 'abdullah',
  'fatima', 'zainab', 'zahraa', 'mariam', 'maryam', 'noor', 'nour', 'sara', 'sarah',
  'allah', 'alhamdulillah', 'mashallah', 'inshallah', 'bismillah', 'yaali', 'yahussein',
  'habibi', 'habibti', '7abibi', 'omri', 'qalbi', 'hayati', 'rohi', 'malak', 'qamar', 'shams', 'asad', 'saqr',
  'salam', 'marhaba', 'shukran', 'yalla', 'watan', 'mawtini', 'mustaqbal', 'uomus', 'kalima', 'sirri'
];

const ARABIC_KEYBOARD_ROWS = ['ذضصثقفغعهخحجد', 'شسيبلاتنمكط', 'ئءؤرلاىةوزظ', '١٢٣٤٥٦٧٨٩٠'];
const LATIN_KEYBOARD_ROWS = [
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
  '1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik,9ol.0p;/',
  'qazwsxedcrfvtgbyhnujmikolp'
];
const ARABIC_ALPHABET = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const PASSPHRASE_WORDS = [
  'Cedar', 'Falcon', 'Nebula', 'Quartz', 'Horizon', 'Prism', 'Cobalt', 'Summit',
  'Atlas', 'Vortex', 'Saffron', 'Lantern', 'Orchid', 'Granite', 'Tempest', 'Zephyr',
  'Canyon', 'Beacon', 'Harbor', 'Glacier', 'Velvet', 'Compass', 'Meridian', 'Phoenix',
  'Solstice', 'Timber', 'Voyager', 'Cinder', 'Marble', 'Breeze', 'Citadel', 'Aurora',
  'Falconry', 'Tundra', 'Eclipse', 'Cascade', 'Anchor', 'Obsidian', 'Silver', 'Dynamo'
];

function normalizeArabicDigits(str) {
  return String(str || '').replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)));
}

function normalizeArabicLetters(str) {
  return String(str || '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F\u0670]/g, '');
}

function detectLatinKeyboardWalk(password) {
  const lower = String(password || '').toLowerCase();
  for (const row of LATIN_KEYBOARD_ROWS) {
    const rev = row.split('').reverse().join('');
    for (let i = 0; i <= lower.length - 4; i++) {
      const sub = lower.slice(i, i + 4);
      if (row.includes(sub) || rev.includes(sub)) return true;
    }
  }
  return false;
}

function detectArabicKeyboardWalk(password) {
  const cleaned = String(password || '');
  const found = [];
  for (const row of ARABIC_KEYBOARD_ROWS) {
    const rev = row.split('').reverse().join('');
    for (let len = 4; len <= Math.min(8, cleaned.length); len++) {
      for (let i = 0; i <= cleaned.length - len; i++) {
        const sub = cleaned.slice(i, i + len);
        if (row.includes(sub) || rev.includes(sub)) {
          found.push(sub);
          break;
        }
      }
      if (found.length > 0) break;
    }
  }
  return Array.from(new Set(found));
}

function detectArabicAlphabetSequence(password) {
  const norm = normalizeArabicLetters(password);
  const rev = ARABIC_ALPHABET.split('').reverse().join('');
  for (let i = 0; i <= norm.length - 4; i++) {
    const sub = norm.slice(i, i + 4);
    if (ARABIC_ALPHABET.includes(sub) || rev.includes(sub)) return sub;
  }
  return null;
}

export function detectArabicPatternsLocal(password) {
  const raw = String(password || '');
  const normAr = normalizeArabicLetters(raw);
  const lower = raw.toLowerCase();
  const hasArabicScript = /[\u0600-\u06FF]/.test(raw);
  const hasArabicIndicDigits = /[٠-٩]/.test(raw);

  const matchedArabicWords = ARABIC_COMMON_WORDS.filter((w) => {
    const nw = normalizeArabicLetters(w);
    return nw.length >= 3 && normAr.includes(nw);
  });

  const matchedArabiziWords = ARABIZI_COMMON_WORDS.filter((w) => w.length >= 3 && lower.includes(w));
  const arabicKeyboardWalks = detectArabicKeyboardWalk(raw);
  const arabicSeq = detectArabicAlphabetSequence(raw);
  const hasIraqiPhonePattern = /07[5789]\d{8}/.test(normalizeArabicDigits(raw));

  const findings = [];
  if (matchedArabicWords.length > 0) {
    findings.push({
      type: 'arabic_word',
      labelAr: 'كلمات أو أسماء عربية شائعة',
      detailAr: `تم رصد ${matchedArabicWords.length} كلمة/اسم عربي شائع يُستخدم بكثرة في قواميس التخمين العربية.`
    });
  }
  if (matchedArabiziWords.length > 0) {
    findings.push({
      type: 'arabizi_word',
      labelAr: 'كلمات عربية بحروف إنكليزية (عربيزي)',
      detailAr: `تم رصد ${matchedArabiziWords.length} مصطلح عربي مكتوب بالأحرف الإنكليزية (أسماء أشخاص أو مدن أو عبارات متداولة).`
    });
  }
  if (arabicKeyboardWalks.length > 0) {
    findings.push({
      type: 'arabic_keyboard',
      labelAr: 'تسلسل مفاتيح لوحة المفاتيح العربية',
      detailAr: 'تم رصد أحرف متجاورة على لوحة المفاتيح العربية (مثل ضصثق أو شسيب)، وهي من الأنماط السهلة للتخمين.'
    });
  }
  if (arabicSeq) {
    findings.push({
      type: 'arabic_sequence',
      labelAr: 'تسلسل أبجدي عربي',
      detailAr: 'تحتوي كلمة المرور على أحرف عربية مرتبة أبجدياً بشكل متتابع.'
    });
  }
  if (hasIraqiPhonePattern) {
    findings.push({
      type: 'iraqi_phone',
      labelAr: 'نمط يشبه رقم هاتف عراقي',
      detailAr: 'تم رصد أرقام تطابق صيغة رقم هاتف عراقي (077/078/075/079)، وهو سهل الاستنتاج جداً.'
    });
  }

  return {
    hasArabicScript,
    hasArabicIndicDigits,
    detected: findings.length > 0,
    matchedCount: findings.length,
    findings
  };
}

function formatDurationAr(seconds) {
  if (!Number.isFinite(seconds) || seconds < 1) return 'أقل من ثانية (فوري)';
  if (seconds < 60) return `${Math.round(seconds)} ثانية`;
  const minutes = seconds / 60;
  if (minutes < 60) return `${Math.round(minutes)} دقيقة`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)} ساعة`;
  const days = hours / 24;
  if (days < 30) return `${Math.round(days)} يوماً`;
  const months = days / 30;
  if (months < 12) return `${Math.round(months)} شهراً`;
  const years = days / 365.25;
  if (years < 100) return `${Math.round(years)} سنة`;
  if (years < 1000) return `أكثر من ${Math.floor(years / 100) * 100} سنة`;
  if (years < 1e6) return 'آلاف السنين';
  return 'قرون طويلة جداً (ملايين السنين)';
}

function classifyTimeSeverity(seconds) {
  if (seconds < 3600) return 'critical';
  if (seconds < 86400 * 30) return 'high';
  if (seconds < 86400 * 365 * 5) return 'medium';
  return 'low';
}

function buildCrackSimulation(guesses) {
  const safeGuesses = Math.max(1, Number(guesses) || 1);
  const scenarios = [
    {
      id: 'online_throttled',
      ratePerSecond: 100 / 3600,
      rateLabelAr: '100 محاولة / ساعة',
      titleAr: 'هجوم عبر الإنترنت (مع تقييد وحماية)',
      assumptionAr: 'يفترض وجود حماية تقيّد محاولات تسجيل الدخول الفاشلة وتقفل الحساب مؤقتاً.'
    },
    {
      id: 'online_unthrottled',
      ratePerSecond: 10,
      rateLabelAr: '10 محاولات / ثانية',
      titleAr: 'هجوم عبر الإنترنت (بدون تقييد)',
      assumptionAr: 'يفترض موقعاً لا يفرض حداً لمحاولات الدخول الآلية.'
    },
    {
      id: 'offline_slow_hash',
      ratePerSecond: 1e4,
      rateLabelAr: '10,000 محاولة / ثانية',
      titleAr: 'تخمين دون اتصال (تشفير بطيء آمن)',
      assumptionAr: 'يفترض تسريب قاعدة بيانات مشفّرة بخوارزميات حديثة بطيئة مثل bcrypt أو Argon2id.'
    },
    {
      id: 'offline_fast_hash',
      ratePerSecond: 1e10,
      rateLabelAr: '10 مليار محاولة / ثانية',
      titleAr: 'تخمين دون اتصال (تشفير سريع ضعيف)',
      assumptionAr: 'أسوأ سيناريو: تسريب قاعدة بيانات بتشفير قديم سريع (MD5 / SHA-1) مع بطاقات رسوميات قوية.'
    }
  ];

  return scenarios.map((sc) => {
    const seconds = safeGuesses / sc.ratePerSecond;
    return {
      ...sc,
      seconds,
      displayAr: formatDurationAr(seconds),
      severity: classifyTimeSeverity(seconds)
    };
  });
}

const RATING_LEVELS = [
  { level: 0, key: 'very_weak', labelAr: 'ضعيفة جداً', riskAr: 'خطورة حرجة', color: 'rose' },
  { level: 1, key: 'weak', labelAr: 'ضعيفة', riskAr: 'خطورة مرتفعة', color: 'orange' },
  { level: 2, key: 'medium', labelAr: 'متوسطة', riskAr: 'خطورة متوسطة', color: 'amber' },
  { level: 3, key: 'strong', labelAr: 'قوية', riskAr: 'خطورة منخفضة', color: 'sky' },
  { level: 4, key: 'very_strong', labelAr: 'قوية جداً', riskAr: 'حماية ممتازة', color: 'emerald' }
];

/**
 * 100% Local Client-Side Real Password Evaluation using zxcvbn + Arabic patterns.
 * The raw password NEVER leaves the user's browser and is NEVER stored or logged.
 */
export function evaluatePasswordLocally(password, { breachCount = null } = {}) {
  const pwd = String(password || '');
  if (!pwd) return null;

  const normalizedDigitsPwd = normalizeArabicDigits(pwd);
  const customInputs = [...ARABIC_COMMON_WORDS, ...ARABIZI_COMMON_WORDS];
  const zx = zxcvbn(pwd, customInputs);

  const hasLower = /[a-z]/.test(pwd);
  const hasUpper = /[A-Z]/.test(pwd);
  const hasDigit = /[\d٠-٩]/.test(pwd);
  const hasSymbol = /[^a-zA-Z0-9\u0600-\u06FF\s]/.test(pwd);
  const hasArabic = /[\u0600-\u06FF]/.test(pwd);

  let poolSize = 0;
  if (hasLower) poolSize += 26;
  if (hasUpper) poolSize += 26;
  if (hasDigit) poolSize += 10;
  if (hasSymbol) poolSize += 33;
  if (hasArabic) poolSize += 36;
  if (/\s/.test(pwd)) poolSize += 1;

  const charsetEntropyBits = poolSize > 0 ? Math.round(pwd.length * Math.log2(poolSize) * 10) / 10 : 0;
  const effectiveEntropyBits = Math.round(Math.log2(Math.max(2, Number(zx.guesses) || 2)) * 10) / 10;

  const sequence = Array.isArray(zx.sequence) ? zx.sequence : [];
  const arabicPatterns = detectArabicPatternsLocal(pwd);

  const hasRepeat = sequence.some((m) => m.pattern === 'repeat') || /(.)\1{2,}/.test(pwd) || /(.{2,4})\1/.test(pwd);
  const hasSequence =
    sequence.some((m) => m.pattern === 'sequence') ||
    /(?:0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)/.test(normalizedDigitsPwd) ||
    arabicPatterns.findings.some((f) => f.type === 'arabic_sequence');
  const hasCommonDict =
    sequence.some((m) => m.pattern === 'dictionary') ||
    arabicPatterns.findings.some((f) => f.type === 'arabic_word' || f.type === 'arabizi_word');
  const hasDateOrPredictable =
    sequence.some((m) => m.pattern === 'date') ||
    /(?:19[5-9]\d|20[0-2]\d)/.test(normalizedDigitsPwd) ||
    arabicPatterns.findings.some((f) => f.type === 'iraqi_phone');
  const hasKeyboardSpatial =
    sequence.some((m) => m.pattern === 'spatial') ||
    detectLatinKeyboardWalk(pwd) ||
    arabicPatterns.findings.some((f) => f.type === 'arabic_keyboard');

  const weakPatterns = [
    {
      id: 'repeat',
      detected: hasRepeat,
      titleAr: 'تكرار الأحرف',
      explanationAr: hasRepeat
        ? 'تم اكتشاف أحرف أو مقاطع مكررة (مثل aaa أو 1111)، مما يُضعف الحماية بشكل ملحوظ.'
        : 'ممتاز: لا يوجد تكرار سهل للأحرف.'
    },
    {
      id: 'sequence',
      detected: hasSequence,
      titleAr: 'التسلسلات السهلة',
      explanationAr: hasSequence
        ? 'يوجد تسلسل رقمي أو أبجدي سهل (مثل 1234 أو abcd) يمكن تخمينه فوراً.'
        : 'ممتاز: خالية من التسلسلات الرقمية أو الأبجدية.'
    },
    {
      id: 'dictionary',
      detected: hasCommonDict,
      titleAr: 'الكلمات الشائعة',
      explanationAr: hasCommonDict
        ? 'تحتوي على كلمة معروفة أو اسم شائع موجود في قوائم كلمات المرور الشائعة.'
        : 'ممتاز: لا تعتمد على كلمات قاموسية شائعة.'
    },
    {
      id: 'date',
      detected: hasDateOrPredictable,
      titleAr: 'تواريخ الميلاد والأنماط المتوقعة',
      explanationAr: hasDateOrPredictable
        ? 'تحتوي على سنة أو تاريخ أو نمط يشبه رقم هاتف يسهل على المهاجم استنتاجه.'
        : 'ممتاز: خالية من التواريخ أو أرقام الهواتف المتوقعة.'
    },
    {
      id: 'spatial',
      detected: hasKeyboardSpatial,
      titleAr: 'أنماط لوحة المفاتيح',
      explanationAr: hasKeyboardSpatial
        ? 'تم رصد مفاتيح متجاورة على لوحة المفاتيح (مثل qwerty أو ضصثق).'
        : 'ممتاز: لا تعتمد على أنماط لوحة المفاتيح المتجاورة.'
    }
  ];

  let finalLevel = Math.max(0, Math.min(4, Number(zx.score) || 0));
  if (typeof breachCount === 'number' && breachCount > 0) {
    finalLevel = Math.min(finalLevel, 1);
    if (breachCount >= 100) finalLevel = 0;
  } else if (pwd.length < 8) {
    finalLevel = Math.min(finalLevel, 1);
  }

  const rating = RATING_LEVELS[finalLevel];
  const log10Guesses = Math.max(0, Number(zx.guesses_log10) || 0);
  let score100 = Math.min(100, Math.round((log10Guesses / 13.5) * 100));
  if (finalLevel === 0) score100 = Math.min(score100, 18);
  else if (finalLevel === 1) score100 = Math.max(20, Math.min(score100, 38));
  else if (finalLevel === 2) score100 = Math.max(42, Math.min(score100, 62));
  else if (finalLevel === 3) score100 = Math.max(68, Math.min(score100, 86));
  else score100 = Math.max(88, Math.min(100, score100));

  const issues = [];
  if (typeof breachCount === 'number' && breachCount > 0) {
    issues.push({
      id: 'hibp_breach',
      severity: 'critical',
      riskAr: 'خطورة حرجة',
      problemAr: `تم تسريب كلمة المرور هذه سابقاً في اختراقات حقيقية (${breachCount.toLocaleString('en-US')} مرة).`,
      whyAr: 'المخترقون يمتلكون قوائم جاهزة بكلمات المرور المسربة ويختبرونها تلقائياً على الحسابات خلال لحظات.',
      fixAr: 'توقف فوراً عن استخدامها واستبدلها بكلمة مرور جديدة وفريدة من مولّد المختبر.'
    });
  }
  if (pwd.length < 12) {
    issues.push({
      id: 'short_length',
      severity: pwd.length < 8 ? 'critical' : 'high',
      riskAr: pwd.length < 8 ? 'خطورة حرجة' : 'خطورة مرتفعة',
      problemAr: `كلمة المرور قصيرة (${pwd.length} خانة فقط).`,
      whyAr: 'كلمات المرور القصيرة تقلل عدد الاحتمالات بشكل كبير وتسمح لبرامج التخمين بكسرها بسرعة.',
      fixAr: 'ارفع الطول إلى 14 خانة على الأقل، أو استخدم عبارة مرور من 4 كلمات عشوائية.'
    });
  }
  if (hasCommonDict) {
    issues.push({
      id: 'common_dictionary',
      severity: 'high',
      riskAr: 'خطورة مرتفعة',
      problemAr: 'تحتوي على كلمة شائعة أو اسم معروف.',
      whyAr: 'أدوات الاختراق تبدأ بتجربة الكلمات والأسماء الشائعة (بالعربية والإنكليزية) قبل أي تخمين عشوائي.',
      fixAr: 'ابتعد عن الأسماء الشخصية والمدن والكلمات المتداولة واختر مزيجاً غير متوقع.'
    });
  }
  if (hasDateOrPredictable) {
    issues.push({
      id: 'date_predictable',
      severity: 'high',
      riskAr: 'خطورة مرتفعة',
      problemAr: 'تتضمن سنة ميلاد أو تاريخاً أو نمطاً رقمياً يسهل تخمينه.',
      whyAr: 'التواريخ وأرقام الهواتف سهلة المعرفة وتُجرّب تلقائياً في أولى خطوات الهجوم.',
      fixAr: 'احذف التواريخ والأرقام الشخصية واستبدلها بأرقام عشوائية موزعة.'
    });
  }
  if (hasSequence) {
    issues.push({
      id: 'easy_sequence',
      severity: 'medium',
      riskAr: 'خطورة متوسطة',
      problemAr: 'تحتوي على تسلسل أرقام أو أحرف متتالية.',
      whyAr: 'التسلسلات السهلة مثل 1234 أو abcd لا تزيد صعوبة التخمين فعلياً.',
      fixAr: 'استبدل التسلسل بأحرف وأرقام متفرقة غير مرتبة.'
    });
  }
  if (hasRepeat) {
    issues.push({
      id: 'repeated_chars',
      severity: 'medium',
      riskAr: 'خطورة متوسطة',
      problemAr: 'توجد أحرف أو مقاطع مكررة بشكل متتابع.',
      whyAr: 'التكرار يعطي طولاً شكلياً دون إضافة عشوائية حقيقية.',
      fixAr: 'تجنب تكرار الحرف أو الرقم نفسه أكثر من مرتين متتاليتين.'
    });
  }
  if (hasKeyboardSpatial) {
    issues.push({
      id: 'keyboard_walk',
      severity: 'medium',
      riskAr: 'خطورة متوسطة',
      problemAr: 'تعتمد على صفوف متجاورة من لوحة المفاتيح.',
      whyAr: 'أنماط لوحة المفاتيح العربية والإنكليزية مسجلة مسبقاً في أدوات فك كلمات المرور.',
      fixAr: 'استخدم أحرفاً غير متجاورة أو أنشئ كلمة مرور عشوائية من المولّد.'
    });
  }

  const varietyCount = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;
  if (varietyCount < 3 && !hasArabic) {
    issues.push({
      id: 'low_variety',
      severity: 'medium',
      riskAr: 'خطورة متوسطة',
      problemAr: 'تنوّع الأحرف والرموز محدود.',
      whyAr: 'الاقتصار على نوع واحد من الأحرف يقلل الخيارات الممكنة ويسرّع الهجوم.',
      fixAr: 'امزج بين الأحرف الكبيرة والصغيرة والأرقام والرموز الخاصة (!@#%^&*).'
    });
  }

  const recommendationsAr = [];
  if (typeof breachCount === 'number' && breachCount > 0) {
    recommendationsAr.push('غيّر كلمة المرور هذه فوراً في كل حساب استخدمتها فيه لأنها ظهرت في تسريبات سابقة.');
  }
  if (pwd.length < 14) {
    recommendationsAr.push('اجعل طول كلمة المرور بين 14 و20 خانة لزيادة الحماية بشكل مضاعف.');
  }
  if (hasCommonDict || arabicPatterns.detected) {
    recommendationsAr.push('لا تستخدم أسماء عربية أو أسماء مدن أو كلمات شائعة سواء بالعربية أو بحروف إنكليزية.');
  }
  if (hasDateOrPredictable || hasSequence || hasRepeat || hasKeyboardSpatial) {
    recommendationsAr.push('أزل التواريخ والتسلسلات وتكرار الأحرف وأنماط لوحة المفاتيح.');
  }
  if (varietyCount < 4) {
    recommendationsAr.push('ادمج بين الأحرف الكبيرة والصغيرة والأرقام والرموز الخاصة بعشوائية.');
  }
  recommendationsAr.push('فعّل المصادقة الثنائية (2FA) وخصص كلمة مرور مختلفة لكل حساب مهم.');

  let plainSummaryAr = '';
  if (typeof breachCount === 'number' && breachCount > 0) {
    plainSummaryAr = `تنبيه مهم: كلمة مرورك ظهرت سابقاً في تسريبات بيانات حقيقية (${breachCount.toLocaleString('en-US')} مرة)، لذلك فهي غير آمنة للاستخدام ويجب تغييرها فوراً بكلمة مرور جديدة وفريدة.`;
  } else if (finalLevel === 0) {
    plainSummaryAr = 'كلمة مرورك ضعيفة جداً ويمكن تخمينها خلال ثوانٍ لأنها قصيرة أو تحتوي على نمط شائع جداً. ننصحك بتغييرها فوراً واستخدام عبارة أطول وعشوائية.';
  } else if (finalLevel === 1) {
    plainSummaryAr = 'كلمة مرورك تحتاج إلى تحسين، لأنها قصيرة ويمكن تخمين نمطها بسهولة. ننصحك باستخدام عبارة أطول ومميزة لا تحتوي على معلومات شخصية.';
  } else if (finalLevel === 2) {
    plainSummaryAr = 'كلمة مرورك متوسطة؛ قد تمنع التخمين البسيط لكنها غير كافية لحماية حساباتك المهمة. أضف المزيد من الطول وتنوّع الرموز.';
  } else if (finalLevel === 3) {
    plainSummaryAr = 'كلمة مرورك قوية وتوفر حماية جيدة جداً ضد هجمات التخمين. تأكد من عدم استخدامها في مواقع أخرى وتفعيل المصادقة الثنائية.';
  } else {
    plainSummaryAr = 'ممتاز! كلمة مرورك قوية جداً وذات عشوائية عالية يصعب تخمينها حتى بالهجمات المتقدمة. احفظها في مدير كلمات مرور آمن وفعّل المصادقة الثنائية.';
  }

  const proTokens = sequence.map((m, idx) => ({
    index: idx + 1,
    pattern: m.pattern,
    dictionaryName: m.dictionary_name || null,
    length: String(m.token || '').length,
    guesses: Math.round(Number(m.guesses) || 0),
    guessesLog10: Math.round((Number(m.guesses_log10) || 0) * 100) / 100
  }));

  return {
    engine: 'zxcvbn',
    simulated: false,
    passwordStored: false,
    analyzedAt: new Date().toISOString(),
    length: pwd.length,
    score: score100,
    zxcvbnScore: zx.score,
    rating,
    plainSummaryAr,
    guesses: Math.round(Number(zx.guesses) || 1),
    guessesLog10: Math.round(log10Guesses * 100) / 100,
    charsetPoolSize: poolSize,
    charsetEntropyBits,
    effectiveEntropyBits,
    checks: {
      minLength12: pwd.length >= 12,
      minLength16: pwd.length >= 16,
      hasLower,
      hasUpper,
      hasDigit,
      hasSymbol,
      hasArabic,
      noCommonPattern: !hasCommonDict,
      noRepeatedSequence: !hasRepeat && !hasSequence
    },
    weakPatterns,
    arabicPatterns,
    crackSimulation: buildCrackSimulation(zx.guesses),
    issues,
    recommendationsAr: Array.from(new Set(recommendationsAr)),
    proTokens
  };
}

// Pure JS SHA-1 fallback ONLY if window.crypto.subtle is unavailable (e.g. non-HTTPS local preview)
function sha1FallbackHex(str) {
  const utf8 = new TextEncoder().encode(str);
  const ml = utf8.length * 8;
  const padLen = ((56 - ((utf8.length + 1) % 64)) + 64) % 64;
  const buf = new Uint8Array(utf8.length + 1 + padLen + 8);
  buf.set(utf8);
  buf[utf8.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(buf.length - 8, Math.floor(ml / 0x100000000), false);
  dv.setUint32(buf.length - 4, ml >>> 0, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);

  for (let offset = 0; offset < buf.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(offset + i * 4, false);
    for (let i = 16; i < 80; i++) {
      const n = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = ((n << 1) | (n >>> 31)) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let i = 0; i < 80; i++) {
      let f;
      let k;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = ((((a << 5) | (a >>> 27)) >>> 0) + f + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = temp;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  return [h0, h1, h2, h3, h4].map((x) => x.toString(16).padStart(8, '0')).join('').toUpperCase();
}

export async function sha1HexLocal(password) {
  const bytes = new TextEncoder().encode(String(password || ''));
  if (typeof window !== 'undefined' && window.crypto?.subtle?.digest) {
    const hashBuffer = await window.crypto.subtle.digest('SHA-1', bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }
  return sha1FallbackHex(String(password || ''));
}

/**
 * Real Have I Been Pwned k-Anonymity Breach Check.
 * Computes SHA-1 locally in browser, sends ONLY 5-char prefix to backend proxy,
 * matches 35-char suffix locally. NEVER sends password or full hash.
 */
export async function checkPasswordBreachKAnonymity(password) {
  const fullSha1 = await sha1HexLocal(password);
  const prefix = fullSha1.slice(0, 5);
  const suffix = fullSha1.slice(5);

  try {
    const res = await apiGet(`/password/breach-range/${prefix}`);
    if (!res?.available || typeof res.rangeText !== 'string') {
      return {
        status: 'unavailable',
        count: null,
        prefix,
        source: 'Have I Been Pwned (k-Anonymity)',
        errorAr: res?.errorAr || 'خدمة فحص التسريبات غير متاحة حالياً. لم يتم افتراض سلامة كلمة المرور.'
      };
    }

    const lines = res.rangeText.split(/\r?\n/);
    let breachCount = 0;
    for (const line of lines) {
      const [lineSuffix, countStr] = line.trim().split(':');
      if (lineSuffix === suffix) {
        breachCount = Number(countStr) || 0;
        break;
      }
    }

    return {
      status: breachCount > 0 ? 'pwned' : 'clean',
      count: breachCount,
      prefix,
      padded: Boolean(res.padded),
      candidatesReturned: Number(res.count || lines.length),
      source: res.source || 'Have I Been Pwned (k-Anonymity)',
      checkedAt: res.checkedAt || new Date().toISOString()
    };
  } catch (err) {
    return {
      status: 'unavailable',
      count: null,
      prefix,
      source: 'Have I Been Pwned (k-Anonymity)',
      errorAr: err.message || 'تعذر الاتصال بخدمة Have I Been Pwned حالياً. الفحص غير متاح.'
    };
  }
}

/**
 * Unbiased Cryptographically Secure Random Integer via Web Crypto API (Rejection Sampling).
 */
function cryptoRandomInt(maxExclusive) {
  if (maxExclusive <= 1) return 0;
  const maxUint32 = 0xffffffff;
  const limit = maxUint32 - (maxUint32 % maxExclusive);
  const arr = new Uint32Array(1);
  let val = 0;
  do {
    window.crypto.getRandomValues(arr);
    val = arr[0];
  } while (val >= limit);
  return val % maxExclusive;
}

export function generateCryptoPassword({
  length = 18,
  uppercase = true,
  lowercase = true,
  numbers = true,
  symbols = true,
  excludeAmbiguous = true
} = {}) {
  const safeLen = Math.max(12, Math.min(32, Math.floor(Number(length) || 18)));
  const sets = [];
  if (uppercase) sets.push(excludeAmbiguous ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  if (lowercase) sets.push(excludeAmbiguous ? 'abcdefghijkmnopqrstuvwxyz' : 'abcdefghijklmnopqrstuvwxyz');
  if (numbers) sets.push(excludeAmbiguous ? '23456789' : '0123456789');
  if (symbols) sets.push('!@#$%^&*()-_=+[]?');

  if (sets.length === 0) {
    sets.push('ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789');
  }

  const all = sets.join('');
  const chars = [];
  for (const s of sets) {
    if (chars.length < safeLen) chars.push(s[cryptoRandomInt(s.length)]);
  }
  while (chars.length < safeLen) {
    chars.push(all[cryptoRandomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function generateCryptoPassphrase(wordCount = 4) {
  const count = Math.max(3, Math.min(6, Math.floor(Number(wordCount) || 4)));
  const picked = [];
  const used = new Set();
  while (picked.length < count) {
    const idx = cryptoRandomInt(PASSPHRASE_WORDS.length);
    if (!used.has(idx)) {
      used.add(idx);
      picked.push(PASSPHRASE_WORDS[idx]);
    }
  }
  const seps = ['-', '#', '@', '!'];
  const sep = seps[cryptoRandomInt(seps.length)];
  const num = 10 + cryptoRandomInt(89);
  return `${picked.join(sep)}${sep}${num}`;
}

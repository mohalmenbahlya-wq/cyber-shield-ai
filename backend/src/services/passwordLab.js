import crypto from 'node:crypto';
import zxcvbn from 'zxcvbn';

// Curated Arabic & Arabizi common password terms fed into zxcvbn AND dedicated Arabic pattern detection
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

const ARABIC_KEYBOARD_ROWS = [
  'ذضصثقفغعهخحجد',
  'شسيبلاتنمكط',
  'ئءؤرلاىةوزظ',
  '١٢٣٤٥٦٧٨٩٠'
];

const LATIN_KEYBOARD_ROWS = [
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
  '1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik,9ol.0p;/',
  'qazwsxedcrfvtgbyhnujmikolp'
];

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

const ARABIC_ALPHABET = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const HIBP_RATE_LIMIT_WINDOW_MS = 60 * 1000;
const HIBP_RATE_LIMIT_MAX = 60;
const hibpRequestsByIp = new Map();

export function resetHibpRateLimitForTests() {
  hibpRequestsByIp.clear();
}

export function checkHibpRateLimit(clientIp, now = Date.now()) {
  const key = String(clientIp || 'unknown').split(',')[0].trim() || 'unknown';
  const entry = hibpRequestsByIp.get(key);
  if (!entry || now - entry.windowStart >= HIBP_RATE_LIMIT_WINDOW_MS) {
    hibpRequestsByIp.set(key, { count: 1, windowStart: now });
    return { ok: true, remaining: HIBP_RATE_LIMIT_MAX - 1, retryAfterSeconds: 0 };
  }
  if (entry.count >= HIBP_RATE_LIMIT_MAX) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.windowStart + HIBP_RATE_LIMIT_WINDOW_MS - now) / 1000));
    return { ok: false, remaining: 0, retryAfterSeconds };
  }
  entry.count += 1;
  return { ok: true, remaining: HIBP_RATE_LIMIT_MAX - entry.count, retryAfterSeconds: 0 };
}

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
    if (ARABIC_ALPHABET.includes(sub) || rev.includes(sub)) {
      return sub;
    }
  }
  return null;
}

export function detectArabicPatterns(password) {
  const raw = String(password || '');
  const normAr = normalizeArabicLetters(raw);
  const lower = raw.toLowerCase();
  const hasArabicScript = /[\u0600-\u06FF]/.test(raw);
  const hasArabicIndicDigits = /[٠-٩]/.test(raw);

  const matchedArabicWords = [];
  for (const w of ARABIC_COMMON_WORDS) {
    const nw = normalizeArabicLetters(w);
    if (nw.length >= 3 && normAr.includes(nw)) {
      matchedArabicWords.push(w);
    }
  }

  const matchedArabiziWords = [];
  for (const w of ARABIZI_COMMON_WORDS) {
    if (w.length >= 3 && lower.includes(w)) {
      matchedArabiziWords.push(w);
    }
  }

  const arabicKeyboardWalks = detectArabicKeyboardWalk(raw);
  const arabicSeq = detectArabicAlphabetSequence(raw);

  const normalizedDigits = normalizeArabicDigits(raw);
  const hasIraqiPhonePattern = /07[5789]\d{8}/.test(normalizedDigits);

  const findings = [];
  if (matchedArabicWords.length > 0) {
    findings.push({
      type: 'arabic_word',
      labelAr: 'كلمات أو أسماء عربية شائعة',
      labelEn: 'Common Arabic words or names',
      count: matchedArabicWords.length,
      detailAr: `تم رصد ${matchedArabicWords.length} كلمة/اسم عربي شائع يُستخدم بكثرة في قواميس التخمين العربية.`,
      detailEn: `Detected ${matchedArabicWords.length} common Arabic word(s) frequently present in regional wordlists.`
    });
  }
  if (matchedArabiziWords.length > 0) {
    findings.push({
      type: 'arabizi_word',
      labelAr: 'كلمات عربية مكتوبة بحروف إنكليزية (عربيزي)',
      labelEn: 'Transliterated Arabic / Arabizi terms',
      count: matchedArabiziWords.length,
      detailAr: `تم رصد ${matchedArabiziWords.length} مصطلح عربي مكتوب باللاتينية (مثل أسماء مدن أو أشخاص أو عبارات شائعة).`,
      detailEn: `Detected ${matchedArabiziWords.length} transliterated Arabic/Arabizi term(s) easily guessed by targeted attacks.`
    });
  }
  if (arabicKeyboardWalks.length > 0) {
    findings.push({
      type: 'arabic_keyboard',
      labelAr: 'تسلسل مفاتيح على لوحة المفاتيح العربية',
      labelEn: 'Arabic keyboard spatial walk',
      count: arabicKeyboardWalks.length,
      detailAr: 'تم رصد أحرف متجاورة على لوحة المفاتيح العربية (مثل ضصثق أو شسيب)، وهي من أولى الأنماط التي تجربها أدوات الاختراق.',
      detailEn: 'Detected adjacent keys along the Arabic keyboard layout.'
    });
  }
  if (arabicSeq) {
    findings.push({
      type: 'arabic_sequence',
      labelAr: 'تسلسل أبجدي عربي متوقع',
      labelEn: 'Arabic alphabetical sequence',
      count: 1,
      detailAr: 'تحتوي كلمة المرور على أحرف عربية مرتبة أبجدياً بشكل متسلسل.',
      detailEn: 'Contains sequential Arabic alphabet characters.'
    });
  }
  if (hasIraqiPhonePattern) {
    findings.push({
      type: 'iraqi_phone',
      labelAr: 'نمط يشبه رقم هاتف عراقي',
      labelEn: 'Iraqi mobile number pattern',
      count: 1,
      detailAr: 'تم رصد تسلسل رقمي يطابق صيغة أرقام الهواتف العراقية (077/078/075/079)، وهو سهل التخمين جداً.',
      detailEn: 'Matches an Iraqi mobile phone number structure (077/078/075/079).'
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

export function formatDurationAr(seconds) {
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
  return 'ملايين السنين (قرون طويلة جداً)';
}

export function formatDurationEn(seconds) {
  if (!Number.isFinite(seconds) || seconds < 1) return 'Less than 1 second (Instant)';
  if (seconds < 60) return `${Math.round(seconds)} seconds`;
  const minutes = seconds / 60;
  if (minutes < 60) return `${Math.round(minutes)} minutes`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)} hours`;
  const days = hours / 24;
  if (days < 30) return `${Math.round(days)} days`;
  const months = days / 30;
  if (months < 12) return `${Math.round(months)} months`;
  const years = days / 365.25;
  if (years < 100) return `${Math.round(years)} years`;
  if (years < 1000) return `${Math.floor(years / 100) * 100}+ years`;
  if (years < 1e6) return 'Thousands of years';
  return 'Centuries+ (Millions of years)';
}

function classifyTimeSeverity(seconds) {
  if (seconds < 3600) return 'critical';
  if (seconds < 86400 * 30) return 'high';
  if (seconds < 86400 * 365 * 5) return 'medium';
  return 'low';
}

export function buildCrackSimulation(guesses) {
  const safeGuesses = Math.max(1, Number(guesses) || 1);
  const scenarios = [
    {
      id: 'online_throttled',
      ratePerSecond: 100 / 3600,
      titleAr: 'هجوم عبر الإنترنت (مع حماية وتقييد)',
      titleEn: 'Online Attack (Rate-Limited / Throttled)',
      assumptionAr: '100 محاولة في الساعة — يفترض وجود قفل تلقائي للحساب وتقييد لمحاولات الدخول.',
      assumptionEn: '100 guesses/hour — assumes login rate limiting and lockout protection.'
    },
    {
      id: 'online_unthrottled',
      ratePerSecond: 10,
      titleAr: 'هجوم عبر الإنترنت (بدون حماية تقييد)',
      titleEn: 'Online Attack (Unthrottled)',
      assumptionAr: '10 محاولات في الثانية — يفترض موقعاً لا يقيّد عدد محاولات تسجيل الدخول الفاشلة.',
      assumptionEn: '10 guesses/second — assumes an unprotected login endpoint without throttling.'
    },
    {
      id: 'offline_slow_hash',
      ratePerSecond: 1e4,
      titleAr: 'تخمين دون اتصال (تشفير قوي بطيء)',
      titleEn: 'Offline Cracking (Slow Hash: bcrypt / Argon2id)',
      assumptionAr: '10,000 محاولة في الثانية — يفترض تسريب قاعدة البيانات مع استخدام تشفير حديث بطيء (bcrypt / Argon2).',
      assumptionEn: '10,000 guesses/second — assumes leaked database hashes protected with modern slow hashing (bcrypt / Argon2id).'
    },
    {
      id: 'offline_fast_hash',
      ratePerSecond: 1e10,
      titleAr: 'تخمين دون اتصال (تشفير ضعيف سريع)',
      titleEn: 'Offline Cracking (Fast Hash: MD5 / SHA-1 / GPU)',
      assumptionAr: '10 مليار محاولة في الثانية — أسوأ سيناريو عند تسريب قاعدة بيانات تستخدم تشفيراً قديماً سريعاً مع بطاقات رسوميات متعددة.',
      assumptionEn: '10 billion guesses/second — worst-case multi-GPU cracking against leaked weak fast hashes (MD5 / SHA-1 / NTLM).'
    }
  ];

  return scenarios.map((sc) => {
    const seconds = safeGuesses / sc.ratePerSecond;
    return {
      ...sc,
      seconds,
      displayAr: formatDurationAr(seconds),
      displayEn: formatDurationEn(seconds),
      severity: classifyTimeSeverity(seconds)
    };
  });
}

const RATING_LEVELS = [
  {
    level: 0,
    key: 'very_weak',
    labelAr: 'ضعيفة جداً',
    labelEn: 'Very Weak',
    riskAr: 'خطورة حرجة',
    riskEn: 'Critical Risk',
    color: 'rose'
  },
  {
    level: 1,
    key: 'weak',
    labelAr: 'ضعيفة',
    labelEn: 'Weak',
    riskAr: 'خطورة مرتفعة',
    riskEn: 'High Risk',
    color: 'orange'
  },
  {
    level: 2,
    key: 'medium',
    labelAr: 'متوسطة',
    labelEn: 'Medium',
    riskAr: 'خطورة متوسطة',
    riskEn: 'Medium Risk',
    color: 'amber'
  },
  {
    level: 3,
    key: 'strong',
    labelAr: 'قوية',
    labelEn: 'Strong',
    riskAr: 'خطورة منخفضة',
    riskEn: 'Low Risk',
    color: 'sky'
  },
  {
    level: 4,
    key: 'very_strong',
    labelAr: 'قوية جداً',
    labelEn: 'Very Strong',
    riskAr: 'حماية ممتازة',
    riskEn: 'Optimal Protection',
    color: 'emerald'
  }
];

/**
 * Full real password strength evaluation powered by zxcvbn + Arabic pattern engine + weak pattern checks.
 * NEVER stores, logs, or echoes the raw password.
 */
export function evaluatePasswordSecurity(password, { breachCount = null } = {}) {
  const pwd = String(password || '');
  if (!pwd) {
    const err = new Error('Password input is required for analysis.');
    err.statusCode = 400;
    throw err;
  }

  // Normalize Arabic-Indic digits into a copy only for additional date/sequence inspection (never logged)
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
  const arabicPatterns = detectArabicPatterns(pwd);

  // 5 Required Weak Pattern Categories (all derived strictly from zxcvbn + deterministic checks)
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
      titleAr: 'تكرار الأحرف أو المقاطع',
      titleEn: 'Repeated Characters or Chunks',
      explanationAr: hasRepeat
        ? 'تم اكتشاف أحرف أو مقاطع مكررة متتالية (مثل aaa أو 1111)، مما يقلل بشكل كبير من صعوبة التخمين.'
        : 'لا يوجد تكرار متوقع للأحرف أو المقاطع.'
    },
    {
      id: 'sequence',
      detected: hasSequence,
      titleAr: 'التسلسلات السهلة',
      titleEn: 'Predictable Sequences',
      explanationAr: hasSequence
        ? 'تحتوي كلمة المرور على تسلسل رقمي أو أبجدي سهل (مثل 1234 أو abcd)، وهو من أوائل الخيارات التي تجربها برامج التخمين.'
        : 'خالية من التسلسلات الرقمية أو الأبجدية السهلة.'
    },
    {
      id: 'dictionary',
      detected: hasCommonDict,
      titleAr: 'الكلمات الشائعة والقاموسية',
      titleEn: 'Common Dictionary Words',
      explanationAr: hasCommonDict
        ? 'تحتوي على كلمة شائعة أو اسم معروف موجود في قوائم كلمات المرور المسربة والمستخدمة في هجمات القاموس.'
        : 'لا تعتمد على كلمات شائعة مكشوفة في القواميس.'
    },
    {
      id: 'date',
      detected: hasDateOrPredictable,
      titleAr: 'تواريخ الميلاد والأنماط المتوقعة',
      titleEn: 'Dates, Years & Predictable Patterns',
      explanationAr: hasDateOrPredictable
        ? 'تحتوي على سنة أو تاريخ أو رقم يشبه رقم هاتف؛ وهذه المعلومات يسهل على المهاجم معرفتها أو تخمينها.'
        : 'لا تحتوي على تواريخ ميلاد أو أرقام هواتف متوقعة.'
    },
    {
      id: 'spatial',
      detected: hasKeyboardSpatial,
      titleAr: 'أنماط لوحة المفاتيح',
      titleEn: 'Keyboard Spatial Walks',
      explanationAr: hasKeyboardSpatial
        ? 'تم اكتشاف أحرف متجاورة على لوحة المفاتيح (مثل qwerty أو ضصثق)، وهي أنماط مشهورة جداً لدى المهاجمين.'
        : 'لا تعتمد على صفوف متجاورة من لوحة المفاتيح.'
    }
  ];

  // Calculate final 0..4 level strictly from zxcvbn score, capped honestly if leaked in HIBP
  let finalLevel = Math.max(0, Math.min(4, Number(zx.score) || 0));
  if (typeof breachCount === 'number' && breachCount > 0) {
    finalLevel = Math.min(finalLevel, 1); // A leaked password can NEVER be rated Medium/Strong!
    if (breachCount >= 100) finalLevel = 0;
  } else if (pwd.length < 8) {
    finalLevel = Math.min(finalLevel, 1);
  }

  const rating = RATING_LEVELS[finalLevel];

  // Continuous 0..100 progress bar derived honestly from zxcvbn guesses_log10 (0..14 log10 range) and capped by finalLevel
  const log10Guesses = Math.max(0, Number(zx.guesses_log10) || 0);
  let score100 = Math.min(100, Math.round((log10Guesses / 13.5) * 100));
  if (finalLevel === 0) score100 = Math.min(score100, 18);
  else if (finalLevel === 1) score100 = Math.max(20, Math.min(score100, 38));
  else if (finalLevel === 2) score100 = Math.max(42, Math.min(score100, 62));
  else if (finalLevel === 3) score100 = Math.max(68, Math.min(score100, 86));
  else score100 = Math.max(88, Math.min(100, score100));

  // Build plain-language Problem -> Why -> Risk -> Fix diagnostic items
  const issues = [];

  if (typeof breachCount === 'number' && breachCount > 0) {
    issues.push({
      id: 'hibp_breach',
      severity: 'critical',
      riskAr: 'خطورة حرجة',
      problemAr: `تم العثور على كلمة المرور هذه في تسريبات بيانات حقيقية (${breachCount.toLocaleString('en-US')} مرة).`,
      whyAr: 'المهاجمون يملكون بالفعل قوائم بكلمات المرور المسربة ويجربونها تلقائياً على الحسابات خلال ثوانٍ.',
      fixAr: 'توقف فوراً عن استخدام كلمة المرور هذه في أي حساب، واستبدلها بكلمة مرور جديدة وعشوائية تماماً عبر مولّد كلمات المرور في المختبر.'
    });
  }

  if (pwd.length < 12) {
    issues.push({
      id: 'short_length',
      severity: pwd.length < 8 ? 'critical' : 'high',
      riskAr: pwd.length < 8 ? 'خطورة حرجة' : 'خطورة مرتفعة',
      problemAr: `كلمة المرور قصيرة (${pwd.length} خانة فقط).`,
      whyAr: 'كلما قل عدد الخانات، انخفض عدد الاحتمالات الممكنة وأصبح بمقدور الحواسيب الحديثة تجربة جميع الاحتمالات بسرعة كبيرة.',
      fixAr: 'ارفع طول كلمة المرور إلى 14 خانة على الأقل، أو استخدم عبارة مرور من 4 كلمات عشوائية غير مترابطة.'
    });
  }

  if (hasCommonDict) {
    issues.push({
      id: 'common_dictionary',
      severity: 'high',
      riskAr: 'خطورة مرتفعة',
      problemAr: 'تحتوي كلمة المرور على كلمة شائعة أو اسم معروف.',
      whyAr: 'تبدأ برامج الاختراق بتجربة القواميس الشائعة (العربية والإنكليزية) قبل التخمين العشوائي، مما يختصر وقت الاختراق من سنوات إلى دقائق أو ثوانٍ.',
      fixAr: 'تجنب الأسماء الشخصية والمدن والكلمات المتداولة، واستخدم مزيجاً عشوائياً غير مرتبط بحياتك الشخصية.'
    });
  }

  if (hasDateOrPredictable) {
    issues.push({
      id: 'date_predictable',
      severity: 'high',
      riskAr: 'خطورة مرتفعة',
      problemAr: 'تحتوي كلمة المرور على سنة أو تاريخ ميلاد أو نمط رقمي متوقع.',
      whyAr: 'التواريخ والأرقام الشخصية سهلة الاستنتاج من ملفات التواصل الاجتماعي أو عبر قوائم التواريخ الجاهزة.',
      fixAr: 'أزل أي سنة أو تاريخ أو رقم هاتف واستبدلها بأرقام عشوائية موزعة داخل كلمة المرور.'
    });
  }

  if (hasSequence) {
    issues.push({
      id: 'easy_sequence',
      severity: 'medium',
      riskAr: 'خطورة متوسطة',
      problemAr: 'يوجد تسلسل رقمي أو أبجدي سهل داخل كلمة المرور.',
      whyAr: 'التسلسلات مثل 1234 أو abcd لا تضيف قوة حقيقية لأنها تُكتشف فوراً ككتلة واحدة.',
      fixAr: 'استبدل التسلسل بأحرف وأرقام ورموز متباعدة وغير مرتبة.'
    });
  }

  if (hasRepeat) {
    issues.push({
      id: 'repeated_chars',
      severity: 'medium',
      riskAr: 'خطورة متوسطة',
      problemAr: 'تحتوي كلمة المرور على تكرار واضح للأحرف أو المقاطع.',
      whyAr: 'تكرار نفس الحرف أو النمط يعطي شعوراً وهمياً بالطول لكنه سهل جداً للتخمين الآلي.',
      fixAr: 'نوّع الأحرف وتجنب تكرار نفس الرمز أو الرقم أكثر من مرتين متتاليتين.'
    });
  }

  if (hasKeyboardSpatial) {
    issues.push({
      id: 'keyboard_walk',
      severity: 'medium',
      riskAr: 'خطورة متوسطة',
      problemAr: 'تعتمد كلمة المرور على مفاتيح متجاورة على لوحة المفاتيح.',
      whyAr: 'تتضمن أدوات التخمين خرائط كاملة للوحات المفاتيح العربية والإنكليزية لاكتشاف هذه الأنماط فوراً.',
      fixAr: 'اختر أحرفاً متفرقة أو استخدم مولّد كلمات المرور العشوائي التشفيري.'
    });
  }

  const varietyCount = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;
  if (varietyCount < 3 && !hasArabic) {
    issues.push({
      id: 'low_variety',
      severity: 'medium',
      riskAr: 'خطورة متوسطة',
      problemAr: 'تنوع الرموز والأحرف محدود في كلمة المرور.',
      whyAr: 'الاعتماد على نوع واحد فقط (مثل الأرقام فقط أو الأحرف الصغيرة فقط) يقلص مساحة البحث أمام المهاجم.',
      fixAr: 'ادمج بين الأحرف الكبيرة والصغيرة والأرقام والرموز الخاصة مثل (!@#%^&*) لرفع مقاومة التخمين.'
    });
  }

  // Actionable prioritized recommendations
  const recommendationsAr = [];
  if (typeof breachCount === 'number' && breachCount > 0) {
    recommendationsAr.push('غيّر كلمة المرور هذه فوراً في كل موقع استخدمتها فيه لأنها مكشوفة في تسريبات سابقة.');
  }
  if (pwd.length < 14) {
    recommendationsAr.push('اجعل طول كلمة المرور بين 14 و20 خانة لرفع زمن التخمين بشكل هائل.');
  }
  if (hasCommonDict || arabicPatterns.detected) {
    recommendationsAr.push('تجنب الأسماء العربية أو أسماء المدن أو الكلمات المتداولة (بالعربية أو بحروف إنكليزية).');
  }
  if (hasDateOrPredictable || hasSequence || hasRepeat || hasKeyboardSpatial) {
    recommendationsAr.push('أزل التواريخ والتسلسلات وتكرار الأحرف وأنماط لوحة المفاتيح.');
  }
  if (varietyCount < 4) {
    recommendationsAr.push('امزج بين الأحرف الكبيرة والصغيرة والأرقام والرموز الخاصة بعشوائية حقيقية.');
  }
  recommendationsAr.push('فعّل المصادقة الثنائية (2FA) ولا تعِد استخدام نفس كلمة المرور بين أكثر من حساب.');

  // Warm plain-Arabic overall verdict explanation
  let plainSummaryAr = '';
  if (typeof breachCount === 'number' && breachCount > 0) {
    plainSummaryAr = `تحذير مهم: كلمة مرورك ظهرت في تسريبات بيانات حقيقية (${breachCount.toLocaleString('en-US')} مرة)، مما يجعلها خطرة جداً حتى لو بدت طويلة. يجب استبدالها فوراً بكلمة مرور جديدة وفريدة.`;
  } else if (finalLevel === 0) {
    plainSummaryAr = 'كلمة مرورك ضعيفة جداً ويمكن تخمينها خلال ثوانٍ لأنها قصيرة أو تحتوي على نمط شائع جداً. ننصحك بتغييرها فوراً واستخدام كلمة مرور أطول وعشوائية.';
  } else if (finalLevel === 1) {
    plainSummaryAr = 'كلمة مرورك تحتاج إلى تحسين عاجل، لأنها قصيرة أو يمكن تخمين نمطها بسهولة. ننصحك باستخدام عبارة أطول ومميزة لا تحتوي على معلومات شخصية أو كلمات شائعة.';
  } else if (finalLevel === 2) {
    plainSummaryAr = 'كلمة مرورك متوسطة الحماية؛ قد تصمد أمام المحاولات البسيطة لكنها غير كافية للحسابات المهمة. أضف المزيد من الطول والتنوع وتجنب الأنماط المتوقعة.';
  } else if (finalLevel === 3) {
    plainSummaryAr = 'كلمة مرورك قوية وتوفر حماية جيدة جداً ضد معظم هجمات التخمين. تأكد من عدم تكرارها في مواقع أخرى وتفعيل المصادقة الثنائية (2FA).';
  } else {
    plainSummaryAr = 'ممتاز! كلمة مرورك قوية جداً وذات عشوائية عالية يصعب تخمينها حتى بالهجمات المتقدمة. حافظ عليها داخل مدير كلمات مرور موثوق مع تفعيل المصادقة الثنائية.';
  }

  // Sanitized Pro Mode token breakdown (NEVER include raw user password substrings so sensitive data never leaks to logs/reports!)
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

/**
 * Privacy-Preserving Have I Been Pwned k-Anonymity Range Lookup.
 * Accepts ONLY the first 5 uppercase hex chars of SHA-1 (NEVER the full hash or password!).
 */
export async function queryHibpRange(rawPrefix) {
  const prefix = String(rawPrefix || '').trim().toUpperCase();
  if (!/^[A-F0-9]{5}$/.test(prefix)) {
    const err = new Error('A valid 5-character hexadecimal SHA-1 prefix is required for k-Anonymity lookup.');
    err.statusCode = 400;
    throw err;
  }

  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: {
        'Add-Padding': 'true',
        'User-Agent': 'CyberShieldAI-PasswordSecurityLab/2.0'
      },
      signal: AbortSignal.timeout(7000)
    });

    if (!res.ok) {
      const err = new Error(`Have I Been Pwned service returned HTTP ${res.status}.`);
      err.statusCode = 503;
      throw err;
    }

    const body = await res.text();
    const lines = body
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^[A-F0-9]{35}:\d+$/.test(l));

    return {
      available: true,
      source: 'Have I Been Pwned (Pwned Passwords v3 — k-Anonymity)',
      prefix,
      padded: true,
      count: lines.length,
      rangeText: lines.join('\n'),
      checkedAt: new Date().toISOString()
    };
  } catch (err) {
    if (err.statusCode === 400) throw err;
    const serviceErr = new Error(err.message || 'Have I Been Pwned breach check service is currently unavailable.');
    serviceErr.statusCode = 503;
    throw serviceErr;
  }
}

/**
 * Cryptographically secure password generator (Node CSPRNG via crypto.randomInt — zero modulo bias).
 */
export function generateSecurePassword({
  length = 18,
  uppercase = true,
  lowercase = true,
  numbers = true,
  symbols = true,
  excludeAmbiguous = true
} = {}) {
  const safeLen = Math.max(8, Math.min(64, Math.floor(Number(length) || 18)));
  const sets = [];
  if (uppercase) sets.push(excludeAmbiguous ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  if (lowercase) sets.push(excludeAmbiguous ? 'abcdefghijkmnopqrstuvwxyz' : 'abcdefghijklmnopqrstuvwxyz');
  if (numbers) sets.push(excludeAmbiguous ? '23456789' : '0123456789');
  if (symbols) sets.push('!@#$%^&*()-_=+[]{}?');

  if (sets.length === 0) {
    sets.push('ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789');
  }

  const allChars = sets.join('');
  const result = [];
  // Guarantee at least one character from each enabled set
  for (const s of sets) {
    if (result.length < safeLen) {
      result.push(s[crypto.randomInt(0, s.length)]);
    }
  }
  while (result.length < safeLen) {
    result.push(allChars[crypto.randomInt(0, allChars.length)]);
  }
  // Fisher-Yates shuffle with CSPRNG
  for (let i = result.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result.join('');
}

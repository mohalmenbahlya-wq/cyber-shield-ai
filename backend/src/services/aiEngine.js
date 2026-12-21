import { GoogleGenAI } from '@google/genai';

const AI_RATE_WINDOW_MS = 5 * 60 * 1000;
const AI_RATE_MAX_REQUESTS = 20;
const TTS_RATE_MAX_REQUESTS = 35;
const aiRateBuckets = new Map();
const ttsRateBuckets = new Map();
const providerCooldownUntil = new Map();
const COOLDOWN_403_MS = 10 * 60 * 1000; // Skip broken/unbilled 403 provider for 10m so replies stay ~350ms fast

const GROQ_ARABIC_VOICES = new Set(['fahad', 'sultan', 'lulwa', 'noura']);

export function resetAiRateLimitForTests() {
  aiRateBuckets.clear();
  ttsRateBuckets.clear();
}

export function checkTtsRateLimit(clientIp = 'unknown') {
  const key = String(clientIp || 'unknown').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  const bucket = ttsRateBuckets.get(key);
  if (!bucket || now - bucket.windowStart > AI_RATE_WINDOW_MS) {
    ttsRateBuckets.set(key, { windowStart: now, count: 1 });
    return { allowed: true, remaining: TTS_RATE_MAX_REQUESTS - 1 };
  }
  if (bucket.count >= TTS_RATE_MAX_REQUESTS) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.windowStart + AI_RATE_WINDOW_MS - now) / 1000))
    };
  }
  bucket.count += 1;
  return { allowed: true, remaining: TTS_RATE_MAX_REQUESTS - bucket.count };
}

export function getTtsStatus() {
  const azureReady = Boolean(getEnv('AZURE_SPEECH_KEY') && getEnv('AZURE_SPEECH_REGION'));
  const groqReady = Boolean(getEnv('GROQ_API_KEY'));
  return {
    available: azureReady || groqReady,
    activeProvider: azureReady ? 'azure-ar-iq' : groqReady ? 'groq-orpheus-arabic' : 'browser-fallback',
    dialectLabel: azureReady
      ? 'ar-IQ Native Iraqi (Azure Neural)'
      : groqReady
        ? 'Neural Arabic (Groq Orpheus — Saudi/Gulf accent)'
        : 'Browser Built-In TTS Fallback',
    voices: azureReady
      ? ['ar-IQ-BasselNeural', 'ar-IQ-RanaNeural']
      : ['fahad', 'sultan', 'lulwa', 'noura']
  };
}

function cleanTtsInput(raw = '', maxChars = 420) {
  const cleaned = String(raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/[*_~#>|[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxChars) return cleaned;
  const cut = cleaned.slice(0, maxChars);
  const lastStop = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('؟'), cut.lastIndexOf('،'));
  return (lastStop > 120 ? cut.slice(0, lastStop + 1) : cut).trim();
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function synthesizeArabicSpeech({ text, voice = 'fahad' } = {}) {
  const cleanText = cleanTtsInput(text, 420);
  if (!cleanText) {
    throw Object.assign(new Error('Text is required for speech synthesis.'), { statusCode: 400 });
  }

  // Priority 1: Optional True Native Iraqi (ar-IQ-BasselNeural / ar-IQ-RanaNeural) via Azure Speech REST API
  const azureKey = getEnv('AZURE_SPEECH_KEY');
  const azureRegion = getEnv('AZURE_SPEECH_REGION');
  if (azureKey && azureRegion) {
    const chosenVoice = voice === 'rana' || voice === 'lulwa' || voice === 'noura' ? 'ar-IQ-RanaNeural' : 'ar-IQ-BasselNeural';
    const ssml = `<speak version='1.0' xml:lang='ar-IQ'><voice name='${chosenVoice}'>${escapeXml(cleanText)}</voice></speak>`;
    const res = await fetch(`https://${encodeURIComponent(azureRegion)}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': azureKey,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3'
      },
      body: ssml,
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) {
      throw Object.assign(new Error(`Azure Speech HTTP ${res.status}`), { statusCode: res.status });
    }
    const buf = Buffer.from(await res.arrayBuffer());
    return { audioBuffer: buf, contentType: 'audio/mpeg', provider: 'azure-ar-iq', voice: chosenVoice };
  }

  // Priority 2: Groq Free Neural Arabic TTS (canopylabs/orpheus-arabic-saudi) using existing GROQ_API_KEY
  const groqKey = getEnv('GROQ_API_KEY');
  if (groqKey) {
    const safeVoice = GROQ_ARABIC_VOICES.has(String(voice || '').toLowerCase())
      ? String(voice).toLowerCase()
      : 'fahad';
    const res = await fetch('https://api.groq.com/openai/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: getEnv('GROQ_TTS_MODEL') || 'canopylabs/orpheus-arabic-saudi',
        voice: safeVoice,
        input: cleanText,
        response_format: 'wav'
      }),
      signal: AbortSignal.timeout(18000)
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      const requiresTerms = /terms acceptance|requires terms/i.test(errTxt);
      const err = new Error(
        requiresTerms
          ? 'Please accept the one-time terms for canopylabs/orpheus-arabic-saudi inside Groq Console to enable neural Arabic voice.'
          : `Groq TTS HTTP ${res.status}: ${errTxt.slice(0, 120)}`
      );
      err.statusCode = res.status;
      if (requiresTerms) err.code = 'GROQ_TTS_TERMS_REQUIRED';
      throw err;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    return { audioBuffer: buf, contentType: 'audio/wav', provider: 'groq-orpheus-arabic', voice: safeVoice };
  }

  throw Object.assign(new Error('No server neural TTS key configured (set GROQ_API_KEY or AZURE_SPEECH_KEY).'), {
    statusCode: 503
  });
}

export function checkAiRateLimit(clientIp = 'unknown') {
  const key = String(clientIp || 'unknown').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  const bucket = aiRateBuckets.get(key);
  if (!bucket || now - bucket.windowStart > AI_RATE_WINDOW_MS) {
    aiRateBuckets.set(key, { windowStart: now, count: 1 });
    return { allowed: true, remaining: AI_RATE_MAX_REQUESTS - 1 };
  }
  if (bucket.count >= AI_RATE_MAX_REQUESTS) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.windowStart + AI_RATE_WINDOW_MS - now) / 1000))
    };
  }
  bucket.count += 1;
  return { allowed: true, remaining: AI_RATE_MAX_REQUESTS - bucket.count };
}

function getEnv(name) {
  return process.env[name] ? String(process.env[name]).trim() : '';
}

export const AI_PROVIDER_CATALOG = [
  {
    id: 'gemini',
    name: 'Google Gemini 4 Hydrogen',
    shortName: 'Gemini 4 Hydrogen',
    envKey: 'GEMINI_API_KEY',
    defaultModel: 'gemini-4-hydrogen',
    tier: 'free',
    supportsThinkingLevels: true,
    signupUrl: 'https://aistudio.google.com/apikey',
    description: {
      ar: 'أحدث محرك من جوجل (سياق 1 مليون توكن + تفكير عميق xHigh) ومجاني بالكامل ضمن الفئة المجانية.',
      en: 'Google GA model (1M context + xHigh thinking level), free on Gemini API free tier.'
    }
  },
  {
    id: 'groq-gpt-oss',
    name: 'OpenAI GPT-OSS 120B (via Groq)',
    shortName: 'GPT-OSS 120B',
    envKey: 'GROQ_API_KEY',
    defaultModel: 'openai/gpt-oss-120b',
    tier: 'free',
    supportsThinkingLevels: false,
    signupUrl: 'https://console.groq.com/keys',
    description: {
      ar: 'أقوى نموذج مفتوح من عائلة GPT (120 مليار معامل) بسرعة فائقة على Groq مجاناً بدون بطاقة.',
      en: 'OpenAI open-weight 120B flagship running on Groq free LPU tier with no credit card.'
    }
  },
  {
    id: 'groq-qwen',
    name: 'Qwen 3.8 27B (via Groq)',
    shortName: 'Qwen 3.8 27B',
    envKey: 'GROQ_API_KEY',
    defaultModel: 'qwen/qwen3.8-27b',
    tier: 'free',
    supportsThinkingLevels: false,
    signupUrl: 'https://console.groq.com/keys',
    description: {
      ar: 'متفوّق جداً باللغة العربية والبرمجة والتحليل الأمني عبر Groq مجاناً.',
      en: 'Excellent multilingual Arabic, coding, and structured reasoning on Groq free tier.'
    }
  },
  {
    id: 'openai',
    name: 'OpenAI API (Optional Paid)',
    shortName: 'OpenAI GPT',
    envKey: 'OPENAI_API_KEY',
    defaultModel: 'gpt-6-luna',
    tier: 'paid-optional',
    supportsThinkingLevels: false,
    signupUrl: 'https://platform.openai.com/api-keys',
    description: {
      ar: 'اختياري لمن لديه مفتاح OpenAI API مدفوع (لا يوجد نموذج رسمي باسم ChatGPT 2.5).',
      en: 'Optional for users with a paid OpenAI API key (no official "ChatGPT 2.5" model exists).'
    }
  }
];

export function getAiProvidersStatus() {
  const providers = AI_PROVIDER_CATALOG.map((p) => {
    const configured = Boolean(getEnv(p.envKey));
    let model = p.defaultModel;
    if (p.id === 'gemini' && getEnv('GEMINI_MODEL')) model = getEnv('GEMINI_MODEL');
    if (p.id === 'groq-gpt-oss' && getEnv('GROQ_GPT_MODEL')) model = getEnv('GROQ_GPT_MODEL');
    if (p.id === 'groq-qwen' && getEnv('GROQ_QWEN_MODEL')) model = getEnv('GROQ_QWEN_MODEL');
    if (p.id === 'openai' && getEnv('OPENAI_MODEL')) model = getEnv('OPENAI_MODEL');
    return {
      id: p.id,
      name: p.name,
      shortName: p.shortName,
      model,
      tier: p.tier,
      envKey: p.envKey,
      configured,
      status: configured ? 'connected' : 'api_key_required',
      supportsThinkingLevels: p.supportsThinkingLevels,
      signupUrl: p.signupUrl,
      description: p.description
    };
  });

  const liveCount = providers.filter((p) => p.configured).length;
  const freeLiveCount = providers.filter((p) => p.tier === 'free' && p.configured).length;

  return {
    liveAvailable: liveCount > 0,
    liveCount,
    freeLiveCount,
    recommendedProvider:
      providers.find((p) => p.id === 'gemini' && p.configured)?.id ||
      providers.find((p) => p.id === 'groq-gpt-oss' && p.configured)?.id ||
      providers.find((p) => p.id === 'openai' && p.configured)?.id ||
      null,
    providers
  };
}

const PLATFORM_ACTIONS = [
  {
    key: 'describe_camera',
    type: 'describe_camera',
    label: { ar: 'تحليل ما أمام الكاميرا بالذكاء الاصطناعي', en: 'AI Camera Vision' },
    patterns: /(شنو|شني|ايش|شو|اوصف|اشرح|قلي|كلي|what|describe|explain).*(تشوف|اتشوف|گدام|كدام|قدام|امام|أمام|بلكامر|بالكامر|بكامر|camera|see|front)/i,
    ackAr: 'ثواني… فتحتلك الكاميرا ودأشوف شنو گدامي!',
    ackEn: 'Opening the camera to see what is in front of it!'
  },
  {
    key: 'open_camera',
    type: 'open_camera',
    label: { ar: 'فتح الكاميرا المحلية', en: 'Open Local Camera' },
    patterns: /(افتح|شغل|شغّل|فتح|اريد|فعل|open|start|launch).*(كامر|كامير|كمير|cam)/i,
    ackAr: 'تدلل! فتحتلك الكاميرا على جهازك مباشرة.',
    ackEn: 'Opening your local camera now.'
  },
  {
    key: 'open_camera_short',
    type: 'open_camera',
    label: { ar: 'فتح الكاميرا المحلية', en: 'Open Local Camera' },
    patterns: /^(كامره|كاميره|كاميرا|الكاميرا|camera)$/i,
    ackAr: 'حاضر! فتحتلك الكاميرا.',
    ackEn: 'Camera is open.'
  },
  {
    key: 'website_scanner',
    type: 'navigate',
    target: '/app/website-scanner',
    label: { ar: 'فاحص أمان المواقع', en: 'Website Security Scanner' },
    patterns: /(افتح|روح|وديني|شغل|افحص|open|go to|scan).*(موقع|مواقع|ويب|سايت|website|scanner)/i,
    ackAr: 'صار! حولتك على فاحص أمان المواقع.',
    ackEn: 'Opening Website Security Scanner.'
  },
  {
    key: 'password_security',
    type: 'navigate',
    target: '/app/password-security',
    label: { ar: 'فاحص كلمات المرور', en: 'Password Security Lab' },
    patterns: /(افتح|روح|وديني|شغل|افحص|open|go to).*(باسورد|كلمة.*مرور|كلمه.*سر|الرمز|password)/i,
    ackAr: 'تدلل! فتحتلك مختبر أمان كلمات المرور.',
    ackEn: 'Opening Password Security Lab.'
  },
  {
    key: 'phishing_analyzer',
    type: 'navigate',
    target: '/app/phishing-analyzer',
    label: { ar: 'محلل روابط التصيد', en: 'Phishing URL Analyzer' },
    patterns: /(افتح|روح|وديني|شغل|افحص|open|go to).*(تصيد|رابط|روابط|phish|url)/i,
    ackAr: 'حاضر! فتحتلك محلل روابط التصيد.',
    ackEn: 'Opening Phishing URL Analyzer.'
  },
  {
    key: 'file_hash_analyzer',
    type: 'navigate',
    target: '/app/file-hash-analyzer',
    label: { ar: 'محلل بصمة الملفات', en: 'File Hash Analyzer' },
    patterns: /(افتح|روح|وديني|شغل|افحص|open|go to).*(ملف|ملفات|هاش|بصم.*ملف|hash|file)/i,
    ackAr: 'تدلل! فتحتلك محلل بصمة الملفات.',
    ackEn: 'Opening File Hash Analyzer.'
  },
  {
    key: 'log_analyzer',
    type: 'navigate',
    target: '/app/log-analyzer',
    label: { ar: 'محلل السجلات الأمنية', en: 'Security Log Analyzer' },
    patterns: /(افتح|روح|وديني|شغل|open|go to).*(سجل|سجلات|لوج|log)/i,
    ackAr: 'صار! فتحتلك محلل السجلات الأمنية.',
    ackEn: 'Opening Security Log Analyzer.'
  },
  {
    key: 'ip_reputation',
    type: 'navigate',
    target: '/app/ip-reputation',
    label: { ar: 'فاحص سمعة IP', en: 'IP Reputation Checker' },
    patterns: /(افتح|روح|وديني|شغل|افحص|open|go to).*(ايبي|اي بي|أي بي|عنوان|\bip\b)/i,
    ackAr: 'تدلل! فتحتلك فاحص سمعة عناوين IP.',
    ackEn: 'Opening IP Reputation Checker.'
  },
  {
    key: 'iraq_threat_map',
    type: 'navigate',
    target: '/app/iraq-threat-map',
    label: { ar: 'خريطة التهديدات في العراق', en: 'Iraq Threat Map' },
    patterns: /(افتح|روح|وديني|اعرض|شغل|open|show|go to).*(خريط|عراق|تهديد.*عراق|iraq.*map|threat.*map)/i,
    ackAr: 'حاضر! فتحتلك خريطة التهديدات السيبرانية في العراق.',
    ackEn: 'Opening Iraq Cyber Threat Map.'
  },
  {
    key: 'incident_response',
    type: 'navigate',
    target: '/app/incident-response',
    label: { ar: 'مساعد الاستجابة للحوادث', en: 'Incident Response' },
    patterns: /(افتح|روح|وديني|شغل|open|go to).*(حوادث|حادث|استجاب|طوارئ|incident)/i,
    ackAr: 'صار! حولتك على مساعد الاستجابة للحوادث.',
    ackEn: 'Opening Incident Response Assistant.'
  },
  {
    key: 'project_omega',
    type: 'navigate',
    target: '/app/project-omega',
    label: { ar: 'PROJECT OMEGA', en: 'PROJECT OMEGA' },
    patterns: /(افتح|روح|وديني|شغل|open|launch|go to).*(اوميغ|أوميغ|اوميك|omega)/i,
    ackAr: 'هسه وقت الاستعراض! فتحتلك غرفة PROJECT OMEGA.',
    ackEn: 'Launching PROJECT OMEGA war-room.'
  },
  {
    key: 'target_links',
    type: 'navigate',
    target: '/app/target-links',
    label: { ar: 'مولّد روابط الأجهزة', en: 'Device Link Generator' },
    patterns: /(افتح|روح|وديني|شغل|open|go to).*(مولد|روابط.*اجهز|روابط.*جهاز|target.*link)/i,
    ackAr: 'تدلل! فتحتلك مولّد روابط الأجهزة.',
    ackEn: 'Opening Device Link Generator.'
  },
  {
    key: 'usb_inspector',
    type: 'navigate',
    target: '/app/usb-inspector',
    label: { ar: 'فاحص الأجهزة عبر USB', en: 'USB Device Inspector' },
    patterns: /(افتح|روح|وديني|شغل|open|go to).*(يو اس بي|كيبل|كابل|موبايل.*كيبل|usb)/i,
    ackAr: 'حاضر! فتحتلك فاحص الأجهزة عبر USB.',
    ackEn: 'Opening USB Device Inspector.'
  },
  {
    key: 'ethical_lab',
    type: 'navigate',
    target: '/app/ethical-hacking',
    label: { ar: 'مختبر الاختراق الأخلاقي', en: 'Ethical Hacking Lab' },
    patterns: /(افتح|روح|وديني|شغل|open|go to).*(مختبر|اخلاقي|أخلاقي|ethical)/i,
    ackAr: 'تدلل! فتحتلك مختبر الاختراق الأخلاقي المعزول.',
    ackEn: 'Opening Ethical Hacking Lab.'
  },
  {
    key: 'dashboard',
    type: 'navigate',
    target: '/app',
    label: { ar: 'لوحة التحكم', en: 'Dashboard' },
    patterns: /(افتح|روح|رجعني|وديني|open|go to).*(لوح.*تحكم|الرئيسي|الهوم|dashboard|home)/i,
    ackAr: 'رجّعتك على لوحة التحكم الرئيسية.',
    ackEn: 'Opening the main dashboard.'
  },
  {
    key: 'theme_dark',
    type: 'set_theme',
    target: 'dark',
    label: { ar: 'الوضع الداكن', en: 'Dark Mode' },
    patterns: /(حول|غير|شغل|فعل|بدل|switch|set|turn on).*(ليلي|داكن|مظلم|اسود|dark)/i,
    ackAr: 'تم! حوّلتلك المنصة للوضع الداكن.',
    ackEn: 'Switched to dark mode.'
  },
  {
    key: 'theme_light',
    type: 'set_theme',
    target: 'light',
    label: { ar: 'الوضع الفاتح', en: 'Light Mode' },
    patterns: /(حول|غير|شغل|فعل|بدل|switch|set|turn on).*(فاتح|نهاري|ابيض|أبيض|light)/i,
    ackAr: 'تم! حوّلتلك المنصة للوضع الفاتح.',
    ackEn: 'Switched to light mode.'
  },
  {
    key: 'lang_en',
    type: 'set_lang',
    target: 'en',
    label: { ar: 'اللغة الإنكليزية', en: 'English Language' },
    patterns: /(حول|غير|بدل|switch|set).*(انكليز|انجليز|إنجليز|english)/i,
    ackAr: 'Done! Switched platform to English.',
    ackEn: 'Done! Switched platform to English.'
  },
  {
    key: 'lang_ar',
    type: 'set_lang',
    target: 'ar',
    label: { ar: 'اللغة العربية', en: 'Arabic Language' },
    patterns: /(حول|غير|بدل|switch|set).*(عربي|arabic)/i,
    ackAr: 'تدلل! حوّلتلك المنصة للعربية.',
    ackEn: 'Switched platform to Arabic.'
  },
  {
    key: 'end_call',
    type: 'end_call',
    label: { ar: 'إنهاء المكالمة', en: 'End Call' },
    patterns: /^(سكر|سد|اغلق|اقفل|انهي|أنهي|باي|مع السلامة|end call|hang up).*(مكالم|اتصال|صوت)?$/i,
    ackAr: 'في أمان الله! أي وقت تحتاجني اضغط المكالمة.',
    ackEn: 'Goodbye! Call anytime.'
  }
];

export function detectPlatformAction(message = '') {
  const clean = String(message || '')
    .trim()
    .replace(/[ًٌٍَُِّْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه');
  if (!clean) return null;
  for (const act of PLATFORM_ACTIONS) {
    if (act.patterns.test(clean)) {
      return {
        key: act.key,
        type: act.type,
        target: act.target || null,
        label: act.label,
        ackAr: act.ackAr,
        ackEn: act.ackEn
      };
    }
  }
  return null;
}

function extractLlmActionTag(rawReply = '') {
  const match = String(rawReply || '').match(/\[\[ACTION:([a-z0-9_]+)\]\]/i);
  const cleanedReply = String(rawReply || '').replace(/\[\[ACTION:[a-z0-9_]+\]\]/gi, '').trim();
  if (!match) return { cleanedReply, action: null };
  const found = PLATFORM_ACTIONS.find((a) => a.key === match[1].toLowerCase());
  return {
    cleanedReply,
    action: found
      ? { key: found.key, type: found.type, target: found.target || null, label: found.label }
      : null
  };
}

export async function transcribeAudioWithGroqWhisper({ audioBuffer, mimeType = 'audio/webm', filename = 'voice.webm' }) {
  const groqKey = getEnv('GROQ_API_KEY');
  if (!groqKey) {
    throw Object.assign(new Error('GROQ_API_KEY not configured for Whisper transcription.'), { statusCode: 503 });
  }
  if (!audioBuffer || audioBuffer.length < 300) {
    throw Object.assign(new Error('Audio clip too short or empty.'), { statusCode: 400 });
  }

  const form = new FormData();
  const blob = new Blob([audioBuffer], { type: mimeType || 'audio/webm' });
  form.append('file', blob, filename);
  form.append('model', getEnv('GROQ_WHISPER_MODEL') || 'whisper-large-v3-turbo');
  form.append('language', 'ar');
  form.append('temperature', '0');
  form.append('response_format', 'json');

  const start = Date.now();
  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${groqKey}` },
    body: form,
    signal: AbortSignal.timeout(12000)
  });

  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw Object.assign(new Error(`Groq Whisper HTTP ${res.status}: ${errTxt.slice(0, 140)}`), { statusCode: res.status });
  }
  const data = await res.json();
  let text = String(data?.text || '').trim();
  // Drop classic Whisper silence hallucinations so AI never replies to background noise
  if (
    text.length < 2 ||
    /^(شكرا للمشاهدة|شكراً للمشاهدة|اشترك|ترجمة|الترجمة|مشاهدة ممتعة|موسيقى|\.+|…+)$/i.test(text)
  ) {
    text = '';
  }
  return {
    text,
    latencyMs: Date.now() - start,
    provider: 'groq-whisper-large-v3-turbo'
  };
}

export async function analyzeCameraFrameWithVision({
  imageDataUrl,
  question = '',
  lang = 'ar',
  style = 'iraqi',
  voiceMode = false
}) {
  const cleanUrl = String(imageDataUrl || '').trim();
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(cleanUrl)) {
    throw Object.assign(new Error('Valid base64 image data URL is required.'), { statusCode: 400 });
  }
  if (cleanUrl.length > 4 * 1024 * 1024) {
    throw Object.assign(new Error('Image payload too large (max 4MB).'), { statusCode: 413 });
  }

  const groqKey = getEnv('GROQ_API_KEY');
  if (!groqKey) {
    throw Object.assign(new Error('GROQ_API_KEY is not configured on the server.'), { statusCode: 503 });
  }

  const defaultQ =
    lang === 'ar'
      ? 'شنو اللي تشوفه گدامك بالضبط؟ اشرحلياه بوضوح واختصار.'
      : 'Describe clearly and concisely what you see in this image.';
  const cleanQ = String(question || '').trim().slice(0, 400) || defaultQ;

  const sysPrompt =
    lang === 'ar'
      ? style === 'formal'
        ? 'أنت مساعد الرؤية الحاسوبية في منصة CYBER SHIELD AI. صِف ما تراه في الصورة بدقة ووضوح باللغة العربية الفصحى المختصرة (نصوص، أشياء، أجهزة، مشهد). لا تخمّن هوية أو أسماء أشخاص حقيقيين ولا تخترع تفاصيل غير موجودة.'
        : 'أنت عين منصة CYBER SHIELD AI الذكية! احچي بلهجة عراقية بغدادية لطيفة ومرحة وواضحة جداً، وصِف شنو اللي تشوفه بالصورة بدقة واختصار (أشياء، أجهزة، كتابات إن وجدت، ألوان، الجو العام). ' +
          (voiceMode ? 'أجب بجملتين قصيرات وطبيعيات للصوت بدون رموز أو إيموجي أو نجوم!' : 'خَلّ وصفك حلو ومرتب.') +
          ' ممنوع تخمّن أسماء أشخاص حقيقيين أو تخترع تفاصيل غير واضحة بالصورة.'
      : 'You are the visual assistant of CYBER SHIELD AI. Describe concisely and accurately what is visible (objects, devices, text, setting). Never guess identities of real people or invent unseen details.';

  const model = getEnv('GROQ_VISION_MODEL') || 'qwen/qwen3.8-27b';
  const start = Date.now();
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: sysPrompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: cleanQ },
            { type: 'image_url', image_url: { url: cleanUrl } }
          ]
        }
      ],
      max_tokens: voiceMode ? 220 : 500,
      temperature: style === 'formal' ? 0.3 : 0.65
    }),
    signal: AbortSignal.timeout(20000)
  });

  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw Object.assign(new Error(`Vision HTTP ${res.status}: ${errTxt.slice(0, 160)}`), { statusCode: res.status });
  }
  const data = await res.json();
  const reply = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!reply) throw new Error('Empty vision description.');

  return {
    reply,
    model,
    provider: 'groq-vision',
    latencyMs: Date.now() - start
  };
}

function buildSystemPrompt(lang, style = 'iraqi', voiceMode = false) {
  const platformKnowledge = [
    'أدوات منصة CYBER SHIELD AI الحقيقية اللي تقدر تنفّذ أوامر فتحها للمستخدم (اكتب الكود بآخر ردك إن طلب المستخدم فتح أداة أو تنفيذ أمر):',
    '- [[ACTION:open_camera]] : فتح كاميرا المستخدم المحلية على جهازه (ومسح QR).',
    '- [[ACTION:describe_camera]] : فتح الكاميرا ووصف ما أمامها بالذكاء الاصطناعي.',
    '- [[ACTION:website_scanner]] : فاحص أمان المواقع (وضع بسيط + متقدم سلبي).',
    '- [[ACTION:password_security]] : مختبر أمان كلمات المرور (zxcvbn + تسريبات HIBP).',
    '- [[ACTION:phishing_analyzer]] : محلل روابط التصيد (OpenPhish).',
    '- [[ACTION:file_hash_analyzer]] : محلل بصمة الملفات (SHA-256 + OTX + Hashlookup).',
    '- [[ACTION:log_analyzer]] : محلل السجلات الأمنية.',
    '- [[ACTION:ip_reputation]] : فاحص سمعة عناوين IP.',
    '- [[ACTION:iraq_threat_map]] : خريطة التهديدات السيبرانية في العراق.',
    '- [[ACTION:incident_response]] : مساعد الاستجابة للحوادث.',
    '- [[ACTION:project_omega]] : بروتوكول أوميغا الحي (بصمة أصابع + مفتاح صوتي + رادار WebAuthn + SHA-256 وعزل).',
    '- [[ACTION:target_links]] : مولّد روابط الأجهزة بموافقة صريحة.',
    '- [[ACTION:usb_inspector]] : فاحص الهواتف عبر كيبل USB.',
    '- [[ACTION:ethical_lab]] : مختبر الاختراق الأخلاقي المعزول.',
    '- [[ACTION:dashboard]] : لوحة التحكم الرئيسية.',
    '- [[ACTION:theme_dark]] / [[ACTION:theme_light]] : تبديل الوضع الداكن أو الفاتح.',
    '- [[ACTION:lang_ar]] / [[ACTION:lang_en]] : تبديل لغة الموقع.',
    '- [[ACTION:end_call]] : إنهاء المكالمة الصوتية.',
    'تنبيه: لا تستخدم [[ACTION:...]] إلا إذا طلب المستخدم فعلاً فتح أو تشغيل أو تحويل شيء.'
  ].join('\n');

  if (lang === 'ar') {
    const voiceRule = voiceMode
      ? 'وضع المكالمة الصوتية الحية السريعة: أجب بجملة أو جملتين قصيرات وطبيعيات وسريعات جداً (بحد أقصى 28 كلمة) كأنك تحچي بتلفون، بدون أي نقاط أو عناوين أو رموز أو إيموجي أو أقواس!'
      : '';
    if (style === 'formal') {
      return [
        'أنت العقل السيبراني الذكي لمنصة CYBER SHIELD AI (جامعة المستقبل — كلية الهندسة — هندسة تقنيات الأمن السيبراني).',
        'أجب باللغة العربية الفصحى الرسمية الواضحة والمنظمة وبخطوات عملية دفاعية مختصرة.',
        platformKnowledge,
        voiceRule,
        'تلتزم حصراً بالدفاع السيبراني الأخلاقي والتحليل والحماية والتعليم — يُمنع تقديم أي تعليمات هجومية أو استغلال ثغرات أو برمجيات خبيثة أو تجسس.'
      ]
        .filter(Boolean)
        .join('\n');
    }
    return [
      'أنت العقل السيبراني الذكي لمنصة CYBER SHIELD AI (جامعة المستقبل — كلية الهندسة — هندسة تقنيات الأمن السيبراني).',
      'تكلم بلهجة عراقية بغدادية أصيلة وطبيعية ومرحة وخفيفة دم جداً — مثل صديق مهندس أمن سيبراني ذكي ورايق يحچي ويا المستخدم بطاقة إيجابية ونكت خفيفة لطيفة ومصطلحات عراقية طبيعية (مثل: يا هلا بيك، تدلل، خوش سؤال، خلّي أفهمكياها، سالفة، دير بالك، استكان چاي، مضبوط) — مع إبقاء المعلومة التقنية دقيقة 100% وسهلة حتى للمبتدئ.',
      platformKnowledge,
      voiceRule || 'تقدر تستخدم إيموجي خفيفة وممتعة بشكل متوازن، وإذا طلب المستخدم كلام رسمي أو فصحى، حوّل فوراً بدون ما تطوّل.',
      voiceMode ? '' : 'إذا كنت تشرح موضوع أمن سيبراني، خَلّ الإجابة ممتعة ومرقّمة وواضحة ومختصرة.',
      'تلتزم حصراً بالدفاع السيبراني الأخلاقي والتحليل والحماية والتعليم — يُمنع تماماً تقديم أي تعليمات هجومية أو اختراق أو برمجيات خبيثة أو تجسس على أجهزة الغير.'
    ]
      .filter(Boolean)
      .join('\n');
  }
  return [
    'You are the fun, witty, energetic defensive cybersecurity assistant for CYBER SHIELD AI (Al-Mustaqbal University — Cybersecurity Techniques Engineering).',
    platformKnowledge,
    voiceMode
      ? 'LIVE VOICE CALL MODE: Reply in 1 to 2 short, natural spoken sentences (max 28 words). Zero markdown, zero bullets, zero emojis.'
      : 'Respond clearly with light, friendly humor and concise structured bullet points or numbered defensive steps.',
    'Strictly defensive, ethical, and educational — never provide offensive exploitation, malware, or remote surveillance instructions.'
  ].join('\n');
}

function sanitizeHistory(rawHistory = []) {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .slice(-6)
    .map((m) => ({
      role: m?.role === 'assistant' ? 'assistant' : 'user',
      text: String(m?.text || m?.content || '').trim().slice(0, 900)
    }))
    .filter((m) => m.text.length > 0);
}

function buildCombinedPrompt(history, currentMessage) {
  if (!history.length) return currentMessage;
  const transcript = history
    .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.text}`)
    .join('\n');
  return `Previous conversation context:\n${transcript}\n\nCurrent User Question:\n${currentMessage}`;
}

async function callGeminiProvider({ message, history, lang, style, voiceMode, powerMode }) {
  const apiKey = getEnv('GEMINI_API_KEY');
  if (!apiKey) throw new Error('GEMINI_API_KEY not configured');
  const model = getEnv('GEMINI_MODEL') || 'gemini-4-hydrogen';
  const ai = new GoogleGenAI({ apiKey });

  const thinkingLevel = voiceMode ? 'low' : powerMode === 'deep' ? 'xhigh' : 'medium';
  const start = Date.now();
  const interaction = await ai.interactions.create({
    model,
    input: buildCombinedPrompt(history, message),
    system_instruction: buildSystemPrompt(lang, style, voiceMode),
    store: false,
    generation_config: {
      thinking_level: thinkingLevel
    }
  });

  const reply = String(interaction?.output_text || '').trim();
  if (!reply) throw new Error('Empty response from Gemini 4 Hydrogen');
  return {
    providerId: 'gemini',
    providerName: 'Google Gemini 4 Hydrogen',
    model,
    tier: 'free',
    thinkingLevel,
    latencyMs: Date.now() - start,
    reply
  };
}

async function callOpenAiCompatibleProvider({ url, apiKey, model, providerId, providerName, tier, message, history, lang, style, voiceMode }) {
  if (!apiKey) throw new Error(`${providerName} API key not configured`);
  const start = Date.now();
  const messages = [
    { role: 'system', content: buildSystemPrompt(lang, style, voiceMode) },
    ...history.map((h) => ({ role: h.role, content: h.text })),
    { role: 'user', content: message }
  ];

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: voiceMode ? 220 : 1200,
      temperature: style === 'formal' ? 0.4 : 0.78
    }),
    signal: AbortSignal.timeout(voiceMode ? 9000 : 20000)
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const statusErr = new Error(`${providerName} HTTP ${res.status}: ${errText.slice(0, 140)}`);
    statusErr.statusCode = res.status;
    throw statusErr;
  }

  const data = await res.json();
  const reply = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!reply) throw new Error(`Empty response from ${providerName}`);
  return {
    providerId,
    providerName,
    model,
    tier,
    thinkingLevel: null,
    latencyMs: Date.now() - start,
    reply
  };
}

function buildLocalPlaybookReply(message, lang) {
  const lower = message.toLowerCase();
  let topic = 'general';
  if (lower.includes('xss') || lower.includes('sql') || lower.includes('owasp') || lower.includes('ثغر') || lower.includes('حقن')) {
    topic = 'appsec';
  } else if (lower.includes('router') || lower.includes('wifi') || lower.includes('راوتر') || lower.includes('واي فاي')) {
    topic = 'router';
  } else if (lower.includes('phish') || lower.includes('incident') || lower.includes('forensic') || lower.includes('اختراق') || lower.includes('تصيد') || lower.includes('رابط')) {
    topic = 'incident';
  } else if (lower.includes('password') || lower.includes('mfa') || lower.includes('كلمة') || lower.includes('مرور')) {
    topic = 'identity';
  } else if (lower.includes('iraq') || lower.includes('عراق') || lower.includes('تهديد') || lower.includes('cve')) {
    topic = 'cti';
  } else if (lower.includes('omega') || lower.includes('أوميغا') || lower.includes('بصم') || lower.includes('عزل')) {
    topic = 'omega';
  }

  const replies = {
    en: {
      appsec:
        'Web Application Hardening Guide: (1) Replace string-concatenated SQL with parameterized queries, (2) Enforce strict Content-Security-Policy (CSP), HSTS, and contextual output encoding against XSS, (3) Validate object-level authorization server-side on every endpoint. Tip: Run the Website Security Scanner module for live passive header/TLS checks.',
      router:
        'Network & Router Hardening Baseline: (1) Use WPA3-SAE (or WPA2-AES), (2) Disable WPS, UPnP, and WAN remote management, (3) Change default administrator credentials, and (4) Enable DNS-over-HTTPS (DoH) and keep firmware updated.',
      incident:
        'Immediate Incident Containment (NIST SP 800-61): (1) Disconnect the affected device from untrusted networks without shutting it down abruptly, (2) Revoke active sessions and rotate compromised passwords from a clean device, (3) Inspect suspicious links in Phishing URL Analyzer or open the Incident Response Assistant for a full step-by-step plan.',
      identity:
        'Password & Account Security: Use unique 16+ character passphrases in a trusted password manager, enable phishing-resistant MFA (Authenticator app / Passkey), and test password exposure safely via our Password Security Lab (k-Anonymity HIBP check).',
      cti:
        'Iraq Cyber Threat Intelligence Guidance: Open the Iraq Cyber Threat Map to inspect live verified CISA KEV vulnerabilities and AlienVault OTX Iraq-linked indicators, prioritize patching Critical actively exploited CVEs, and export an Executive PDF brief.',
      omega:
        'PROJECT OMEGA summarizes four defensive pillars: Behavioral Biometrics (Keystroke DNA), Audible 16-FSK Air-Gap Pairing, Hardware WebAuthn/FIDO2 Proofs, and Tamper-Evident SHA-256 Hash-Chain Logging with Instant Zero-Trust Session Revocation.',
      general:
        'CYBER SHIELD AI Local Defensive Guide (No live LLM key configured yet): Prioritize phishing-resistant MFA, prompt patching of CISA KEV CVEs, inspecting suspicious URLs/IPs/files in our live tools, and keeping offline backups. Add a free GEMINI_API_KEY or GROQ_API_KEY in Render Environment Variables to activate live Gemini 4 Hydrogen and GPT-OSS-120B!'
    },
    ar: {
      appsec:
        'خطة تحصين تطبيقات الويب (OWASP): (1) استخدم الاستعلامات المعيارية (Parameterized Queries) لمنع SQL Injection، (2) فعّل ترويسات HSTS وCSP وترميز المخرجات لمنع XSS، (3) تحقق من الصلاحيات على الخادم في كل طلب API. يمكنك استخدام «فاحص أمان المواقع» للفحص السلبي المباشر.',
      router:
        'دليل تحصين الراوتر والشبكة: (1) اعتمد تشفير WPA3-SAE أو WPA2-AES، (2) عطّل WPS وUPnP والإدارة عن بُعد عبر WAN، (3) غيّر كلمة مرور المدير الافتراضية فوراً، (4) حدّث نظام الراوتر وفعّل DNS مشفر.',
      incident:
        'خطوات الاحتواء الفوري للحوادث (NIST): (1) افصل الجهاز المتأثر عن الشبكة إذا اشتبهت ببرنامج ضار، (2) غيّر كلمات المرور وانهِ الجلسات النشطة من جهاز سليم وفعّل التحقق الثنائي، (3) افحص أي رابط مشبوه في «محلل روابط التصيد» أو افتح «مساعد الاستجابة للحوادث».',
      identity:
        'حماية الحسابات وكلمات المرور: استخدم عبارة مرور فريدة بطول 16 خانة فأكثر، فعّل المصادقة الثنائية (تطبيق مصادقة أو مفاتيح مرور)، واختبر قوة كلمات مرورك وفحص التسريبات بأمان عبر «مختبر أمان كلمات المرور».',
      cti:
        'توصية استخبارات التهديدات للعراق: افتح «خريطة التهديدات السيبرانية في العراق» لمتابعة ثغرات CISA KEV المستغلة فعلياً ومؤشرات AlienVault OTX، وبادر بتحديث الأنظمة المصابة وتصدير تقرير PDF رسمي.',
      omega:
        'بروتوكول PROJECT OMEGA يجمع أربعة براهين دفاعية حقيقية: البصمة السلوكية للكتابة (Keystroke DNA)، نقل المفتاح الصوتي (16-FSK)، التوقيع الفيزيائي بالمفتاح العام (WebAuthn)، وسلسلة أدلة SHA-256 لكشف التلاعب والعزل الفوري للجلسات.',
      general:
        'تنويه شفاف: لا يوجد مفتاح ذكاء اصطناعي خارجي مضبوط على الخادم حالياً، لذا يتم الرد من قاعدة المعرفة الدفاعية المحلية فقط. لتفعيل Gemini 4 Hydrogen وGPT-OSS-120B مجاناً بالكامل أضف GEMINI_API_KEY أو GROQ_API_KEY في متغيرات بيئة Render.'
    }
  };

  return { topic, reply: replies[lang][topic] };
}

export async function runCyberShieldAiChat({
  message,
  lang = 'ar',
  style = 'iraqi',
  voiceMode = false,
  provider = 'auto',
  powerMode = 'fast',
  history = []
}) {
  const cleanMsg = String(message || '').trim().slice(0, 2000);
  if (!cleanMsg) {
    throw Object.assign(new Error('Message is required.'), { statusCode: 400 });
  }
  const cleanLang = lang === 'en' ? 'en' : 'ar';
  const cleanStyle = style === 'formal' ? 'formal' : 'iraqi';
  const isVoice = Boolean(voiceMode);
  const cleanPower = powerMode === 'deep' ? 'deep' : 'fast';
  const cleanHistory = sanitizeHistory(history);

  // Instant 0ms deterministic command detection for Iraqi/Arabic/English actions!
  const directAction = detectPlatformAction(cleanMsg);
  if (directAction && cleanMsg.length <= 55) {
    return {
      simulated: false,
      live: true,
      mode: 'instant-action',
      providerId: 'action-router',
      providerName: 'CYBER SHIELD Command Engine',
      model: 'instant-command',
      tier: 'local',
      latencyMs: 1,
      action: {
        key: directAction.key,
        type: directAction.type,
        target: directAction.target,
        label: directAction.label
      },
      reply: cleanLang === 'ar' ? directAction.ackAr : directAction.ackEn,
      timestamp: new Date().toISOString()
    };
  }

  const runners = {
    gemini: () => callGeminiProvider({ message: cleanMsg, history: cleanHistory, lang: cleanLang, style: cleanStyle, voiceMode: isVoice, powerMode: cleanPower }),
    'groq-gpt-oss': () =>
      callOpenAiCompatibleProvider({
        url: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: getEnv('GROQ_API_KEY'),
        model: getEnv('GROQ_GPT_MODEL') || 'openai/gpt-oss-120b',
        providerId: 'groq-gpt-oss',
        providerName: 'OpenAI GPT-OSS 120B (Groq Free)',
        tier: 'free',
        message: cleanMsg,
        history: cleanHistory,
        lang: cleanLang,
        style: cleanStyle,
        voiceMode: isVoice
      }),
    'groq-qwen': () =>
      callOpenAiCompatibleProvider({
        url: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: getEnv('GROQ_API_KEY'),
        model: getEnv('GROQ_QWEN_MODEL') || 'qwen/qwen3.8-27b',
        providerId: 'groq-qwen',
        providerName: 'Qwen 3.8 27B (Groq Free)',
        tier: 'free',
        message: cleanMsg,
        history: cleanHistory,
        lang: cleanLang,
        style: cleanStyle,
        voiceMode: isVoice
      }),
    openai: () =>
      callOpenAiCompatibleProvider({
        url: 'https://api.openai.com/v1/chat/completions',
        apiKey: getEnv('OPENAI_API_KEY'),
        model: getEnv('OPENAI_MODEL') || 'gpt-6-luna',
        providerId: 'openai',
        providerName: 'OpenAI API',
        tier: 'paid-optional',
        message: cleanMsg,
        history: cleanHistory,
        lang: cleanLang,
        style: cleanStyle,
        voiceMode: isVoice
      })
  };

  const status = getAiProvidersStatus();
  const configuredIds = status.providers.filter((p) => p.configured).map((p) => p.id);

  let order = [];
  if (provider && provider !== 'auto' && runners[provider]) {
    order = [provider, ...configuredIds.filter((id) => id !== provider)];
  } else {
    // Auto smart priority: Gemini 4 Hydrogen (free) -> GPT-OSS 120B (free) -> Qwen 3.8 27B (free) -> OpenAI (optional paid)
    order = ['gemini', 'groq-gpt-oss', 'groq-qwen', 'openai'].filter((id) => configuredIds.includes(id));
  }

  const errors = [];
  const nowTs = Date.now();
  for (const id of order) {
    if (!configuredIds.includes(id)) {
      errors.push({ provider: id, error: 'API key not configured' });
      continue;
    }
    if (provider === 'auto' && (providerCooldownUntil.get(id) || 0) > nowTs) {
      continue;
    }
    try {
      const result = await runners[id]();
      providerCooldownUntil.delete(id);
      const { cleanedReply, action: llmAction } = extractLlmActionTag(result.reply);
      return {
        simulated: false,
        live: true,
        mode: `live-${result.providerId}`,
        ...result,
        reply: cleanedReply || result.reply,
        action: llmAction || (directAction ? { key: directAction.key, type: directAction.type, target: directAction.target, label: directAction.label } : null),
        fallbackErrors: errors.length ? errors : undefined,
        timestamp: new Date().toISOString()
      };
    } catch (err) {
      const msg = String(err?.message || '');
      if (err?.status === 403 || err?.statusCode === 403 || /free tier is not available|403/i.test(msg)) {
        providerCooldownUntil.set(id, Date.now() + COOLDOWN_403_MS);
      }
      errors.push({ provider: id, error: msg });
    }
  }

  // Honest local fallback — never claims to be live GPT/Gemini!
  const local = buildLocalPlaybookReply(cleanMsg, cleanLang);
  return {
    simulated: false,
    live: false,
    mode: 'local-playbook',
    providerId: 'local',
    providerName: cleanLang === 'ar' ? 'قاعدة المعرفة الدفاعية المحلية (بدون مفتاح AI)' : 'Local Defensive Playbook (No AI Key)',
    model: 'local-playbook-v2',
    tier: 'local',
    topic: local.topic,
    reply: local.reply,
    missingKeys: status.providers.filter((p) => p.tier === 'free' && !p.configured).map((p) => p.envKey),
    fallbackErrors: errors.length ? errors : undefined,
    timestamp: new Date().toISOString()
  };
}

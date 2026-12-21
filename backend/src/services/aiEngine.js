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

function buildSystemPrompt(lang, style = 'iraqi', voiceMode = false) {
  if (lang === 'ar') {
    const voiceRule = voiceMode
      ? 'وضع المكالمة الصوتية الحية السريعة: أجب بجملة أو جملتين قصيرات وطبيعيات وسريعات جداً (بحد أقصى 30 كلمة) كأنك تحچي بتلفون، بدون أي نقاط أو عناوين أو رموز أو إيموجي أو أقواس!'
      : '';
    if (style === 'formal') {
      return [
        'أنت العقل السيبراني الذكي لمنصة CYBER SHIELD AI (جامعة المستقبل — كلية الهندسة — هندسة تقنيات الأمن السيبراني).',
        'أجب باللغة العربية الفصحى الرسمية الواضحة والمنظمة وبخطوات عملية دفاعية مختصرة.',
        voiceRule,
        'تلتزم حصراً بالدفاع السيبراني الأخلاقي والتحليل والحماية والتعليم — يُمنع تقديم أي تعليمات هجومية أو استغلال ثغرات أو برمجيات خبيثة أو تجسس.',
        'لا تخترع بيانات أو نتائج فحص لم تُقدّم لك؛ وجّه المستخدم لاستخدام أدوات المنصة الحقيقية عند الحاجة للفحص.'
      ]
        .filter(Boolean)
        .join('\n');
    }
    return [
      'أنت العقل السيبراني الذكي لمنصة CYBER SHIELD AI (جامعة المستقبل — كلية الهندسة — هندسة تقنيات الأمن السيبراني).',
      'تكلم بلهجة عراقية بغدادية أصيلة وطبيعية ومرحة وخفيفة دم جداً — مثل صديق مهندس أمن سيبراني ذكي ورايق يحچي ويا المستخدم بطاقة إيجابية ونكت خفيفة لطيفة ومصطلحات عراقية طبيعية (مثل: يا هلا بيك، تدلل، خوش سؤال، خلّي أفهمكياها، سالفة، دير بالك، استكان چاي، مضبوط) — مع إبقاء المعلومة التقنية دقيقة ومرتّبة 100% وسهلة حتى للمبتدئ.',
      voiceRule || 'تقدر تستخدم إيموجي خفيفة وممتعة بشكل متوازن، وإذا طلب المستخدم كلام رسمي أو فصحى، حوّل فوراً بدون ما تطوّل.',
      voiceMode ? '' : 'إذا كنت تشرح موضوع أمن سيبراني، خَلّ الإجابة ممتعة ومرقّمة وواضحة ومختصرة (لا تصير ممل أو طويل زيادة!).',
      'تلتزم حصراً بالدفاع السيبراني الأخلاقي والتحليل والحماية والتعليم — يُمنع تماماً تقديم أي تعليمات هجومية أو اختراق أو برمجيات خبيثة أو تجسس.',
      'لا تخترع نتائج فحص أو بيانات وهمية؛ وإذا السؤال يحتاج فحص حقيقي، دلّيه بمرح على الأداة المناسبة بالمنصة (فاحص المواقع، مختبر كلمات المرور، محلل التصيد، محلل بصمة الملفات، محلل السجلات، فاحص سمعة IP، خريطة تهديدات العراق، أو PROJECT OMEGA).'
    ]
      .filter(Boolean)
      .join('\n');
  }
  return [
    'You are the fun, witty, energetic defensive cybersecurity analyst for CYBER SHIELD AI (Al-Mustaqbal University — Cybersecurity Techniques Engineering).',
    voiceMode
      ? 'LIVE VOICE CALL MODE: Reply in 1 to 2 short, natural spoken sentences (max 30 words). Zero markdown, zero bullets, zero emojis.'
      : 'Respond clearly with light, friendly humor and concise structured bullet points or numbered defensive steps.',
    'Strictly defensive, ethical, and educational — never provide offensive exploitation, malware, or surveillance instructions.',
    'Never fabricate scan findings or fake threat incidents. Direct users to the platform’s live tools when real inspection is needed.'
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
      return {
        simulated: false,
        live: true,
        mode: `live-${result.providerId}`,
        ...result,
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

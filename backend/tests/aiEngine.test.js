import test from 'node:test';
import assert from 'node:assert/strict';

const {
  getAiProvidersStatus,
  runCyberShieldAiChat,
  checkAiRateLimit,
  checkTtsRateLimit,
  getTtsStatus,
  synthesizeArabicSpeech,
  detectPlatformAction,
  resetAiRateLimitForTests
} = await import('../src/services/aiEngine.js');

test('detectPlatformAction recognizes Iraqi dialect commands instantaneously', async () => {
  assert.equal(detectPlatformAction('افتح كامره')?.type, 'open_camera');
  assert.equal(detectPlatformAction('شغّل الكاميرا')?.type, 'open_camera');
  assert.equal(detectPlatformAction('شنو الي اتشوفه كدامك')?.type, 'describe_camera');
  assert.equal(detectPlatformAction('اوصفلي شنو تشوف بالكاميرا')?.type, 'describe_camera');
  assert.equal(detectPlatformAction('وديني على فاحص المواقع')?.target, '/app/website-scanner');
  assert.equal(detectPlatformAction('افتح خريطة العراق')?.target, '/app/iraq-threat-map');
  assert.equal(detectPlatformAction('افتح اوميغا')?.target, '/app/project-omega');
  assert.equal(detectPlatformAction('حول وضع فاتح')?.type, 'set_theme');
  assert.equal(detectPlatformAction('حول وضع فاتح')?.target, 'light');

  const instant = await runCyberShieldAiChat({ message: 'افتح كامره', lang: 'ar' });
  assert.equal(instant.mode, 'instant-action');
  assert.equal(instant.action.type, 'open_camera');
  assert.equal(instant.latencyMs, 1);
});

test('synthesizeArabicSpeech uses Groq Orpheus Arabic Neural TTS when GROQ_API_KEY is set', async () => {
  const prevG = process.env.GROQ_API_KEY;
  const prevA = process.env.AZURE_SPEECH_KEY;
  process.env.GROQ_API_KEY = 'gsk_test_tts';
  delete process.env.AZURE_SPEECH_KEY;

  const origFetch = globalThis.fetch;
  let capturedBody = null;
  globalThis.fetch = async (url, opts) => {
    assert.ok(String(url).includes('/audio/speech'));
    capturedBody = JSON.parse(opts.body);
    return {
      ok: true,
      arrayBuffer: async () => Buffer.from('RIFF_FAKE_WAV_BYTES').buffer
    };
  };

  try {
    assert.equal(getTtsStatus().activeProvider, 'groq-orpheus-arabic');
    const out = await synthesizeArabicSpeech({ text: '**يا هلا بيك!** شلونك؟ 😀', voice: 'fahad' });
    assert.equal(out.provider, 'groq-orpheus-arabic');
    assert.equal(out.contentType, 'audio/wav');
    assert.equal(capturedBody.model, 'canopylabs/orpheus-arabic-saudi');
    assert.equal(capturedBody.voice, 'fahad');
    assert.ok(!capturedBody.input.includes('**'));
    assert.ok(out.audioBuffer.length > 0);
  } finally {
    globalThis.fetch = origFetch;
    if (prevG) process.env.GROQ_API_KEY = prevG;
    else delete process.env.GROQ_API_KEY;
    if (prevA) process.env.AZURE_SPEECH_KEY = prevA;
  }

  resetAiRateLimitForTests();
  assert.equal(checkTtsRateLimit('9.9.9.9').allowed, true);
});

test('getAiProvidersStatus honestly reports configured vs missing free AI keys without leaking secrets', () => {
  const prevG = process.env.GEMINI_API_KEY;
  const prevQ = process.env.GROQ_API_KEY;
  const prevO = process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GROQ_API_KEY;
  delete process.env.OPENAI_API_KEY;

  const status = getAiProvidersStatus();
  assert.equal(status.liveAvailable, false);
  assert.equal(status.providers.find((p) => p.id === 'gemini').model, 'gemini-4-hydrogen');
  assert.equal(status.providers.find((p) => p.id === 'gemini').tier, 'free');
  assert.equal(status.providers.find((p) => p.id === 'groq-gpt-oss').model, 'openai/gpt-oss-120b');
  assert.equal(status.providers.find((p) => p.id === 'groq-gpt-oss').tier, 'free');
  assert.equal(status.providers.find((p) => p.id === 'groq-qwen').model, 'qwen/qwen3.8-27b');
  assert.equal(status.providers.find((p) => p.id === 'openai').tier, 'paid-optional');

  if (prevG) process.env.GEMINI_API_KEY = prevG;
  if (prevQ) process.env.GROQ_API_KEY = prevQ;
  if (prevO) process.env.OPENAI_API_KEY = prevO;
});

test('runCyberShieldAiChat falls back honestly to local-playbook when no API keys are set', async () => {
  const prevG = process.env.GEMINI_API_KEY;
  const prevQ = process.env.GROQ_API_KEY;
  const prevO = process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GROQ_API_KEY;
  delete process.env.OPENAI_API_KEY;

  const res = await runCyberShieldAiChat({ message: 'كيف أحمي من التصيد؟', lang: 'ar', provider: 'auto' });
  assert.equal(res.live, false);
  assert.equal(res.mode, 'local-playbook');
  assert.equal(res.topic, 'incident');
  assert.ok(res.reply.includes('التصيد') || res.reply.includes('كلمات المرور'));
  assert.ok(res.missingKeys.includes('GEMINI_API_KEY'));
  assert.ok(res.missingKeys.includes('GROQ_API_KEY'));

  if (prevG) process.env.GEMINI_API_KEY = prevG;
  if (prevQ) process.env.GROQ_API_KEY = prevQ;
  if (prevO) process.env.OPENAI_API_KEY = prevO;
});

test('runCyberShieldAiChat invokes Groq OpenAI-compatible endpoint cleanly with GROQ_API_KEY', async () => {
  const prevG = process.env.GEMINI_API_KEY;
  const prevQ = process.env.GROQ_API_KEY;
  delete process.env.GEMINI_API_KEY;
  process.env.GROQ_API_KEY = 'gsk_test_fake_key';

  const origFetch = globalThis.fetch;
  let capturedBody = null;
  globalThis.fetch = async (_url, opts) => {
    capturedBody = JSON.parse(opts.body);
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'استجابة تجريبية من Groq GPT-OSS-120B' } }] })
    };
  };

  try {
    const res = await runCyberShieldAiChat({
      message: 'Explain MFA briefly',
      lang: 'ar',
      provider: 'groq-gpt-oss'
    });
    assert.equal(res.live, true);
    assert.equal(res.providerId, 'groq-gpt-oss');
    assert.equal(res.model, 'openai/gpt-oss-120b');
    assert.equal(capturedBody.model, 'openai/gpt-oss-120b');
    assert.ok(res.reply.includes('Groq'));
  } finally {
    globalThis.fetch = origFetch;
    if (prevG) process.env.GEMINI_API_KEY = prevG;
    if (prevQ) process.env.GROQ_API_KEY = prevQ;
    else delete process.env.GROQ_API_KEY;
  }
});

test('checkAiRateLimit enforces per-IP quota cleanly', () => {
  resetAiRateLimitForTests();
  for (let i = 0; i < 20; i += 1) {
    assert.equal(checkAiRateLimit('1.2.3.4').allowed, true);
  }
  const blocked = checkAiRateLimit('1.2.3.4');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  assert.equal(checkAiRateLimit('5.6.7.8').allowed, true);
});

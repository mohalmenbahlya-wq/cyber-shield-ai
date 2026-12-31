// =========================================================================
// ISP COMMAND CENTER — Secure Instant Telegram NOC Alerts Service
// Security Rules:
//   - TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are read STRICTLY from server
//     process.env (Render Environment Variables) and NEVER returned to frontend
//     or written to logs.
//   - Built-in per-category Alert Cooldown prevents alert storms/flooding.
// =========================================================================

const DEFAULT_COOLDOWN_SEC = Math.max(
  30,
  Number(process.env.TELEGRAM_ALERT_COOLDOWN_SEC || 300) || 300
);

const tgState = {
  cooldowns: new Map(), // key -> lastSentMs
  sentCount: 0,
  lastSentAt: null,
  lastError: null,
  lastCategory: null
};

export function resetTelegramStateForTests() {
  tgState.cooldowns.clear();
  tgState.sentCount = 0;
  tgState.lastSentAt = null;
  tgState.lastError = null;
  tgState.lastCategory = null;
}

export function isTelegramConfigured() {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  return Boolean(token && chatId);
}

export function getTelegramStatus() {
  return {
    configured: isTelegramConfigured(),
    cooldownSeconds: DEFAULT_COOLDOWN_SEC,
    sentCount: tgState.sentCount,
    lastSentAt: tgState.lastSentAt,
    lastCategory: tgState.lastCategory,
    lastError: tgState.lastError
  };
}

function escapeHtml(text = '') {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function severityIcon(severity = 'warning') {
  if (severity === 'critical') return '🚨';
  if (severity === 'warning') return '⚠️';
  return 'ℹ️';
}

export async function sendTelegramNocAlert({
  category = 'general',
  severity = 'warning',
  titleAr = '',
  titleEn = '',
  detail = '',
  metricValue = '',
  force = false,
  cooldownSec = DEFAULT_COOLDOWN_SEC
} = {}) {
  if (!isTelegramConfigured()) {
    return { sent: false, skipped: true, reason: 'not_configured' };
  }

  const key = `${category}:${severity}`;
  const now = Date.now();
  const prev = tgState.cooldowns.get(key) || 0;
  if (!force && now - prev < cooldownSec * 1000) {
    return { sent: false, skipped: true, reason: 'cooldown_active' };
  }

  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();

  const icon = severityIcon(severity);
  const lines = [
    `${icon} <b>CYBER SHIELD ISP NOC ALERT</b>`,
    titleAr ? `<b>${escapeHtml(titleAr)}</b>` : '',
    titleEn ? `<i>${escapeHtml(titleEn)}</i>` : '',
    metricValue ? `📊 القيمة: <code>${escapeHtml(metricValue)}</code>` : '',
    detail ? `📝 ${escapeHtml(detail)}` : '',
    `🕒 ${new Date(now).toISOString().replace('T', ' ').slice(0, 19)} UTC`
  ].filter(Boolean);

  const text = lines.join('\n');
  tgState.cooldowns.set(key, now);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      }),
      signal: controller.signal
    });
    clearTimeout(timer);

    if (!resp.ok) {
      tgState.lastError = `Telegram API HTTP ${resp.status}`;
      return { sent: false, skipped: false, reason: tgState.lastError };
    }
    tgState.sentCount += 1;
    tgState.lastSentAt = new Date(now).toISOString();
    tgState.lastCategory = category;
    tgState.lastError = null;
    return { sent: true, skipped: false };
  } catch (err) {
    tgState.lastError = err?.name === 'AbortError' ? 'Telegram timeout' : 'Telegram network error';
    return { sent: false, skipped: false, reason: tgState.lastError };
  }
}

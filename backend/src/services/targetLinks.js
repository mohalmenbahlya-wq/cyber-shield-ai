import crypto from 'node:crypto';
import net from 'node:net';
import { resolvePublicGeoInfo, checkIpReputation } from './securityTools.js';
import {
  dbListSessions,
  dbInsertSession,
  dbGetSessionById,
  dbGetSessionByToken,
  dbUpdateSession,
  dbDeleteSession
} from './db.js';

let wsBroadcaster = null;

export function setTargetLinksBroadcaster(fn) {
  wsBroadcaster = fn;
}

function broadcastEvent(type, payload) {
  if (typeof wsBroadcaster === 'function') {
    wsBroadcaster({ type, payload, timestamp: new Date().toISOString() });
  }
}

export function normalizeSessionOptions(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    singleUse: Boolean(src.singleUse),
    includeThreatIntel: src.includeThreatIntel !== false,
    includeBrowserAudit: src.includeBrowserAudit !== false,
    includeLatencyTest: src.includeLatencyTest !== false,
    offerGpsOptIn: src.offerGpsOptIn !== false,
    offerBatteryOptIn: src.offerBatteryOptIn !== false
  };
}

function normalizeClientIp(rawIp) {
  let ip = String(rawIp || '').split(',')[0].trim();
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  if (ip === '::1') ip = '127.0.0.1';
  return ip || 'Unknown';
}

function isPrivateOrLocalIp(ip) {
  if (!net.isIP(ip)) return true;
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  const lower = ip.toLowerCase();
  return lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd');
}

function parseUserAgent(uaRaw = '') {
  const ua = String(uaRaw || '');

  let deviceType = 'Desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) {
    deviceType = 'Tablet';
  } else if (/mobile|iphone|ipod|android.*mobile|blackberry|iemobile|opera mini/i.test(ua)) {
    deviceType = 'Mobile';
  }

  let os = 'Unknown OS';
  if (/Windows NT 10\.0/i.test(ua)) os = 'Windows 10/11';
  else if (/Windows NT 6\./i.test(ua)) os = 'Windows';
  else if (/Android\s+([\d.]+)/i.test(ua)) os = `Android ${RegExp.$1}`;
  else if (/iPhone OS\s+([\d_]+)|CPU OS\s+([\d_]+)/i.test(ua)) os = `iOS ${(RegExp.$1 || RegExp.$2).replace(/_/g, '.')}`;
  else if (/Mac OS X\s+([\d_]+)/i.test(ua)) os = `macOS ${RegExp.$1.replace(/_/g, '.')}`;
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Unknown Browser';
  if (/Edg\/([\d.]+)/i.test(ua)) browser = `Microsoft Edge ${RegExp.$1.split('.')[0]}`;
  else if (/OPR\/([\d.]+)/i.test(ua)) browser = `Opera ${RegExp.$1.split('.')[0]}`;
  else if (/Chrome\/([\d.]+)/i.test(ua) && !/Edg\//i.test(ua)) browser = `Google Chrome ${RegExp.$1.split('.')[0]}`;
  else if (/Firefox\/([\d.]+)/i.test(ua)) browser = `Mozilla Firefox ${RegExp.$1.split('.')[0]}`;
  else if (/Version\/([\d.]+).*Safari/i.test(ua)) browser = `Safari ${RegExp.$1}`;
  else if (/Safari/i.test(ua)) browser = 'Safari';

  return { deviceType, os, browser };
}

async function resolvePublicIpGeo(ip) {
  if (isPrivateOrLocalIp(ip)) {
    return {
      isLocal: true,
      country: 'Local / Private Network',
      region: 'Loopback / LAN',
      isp: 'Local Environment',
      asn: null
    };
  }
  const g = await resolvePublicGeoInfo(ip);
  if (g.ok) {
    return {
      isLocal: false,
      country: g.country || 'Unknown',
      region: [g.city, g.region].filter(Boolean).join(', ') || 'Unknown',
      isp: g.isp || 'Unknown ISP',
      asn: g.asn || null
    };
  }
  return {
    isLocal: false,
    country: 'Geo Lookup Unavailable',
    region: 'Unavailable',
    isp: 'Unavailable',
    asn: null
  };
}

async function enrichConsentedIpReputation(ip) {
  if (isPrivateOrLocalIp(ip)) {
    return {
      checked: false,
      standing: 'private-local',
      summaryAr: 'شبكة محلية خاصة (لا يُفحص في قواعد التهديدات الخارجية)',
      summaryEn: 'Private/local network IP (external threat feeds N/A)'
    };
  }
  try {
    const rep = await checkIpReputation(ip);
    const sources = rep.sources || [];
    const dshield = sources.find((s) => s.name.includes('DShield'));
    const feodo = sources.find((s) => s.name.includes('Feodo'));
    const otx = sources.find((s) => s.name.includes('AlienVault OTX'));

    const dshieldReports = Number(dshield?.reports || 0);
    const feodoListed = feodo?.status === 'listed-c2';
    const otxPulses = Number(otx?.pulses || 0);

    let standing = 'clean';
    if (feodoListed || dshieldReports >= 50 || otxPulses >= 5) standing = 'alert';
    else if (dshieldReports > 0 || otxPulses > 0) standing = 'watch';

    return {
      checked: true,
      standing,
      dshieldReports,
      feodoListed,
      otxPulses: otx ? otxPulses : null,
      asn: rep.geolocation?.asn || null,
      summaryAr:
        standing === 'alert'
          ? 'تم رصد مؤشرات تهديد أو إدراج على هذا العنوان في مصادر الاستخبارات الحية'
          : standing === 'watch'
            ? 'توجد بلاغات محدودة مسجلة على هذا العنوان — يُنصح بالمراجعة'
            : 'سمعة نظيفة في SANS DShield وFeodo Tracker وAlienVault OTX',
      summaryEn:
        standing === 'alert'
          ? 'Threat intelligence alerts or blocklist listing detected for this IP'
          : standing === 'watch'
            ? 'Minor telemetry reports observed for this IP'
            : 'Clean standing across SANS DShield, Feodo Tracker & AlienVault OTX'
    };
  } catch {
    return {
      checked: false,
      standing: 'unavailable',
      summaryAr: 'تعذر الوصول لمصادر سمعة IP مؤقتاً',
      summaryEn: 'External threat intel lookup temporarily unavailable'
    };
  }
}

export async function listTargetLinkSessions() {
  const sessions = await dbListSessions();
  const consentedDevices = sessions.reduce((acc, s) => acc + (s.submissions?.length || 0), 0);
  const pendingSessions = sessions.filter((s) => s.status === 'pending').length;
  const revokedSessions = sessions.filter((s) => s.status === 'revoked').length;
  return {
    stats: {
      totalSessions: sessions.length,
      consentedDevices,
      pendingSessions,
      revokedSessions
    },
    sessions
  };
}

export async function createTargetLinkSession({ label, expiresInHours = 24, createdBy = 'admin', options = {} }) {
  const cleanLabel = String(label || '').trim() || 'Device Diagnostics Session';
  const hours = Math.min(168, Math.max(1, Number(expiresInHours) || 24));
  const now = Date.now();
  const normalizedOptions = normalizeSessionOptions(options);
  const session = await dbInsertSession({
    id: `TL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    token: crypto.randomBytes(18).toString('base64url'),
    label: cleanLabel.slice(0, 80),
    createdBy,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + hours * 60 * 60 * 1000).toISOString(),
    status: 'pending',
    options: normalizedOptions,
    submissions: []
  });

  broadcastEvent('session_created', session);
  return session;
}

export async function getTargetLinkSessionById(id) {
  return dbGetSessionById(id);
}

export async function revokeTargetLinkSession(id) {
  const existing = await dbGetSessionById(id);
  if (!existing) {
    const err = new Error('Session not found.');
    err.statusCode = 404;
    throw err;
  }
  const updated = await dbUpdateSession(existing.token, (s) => ({
    ...s,
    status: 'revoked'
  }));
  broadcastEvent('session_revoked', { id: existing.id, session: updated });
  return { revoked: true, session: updated };
}

export async function deleteTargetLinkSession(id) {
  const deleted = await dbDeleteSession(id);
  if (!deleted) {
    const err = new Error('Session not found.');
    err.statusCode = 404;
    throw err;
  }
  broadcastEvent('session_deleted', { id });
  return { deleted: true, id };
}

// Strict Consent-First Public Metadata (reads ONLY session label/policy/status; collects ZERO visitor data)
export async function getPublicSessionMetadata(token) {
  const session = await dbGetSessionByToken(token);
  if (!session) {
    const err = new Error('Invalid or removed target link.');
    err.statusCode = 404;
    throw err;
  }
  if (session.status === 'revoked') {
    const err = new Error('This diagnostic link has been revoked and closed by the administrator.');
    err.statusCode = 410;
    throw err;
  }
  if (Date.now() > Date.parse(session.expiresAt)) {
    const err = new Error('This target link has expired.');
    err.statusCode = 410;
    throw err;
  }
  const opts = normalizeSessionOptions(session.options);
  if (opts.singleUse && (session.submissions?.length || 0) >= 1) {
    const err = new Error('This single-use diagnostic link has already been completed and closed.');
    err.statusCode = 410;
    throw err;
  }
  return {
    id: session.id,
    token: session.token,
    label: session.label,
    expiresAt: session.expiresAt,
    status: session.status,
    options: opts
  };
}

export async function declinePublicSession(token) {
  const existing = await dbGetSessionByToken(token);
  if (!existing) {
    const err = new Error('Invalid or removed target link.');
    err.statusCode = 404;
    throw err;
  }
  if (existing.status === 'pending') {
    await dbUpdateSession(token, (s) => ({ ...s, status: 'declined' }));
    broadcastEvent('session_declined', { id: existing.id });
  }
  return { declined: true };
}

export async function submitConsentedTelemetry({ token, consentConfirmed, clientData = {}, reqIp, userAgent }) {
  if (consentConfirmed !== true) {
    const err = new Error('Explicit visitor consent is required before collecting or transmitting any device information.');
    err.statusCode = 400;
    throw err;
  }

  const existing = await dbGetSessionByToken(token);
  if (!existing) {
    const err = new Error('Invalid or removed target link.');
    err.statusCode = 404;
    throw err;
  }
  if (existing.status === 'revoked') {
    const err = new Error('This diagnostic link has been revoked and closed by the administrator.');
    err.statusCode = 410;
    throw err;
  }
  if (Date.now() > Date.parse(existing.expiresAt)) {
    const err = new Error('This target link has expired.');
    err.statusCode = 410;
    throw err;
  }

  const opts = normalizeSessionOptions(existing.options);
  if (opts.singleUse && (existing.submissions?.length || 0) >= 1) {
    const err = new Error('This single-use diagnostic link has already been completed.');
    err.statusCode = 410;
    throw err;
  }

  const publicIp = normalizeClientIp(reqIp);
  const [geo, threatIntel] = await Promise.all([
    resolvePublicIpGeo(publicIp),
    opts.includeThreatIntel ? enrichConsentedIpReputation(publicIp) : Promise.resolve(null)
  ]);
  const uaParsed = parseUserAgent(userAgent);

  // Non-invasive browser security posture (strictly no camera/mic/files/screenshots)
  let browserSecurity = null;
  if (opts.includeBrowserAudit && clientData.browserSecurity && typeof clientData.browserSecurity === 'object') {
    const bs = clientData.browserSecurity;
    browserSecurity = {
      secureContext: Boolean(bs.secureContext),
      webCryptoSupported: Boolean(bs.webCryptoSupported),
      cookiesEnabled: Boolean(bs.cookiesEnabled),
      doNotTrack: String(bs.doNotTrack || 'Unspecified').slice(0, 20),
      timezone: String(bs.timezone || 'Unknown').slice(0, 50),
      language: String(bs.language || 'Unknown').slice(0, 24),
      hardwareConcurrency: Number.isFinite(Number(bs.hardwareConcurrency)) ? Math.min(256, Math.max(1, Number(bs.hardwareConcurrency))) : null,
      pixelRatio: Number.isFinite(Number(bs.pixelRatio)) ? Number(Number(bs.pixelRatio).toFixed(2)) : null
    };
  }

  const latencyMs =
    opts.includeLatencyTest && Number.isFinite(Number(clientData.latencyMs))
      ? Math.min(15000, Math.max(1, Math.round(Number(clientData.latencyMs))))
      : null;

  // Separate optional GPS (only if session offered it AND visitor explicitly consented)
  let gps = null;
  if (
    opts.offerGpsOptIn &&
    clientData.gpsConsented === true &&
    clientData.gps &&
    typeof clientData.gps.latitude === 'number' &&
    typeof clientData.gps.longitude === 'number'
  ) {
    gps = {
      latitude: Number(clientData.gps.latitude.toFixed(6)),
      longitude: Number(clientData.gps.longitude.toFixed(6)),
      accuracyMeters: clientData.gps.accuracy ? Math.round(Number(clientData.gps.accuracy)) : null
    };
  }

  // Separate optional Battery (only if session offered it AND supported AND visitor explicitly consented)
  let battery = null;
  if (
    opts.offerBatteryOptIn &&
    clientData.batteryConsented === true &&
    clientData.battery &&
    typeof clientData.battery.levelPercent === 'number'
  ) {
    battery = {
      levelPercent: Math.min(100, Math.max(0, Math.round(clientData.battery.levelPercent))),
      charging: Boolean(clientData.battery.charging)
    };
  }

  const submission = {
    submissionId: `DEV-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    openedAt: clientData.openedAt || new Date().toISOString(),
    receivedAt: new Date().toISOString(),
    publicIp,
    country: geo.country,
    region: geo.region,
    isp: geo.isp,
    asn: threatIntel?.asn || geo.asn || null,
    isLocalIp: geo.isLocal,
    deviceType: uaParsed.deviceType,
    os: uaParsed.os,
    browser: uaParsed.browser,
    screenResolution: String(clientData.screenResolution || 'Unknown').slice(0, 40),
    connectionInfo: String(clientData.connectionInfo || 'Not exposed by browser').slice(0, 80),
    latencyMs,
    browserSecurity,
    threatIntel,
    gps,
    battery
  };

  const updatedSession = await dbUpdateSession(token, (s) => ({
    ...s,
    status: 'consented',
    submissions: [submission, ...(s.submissions || [])]
  }));

  broadcastEvent('consent_submitted', {
    sessionId: updatedSession.id,
    session: updatedSession,
    submission
  });

  return {
    accepted: true,
    sessionId: updatedSession.id,
    singleUseClosed: opts.singleUse,
    submission
  };
}

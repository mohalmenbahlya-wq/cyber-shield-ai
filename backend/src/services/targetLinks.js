import crypto from 'node:crypto';
import net from 'node:net';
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

  // Device Type
  let deviceType = 'Desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) {
    deviceType = 'Tablet';
  } else if (/mobile|iphone|ipod|android.*mobile|blackberry|iemobile|opera mini/i.test(ua)) {
    deviceType = 'Mobile';
  }

  // Operating System
  let os = 'Unknown OS';
  if (/Windows NT 10\.0/i.test(ua)) os = 'Windows 10/11';
  else if (/Windows NT 6\./i.test(ua)) os = 'Windows';
  else if (/Android\s+([\d.]+)/i.test(ua)) os = `Android ${RegExp.$1}`;
  else if (/iPhone OS\s+([\d_]+)|CPU OS\s+([\d_]+)/i.test(ua)) os = `iOS ${(RegExp.$1 || RegExp.$2).replace(/_/g, '.')}`;
  else if (/Mac OS X\s+([\d_]+)/i.test(ua)) os = `macOS ${RegExp.$1.replace(/_/g, '.')}`;
  else if (/Linux/i.test(ua)) os = 'Linux';

  // Browser & Version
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
      isp: 'Local Environment'
    };
  }
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(5000)
    });
    const data = await res.json();
    if (data?.success) {
      return {
        isLocal: false,
        country: data.country || 'Unknown',
        region: [data.city, data.region].filter(Boolean).join(', ') || 'Unknown',
        isp: data.connection?.isp || data.connection?.org || 'Unknown ISP'
      };
    }
  } catch {
    // Graceful fallback if external geo API unreachable
  }
  return {
    isLocal: false,
    country: 'Geo Lookup Unavailable',
    region: 'Unavailable',
    isp: 'Unavailable'
  };
}

export async function listTargetLinkSessions() {
  const sessions = await dbListSessions();
  const consentedDevices = sessions.reduce((acc, s) => acc + (s.submissions?.length || 0), 0);
  const pendingSessions = sessions.filter((s) => s.status === 'pending').length;
  return {
    stats: {
      totalSessions: sessions.length,
      consentedDevices,
      pendingSessions
    },
    sessions
  };
}

export async function createTargetLinkSession({ label, expiresInHours = 24, createdBy = 'admin' }) {
  const cleanLabel = String(label || '').trim() || 'Device Diagnostics Session';
  const hours = Math.min(168, Math.max(1, Number(expiresInHours) || 24));
  const now = Date.now();
  const session = await dbInsertSession({
    id: `TL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    token: crypto.randomBytes(18).toString('base64url'),
    label: cleanLabel.slice(0, 80),
    createdBy,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + hours * 60 * 60 * 1000).toISOString(),
    status: 'pending',
    submissions: []
  });

  broadcastEvent('session_created', session);
  return session;
}

export async function getTargetLinkSessionById(id) {
  return dbGetSessionById(id);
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

// Strict Consent-First Public Metadata (reads ONLY session label/status; collects ZERO visitor data)
export async function getPublicSessionMetadata(token) {
  const session = await dbGetSessionByToken(token);
  if (!session) {
    const err = new Error('Invalid or removed target link.');
    err.statusCode = 404;
    throw err;
  }
  if (Date.now() > Date.parse(session.expiresAt)) {
    const err = new Error('This target link has expired.');
    err.statusCode = 410;
    throw err;
  }
  return {
    id: session.id,
    token: session.token,
    label: session.label,
    expiresAt: session.expiresAt,
    status: session.status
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
  if (Date.now() > Date.parse(existing.expiresAt)) {
    const err = new Error('This target link has expired.');
    err.statusCode = 410;
    throw err;
  }

  const publicIp = normalizeClientIp(reqIp);
  const geo = await resolvePublicIpGeo(publicIp);
  const uaParsed = parseUserAgent(userAgent);

  // Separate optional GPS (only when explicitly consented by visitor)
  let gps = null;
  if (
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

  // Separate optional Battery (only when supported and explicitly consented by visitor)
  let battery = null;
  if (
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
    isLocalIp: geo.isLocal,
    deviceType: uaParsed.deviceType,
    os: uaParsed.os,
    browser: uaParsed.browser,
    screenResolution: String(clientData.screenResolution || 'Unknown').slice(0, 40),
    connectionInfo: String(clientData.connectionInfo || 'Not exposed by browser').slice(0, 80),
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
    submission
  };
}

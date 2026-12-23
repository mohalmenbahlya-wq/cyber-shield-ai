import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load backend/.env if present (without overriding explicit environment variables)
const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  if (typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  } else {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        if (!process.env[key]) process.env[key] = val;
      }
    }
  }
}

const { default: apiRouter } = await import('./routes/api.js');
const { default: ispRouter } = await import('./routes/ispRoutes.js');
const { verifyAdminToken } = await import('./services/auth.js');
const { verifyIspAgentToken, validateIspCookieToken } = await import('./services/ispAuth.js');
const {
  handleAgentConnected,
  handleAgentDisconnected,
  ingestAgentTelemetry,
  setIspLiveBroadcaster
} = await import('./services/ispEngine.js');
const { setTargetLinksBroadcaster } = await import('./services/targetLinks.js');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const IS_PROD = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.set('trust proxy', true);

// ---------- Allowed Origins Helper (CORS + WebSocket Origin Check) ----------
const EXTRA_ALLOWED_ORIGINS = new Set(
  String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);

function isOriginAllowed(origin, hostHeader) {
  if (!origin) return true; // same-origin navigation / curl / server-to-server
  const norm = String(origin).trim().toLowerCase().replace(/\/+$/, '');
  if (EXTRA_ALLOWED_ORIGINS.has(norm)) return true;
  try {
    const parsed = new URL(norm);
    const host = String(hostHeader || '').trim().toLowerCase();
    if (host && parsed.host.toLowerCase() === host) return true;
    // Allow local dev loopback during non-production
    if (!IS_PROD && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) return true;
  } catch {
    return false;
  }
  return false;
}

// ---------- Hardened Security Headers (CSP + HSTS + Frame Deny + Permissions) ----------
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        mediaSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", 'https:', 'wss:', 'ws:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"]
      }
    },
    strictTransportSecurity: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' }
  })
);

app.use((_req, res, next) => {
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(self), geolocation=(self), usb=(self), payment=(), browsing-topics=()'
  );
  next();
});

// ---------- Strict CORS (Same-Origin + Explicit Allowlist Only) ----------
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin) return next();
  if (!isOriginAllowed(origin, req.headers.host)) {
    return res.status(403).json({ error: 'Cross-origin request blocked by security policy.' });
  }
  return cors({
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })(req, res, next);
});

// ---------- Scoped JSON Body Limits (1MB default; 16MB only for media/upload endpoints) ----------
const MEDIA_LARGE_PATHS = new Set([
  '/api/ai-analyst/transcribe',
  '/api/ai-analyst/vision',
  '/api/lab/voice-deepfake/analyze',
  '/api/tools/file-hash'
]);
const jsonDefault = express.json({ limit: '1mb' });
const jsonMedia = express.json({ limit: '16mb' });
app.use((req, res, next) => {
  const pathname = (req.path || '').toLowerCase();
  if (MEDIA_LARGE_PATHS.has(pathname)) return jsonMedia(req, res, next);
  return jsonDefault(req, res, next);
});

// ---------- Redacted Request Logging (never log tokens/API keys in query strings) ----------
morgan.token('safe-url', (req) => {
  const raw = req.originalUrl || req.url || '/';
  return raw.replace(/([?&](?:token|api_key|key|access_token)=)[^&]+/gi, '$1[REDACTED]');
});
app.use(morgan(':method :safe-url :status :response-time ms'));

// ---------- Global API Rate Limiting (Anti-Abuse & PDF DoS Guard) ----------
const GLOBAL_WINDOW_MS = 60 * 1000;
const GLOBAL_MAX_API = 180;
const GLOBAL_MAX_PDF = 20;
const apiRateStore = new Map();
const pdfRateStore = new Map();

function hitRateWindow(store, key, max, now = Date.now()) {
  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      if (now - v.start >= GLOBAL_WINDOW_MS) store.delete(k);
    }
  }
  const cur = store.get(key);
  if (!cur || now - cur.start >= GLOBAL_WINDOW_MS) {
    store.set(key, { start: now, count: 1 });
    return { ok: true, retryAfter: 0 };
  }
  if (cur.count >= max) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((cur.start + GLOBAL_WINDOW_MS - now) / 1000)) };
  }
  cur.count += 1;
  return { ok: true, retryAfter: 0 };
}

app.use('/api', (req, res, next) => {
  if (req.path === '/health') return next();
  const clientIp = String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
  const apiLimit = hitRateWindow(apiRateStore, clientIp, GLOBAL_MAX_API);
  if (!apiLimit.ok) {
    res.setHeader('Retry-After', String(apiLimit.retryAfter));
    return res.status(429).json({ error: `Rate limit exceeded. Retry in ${apiLimit.retryAfter}s.` });
  }
  if (/\/pdf$/i.test(req.path || '')) {
    const pdfLimit = hitRateWindow(pdfRateStore, clientIp, GLOBAL_MAX_PDF);
    if (!pdfLimit.ok) {
      res.setHeader('Retry-After', String(pdfLimit.retryAfter));
      return res.status(429).json({ error: `PDF export limit exceeded. Retry in ${pdfLimit.retryAfter}s.` });
    }
  }
  return next();
});

app.use('/api/isp', ispRouter);
app.use('/api', apiRouter);

// Serve built frontend in production with smart immutable browser caching
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(
    express.static(frontendDist, {
      setHeaders: (res, filePath) => {
        const normalized = filePath.replace(/\\/g, '/').toLowerCase();
        if (normalized.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (normalized.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (/\.(jpg|jpeg|png|webp|svg|woff2|mp3|wav)$/.test(normalized)) {
          res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        }
      }
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// ---------- Central Error Handler (Never Leak Stack Traces or Internals) ----------
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload exceeds allowed security limit.' });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON payload.' });
  }
  console.error('[Server Error]', err?.message || err);
  const status = Number(err?.statusCode || err?.status) || 500;
  return res.status(status).json({
    error: status >= 500 ? 'Internal server error.' : (err?.message || 'Request failed.')
  });
});

const server = http.createServer(app);
// Recommended by Render docs to prevent 502 Bad Gateway proxy keep-alive race conditions
server.keepAliveTimeout = 120000;
server.headersTimeout = 125000;

// Authenticated WebSocket server for TARGET LINK INTELLIGENCE
// Uses Origin validation + first-message auth handshake (no token leaked in URLs/logs!)
const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
const ispAgentWss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });
const ispLiveWss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });

wss.on('error', (err) => {
  console.error('[WebSocketServer] Non-fatal error:', err.message);
});
ispAgentWss.on('error', (err) => {
  console.error('[ISP Agent WS] Non-fatal error:', err.message);
});
ispLiveWss.on('error', (err) => {
  console.error('[ISP Live WS] Non-fatal error:', err.message);
});

server.on('upgrade', (req, socket, head) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws/target-links') {
      if (!isOriginAllowed(req.headers.origin, req.headers.host)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
      return;
    }

    // Outbound LAN MikroTik Agent WebSocket (no browser Origin required; token auth on 1st message)
    if (reqUrl.pathname === '/ws/isp-agent') {
      ispAgentWss.handleUpgrade(req, socket, head, (ws) => {
        ispAgentWss.emit('connection', ws, req);
      });
      return;
    }

    // Browser ISP NOC Live Stream (Origin check + HttpOnly session cookie verified on upgrade!)
    if (reqUrl.pathname === '/ws/isp-live') {
      if (!isOriginAllowed(req.headers.origin, req.headers.host)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      validateIspCookieToken(req.headers.cookie || '', {
        touch: false,
        ipAddress: req.headers['x-forwarded-for'] || req.socket?.remoteAddress
      })
        .then((session) => {
          if (!session) {
            socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
            socket.destroy();
            return;
          }
          ispLiveWss.handleUpgrade(req, socket, head, (ws) => {
            ws.ispUser = session.user;
            ispLiveWss.emit('connection', ws, req);
          });
        })
        .catch(() => {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
        });
      return;
    }
  } catch {
    // Fall through to destroy
  }
  socket.destroy();
});

// ISP Agent Connection Handler (strict read-only telemetry ingestion)
ispAgentWss.on('connection', (ws, req) => {
  const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'lan-agent').split(',')[0].trim();
  ws.isAuthedAgent = false;
  const authTimer = setTimeout(() => {
    if (!ws.isAuthedAgent) ws.close(4401, 'Agent auth timeout');
  }, 6000);

  ws.on('error', (err) => console.error('[ISP Agent WS] Client error:', err.message));
  ws.on('close', () => {
    clearTimeout(authTimer);
    if (ws.isAuthedAgent) {
      handleAgentDisconnected({ ipAddress: clientIp, reason: 'Agent socket closed' }).catch(() => {});
    }
  });
  ws.on('message', async (data) => {
    try {
      const msg = JSON.parse(String(data || ''));
      if (!ws.isAuthedAgent) {
        if (msg?.type === 'agent_auth' && verifyIspAgentToken(msg.token)) {
          ws.isAuthedAgent = true;
          clearTimeout(authTimer);
          await handleAgentConnected({ info: msg.info || {}, ipAddress: clientIp });
          ws.send(JSON.stringify({ type: 'agent_authed', ok: true }));
          return;
        }
        clearTimeout(authTimer);
        ws.close(4401, 'Invalid agent token');
        return;
      }
      if (msg?.type === 'telemetry' && msg.payload && typeof msg.payload === 'object') {
        await ingestAgentTelemetry(msg.payload);
      }
    } catch {
      // ignore malformed frame without crashing server
    }
  });
});

// ISP Live Browser Stream Handler
ispLiveWss.on('connection', (ws) => {
  ws.on('error', (err) => console.error('[ISP Live WS] Client error:', err.message));
  ws.send(JSON.stringify({ type: 'isp_live_ready', user: ws.ispUser?.username || 'viewer' }));
});

setIspLiveBroadcaster((event) => {
  const payload = JSON.stringify(event);
  ispLiveWss.clients.forEach((client) => {
    if (client.readyState === 1) {
      try {
        client.send(payload);
      } catch {
        // ignore broken client socket
      }
    }
  });
});

wss.on('connection', (ws) => {
  ws.isAdmin = false;
  ws.on('error', (err) => {
    console.error('[WebSocket Client] Socket error:', err.message);
  });

  // Require first-message auth within 5 seconds so tokens never appear in URLs or proxy logs.
  const authTimer = setTimeout(() => {
    if (!ws.isAdmin) ws.close(4401, 'Auth timeout');
  }, 5000);

  ws.on('close', () => clearTimeout(authTimer));

  ws.on('message', (data) => {
    if (ws.isAdmin) return;
    try {
      const msg = JSON.parse(String(data || ''));
      if (msg?.type === 'auth' && typeof msg.token === 'string') {
        const admin = verifyAdminToken(msg.token);
        if (!admin) {
          clearTimeout(authTimer);
          ws.close(4401, 'Unauthorized');
          return;
        }
        ws.isAdmin = true;
        clearTimeout(authTimer);
        ws.send(JSON.stringify({ type: 'ws_connected', username: admin.username }));
      }
    } catch {
      clearTimeout(authTimer);
      ws.close(4401, 'Invalid auth message');
    }
  });
});

setTargetLinksBroadcaster((event) => {
  const payload = JSON.stringify(event);
  wss.clients.forEach((client) => {
    if (client.readyState === 1 && client.isAdmin) {
      try {
        client.send(payload);
      } catch {
        // Ignore broken client socket
      }
    }
  });
});

process.on('unhandledRejection', (reason) => {
  console.error('[Process] Unhandled Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`CYBER SHIELD AI backend listening on port ${PORT}`);
});

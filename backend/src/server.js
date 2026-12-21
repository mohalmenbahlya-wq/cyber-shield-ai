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
const { verifyAdminToken } = await import('./services/auth.js');
const { setTargetLinksBroadcaster } = await import('./services/targetLinks.js');
const { setOmegaBroadcaster, verifyOmegaSocketAuth } = await import('./services/omegaEngine.js');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.set('trust proxy', true);

app.use(
  helmet({
    contentSecurityPolicy: false
  })
);
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(morgan('dev'));

app.use('/api', apiRouter);

// Serve built frontend in production if present
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

const server = http.createServer(app);
// Recommended by Render docs to prevent 502 Bad Gateway proxy keep-alive race conditions
server.keepAliveTimeout = 120000;
server.headersTimeout = 125000;

// Dual WebSocket servers routed cleanly via noServer + single upgrade handler
const wss = new WebSocketServer({ noServer: true });
const omegaWss = new WebSocketServer({ noServer: true });

wss.on('error', (err) => {
  console.error('[WebSocketServer] Non-fatal error:', err.message);
});
omegaWss.on('error', (err) => {
  console.error('[OmegaWS] Non-fatal error:', err.message);
});

server.on('upgrade', (req, socket, head) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws/target-links') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
      return;
    }
    if (reqUrl.pathname === '/ws/omega') {
      omegaWss.handleUpgrade(req, socket, head, (ws) => {
        omegaWss.emit('connection', ws, req);
      });
      return;
    }
  } catch {
    // Fall through to destroy
  }
  socket.destroy();
});

wss.on('connection', (ws, req) => {
  ws.on('error', (err) => {
    console.error('[WebSocket Client] Socket error:', err.message);
  });
  try {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const token = reqUrl.searchParams.get('token') || '';
    const admin = verifyAdminToken(token);
    if (!admin) {
      ws.close(4401, 'Unauthorized');
      return;
    }
    ws.isAdmin = true;
    ws.send(JSON.stringify({ type: 'ws_connected', username: admin.username }));
  } catch {
    ws.close(4401, 'Unauthorized');
  }
});

omegaWss.on('connection', async (ws, req) => {
  ws.on('error', (err) => {
    console.error('[OmegaWS Client] Socket error:', err.message);
  });
  try {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const roomId = reqUrl.searchParams.get('roomId') || '';
    const role = reqUrl.searchParams.get('role') || '';
    const token = reqUrl.searchParams.get('token') || '';
    const auth = await verifyOmegaSocketAuth({ roomId, role, token });
    if (!auth.ok) {
      ws.close(4401, auth.reason || 'Unauthorized');
      return;
    }
    ws.omegaRoomId = auth.roomId;
    ws.omegaRole = auth.role;
    ws.send(JSON.stringify({ type: 'omega_ws_connected', roomId: auth.roomId, role: auth.role }));
  } catch {
    ws.close(4401, 'Unauthorized');
  }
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

setOmegaBroadcaster(({ roomId, target, event }) => {
  const payload = JSON.stringify(event);
  omegaWss.clients.forEach((client) => {
    if (client.readyState !== 1 || client.omegaRoomId !== roomId) return;
    if (target === 'host' && client.omegaRole !== 'host') return;
    if (target === 'nodes' && client.omegaRole !== 'node') return;
    try {
      client.send(payload);
    } catch {
      // Ignore broken client socket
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

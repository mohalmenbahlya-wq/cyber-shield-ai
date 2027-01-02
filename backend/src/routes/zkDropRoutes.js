import express from 'express';
import { createZkDrop, peekZkDropMeta, consumeZkDrop } from '../services/zkDropStore.js';

const router = express.Router();

// Simple per-IP rate limiter for drop creation (max 30 drops / 15 min)
const rateMap = new Map();
function checkDropRateLimit(req, res, next) {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const entry = rateMap.get(ip) || { count: 0, resetAt: now + 15 * 60 * 1000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 15 * 60 * 1000;
  }
  entry.count += 1;
  rateMap.set(ip, entry);
  if (entry.count > 30) {
    return res.status(429).json({ ok: false, error: 'Too many drops created. Please wait a few minutes.' });
  }
  return next();
}

router.post('/', checkDropRateLimit, async (req, res) => {
  try {
    const created = await createZkDrop({
      ciphertext: req.body?.ciphertext,
      iv: req.body?.iv,
      salt: req.body?.salt,
      hasPassphrase: req.body?.hasPassphrase,
      hint: req.body?.hint,
      ttlMinutes: req.body?.ttlMinutes,
      maxViews: req.body?.maxViews
    });
    return res.status(201).json({ ok: true, drop: created });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.get('/:id/meta', async (req, res) => {
  try {
    const meta = await peekZkDropMeta(req.params.id);
    if (!meta) {
      return res.status(404).json({ ok: false, error: 'Drop not found, expired, or already destroyed.' });
    }
    return res.json({ ok: true, drop: meta });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/:id/burn', async (req, res) => {
  try {
    const payload = await consumeZkDrop(req.params.id);
    if (!payload) {
      return res.status(404).json({ ok: false, error: 'Drop not found, expired, or already destroyed.' });
    }
    return res.json({ ok: true, drop: payload });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;

import crypto from 'node:crypto';
import { getSharedPool } from './db.js';

// =========================================================================
// CYBER SHIELD AI — ZERO-KNOWLEDGE SELF-DESTRUCT DROP STORE
//
// Security Model:
//  - Client encrypts payload locally with AES-256-GCM before sending.
//  - Server ONLY ever receives opaque ciphertext + IV + metadata.
//  - Decryption key lives strictly in URL fragment (#k=...) and NEVER touches server.
//  - Atomic Burn-After-Reading: reading decrements remaining_views and deletes
//    permanently once exhausted or expired.
// =========================================================================

const memDrops = new Map(); // id -> record
let schemaPromise = null;

async function ensureZkDropSchema() {
  const db = getSharedPool();
  if (!db) return null;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS zk_self_destruct_drops (
          id TEXT PRIMARY KEY,
          ciphertext TEXT NOT NULL,
          iv TEXT NOT NULL,
          salt TEXT,
          has_passphrase BOOLEAN NOT NULL DEFAULT FALSE,
          hint TEXT,
          remaining_views INTEGER NOT NULL DEFAULT 1,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      return db;
    })().catch((err) => {
      schemaPromise = null;
      console.error('[ZkDrop] Schema init warning:', err.message);
      return null;
    });
  }
  return schemaPromise;
}

function pruneExpiredMemory() {
  const now = Date.now();
  for (const [id, rec] of memDrops.entries()) {
    if (rec.expiresAtMs <= now || rec.remainingViews <= 0) {
      memDrops.delete(id);
    }
  }
}

export async function createZkDrop({
  ciphertext,
  iv,
  salt = null,
  hasPassphrase = false,
  hint = '',
  ttlMinutes = 60,
  maxViews = 1
}) {
  const ct = String(ciphertext || '').trim();
  const ivStr = String(iv || '').trim();
  if (!ct || ct.length > 260000) {
    const err = new Error('Invalid or oversized encrypted payload (max ~190 KB ciphertext).');
    err.statusCode = 400;
    throw err;
  }
  if (!ivStr || ivStr.length > 128) {
    const err = new Error('Missing or invalid AES-GCM IV.');
    err.statusCode = 400;
    throw err;
  }

  const clampedTtl = Math.min(7 * 24 * 60, Math.max(1, Number(ttlMinutes) || 60)); // 1 min .. 7 days
  const clampedViews = Math.min(5, Math.max(1, Math.floor(Number(maxViews) || 1)));
  const id = crypto.randomBytes(9).toString('base64url');
  const nowMs = Date.now();
  const expiresAtMs = nowMs + clampedTtl * 60 * 1000;
  const expiresAt = new Date(expiresAtMs).toISOString();
  const safeHint = String(hint || '').trim().slice(0, 120) || null;
  const safeSalt = salt ? String(salt).trim().slice(0, 128) : null;

  const record = {
    id,
    ciphertext: ct,
    iv: ivStr,
    salt: safeSalt,
    hasPassphrase: Boolean(hasPassphrase),
    hint: safeHint,
    remainingViews: clampedViews,
    expiresAtMs,
    expiresAt,
    createdAt: new Date(nowMs).toISOString()
  };

  pruneExpiredMemory();
  memDrops.set(id, record);

  const db = await ensureZkDropSchema();
  if (db) {
    try {
      await db.query(
        `INSERT INTO zk_self_destruct_drops (id, ciphertext, iv, salt, has_passphrase, hint, remaining_views, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [record.id, record.ciphertext, record.iv, record.salt, record.hasPassphrase, record.hint, record.remainingViews, record.expiresAt]
      );
    } catch (err) {
      console.error('[ZkDrop] DB insert warning:', err.message);
    }
  }

  return {
    id: record.id,
    hasPassphrase: record.hasPassphrase,
    hint: record.hint,
    remainingViews: record.remainingViews,
    expiresAt: record.expiresAt
  };
}

export async function peekZkDropMeta(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId || cleanId.length > 64) return null;
  pruneExpiredMemory();

  const db = await ensureZkDropSchema();
  if (db) {
    try {
      const { rows } = await db.query(
        `SELECT id, has_passphrase, hint, remaining_views, expires_at, created_at
         FROM zk_self_destruct_drops
         WHERE id = $1 AND expires_at > NOW() AND remaining_views > 0`,
        [cleanId]
      );
      if (rows[0]) {
        return {
          id: rows[0].id,
          exists: true,
          hasPassphrase: Boolean(rows[0].has_passphrase),
          hint: rows[0].hint || null,
          remainingViews: Number(rows[0].remaining_views),
          expiresAt: rows[0].expires_at instanceof Date ? rows[0].expires_at.toISOString() : String(rows[0].expires_at)
        };
      }
    } catch {
      // fall back to memory
    }
  }

  const mem = memDrops.get(cleanId);
  if (!mem || mem.expiresAtMs <= Date.now() || mem.remainingViews <= 0) return null;
  return {
    id: mem.id,
    exists: true,
    hasPassphrase: mem.hasPassphrase,
    hint: mem.hint,
    remainingViews: mem.remainingViews,
    expiresAt: mem.expiresAt
  };
}

export async function consumeZkDrop(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId || cleanId.length > 64) return null;
  pruneExpiredMemory();

  const db = await ensureZkDropSchema();
  if (db) {
    try {
      const { rows } = await db.query(
        `UPDATE zk_self_destruct_drops
         SET remaining_views = remaining_views - 1
         WHERE id = $1 AND expires_at > NOW() AND remaining_views > 0
         RETURNING id, ciphertext, iv, salt, has_passphrase, hint, remaining_views, expires_at`,
        [cleanId]
      );
      if (rows[0]) {
        const left = Number(rows[0].remaining_views);
        if (left <= 0) {
          await db.query(`DELETE FROM zk_self_destruct_drops WHERE id = $1`, [cleanId]).catch(() => {});
          memDrops.delete(cleanId);
        }
        return {
          id: rows[0].id,
          ciphertext: rows[0].ciphertext,
          iv: rows[0].iv,
          salt: rows[0].salt || null,
          hasPassphrase: Boolean(rows[0].has_passphrase),
          hint: rows[0].hint || null,
          remainingViewsAfter: Math.max(0, left),
          burned: left <= 0
        };
      }
      return null;
    } catch {
      // fall back to memory
    }
  }

  const mem = memDrops.get(cleanId);
  if (!mem || mem.expiresAtMs <= Date.now() || mem.remainingViews <= 0) {
    memDrops.delete(cleanId);
    return null;
  }
  mem.remainingViews -= 1;
  const burned = mem.remainingViews <= 0;
  if (burned) {
    memDrops.delete(cleanId);
  }
  return {
    id: mem.id,
    ciphertext: mem.ciphertext,
    iv: mem.iv,
    salt: mem.salt,
    hasPassphrase: mem.hasPassphrase,
    hint: mem.hint,
    remainingViewsAfter: Math.max(0, mem.remainingViews),
    burned
  };
}

export function resetZkDropsForTests() {
  memDrops.clear();
  schemaPromise = null;
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSharedPool } from './db.js';

// =========================================================================
// IRAQ INTEGRITY — National Officials Intelligence Directory (DB & Storage)
//
// - Normalized PostgreSQL schema (iraq_officials, iraq_official_positions,
//   iraq_official_records, iraq_official_sources) + JSON file fallback.
// - Strict magic-byte portrait validation (JPG / PNG / WEBP only, non-executable).
// - Immutable official UUID binding prevents name-collision portrait overwrites.
// - ZERO fabricated profiles, photos, or positions.
// =========================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_STORE_PATH = path.resolve(__dirname, '../data/iraqIntegrityStore.json');

export const OFFICIAL_CATEGORIES = [
  { id: 'president', rank: 1, ar: 'رئيس الجمهورية', en: 'President of the Republic' },
  { id: 'prime_minister', rank: 2, ar: 'رئيس مجلس الوزراء', en: 'Prime Minister' },
  { id: 'deputy_pm', rank: 3, ar: 'نواب رئيس الوزراء', en: 'Deputy Prime Ministers' },
  { id: 'minister', rank: 4, ar: 'الوزراء', en: 'Ministers' },
  { id: 'mp', rank: 5, ar: 'أعضاء مجلس النواب', en: 'Members of Parliament' },
  { id: 'committee_chair', rank: 6, ar: 'رؤساء اللجان النيابية', en: 'Parliamentary Committee Chairs' },
  { id: 'governor', rank: 7, ar: 'المحافظون', en: 'Governors' },
  { id: 'independent_body_head', rank: 8, ar: 'رؤساء الهيئات المستقلة', en: 'Heads of Independent Commissions' },
  { id: 'senior_official', rank: 9, ar: 'كبار المسؤولين والمديرين العامين', en: 'Senior Officials & Directors General' },
  { id: 'other_official', rank: 10, ar: 'المسؤولون في المؤسسات الحكومية الأخرى', en: 'Other Government Institution Officials' }
];

export const IRAQ_GOVERNORATES = [
  { id: 'baghdad', ar: 'بغداد', en: 'Baghdad' },
  { id: 'basra', ar: 'البصرة', en: 'Basra' },
  { id: 'ninawa', ar: 'نينوى', en: 'Nineveh' },
  { id: 'erbil', ar: 'أربيل', en: 'Erbil' },
  { id: 'sulaymaniyah', ar: 'السليمانية', en: 'Sulaymaniyah' },
  { id: 'duhok', ar: 'دهوك', en: 'Duhok' },
  { id: 'kirkuk', ar: 'كركوك', en: 'Kirkuk' },
  { id: 'najaf', ar: 'النجف', en: 'Najaf' },
  { id: 'karbala', ar: 'كربلاء', en: 'Karbala' },
  { id: 'babil', ar: 'بابل', en: 'Babil' },
  { id: 'anbar', ar: 'الأنبار', en: 'Anbar' },
  { id: 'diyala', ar: 'ديالى', en: 'Diyala' },
  { id: 'wasit', ar: 'واسط', en: 'Wasit' },
  { id: 'saladin', ar: 'صلاح الدين', en: 'Saladin' },
  { id: 'dhi_qar', ar: 'ذي قار', en: 'Dhi Qar' },
  { id: 'maysan', ar: 'ميسان', en: 'Maysan' },
  { id: 'muthanna', ar: 'المثنى', en: 'Muthanna' },
  { id: 'qadisiyyah', ar: 'القادسية', en: 'Al-Qadisiyyah' }
];

export const EVIDENCE_CLASSIFICATIONS = [
  { id: 'verified_fact', ar: 'معلومة موثقة', en: 'Verified Fact' },
  { id: 'published_allegation', ar: 'ادعاء منشور', en: 'Published Allegation' },
  { id: 'audit_indicator', ar: 'مؤشر يحتاج إلى تدقيق', en: 'Audit Indicator Requiring Review' },
  { id: 'pending_case', ar: 'قضية قيد النظر', en: 'Pending Judicial / Oversight Case' },
  { id: 'final_judicial_ruling', ar: 'قرار قضائي نهائي', en: 'Final Judicial Ruling' }
];

export const RECORD_SECTION_TYPES = new Set([
  'activity',
  'statement_decision',
  'declared_interest',
  'oversight_judicial',
  'official_response'
]);

export const DATA_STATUSES = new Set(['verified', 'needs_review', 'unavailable']);
export const REVIEW_STATUSES = new Set(['published', 'pending_review', 'archived']);

const VALID_CATEGORY_IDS = new Set(OFFICIAL_CATEGORIES.map((c) => c.id));
const VALID_EVIDENCE_IDS = new Set(EVIDENCE_CLASSIFICATIONS.map((c) => c.id));
const CATEGORY_RANK_MAP = Object.fromEntries(OFFICIAL_CATEGORIES.map((c) => [c.id, c.rank]));

const MAX_PORTRAIT_BYTES = 2 * 1024 * 1024; // 2 MB strict server cap

// ---------- Secure Portrait Image Validation (True Magic Bytes Only!) ----------
export function validateAndDecodePortraitImage(dataUrlOrBase64) {
  const raw = String(dataUrlOrBase64 || '').trim();
  if (!raw) {
    const err = new Error('Portrait image payload is required.');
    err.statusCode = 400;
    throw err;
  }

  let base64Body = raw;
  const dataUrlMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if (dataUrlMatch) {
    base64Body = dataUrlMatch[2].replace(/\s+/g, '');
  } else if (/^data:/i.test(raw)) {
    const err = new Error('Unsupported image MIME type. Only JPG, PNG, and WEBP images are permitted.');
    err.statusCode = 400;
    throw err;
  }

  let buffer;
  try {
    buffer = Buffer.from(base64Body, 'base64');
  } catch {
    const err = new Error('Invalid base64 image encoding.');
    err.statusCode = 400;
    throw err;
  }

  if (!buffer || buffer.length < 12) {
    const err = new Error('Image file is empty or corrupted.');
    err.statusCode = 400;
    throw err;
  }
  if (buffer.length > MAX_PORTRAIT_BYTES) {
    const err = new Error(`Image exceeds maximum allowed size of ${Math.round(MAX_PORTRAIT_BYTES / (1024 * 1024))} MB.`);
    err.statusCode = 413;
    throw err;
  }

  // Strictly verify true file magic bytes (blocks SVG, HTML, JS, PHP, EXE disguised as .jpg!)
  let detectedMime = null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detectedMime = 'image/jpeg';
  } else if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    detectedMime = 'image/png';
  } else if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    detectedMime = 'image/webp';
  }

  if (!detectedMime) {
    const err = new Error('File signature rejected: only genuine JPG, PNG, or WEBP binary images are allowed.');
    err.statusCode = 400;
    throw err;
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return {
    mime: detectedMime,
    buffer,
    base64: buffer.toString('base64'),
    sizeBytes: buffer.length,
    sha256
  };
}

function makeSlug(nameAr, nameEn, idSuffix) {
  const base = String(nameEn || nameAr || 'official')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'official'}-${idSuffix}`;
}

function sanitizeHttpUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

// ---------- Persistence Layer (PostgreSQL + Safe Local JSON Fallback) ----------
let schemaInitPromise = null;
let memStore = null; // { officials: [], positions: [], records: [], sources: [] }

function loadJsonFallback() {
  if (memStore) return memStore;
  try {
    if (fs.existsSync(JSON_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(JSON_STORE_PATH, 'utf8'));
      memStore = {
        officials: Array.isArray(parsed?.officials) ? parsed.officials : [],
        positions: Array.isArray(parsed?.positions) ? parsed.positions : [],
        records: Array.isArray(parsed?.records) ? parsed.records : [],
        sources: Array.isArray(parsed?.sources) ? parsed.sources : []
      };
      return memStore;
    }
  } catch {
    // ignore corrupt fallback
  }
  memStore = { officials: [], positions: [], records: [], sources: [] };
  return memStore;
}

function saveJsonFallback(store) {
  memStore = store;
  if (process.env.NODE_ENV === 'test' || process.env.IRAQ_INTEGRITY_MEMORY_ONLY === '1') return;
  try {
    fs.mkdirSync(path.dirname(JSON_STORE_PATH), { recursive: true });
    fs.writeFileSync(JSON_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // non-fatal on read-only FS
  }
}

export function resetIraqIntegrityStoreForTests() {
  memStore = { officials: [], positions: [], records: [], sources: [] };
}

async function ensureSchema() {
  const db = getSharedPool();
  if (!db) return null;
  if (!schemaInitPromise) {
    schemaInitPromise = db
      .query(`
        CREATE TABLE IF NOT EXISTS iraq_officials (
          id TEXT PRIMARY KEY,
          slug TEXT UNIQUE NOT NULL,
          external_qid TEXT UNIQUE,
          full_name_ar TEXT NOT NULL,
          full_name_en TEXT,
          category TEXT NOT NULL,
          current_position_ar TEXT,
          current_position_en TEXT,
          is_current BOOLEAN NOT NULL DEFAULT TRUE,
          tenure_start TEXT,
          tenure_end TEXT,
          governorate_ar TEXT,
          governorate_en TEXT,
          institution_ar TEXT,
          institution_en TEXT,
          party_or_bloc_ar TEXT,
          party_or_bloc_en TEXT,
          biography_ar TEXT,
          biography_en TEXT,
          data_status TEXT NOT NULL DEFAULT 'needs_review',
          review_status TEXT NOT NULL DEFAULT 'pending_review',
          portrait_mime TEXT,
          portrait_data_b64 TEXT,
          portrait_sha256 TEXT,
          portrait_source_url TEXT,
          portrait_updated_at TIMESTAMPTZ,
          last_collected_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_iraq_officials_cat ON iraq_officials (category, is_current, review_status);

        CREATE TABLE IF NOT EXISTS iraq_official_positions (
          id TEXT PRIMARY KEY,
          official_id TEXT NOT NULL REFERENCES iraq_officials(id) ON DELETE CASCADE,
          title_ar TEXT NOT NULL,
          title_en TEXT,
          institution_ar TEXT,
          institution_en TEXT,
          category TEXT NOT NULL DEFAULT 'other_official',
          is_current BOOLEAN NOT NULL DEFAULT FALSE,
          start_date TEXT,
          end_date TEXT,
          source_url TEXT,
          verification_status TEXT NOT NULL DEFAULT 'needs_review',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_iraq_pos_official ON iraq_official_positions (official_id);

        CREATE TABLE IF NOT EXISTS iraq_official_records (
          id TEXT PRIMARY KEY,
          official_id TEXT NOT NULL REFERENCES iraq_officials(id) ON DELETE CASCADE,
          section_type TEXT NOT NULL,
          evidence_classification TEXT NOT NULL DEFAULT 'verified_fact',
          title_ar TEXT NOT NULL,
          title_en TEXT,
          summary_ar TEXT,
          summary_en TEXT,
          source_name TEXT,
          source_url TEXT,
          published_at TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_iraq_rec_official ON iraq_official_records (official_id, section_type);

        CREATE TABLE IF NOT EXISTS iraq_official_sources (
          id TEXT PRIMARY KEY,
          official_id TEXT NOT NULL REFERENCES iraq_officials(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          publisher TEXT,
          url TEXT NOT NULL,
          published_at TEXT,
          retrieved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          verification_status TEXT NOT NULL DEFAULT 'verified'
        );
        CREATE INDEX IF NOT EXISTS idx_iraq_src_official ON iraq_official_sources (official_id);
      `)
      .then(() => db)
      .catch((err) => {
        console.error('[Iraq Integrity DB Init Error]', err.message);
        schemaInitPromise = null;
        return null;
      });
  }
  return schemaInitPromise;
}

function toCardDto(row) {
  const hasPortrait = Boolean(row.portrait_data_b64 || row.portrait_source_url);
  const portraitUrl = row.portrait_data_b64
    ? `/api/iraq-integrity/officials/${encodeURIComponent(row.id)}/portrait?v=${encodeURIComponent(row.portrait_sha256?.slice(0, 10) || '1')}`
    : row.portrait_source_url || null;
  return {
    id: row.id,
    slug: row.slug,
    externalQid: row.external_qid || null,
    fullNameAr: row.full_name_ar,
    fullNameEn: row.full_name_en || '',
    category: row.category,
    categoryRank: CATEGORY_RANK_MAP[row.category] || 99,
    currentPositionAr: row.current_position_ar || '',
    currentPositionEn: row.current_position_en || '',
    isCurrent: Boolean(row.is_current),
    tenureStart: row.tenure_start || null,
    tenureEnd: row.tenure_end || null,
    governorateAr: row.governorate_ar || '',
    governorateEn: row.governorate_en || '',
    institutionAr: row.institution_ar || '',
    institutionEn: row.institution_en || '',
    partyOrBlocAr: row.party_or_bloc_ar || '',
    partyOrBlocEn: row.party_or_bloc_en || '',
    biographyAr: row.biography_ar || '',
    biographyEn: row.biography_en || '',
    dataStatus: row.data_status || 'needs_review',
    reviewStatus: row.review_status || 'pending_review',
    hasPortrait,
    portraitUrl,
    portraitUpdatedAt: row.portrait_updated_at ? new Date(row.portrait_updated_at).toISOString() : null,
    lastCollectedAt: row.last_collected_at ? new Date(row.last_collected_at).toISOString() : null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString()
  };
}

function mapPositionRow(r) {
  return {
    id: r.id,
    officialId: r.official_id,
    titleAr: r.title_ar,
    titleEn: r.title_en || '',
    institutionAr: r.institution_ar || '',
    institutionEn: r.institution_en || '',
    category: r.category || 'other_official',
    isCurrent: Boolean(r.is_current),
    startDate: r.start_date || null,
    endDate: r.end_date || null,
    sourceUrl: r.source_url || null,
    verificationStatus: r.verification_status || 'needs_review'
  };
}

function mapRecordRow(r) {
  return {
    id: r.id,
    officialId: r.official_id,
    sectionType: r.section_type,
    evidenceClassification: r.evidence_classification || 'verified_fact',
    titleAr: r.title_ar,
    titleEn: r.title_en || '',
    summaryAr: r.summary_ar || '',
    summaryEn: r.summary_en || '',
    sourceName: r.source_name || '',
    sourceUrl: r.source_url || null,
    publishedAt: r.published_at || null,
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString()
  };
}

function mapSourceRow(r) {
  return {
    id: r.id,
    officialId: r.official_id,
    title: r.title,
    publisher: r.publisher || '',
    url: r.url,
    publishedAt: r.published_at || null,
    retrievedAt: r.retrieved_at ? new Date(r.retrieved_at).toISOString() : new Date().toISOString(),
    verificationStatus: r.verification_status || 'verified'
  };
}

// ---------- Directory Queries (Search, Filter, Sort, Full Independent Dossier) ----------
export async function listOfficials({
  q = '',
  category = '',
  governorate = '',
  party = '',
  tenure = 'all', // 'all' | 'current' | 'former'
  dataStatus = '',
  reviewStatus = 'published', // 'published' | 'all' | 'pending_review' | 'archived'
  sort = 'position' // 'position' | 'alpha_ar' | 'alpha_en' | 'updated'
} = {}) {
  const db = await ensureSchema();
  let rows;
  if (db) {
    const res = await db.query(`SELECT * FROM iraq_officials ORDER BY updated_at DESC`);
    rows = res.rows;
  } else {
    rows = [...loadJsonFallback().officials];
  }

  let items = rows.map(toCardDto);

  if (reviewStatus && reviewStatus !== 'all') {
    items = items.filter((o) => o.reviewStatus === reviewStatus);
  }
  if (category && category !== 'all') {
    items = items.filter((o) => o.category === category);
  }
  if (tenure === 'current') {
    items = items.filter((o) => o.isCurrent === true);
  } else if (tenure === 'former') {
    items = items.filter((o) => o.isCurrent === false);
  }
  if (dataStatus && dataStatus !== 'all') {
    items = items.filter((o) => o.dataStatus === dataStatus);
  }
  if (governorate.trim()) {
    const g = governorate.trim().toLowerCase();
    items = items.filter(
      (o) =>
        o.governorateAr.toLowerCase().includes(g) ||
        o.governorateEn.toLowerCase().includes(g) ||
        o.institutionAr.toLowerCase().includes(g) ||
        o.institutionEn.toLowerCase().includes(g)
    );
  }
  if (party.trim()) {
    const p = party.trim().toLowerCase();
    items = items.filter(
      (o) => o.partyOrBlocAr.toLowerCase().includes(p) || o.partyOrBlocEn.toLowerCase().includes(p)
    );
  }
  if (q.trim()) {
    const needle = q.trim().toLowerCase();
    items = items.filter((o) =>
      [
        o.fullNameAr,
        o.fullNameEn,
        o.currentPositionAr,
        o.currentPositionEn,
        o.governorateAr,
        o.governorateEn,
        o.institutionAr,
        o.institutionEn,
        o.partyOrBlocAr,
        o.partyOrBlocEn
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    );
  }

  if (sort === 'alpha_ar') {
    items.sort((a, b) => a.fullNameAr.localeCompare(b.fullNameAr, 'ar'));
  } else if (sort === 'alpha_en') {
    items.sort((a, b) => (a.fullNameEn || a.fullNameAr).localeCompare(b.fullNameEn || b.fullNameAr, 'en'));
  } else if (sort === 'updated') {
    items.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  } else {
    // Default: by constitutional/institutional rank, current before former, then alphabetical
    items.sort(
      (a, b) =>
        a.categoryRank - b.categoryRank ||
        Number(b.isCurrent) - Number(a.isCurrent) ||
        a.fullNameAr.localeCompare(b.fullNameAr, 'ar')
    );
  }

  return items;
}

export async function getOfficialDossier(id, { includeUnpublished = false } = {}) {
  const db = await ensureSchema();
  let officialRow = null;
  let posRows = [];
  let recRows = [];
  let srcRows = [];

  if (db) {
    const oRes = await db.query(`SELECT * FROM iraq_officials WHERE id = $1`, [id]);
    officialRow = oRes.rows[0] || null;
    if (officialRow) {
      const [pRes, rRes, sRes] = await Promise.all([
        db.query(`SELECT * FROM iraq_official_positions WHERE official_id = $1 ORDER BY is_current DESC, start_date DESC NULLS LAST`, [id]),
        db.query(`SELECT * FROM iraq_official_records WHERE official_id = $1 ORDER BY published_at DESC NULLS LAST, created_at DESC`, [id]),
        db.query(`SELECT * FROM iraq_official_sources WHERE official_id = $1 ORDER BY retrieved_at DESC`, [id])
      ]);
      posRows = pRes.rows;
      recRows = rRes.rows;
      srcRows = sRes.rows;
    }
  } else {
    const store = loadJsonFallback();
    officialRow = store.officials.find((o) => o.id === id) || null;
    if (officialRow) {
      posRows = store.positions.filter((p) => p.official_id === id);
      recRows = store.records.filter((r) => r.official_id === id);
      srcRows = store.sources.filter((s) => s.official_id === id);
    }
  }

  if (!officialRow) return null;
  if (!includeUnpublished && officialRow.review_status !== 'published') return null;

  const profile = toCardDto(officialRow);
  const positions = posRows.map(mapPositionRow);
  const records = recRows.map(mapRecordRow);
  const sources = srcRows.map(mapSourceRow);

  return {
    ...profile,
    positions,
    sections: {
      activity: records.filter((r) => r.sectionType === 'activity'),
      statementsDecisions: records.filter((r) => r.sectionType === 'statement_decision'),
      declaredInterests: records.filter((r) => r.sectionType === 'declared_interest'),
      oversightJudicial: records.filter((r) => r.sectionType === 'oversight_judicial'),
      officialResponses: records.filter((r) => r.sectionType === 'official_response')
    },
    records,
    sources
  };
}

export async function getDirectoryStats() {
  const all = await listOfficials({ reviewStatus: 'all' });
  const published = all.filter((o) => o.reviewStatus === 'published');
  const byCategory = {};
  for (const cat of OFFICIAL_CATEGORIES) byCategory[cat.id] = 0;
  for (const o of published) byCategory[o.category] = (byCategory[o.category] || 0) + 1;

  return {
    totalPublished: published.length,
    totalPendingReview: all.filter((o) => o.reviewStatus === 'pending_review').length,
    totalArchived: all.filter((o) => o.reviewStatus === 'archived').length,
    currentOfficials: published.filter((o) => o.isCurrent).length,
    formerOfficials: published.filter((o) => !o.isCurrent).length,
    verifiedProfiles: published.filter((o) => o.dataStatus === 'verified').length,
    needsReviewProfiles: published.filter((o) => o.dataStatus === 'needs_review').length,
    withPortraits: published.filter((o) => o.hasPortrait).length,
    byCategory
  };
}

// ---------- Admin CRUD Operations ----------
export async function createOfficial(input = {}) {
  const fullNameAr = String(input.fullNameAr || '').trim();
  if (fullNameAr.length < 2) {
    const err = new Error('Official Arabic full name (fullNameAr) is required.');
    err.statusCode = 400;
    throw err;
  }
  const category = VALID_CATEGORY_IDS.has(input.category) ? input.category : 'other_official';
  const dataStatus = DATA_STATUSES.has(input.dataStatus) ? input.dataStatus : 'needs_review';
  const reviewStatus = REVIEW_STATUSES.has(input.reviewStatus) ? input.reviewStatus : 'pending_review';
  const externalQid = input.externalQid ? String(input.externalQid).trim().toUpperCase() : null;
  const tenureEnd = input.tenureEnd ? String(input.tenureEnd).trim() : null;
  // Rule: if tenureEnd is set in the past, NEVER mark official as current!
  const isCurrent = tenureEnd ? false : input.isCurrent !== false;

  const id = `irq_${crypto.randomBytes(6).toString('hex')}`;
  const slug = makeSlug(fullNameAr, input.fullNameEn, id.slice(-6));
  const nowIso = new Date().toISOString();

  const row = {
    id,
    slug,
    external_qid: externalQid,
    full_name_ar: fullNameAr,
    full_name_en: String(input.fullNameEn || '').trim(),
    category,
    current_position_ar: String(input.currentPositionAr || '').trim(),
    current_position_en: String(input.currentPositionEn || '').trim(),
    is_current: isCurrent,
    tenure_start: input.tenureStart ? String(input.tenureStart).trim() : null,
    tenure_end: tenureEnd,
    governorate_ar: String(input.governorateAr || '').trim(),
    governorate_en: String(input.governorateEn || '').trim(),
    institution_ar: String(input.institutionAr || '').trim(),
    institution_en: String(input.institutionEn || '').trim(),
    party_or_bloc_ar: String(input.partyOrBlocAr || '').trim(),
    party_or_bloc_en: String(input.partyOrBlocEn || '').trim(),
    biography_ar: String(input.biographyAr || '').trim(),
    biography_en: String(input.biographyEn || '').trim(),
    data_status: dataStatus,
    review_status: reviewStatus,
    portrait_mime: null,
    portrait_data_b64: null,
    portrait_sha256: null,
    portrait_source_url: sanitizeHttpUrl(input.portraitSourceUrl),
    portrait_updated_at: null,
    last_collected_at: input.lastCollectedAt || null,
    created_at: nowIso,
    updated_at: nowIso
  };

  const db = await ensureSchema();
  if (db) {
    if (externalQid) {
      const dup = await db.query(`SELECT id FROM iraq_officials WHERE external_qid = $1`, [externalQid]);
      if (dup.rows.length > 0) {
        const err = new Error(`Official with external identifier ${externalQid} already exists (${dup.rows[0].id}).`);
        err.statusCode = 409;
        throw err;
      }
    }
    await db.query(
      `INSERT INTO iraq_officials (
         id, slug, external_qid, full_name_ar, full_name_en, category, current_position_ar, current_position_en,
         is_current, tenure_start, tenure_end, governorate_ar, governorate_en, institution_ar, institution_en,
         party_or_bloc_ar, party_or_bloc_en, biography_ar, biography_en, data_status, review_status,
         portrait_source_url, last_collected_at, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)`,
      [
        row.id, row.slug, row.external_qid, row.full_name_ar, row.full_name_en, row.category,
        row.current_position_ar, row.current_position_en, row.is_current, row.tenure_start, row.tenure_end,
        row.governorate_ar, row.governorate_en, row.institution_ar, row.institution_en,
        row.party_or_bloc_ar, row.party_or_bloc_en, row.biography_ar, row.biography_en,
        row.data_status, row.review_status, row.portrait_source_url, row.last_collected_at, row.created_at, row.updated_at
      ]
    );
  } else {
    const store = loadJsonFallback();
    if (externalQid && store.officials.some((o) => o.external_qid === externalQid)) {
      const err = new Error(`Official with external identifier ${externalQid} already exists.`);
      err.statusCode = 409;
      throw err;
    }
    store.officials.push(row);
    saveJsonFallback(store);
  }

  return toCardDto(row);
}

export async function updateOfficial(id, updates = {}) {
  const db = await ensureSchema();
  const nowIso = new Date().toISOString();

  if (db) {
    const existingRes = await db.query(`SELECT * FROM iraq_officials WHERE id = $1`, [id]);
    if (!existingRes.rows.length) {
      const err = new Error('Official profile not found.');
      err.statusCode = 404;
      throw err;
    }
    const cur = existingRes.rows[0];
    const tenureEnd = updates.tenureEnd !== undefined ? (updates.tenureEnd ? String(updates.tenureEnd).trim() : null) : cur.tenure_end;
    const isCurrent = tenureEnd ? false : (updates.isCurrent !== undefined ? Boolean(updates.isCurrent) : cur.is_current);

    const next = {
      full_name_ar: updates.fullNameAr !== undefined ? String(updates.fullNameAr).trim() || cur.full_name_ar : cur.full_name_ar,
      full_name_en: updates.fullNameEn !== undefined ? String(updates.fullNameEn).trim() : cur.full_name_en,
      category: VALID_CATEGORY_IDS.has(updates.category) ? updates.category : cur.category,
      current_position_ar: updates.currentPositionAr !== undefined ? String(updates.currentPositionAr).trim() : cur.current_position_ar,
      current_position_en: updates.currentPositionEn !== undefined ? String(updates.currentPositionEn).trim() : cur.current_position_en,
      is_current: isCurrent,
      tenure_start: updates.tenureStart !== undefined ? (updates.tenureStart ? String(updates.tenureStart).trim() : null) : cur.tenure_start,
      tenure_end: tenureEnd,
      governorate_ar: updates.governorateAr !== undefined ? String(updates.governorateAr).trim() : cur.governorate_ar,
      governorate_en: updates.governorateEn !== undefined ? String(updates.governorateEn).trim() : cur.governorate_en,
      institution_ar: updates.institutionAr !== undefined ? String(updates.institutionAr).trim() : cur.institution_ar,
      institution_en: updates.institutionEn !== undefined ? String(updates.institutionEn).trim() : cur.institution_en,
      party_or_bloc_ar: updates.partyOrBlocAr !== undefined ? String(updates.partyOrBlocAr).trim() : cur.party_or_bloc_ar,
      party_or_bloc_en: updates.partyOrBlocEn !== undefined ? String(updates.partyOrBlocEn).trim() : cur.party_or_bloc_en,
      biography_ar: updates.biographyAr !== undefined ? String(updates.biographyAr).trim() : cur.biography_ar,
      biography_en: updates.biographyEn !== undefined ? String(updates.biographyEn).trim() : cur.biography_en,
      data_status: DATA_STATUSES.has(updates.dataStatus) ? updates.dataStatus : cur.data_status,
      review_status: REVIEW_STATUSES.has(updates.reviewStatus) ? updates.reviewStatus : cur.review_status,
      updated_at: nowIso
    };

    const { rows } = await db.query(
      `UPDATE iraq_officials SET
         full_name_ar=$1, full_name_en=$2, category=$3, current_position_ar=$4, current_position_en=$5,
         is_current=$6, tenure_start=$7, tenure_end=$8, governorate_ar=$9, governorate_en=$10,
         institution_ar=$11, institution_en=$12, party_or_bloc_ar=$13, party_or_bloc_en=$14,
         biography_ar=$15, biography_en=$16, data_status=$17, review_status=$18, updated_at=$19
       WHERE id=$20 RETURNING *`,
      [
        next.full_name_ar, next.full_name_en, next.category, next.current_position_ar, next.current_position_en,
        next.is_current, next.tenure_start, next.tenure_end, next.governorate_ar, next.governorate_en,
        next.institution_ar, next.institution_en, next.party_or_bloc_ar, next.party_or_bloc_en,
        next.biography_ar, next.biography_en, next.data_status, next.review_status, next.updated_at, id
      ]
    );
    return toCardDto(rows[0]);
  }

  const store = loadJsonFallback();
  const idx = store.officials.findIndex((o) => o.id === id);
  if (idx === -1) {
    const err = new Error('Official profile not found.');
    err.statusCode = 404;
    throw err;
  }
  const cur = store.officials[idx];
  const tenureEnd = updates.tenureEnd !== undefined ? (updates.tenureEnd ? String(updates.tenureEnd).trim() : null) : cur.tenure_end;
  const isCurrent = tenureEnd ? false : (updates.isCurrent !== undefined ? Boolean(updates.isCurrent) : cur.is_current);

  store.officials[idx] = {
    ...cur,
    full_name_ar: updates.fullNameAr !== undefined ? String(updates.fullNameAr).trim() || cur.full_name_ar : cur.full_name_ar,
    full_name_en: updates.fullNameEn !== undefined ? String(updates.fullNameEn).trim() : cur.full_name_en,
    category: VALID_CATEGORY_IDS.has(updates.category) ? updates.category : cur.category,
    current_position_ar: updates.currentPositionAr !== undefined ? String(updates.currentPositionAr).trim() : cur.current_position_ar,
    current_position_en: updates.currentPositionEn !== undefined ? String(updates.currentPositionEn).trim() : cur.current_position_en,
    is_current: isCurrent,
    tenure_start: updates.tenureStart !== undefined ? (updates.tenureStart ? String(updates.tenureStart).trim() : null) : cur.tenure_start,
    tenure_end: tenureEnd,
    governorate_ar: updates.governorateAr !== undefined ? String(updates.governorateAr).trim() : cur.governorate_ar,
    governorate_en: updates.governorateEn !== undefined ? String(updates.governorateEn).trim() : cur.governorate_en,
    institution_ar: updates.institutionAr !== undefined ? String(updates.institutionAr).trim() : cur.institution_ar,
    institution_en: updates.institutionEn !== undefined ? String(updates.institutionEn).trim() : cur.institution_en,
    party_or_bloc_ar: updates.partyOrBlocAr !== undefined ? String(updates.partyOrBlocAr).trim() : cur.party_or_bloc_ar,
    party_or_bloc_en: updates.partyOrBlocEn !== undefined ? String(updates.partyOrBlocEn).trim() : cur.party_or_bloc_en,
    biography_ar: updates.biographyAr !== undefined ? String(updates.biographyAr).trim() : cur.biography_ar,
    biography_en: updates.biographyEn !== undefined ? String(updates.biographyEn).trim() : cur.biography_en,
    data_status: DATA_STATUSES.has(updates.dataStatus) ? updates.dataStatus : cur.data_status,
    review_status: REVIEW_STATUSES.has(updates.reviewStatus) ? updates.reviewStatus : cur.review_status,
    updated_at: nowIso
  };
  saveJsonFallback(store);
  return toCardDto(store.officials[idx]);
}

export async function deleteOfficial(id) {
  const db = await ensureSchema();
  if (db) {
    const res = await db.query(`DELETE FROM iraq_officials WHERE id = $1 RETURNING id`, [id]);
    return res.rows.length > 0;
  }
  const store = loadJsonFallback();
  const prevLen = store.officials.length;
  store.officials = store.officials.filter((o) => o.id !== id);
  store.positions = store.positions.filter((p) => p.official_id !== id);
  store.records = store.records.filter((r) => r.official_id !== id);
  store.sources = store.sources.filter((s) => s.official_id !== id);
  saveJsonFallback(store);
  return store.officials.length < prevLen;
}

// ---------- Secure Portrait Upload / Read / Delete (Bound strictly to immutable Official ID) ----------
export async function saveOfficialPortrait(id, { imageData, expectedSlug = null } = {}) {
  const decoded = validateAndDecodePortraitImage(imageData);
  const nowIso = new Date().toISOString();
  const db = await ensureSchema();

  if (db) {
    const curRes = await db.query(`SELECT id, slug FROM iraq_officials WHERE id = $1`, [id]);
    if (!curRes.rows.length) {
      const err = new Error('Official profile not found.');
      err.statusCode = 404;
      throw err;
    }
    if (expectedSlug && curRes.rows[0].slug !== expectedSlug) {
      const err = new Error('Identity safety mismatch: target official slug does not match the selected profile.');
      err.statusCode = 409;
      throw err;
    }
    const { rows } = await db.query(
      `UPDATE iraq_officials
       SET portrait_mime = $1, portrait_data_b64 = $2, portrait_sha256 = $3, portrait_updated_at = $4, updated_at = $4
       WHERE id = $5 RETURNING *`,
      [decoded.mime, decoded.base64, decoded.sha256, nowIso, id]
    );
    return { official: toCardDto(rows[0]), mime: decoded.mime, sizeBytes: decoded.sizeBytes, sha256: decoded.sha256 };
  }

  const store = loadJsonFallback();
  const idx = store.officials.findIndex((o) => o.id === id);
  if (idx === -1) {
    const err = new Error('Official profile not found.');
    err.statusCode = 404;
    throw err;
  }
  if (expectedSlug && store.officials[idx].slug !== expectedSlug) {
    const err = new Error('Identity safety mismatch: target official slug does not match the selected profile.');
    err.statusCode = 409;
    throw err;
  }
  store.officials[idx] = {
    ...store.officials[idx],
    portrait_mime: decoded.mime,
    portrait_data_b64: decoded.base64,
    portrait_sha256: decoded.sha256,
    portrait_updated_at: nowIso,
    updated_at: nowIso
  };
  saveJsonFallback(store);
  return { official: toCardDto(store.officials[idx]), mime: decoded.mime, sizeBytes: decoded.sizeBytes, sha256: decoded.sha256 };
}

export async function removeOfficialPortrait(id) {
  const nowIso = new Date().toISOString();
  const db = await ensureSchema();
  if (db) {
    const { rows } = await db.query(
      `UPDATE iraq_officials
       SET portrait_mime = NULL, portrait_data_b64 = NULL, portrait_sha256 = NULL, portrait_source_url = NULL, portrait_updated_at = NULL, updated_at = $1
       WHERE id = $2 RETURNING *`,
      [nowIso, id]
    );
    if (!rows.length) {
      const err = new Error('Official profile not found.');
      err.statusCode = 404;
      throw err;
    }
    return toCardDto(rows[0]);
  }
  const store = loadJsonFallback();
  const idx = store.officials.findIndex((o) => o.id === id);
  if (idx === -1) {
    const err = new Error('Official profile not found.');
    err.statusCode = 404;
    throw err;
  }
  store.officials[idx] = {
    ...store.officials[idx],
    portrait_mime: null,
    portrait_data_b64: null,
    portrait_sha256: null,
    portrait_source_url: null,
    portrait_updated_at: null,
    updated_at: nowIso
  };
  saveJsonFallback(store);
  return toCardDto(store.officials[idx]);
}

export async function getOfficialPortraitBinary(id) {
  const db = await ensureSchema();
  let row = null;
  if (db) {
    const { rows } = await db.query(`SELECT portrait_mime, portrait_data_b64, portrait_sha256 FROM iraq_officials WHERE id = $1`, [id]);
    row = rows[0] || null;
  } else {
    row = loadJsonFallback().officials.find((o) => o.id === id) || null;
  }
  if (!row || !row.portrait_data_b64 || !row.portrait_mime) return null;
  return {
    mime: row.portrait_mime,
    sha256: row.portrait_sha256 || '',
    buffer: Buffer.from(row.portrait_data_b64, 'base64')
  };
}

// ---------- Positions, Evidentiary Records & Verified Sources CRUD ----------
export async function addOfficialPosition(officialId, input = {}) {
  const titleAr = String(input.titleAr || '').trim();
  if (!titleAr) {
    const err = new Error('Position Arabic title (titleAr) is required.');
    err.statusCode = 400;
    throw err;
  }
  const endDate = input.endDate ? String(input.endDate).trim() : null;
  const row = {
    id: `pos_${crypto.randomBytes(6).toString('hex')}`,
    official_id: officialId,
    title_ar: titleAr,
    title_en: String(input.titleEn || '').trim(),
    institution_ar: String(input.institutionAr || '').trim(),
    institution_en: String(input.institutionEn || '').trim(),
    category: VALID_CATEGORY_IDS.has(input.category) ? input.category : 'other_official',
    is_current: endDate ? false : Boolean(input.isCurrent),
    start_date: input.startDate ? String(input.startDate).trim() : null,
    end_date: endDate,
    source_url: sanitizeHttpUrl(input.sourceUrl),
    verification_status: DATA_STATUSES.has(input.verificationStatus) ? input.verificationStatus : 'needs_review',
    created_at: new Date().toISOString()
  };

  const db = await ensureSchema();
  if (db) {
    await db.query(
      `INSERT INTO iraq_official_positions (id, official_id, title_ar, title_en, institution_ar, institution_en, category, is_current, start_date, end_date, source_url, verification_status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        row.id, row.official_id, row.title_ar, row.title_en, row.institution_ar, row.institution_en,
        row.category, row.is_current, row.start_date, row.end_date, row.source_url, row.verification_status, row.created_at
      ]
    );
    await db.query(`UPDATE iraq_officials SET updated_at = NOW() WHERE id = $1`, [officialId]);
  } else {
    const store = loadJsonFallback();
    if (!store.officials.some((o) => o.id === officialId)) {
      const err = new Error('Official profile not found.');
      err.statusCode = 404;
      throw err;
    }
    store.positions.push(row);
    saveJsonFallback(store);
  }
  return mapPositionRow(row);
}

export async function deleteOfficialPosition(officialId, posId) {
  const db = await ensureSchema();
  if (db) {
    const res = await db.query(`DELETE FROM iraq_official_positions WHERE id = $1 AND official_id = $2 RETURNING id`, [posId, officialId]);
    return res.rows.length > 0;
  }
  const store = loadJsonFallback();
  const prev = store.positions.length;
  store.positions = store.positions.filter((p) => !(p.id === posId && p.official_id === officialId));
  saveJsonFallback(store);
  return store.positions.length < prev;
}

export async function addOfficialRecord(officialId, input = {}) {
  const sectionType = RECORD_SECTION_TYPES.has(input.sectionType) ? input.sectionType : 'statement_decision';
  const evidenceClassification = VALID_EVIDENCE_IDS.has(input.evidenceClassification)
    ? input.evidenceClassification
    : 'verified_fact';
  const titleAr = String(input.titleAr || '').trim();
  if (!titleAr) {
    const err = new Error('Record Arabic title (titleAr) is required.');
    err.statusCode = 400;
    throw err;
  }
  const sourceUrl = sanitizeHttpUrl(input.sourceUrl);
  const sourceName = String(input.sourceName || '').trim();
  if (!sourceUrl && !sourceName) {
    const err = new Error('Every record must include a verifiable source name or source URL.');
    err.statusCode = 400;
    throw err;
  }

  const row = {
    id: `rec_${crypto.randomBytes(6).toString('hex')}`,
    official_id: officialId,
    section_type: sectionType,
    evidence_classification: evidenceClassification,
    title_ar: titleAr,
    title_en: String(input.titleEn || '').trim(),
    summary_ar: String(input.summaryAr || '').trim(),
    summary_en: String(input.summaryEn || '').trim(),
    source_name: sourceName,
    source_url: sourceUrl,
    published_at: input.publishedAt ? String(input.publishedAt).trim() : null,
    created_at: new Date().toISOString()
  };

  const db = await ensureSchema();
  if (db) {
    await db.query(
      `INSERT INTO iraq_official_records (id, official_id, section_type, evidence_classification, title_ar, title_en, summary_ar, summary_en, source_name, source_url, published_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        row.id, row.official_id, row.section_type, row.evidence_classification, row.title_ar, row.title_en,
        row.summary_ar, row.summary_en, row.source_name, row.source_url, row.published_at, row.created_at
      ]
    );
    await db.query(`UPDATE iraq_officials SET updated_at = NOW() WHERE id = $1`, [officialId]);
  } else {
    const store = loadJsonFallback();
    if (!store.officials.some((o) => o.id === officialId)) {
      const err = new Error('Official profile not found.');
      err.statusCode = 404;
      throw err;
    }
    store.records.push(row);
    saveJsonFallback(store);
  }
  return mapRecordRow(row);
}

export async function deleteOfficialRecord(officialId, recId) {
  const db = await ensureSchema();
  if (db) {
    const res = await db.query(`DELETE FROM iraq_official_records WHERE id = $1 AND official_id = $2 RETURNING id`, [recId, officialId]);
    return res.rows.length > 0;
  }
  const store = loadJsonFallback();
  const prev = store.records.length;
  store.records = store.records.filter((r) => !(r.id === recId && r.official_id === officialId));
  saveJsonFallback(store);
  return store.records.length < prev;
}

export async function addOfficialSource(officialId, input = {}) {
  const title = String(input.title || '').trim();
  const url = sanitizeHttpUrl(input.url);
  if (!title || !url) {
    const err = new Error('Source title and valid http/https URL are required.');
    err.statusCode = 400;
    throw err;
  }
  const row = {
    id: `src_${crypto.randomBytes(6).toString('hex')}`,
    official_id: officialId,
    title,
    publisher: String(input.publisher || '').trim(),
    url,
    published_at: input.publishedAt ? String(input.publishedAt).trim() : null,
    retrieved_at: new Date().toISOString(),
    verification_status: DATA_STATUSES.has(input.verificationStatus) ? input.verificationStatus : 'verified'
  };

  const db = await ensureSchema();
  if (db) {
    await db.query(
      `INSERT INTO iraq_official_sources (id, official_id, title, publisher, url, published_at, retrieved_at, verification_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [row.id, row.official_id, row.title, row.publisher, row.url, row.published_at, row.retrieved_at, row.verification_status]
    );
    await db.query(`UPDATE iraq_officials SET updated_at = NOW() WHERE id = $1`, [officialId]);
  } else {
    const store = loadJsonFallback();
    if (!store.officials.some((o) => o.id === officialId)) {
      const err = new Error('Official profile not found.');
      err.statusCode = 404;
      throw err;
    }
    store.sources.push(row);
    saveJsonFallback(store);
  }
  return mapSourceRow(row);
}

export async function deleteOfficialSource(officialId, srcId) {
  const db = await ensureSchema();
  if (db) {
    const res = await db.query(`DELETE FROM iraq_official_sources WHERE id = $1 AND official_id = $2 RETURNING id`, [srcId, officialId]);
    return res.rows.length > 0;
  }
  const store = loadJsonFallback();
  const prev = store.sources.length;
  store.sources = store.sources.filter((s) => !(s.id === srcId && s.official_id === officialId));
  saveJsonFallback(store);
  return store.sources.length < prev;
}

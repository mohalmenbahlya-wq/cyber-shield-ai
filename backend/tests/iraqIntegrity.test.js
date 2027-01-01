import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import {
  authenticateAdminAccessCode,
  resetLoginAttemptsForTests,
  resetSessionRevocationForTests
} from '../src/services/auth.js';
import {
  validateAndDecodePortraitImage,
  resetIraqIntegrityStoreForTests
} from '../src/services/iraqIntegrityDb.js';
import { normalizeWikidataBindings, runOfficialPublicCollector } from '../src/services/iraqIntegrityCollector.js';
import iraqIntegrityRouter from '../src/routes/iraqIntegrityRoutes.js';

// Minimal valid 1x1 PNG binary (magic bytes 89 50 4E 47 0D 0A 1A 0A)
const VALID_1X1_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function startTestApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/iraq-integrity', iraqIntegrityRouter);
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}/api/iraq-integrity` });
    });
  });
}

test('Portrait validator enforces true JPG/PNG/WEBP magic bytes and rejects SVG/HTML/JS masquerading as images', () => {
  const okPng = validateAndDecodePortraitImage(VALID_1X1_PNG_DATA_URL);
  assert.equal(okPng.mime, 'image/png');
  assert.ok(okPng.sha256.length === 64);

  // SVG / XSS payload disguised with data:image/jpeg header MUST be rejected!
  const fakeJpgWithSvg = `data:image/jpeg;base64,${Buffer.from('<svg onload=alert(1)></svg>').toString('base64')}`;
  assert.throws(() => validateAndDecodePortraitImage(fakeJpgWithSvg), /signature rejected/i);

  // Explicit SVG MIME MUST be rejected!
  const rawSvg = `data:image/svg+xml;base64,${Buffer.from('<svg></svg>').toString('base64')}`;
  assert.throws(() => validateAndDecodePortraitImage(rawSvg), /Unsupported image MIME/i);
});

test('Full Iraq Integrity Directory lifecycle: Auth permissions, CRUD, Current/Former, Portrait Upload/Collision Guard/Delete, Search/Filter/Sort, Collector & Neutral AI', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevCode = process.env.ADMIN_ACCESS_CODE;
  const prevMem = process.env.IRAQ_INTEGRITY_MEMORY_ONLY;
  delete process.env.DATABASE_URL;
  process.env.ADMIN_ACCESS_CODE = 'IraqIntegrityTestAdmin!2027';
  process.env.IRAQ_INTEGRITY_MEMORY_ONLY = '1';
  resetIraqIntegrityStoreForTests();
  resetLoginAttemptsForTests();
  resetSessionRevocationForTests();

  const { server, baseUrl } = await startTestApp();
  try {
    // 1. Unauthenticated admin mutations MUST be rejected with 401
    const unauthRes = await fetch(`${baseUrl}/admin/officials`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullNameAr: 'اختبار' })
    });
    assert.equal(unauthRes.status, 401);

    // 2. Authenticate with existing CYBER SHIELD Admin Auth
    const login = authenticateAdminAccessCode({ accessCode: process.env.ADMIN_ACCESS_CODE, clientIp: '127.0.0.1' });
    assert.equal(login.ok, true);
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${login.token}`
    };

    // 3. Create 2 officials with SIMILAR names: one Current MP (Baghdad) and one Former Minister (Basra with tenureEnd!)
    const c1 = await (
      await fetch(`${baseUrl}/admin/officials`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          fullNameAr: 'أحمد حسن العراقي',
          fullNameEn: 'Ahmed Hassan Al-Iraqi',
          category: 'mp',
          currentPositionAr: 'عضو مجلس النواب العراقي',
          isCurrent: true,
          tenureStart: '2022-01-09',
          governorateAr: 'بغداد',
          institutionAr: 'مجلس النواب العراقي',
          partyOrBlocAr: 'تحالف اختباري موثق',
          dataStatus: 'verified',
          reviewStatus: 'published'
        })
      })
    ).json();
    assert.equal(c1.ok, true);
    assert.equal(c1.official.isCurrent, true);

    const c2 = await (
      await fetch(`${baseUrl}/admin/officials`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          fullNameAr: 'أحمد حسن العراقي', // Same name — different person/ID!
          fullNameEn: 'Ahmed Hassan (Former)',
          category: 'minister',
          currentPositionAr: 'وزير سابق',
          isCurrent: true, // Even if true is passed, having tenureEnd MUST force isCurrent = false!
          tenureStart: '2018-10-25',
          tenureEnd: '2020-05-07',
          governorateAr: 'البصرة',
          institutionAr: 'مجلس النواب العراقي',
          dataStatus: 'verified',
          reviewStatus: 'published'
        })
      })
    ).json();
    assert.equal(c2.ok, true);
    assert.equal(c2.official.isCurrent, false, 'Former official with tenureEnd MUST NOT be displayed as current');
    assert.notEqual(c1.official.id, c2.official.id);
    assert.notEqual(c1.official.slug, c2.official.slug);

    // 4. Portrait Upload with Identity Slug Guard prevents overwriting similar-name official!
    const wrongSlugRes = await fetch(`${baseUrl}/admin/officials/${c1.official.id}/portrait`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ imageData: VALID_1X1_PNG_DATA_URL, expectedSlug: c2.official.slug })
    });
    assert.equal(wrongSlugRes.status, 409);

    const goodUploadRes = await (
      await fetch(`${baseUrl}/admin/officials/${c1.official.id}/portrait`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ imageData: VALID_1X1_PNG_DATA_URL, expectedSlug: c1.official.slug })
      })
    ).json();
    assert.equal(goodUploadRes.ok, true);
    assert.equal(goodUploadRes.official.hasPortrait, true);

    // Verify served portrait has strict nosniff + CSP sandbox headers
    const imgRes = await fetch(`${baseUrl}/officials/${c1.official.id}/portrait`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/png');
    assert.equal(imgRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(imgRes.headers.get('content-security-policy') || '', /default-src 'none'/);

    // Verify c2 portrait was NOT touched!
    const c2Img = await fetch(`${baseUrl}/officials/${c2.official.id}/portrait`);
    assert.equal(c2Img.status, 404);

    // 5. Add Position, Evidentiary Records (including Official Response) & Source
    const posRes = await (
      await fetch(`${baseUrl}/admin/officials/${c1.official.id}/positions`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          titleAr: 'عضو لجنة النزاهة النيابية',
          institutionAr: 'مجلس النواب العراقي',
          category: 'committee_chair',
          isCurrent: true,
          startDate: '2022-05-01',
          sourceUrl: 'https://iq.parliament.iq/'
        })
      })
    ).json();
    assert.equal(posRes.ok, true);

    const rec1 = await (
      await fetch(`${baseUrl}/admin/officials/${c1.official.id}/records`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          sectionType: 'oversight_judicial',
          evidenceClassification: 'audit_indicator',
          titleAr: 'ملاحظة تدقيقية منشورة حول مشروع خدمي',
          summaryAr: 'مؤشر رقابي قيد المراجعة.',
          sourceName: 'تقرير رقابي منشور',
          sourceUrl: 'https://example.org/report-1',
          publishedAt: '2025-02-10'
        })
      })
    ).json();
    assert.equal(rec1.ok, true);

    const rec2 = await (
      await fetch(`${baseUrl}/admin/officials/${c1.official.id}/records`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          sectionType: 'official_response',
          evidenceClassification: 'verified_fact',
          titleAr: 'توضيح رسمي من مكتب النائب',
          summaryAr: 'نشر المكتب توضيحاً رسمياً حول إجراءات التعاقد.',
          sourceName: 'المكتب الإعلامي',
          sourceUrl: 'https://example.org/response-1',
          publishedAt: '2025-02-12'
        })
      })
    ).json();
    assert.equal(rec2.ok, true);

    const srcRes = await (
      await fetch(`${baseUrl}/admin/officials/${c1.official.id}/sources`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          title: 'سجل مجلس النواب الرسمي',
          publisher: 'مجلس النواب العراقي',
          url: 'https://iq.parliament.iq/',
          publishedAt: '2022-01-10'
        })
      })
    ).json();
    assert.equal(srcRes.ok, true);

    // 6. Search, Filter (Current vs Former, Governorate) & Full 9-Section Dossier
    const currentOnly = await (await fetch(`${baseUrl}/officials?tenure=current`)).json();
    assert.equal(currentOnly.total, 1);
    assert.equal(currentOnly.officials[0].id, c1.official.id);

    const basraOnly = await (await fetch(`${baseUrl}/officials?governorate=${encodeURIComponent('البصرة')}`)).json();
    assert.equal(basraOnly.total, 1);
    assert.equal(basraOnly.officials[0].id, c2.official.id);

    const dossierRes = await (await fetch(`${baseUrl}/officials/${c1.official.id}`)).json();
    assert.equal(dossierRes.ok, true);
    assert.equal(dossierRes.dossier.positions.length, 1);
    assert.equal(dossierRes.dossier.sections.oversightJudicial.length, 1);
    assert.equal(dossierRes.dossier.sections.officialResponses.length, 1);
    assert.equal(dossierRes.dossier.sources.length, 1);

    // 7. Neutral IRAQ INTEGRITY AI Analysis (Zero accusation score, surfaces official response & cross-file link)
    const aiRes = await (
      await fetch(`${baseUrl}/ai/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ officialId: c1.official.id, lang: 'ar', enableLlmSummary: false })
      })
    ).json();
    assert.equal(aiRes.ok, true);
    assert.equal(aiRes.analysis.neutralityPolicy.noAccusationScore, true);
    assert.equal(aiRes.analysis.neutralityPolicy.noCorruptionLabeling, true);
    assert.equal(aiRes.analysis.officialResponsesCount, 1);
    assert.equal(aiRes.analysis.correlations.length, 1, 'Should link shared institution with c2');
    assert.doesNotMatch(aiRes.analysis.summary.ar, /\bفاسد\b/);

    // 8. Auto-Collector QID Disambiguation & Pending-Review Queue (mocked SPARQL response)
    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        results: {
          bindings: [
            {
              person: { value: 'http://www.wikidata.org/entity/Q999001' },
              personLabelAr: { value: 'مسؤول دستوري اختباري' },
              personLabelEn: { value: 'Test Constitutional Official' },
              start: { value: '2014-07-24T00:00:00Z' },
              end: { value: '2018-10-02T00:00:00Z' }
            }
          ]
        }
      })
    });
    const col1 = await runOfficialPublicCollector({ scopes: ['presidents'], reviewStatus: 'pending_review', fetchImpl: mockFetch });
    assert.equal(col1.inserted, 1);
    assert.equal(col1.importedProfiles[0].isCurrent, false);
    // Second run with same QID MUST skip duplicate!
    const col2 = await runOfficialPublicCollector({ scopes: ['presidents'], reviewStatus: 'pending_review', fetchImpl: mockFetch });
    assert.equal(col2.inserted, 0);
    assert.equal(col2.skippedExisting, 1);

    // 9. Portrait Delete & Official Archive/Delete
    const delPortrait = await (
      await fetch(`${baseUrl}/admin/officials/${c1.official.id}/portrait`, { method: 'DELETE', headers: adminHeaders })
    ).json();
    assert.equal(delPortrait.ok, true);
    assert.equal(delPortrait.official.hasPortrait, false);

    const delOfficial = await (
      await fetch(`${baseUrl}/admin/officials/${c2.official.id}`, { method: 'DELETE', headers: adminHeaders })
    ).json();
    assert.equal(delOfficial.ok, true);
    assert.equal(delOfficial.deleted, true);
  } finally {
    server.close();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevCode !== undefined) process.env.ADMIN_ACCESS_CODE = prevCode;
    else delete process.env.ADMIN_ACCESS_CODE;
    if (prevMem !== undefined) process.env.IRAQ_INTEGRITY_MEMORY_ONLY = prevMem;
    else delete process.env.IRAQ_INTEGRITY_MEMORY_ONLY;
  }
});

test('Wikidata binding normalizer separates QIDs cleanly and enforces former status when end date exists', () => {
  const out = normalizeWikidataBindings(
    [
      {
        person: { value: 'http://www.wikidata.org/entity/Q101' },
        personLabelAr: { value: 'اسم متشابه' },
        start: { value: '2010-01-01T00:00:00Z' },
        end: { value: '2014-01-01T00:00:00Z' }
      },
      {
        person: { value: 'http://www.wikidata.org/entity/Q202' },
        personLabelAr: { value: 'اسم متشابه' },
        start: { value: '2022-10-27T00:00:00Z' }
      }
    ],
    { category: 'prime_minister', titleAr: 'رئيس مجلس الوزراء', titleEn: 'Prime Minister', institutionAr: 'مجلس الوزراء', institutionEn: 'Council of Ministers' }
  );
  assert.equal(out.length, 2);
  assert.equal(out.find((x) => x.externalQid === 'Q101').isCurrent, false);
  assert.equal(out.find((x) => x.externalQid === 'Q202').isCurrent, true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { runStaticFileTriage } from '../src/services/staticFileTriage.js';
import { generateLookalikeCandidates, runBrandLookalikeHunt } from '../src/services/phishing/brandHunter.js';
import {
  addWatchedTarget,
  checkWatchedTargetById,
  listWatchEvents,
  resetSecurityWatchForTests
} from '../src/services/securityWatchEngine.js';

// Helper: builds a minimal valid ZIP archive with proper Central Directory headers
function buildMinimalZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, content } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // version
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(0, 8); // compression (store)
    localHeader.writeUInt32LE(dataBuf.length, 18); // compressed size
    localHeader.writeUInt32LE(dataBuf.length, 22); // uncompressed size
    localHeader.writeUInt16LE(nameBuf.length, 26); // file name length
    localHeader.writeUInt16LE(0, 28); // extra field length
    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42); // relative offset of local header
    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

// =========================================================================
// FEATURE #1: STATIC MALWARE, APK, PDF & SCRIPT TRIAGE TESTS
// =========================================================================
test('Feature 1: Detects spoofed Windows PE executable disguised as invoice.pdf', () => {
  const peBuf = Buffer.concat([Buffer.from('MZ\x90\x00\x03\x00\x00\x00'), Buffer.alloc(128, 0x41)]);
  const res = runStaticFileTriage({ fileBuffer: peBuf, fileName: 'invoice.pdf' });
  assert.equal(res.detectedType, 'pe_executable');
  assert.equal(res.isSpoofedExtension, true);
  assert.ok(res.findings.some((f) => f.id === 'extension-spoofing'));
  assert.ok(res.riskScore >= 30);
});

test('Feature 1: Detects malicious PDF with /JavaScript, /OpenAction, and /Launch', () => {
  const pdfPayload = Buffer.from(
    '%PDF-1.7\n1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> /Launch (cmd.exe) >> endobj\n%%EOF',
    'utf8'
  );
  const res = runStaticFileTriage({ fileBuffer: pdfPayload, fileName: 'contract.pdf' });
  assert.equal(res.detectedType, 'pdf');
  assert.ok(res.findings.some((f) => f.id.includes('javascript')));
  assert.ok(res.findings.some((f) => f.id.includes('openaction')));
  assert.ok(res.findings.some((f) => f.id.includes('launch')));
  assert.ok(res.riskScore >= 70);
});

test('Feature 1: Detects Android APK spyware permissions & extracts public IPv4 IOC', () => {
  const apkBuf = buildMinimalZipBuffer([
    {
      name: 'AndroidManifest.xml',
      content: 'android.permission.READ_SMS android.permission.BIND_ACCESSIBILITY_SERVICE https://c2.evil-demo.example/gate 203.0.113.55\n'
    },
    { name: 'classes.dex', content: 'dex\n035\x00dummy' }
  ]);
  const res = runStaticFileTriage({ fileBuffer: apkBuf, fileName: 'bank_update.apk' });
  assert.equal(res.detectedType, 'apk');
  assert.ok(res.apkDetails);
  assert.ok(res.apkDetails.dangerousPermissions.some((p) => p.permission === 'android.permission.READ_SMS'));
  assert.ok(res.apkDetails.dangerousPermissions.some((p) => p.permission === 'android.permission.BIND_ACCESSIBILITY_SERVICE'));
  assert.ok(res.extractedIocs.publicIps.includes('203.0.113.55'));
  assert.ok(res.riskScore >= 40);
});

test('Feature 1: Detects encoded PowerShell script & IEX payload as Critical', () => {
  const ps1 = Buffer.from(
    'powershell.exe -NoP -NonI -W Hidden -EncodedCommand SQBFAFgAIAAoAE4AZQB3AC0ATwBiAGoAZQBjAHQAIABOAGUAdAAuAFcAZQBiAEMAbABpAGUAbgB0ACkA\nInvoke-Expression $cmd',
    'utf8'
  );
  const res = runStaticFileTriage({ fileBuffer: ps1, fileName: 'update.ps1' });
  assert.ok(res.findings.some((f) => f.id === 'script-ps-encoded'));
  assert.ok(res.findings.some((f) => f.id === 'script-ps-iex'));
  assert.ok(res.riskScore >= 50);
});

test('Feature 1: Clean plain text file returns 0 findings and clean verdict', () => {
  const cleanBuf = Buffer.from('Hello Cyber Shield AI. This is a completely clean memo file.', 'utf8');
  const res = runStaticFileTriage({ fileBuffer: cleanBuf, fileName: 'readme.txt' });
  assert.equal(res.findings.length, 0);
  assert.equal(res.riskTier, 'clean');
  assert.equal(res.riskScore, 0);
});

// =========================================================================
// FEATURE #2: BRAND & LOOKALIKE DOMAIN HUNTER TESTS
// =========================================================================
test('Feature 2: Generates diverse lookalike candidates and detects live registered lookalikes + email posture', async () => {
  const candidates = generateLookalikeCandidates('uomus.edu.iq');
  assert.ok(candidates.length >= 15);
  assert.ok(candidates.some((c) => c.technique === 'Combisquatting'));
  assert.ok(candidates.some((c) => c.technique === 'TLD Swap'));

  const targetHit = candidates[0].domain;
  const mockDns = {
    async resolve4(dom) {
      if (dom === 'uomus.edu.iq') return ['198.51.100.10'];
      if (dom === targetHit) return ['203.0.113.88'];
      throw new Error('ENOTFOUND');
    },
    async resolveMx(dom) {
      if (dom === 'uomus.edu.iq') return [{ exchange: 'mail.uomus.edu.iq', priority: 10 }];
      if (dom === targetHit) return [{ exchange: 'mx.evil-clone.example', priority: 10 }];
      throw new Error('ENOTFOUND');
    },
    async resolveTxt(dom) {
      if (dom === 'uomus.edu.iq') return [['v=spf1 include:_spf.uomus.edu.iq -all']];
      if (dom === '_dmarc.uomus.edu.iq') return [['v=DMARC1; p=reject; rua=mailto:sec@uomus.edu.iq']];
      if (dom === '_mta-sts.uomus.edu.iq') return [['v=STSv1; id=20260101']];
      throw new Error('ENOTFOUND');
    },
    async resolveCaa(dom) {
      if (dom === 'uomus.edu.iq') return [{ issue: 'letsencrypt.org' }];
      throw new Error('ENOTFOUND');
    }
  };

  const report = await runBrandLookalikeHunt('https://www.uomus.edu.iq/login', {
    dnsResolver: mockDns,
    skipCt: true
  });

  assert.equal(report.rootDomain, 'uomus.edu.iq');
  assert.equal(report.registeredLookalikes.length, 1);
  assert.equal(report.registeredLookalikes[0].domain, targetHit);
  assert.equal(report.registeredLookalikes[0].canReceiveEmail, true);
  assert.equal(report.emailAndDnsPosture.spf.present, true);
  assert.equal(report.emailAndDnsPosture.dmarc.policy, 'reject');
  assert.equal(report.emailAndDnsPosture.mtaSts.present, true);
  assert.equal(report.emailAndDnsPosture.caa.present, true);
  assert.ok(report.emailAndDnsPosture.readinessScore >= 85);

  await assert.rejects(
    () => runBrandLookalikeHunt('not a domain!!!', { dnsResolver: mockDns, skipCt: true }),
    (err) => err.statusCode === 400
  );
});

// =========================================================================
// FEATURE #3: CONTINUOUS SECURITY WATCH 24/7 + TELEGRAM ALERTS TESTS
// =========================================================================
test('Feature 3: Detects header regression, defacement change, triggers Telegram alert, and enforces SSRF guard', async () => {
  resetSecurityWatchForTests();

  // 1. SSRF Guard blocks cloud metadata IP when allowLocalLabForTests is false
  await assert.rejects(
    () => addWatchedTarget({ url: 'http://169.254.169.254/latest/meta-data/', label: 'SSRF Test', allowLocalLabForTests: false }),
    (err) => err.statusCode === 403
  );

  // 2. Local isolated HTTP server that starts healthy, then drops HSTS and gets defaced on 2nd check
  let mode = 'healthy';
  const server = http.createServer((_req, res) => {
    if (mode === 'healthy') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Strict-Transport-Security': 'max-age=31536000',
        'Content-Security-Policy': "default-src 'self'",
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end('<html><head><title>University Official Portal</title></head><body>Welcome to official portal.</body></html>');
    } else {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'self'",
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end('<html><head><title>HACKED BY DEMO</title></head><body>Defaced page content test.</body></html>');
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const labUrl = `http://127.0.0.1:${port}/`;

  const prevTgToken = process.env.TELEGRAM_BOT_TOKEN;
  const prevTgChat = process.env.TELEGRAM_CHAT_ID;
  process.env.TELEGRAM_BOT_TOKEN = 'test-bot-token';
  process.env.TELEGRAM_CHAT_ID = '123456789';

  const telegramCalls = [];
  const wrappedFetch = async (url, init) => {
    if (String(url).startsWith('https://api.telegram.org/')) {
      telegramCalls.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return fetch(url, init);
  };

  try {
    const target = await addWatchedTarget({
      url: labUrl,
      label: 'Local Lab Portal',
      telegramAlerts: true,
      allowLocalLabForTests: true
    });

    // Baseline check -> healthy, 0 alerts
    const check1 = await checkWatchedTargetById(target.id, { fetchImpl: wrappedFetch, allowLocalLabForTests: true });
    assert.equal(check1.target.lastStatus, 'healthy');
    assert.equal(check1.target.lastHeaders.hsts, true);
    assert.equal(check1.alerts.length, 0);

    // 2nd check -> drop HSTS + deface title/body
    mode = 'defaced';
    const check2 = await checkWatchedTargetById(target.id, { fetchImpl: wrappedFetch, allowLocalLabForTests: true });
    assert.equal(check2.target.lastStatus, 'warning');
    assert.ok(check2.alerts.some((a) => a.type === 'header_regression'));
    assert.ok(check2.alerts.some((a) => a.type === 'defacement_change'));
    assert.equal(telegramCalls.length, 2);
    assert.ok(telegramCalls.every((c) => c.body.chat_id === '123456789'));

    const recorded = await listWatchEvents(10);
    assert.ok(recorded.length >= 2);
  } finally {
    if (prevTgToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = prevTgToken;
    if (prevTgChat === undefined) delete process.env.TELEGRAM_CHAT_ID;
    else process.env.TELEGRAM_CHAT_ID = prevTgChat;
    server.close();
    resetSecurityWatchForTests();
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validatePublicIp,
  scrubPii,
  defangIndicatorValue,
  computeDedupeKey,
  extractExplicitGovernorateEvidence,
  normalizeAbuseIpRecord,
  normalizeOtxPulse,
  normalizeCisaKevEntry,
  sanitizeIraqCtiFilters,
  checkIraqCtiRateLimit,
  resetIraqCtiRateLimitForTests,
  getIraqThreatIntelOverview,
  inferThreatType,
  getThreatTypeBilingual,
  deriveRecordSeverity,
  validateOfficialReferenceUrl,
  classifyUpstreamError,
  deduplicateMergedRecords,
  enrichRecordForResponse
} from '../src/services/iraqThreatIntel.js';
import { generateIraqCtiPdf } from '../src/services/pdfReport.js';

test('validatePublicIp accepts valid public IPs and rejects private/reserved/malformed values', () => {
  assert.equal(validatePublicIp('185.220.101.5').valid, true);
  assert.equal(validatePublicIp('2001:4860:4860::8888').valid, true);
  assert.equal(validatePublicIp('10.0.0.1').valid, false);
  assert.equal(validatePublicIp('192.168.1.50').valid, false);
  assert.equal(validatePublicIp('127.0.0.1').valid, false);
  assert.equal(validatePublicIp('::1').valid, false);
  assert.equal(validatePublicIp('not-an-ip').valid, false);
});

test('scrubPii redacts emails and phone numbers while keeping CVE IDs and ISO dates intact', () => {
  const input = 'Contact analyst@example.org or +964 786 663 0360 regarding CVE-2026-12345 on 2026-12-19.';
  const cleaned = scrubPii(input);
  assert.ok(!cleaned.includes('analyst@example.org'));
  assert.ok(!cleaned.includes('0360'));
  assert.ok(cleaned.includes('[REDACTED_EMAIL]'));
  assert.ok(cleaned.includes('[REDACTED_PHONE]'));
  assert.ok(cleaned.includes('CVE-2026-12345'));
  assert.ok(cleaned.includes('2026-12-19'));
});

test('normalizeAbuseIpRecord strictly separates Iraq-origin IPs from Iraq-targeted incidents and never guesses governorates', () => {
  const nonIq = normalizeAbuseIpRecord({
    ipAddress: '185.220.101.5',
    countryCode: 'DE',
    abuseConfidenceScore: 100
  });
  assert.equal(nonIq, null);

  const iqHigh = normalizeAbuseIpRecord({
    ipAddress: '37.236.120.14',
    countryCode: 'IQ',
    abuseConfidenceScore: 95,
    lastReportedAt: '2026-12-18T10:00:00Z'
  });
  assert.ok(iqHigh);
  assert.equal(iqHigh.attributionScope, 'iraq_origin_ip');
  assert.notEqual(iqHigh.classification, 'Verified Incident');
  assert.equal(iqHigh.classification, 'Threat Intelligence');
  assert.equal(iqHigh.governorate, null);
  assert.equal(iqHigh.governorateEvidence, null);

  const iqMid = normalizeAbuseIpRecord({
    ipAddress: '37.236.120.15',
    countryCode: 'IQ',
    abuseConfidenceScore: 80
  });
  assert.equal(iqMid.classification, 'Suspicious Activity');
  assert.equal(iqMid.governorate, null);
});

test('normalizeOtxPulse enforces strict attribution and governorate evidence rules', () => {
  // Non-Iraq pulse must be excluded
  const unrelated = normalizeOtxPulse({
    id: 'p0',
    name: 'European Banking Trojan Campaign',
    description: 'Targeting German financial institutions',
    targeted_countries: ['Germany'],
    author_name: 'Unit42'
  });
  assert.equal(unrelated, null);

  // Authoritative pulse explicitly documenting confirmed intrusion targeting Baghdad infrastructure
  const verified = normalizeOtxPulse({
    id: 'p1',
    name: 'Confirmed Intrusion Targeting Baghdad Energy Sector',
    description: 'APT34 ransomware attack and breach targeting energy infrastructure in Baghdad, Iraq.',
    targeted_countries: ['Iraq'],
    author_name: 'Unit42',
    indicators: [{ type: 'domain', indicator: 'bad-c2.example.net' }],
    modified: '2026-12-18T00:00:00Z'
  });
  assert.ok(verified);
  assert.equal(verified.classification, 'Verified Incident');
  assert.equal(verified.attributionScope, 'iraq_targeted_incident');
  assert.equal(verified.governorate, 'baghdad');
  assert.ok(verified.governorateEvidence.includes('Baghdad'));
  assert.equal(verified.indicatorValue, 'bad-c2[.]example[.]net');

  // Unverified mention without targeting evidence must NOT become Verified Incident or pin a governorate
  const unverified = normalizeOtxPulse({
    id: 'p2',
    name: 'General OSINT notes referencing Basra IP block',
    description: 'Random list of scanned subnets in Basra region.',
    targeted_countries: [],
    author_name: 'random_user'
  });
  assert.ok(unverified);
  assert.equal(unverified.classification, 'Unverified');
  assert.equal(unverified.governorate, null);
});

test('normalizeCisaKevEntry always classifies as global_threat + Threat Intelligence without governorate', () => {
  const entry = normalizeCisaKevEntry({
    cveID: 'CVE-2026-99999',
    vendorProject: 'Acme',
    product: 'Gateway',
    vulnerabilityName: 'Remote Code Execution',
    shortDescription: 'Actively exploited RCE vulnerability.',
    requiredAction: 'Apply vendor update immediately.',
    knownRansomwareCampaignUse: 'Known',
    dateAdded: '2026-12-15'
  });
  assert.ok(entry);
  assert.equal(entry.attributionScope, 'global_threat');
  assert.equal(entry.classification, 'Threat Intelligence');
  assert.equal(entry.threatType, 'Ransomware');
  assert.equal(entry.governorate, null);
  assert.equal(entry.governorateEvidence, null);
});

test('defangIndicatorValue, computeDedupeKey, and extractExplicitGovernorateEvidence behave deterministically', () => {
  assert.equal(defangIndicatorValue('url', 'https://evil.example.com/login'), 'hxxps://evil[.]example[.]com/login');
  const k1 = computeDedupeKey({ sourceKey: 'cisa_kev', indicatorType: 'cve', indicatorValue: 'CVE-2026-1', title: 'CVE-2026-1' });
  const k2 = computeDedupeKey({ sourceKey: 'CISA_KEV', indicatorType: 'CVE', indicatorValue: 'cve-2026-1', title: 'cve-2026-1' });
  assert.equal(k1, k2);

  // Must refuse attribution if allowAttribution is false
  const blocked = extractExplicitGovernorateEvidence('Attack targeted Baghdad ministry', { allowAttribution: false });
  assert.equal(blocked.governorate, null);
});

test('sanitizeIraqCtiFilters and checkIraqCtiRateLimit enforce security boundaries', () => {
  const clean = sanitizeIraqCtiFilters({
    dateRange: 'invalid;DROP TABLE',
    classification: '<script>alert(1)</script>',
    attributionScope: 'bogus',
    governorate: 'mars',
    search: '  CVE-2026\x00  '
  });
  assert.equal(clean.dateRange, 'all');
  assert.equal(clean.classification, 'all');
  assert.equal(clean.attributionScope, 'all');
  assert.equal(clean.governorate, 'all');
  assert.equal(clean.search, 'CVE-2026');

  resetIraqCtiRateLimitForTests();
  const now = Date.now();
  for (let i = 0; i < 45; i++) {
    assert.equal(checkIraqCtiRateLimit('203.0.113.10', now).ok, true);
  }
  const blocked = checkIraqCtiRateLimit('203.0.113.10', now);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  resetIraqCtiRateLimitForTests();
});

test('getIraqThreatIntelOverview syncs real CISA KEV and reports missing API keys without fabricating Iraq incidents', async () => {
  resetIraqCtiRateLimitForTests();
  const prevOtx = process.env.OTX_API_KEY;
  const prevAbuse = process.env.ABUSEIPDB_API_KEY;
  delete process.env.OTX_API_KEY;
  delete process.env.ABUSEIPDB_API_KEY;

  try {
    const overview = await getIraqThreatIntelOverview({ dateRange: 'all' });
    assert.equal(overview.simulated, false);
    assert.equal(overview.metrics.verifiedIraqIncidents, 0);
    assert.equal(overview.metrics.verifiedGovernoratePins, 0);
    assert.equal(overview.mapPins.length, 0);

    const otxSrc = overview.sources.find((s) => s.sourceKey === 'otx');
    const abuseSrc = overview.sources.find((s) => s.sourceKey === 'abuseipdb');
    const cisaSrc = overview.sources.find((s) => s.sourceKey === 'cisa_kev');
    assert.equal(otxSrc.status, 'api_key_required');
    assert.equal(abuseSrc.status, 'api_key_required');
    assert.ok(['live', 'offline', 'error', 'rate_limited'].includes(cisaSrc.status));
    if (cisaSrc.status === 'live') {
      assert.ok(overview.metrics.globalAdvisories > 0);
      const cisaRecords = overview.records.filter((r) => r.sourceKey === 'cisa_kev');
      assert.ok(cisaRecords.length > 0);
      assert.ok(cisaRecords.every((r) => r.attributionScope === 'global_threat'));
      assert.ok(overview.records.every((r) => Boolean(r.threatTypeAr) && Boolean(r.threatType)));
    }
  } finally {
    if (prevOtx !== undefined) process.env.OTX_API_KEY = prevOtx;
    if (prevAbuse !== undefined) process.env.ABUSEIPDB_API_KEY = prevAbuse;
  }
});

test('inferThreatType and getThreatTypeBilingual accurately classify real vulnerability & threat classes in EN and AR', () => {
  assert.equal(inferThreatType('Mitel MiCollab OS Command Injection Vulnerability', 'Exploited Vulnerability'), 'OS Command Injection');
  assert.equal(inferThreatType('Generic title', 'Exploited Vulnerability', { cwes: ['CWE-78'] }), 'OS Command Injection');
  assert.equal(inferThreatType('SQL Injection in portal login', 'Exploited Vulnerability'), 'SQL Injection');
  assert.equal(inferThreatType('Credential phishing campaign', 'Suspicious Activity'), 'Phishing');
  assert.equal(inferThreatType('Trojan malware stealer', 'Suspicious Activity'), 'Malware');
  assert.equal(inferThreatType('SSH brute force attempts', 'Suspicious Activity'), 'Brute Force');
  assert.equal(inferThreatType('Customer data breach disclosure', 'Suspicious Activity'), 'Data Breach');

  const osCmd = getThreatTypeBilingual('OS Command Injection');
  assert.equal(osCmd.en, 'OS Command Injection');
  assert.equal(osCmd.ar, 'حقن أوامر نظام التشغيل');

  const malIp = getThreatTypeBilingual('Malicious IP');
  assert.equal(malIp.ar, 'عنوان إنترنت مشبوه أو ضار');
});

test('deriveRecordSeverity strictly separates severity from confidenceScore and never invents ratings', () => {
  // AbuseIPDB gives confidence only -> severity MUST be null (Not Available) even at 98% confidence
  const abuseRec = normalizeAbuseIpRecord({
    ipAddress: '37.236.120.22',
    countryCode: 'IQ',
    abuseConfidenceScore: 98,
    lastReportedAt: '2026-12-20T10:00:00Z'
  });
  assert.equal(abuseRec.threatType, 'Malicious IP');
  const abuseSev = deriveRecordSeverity(abuseRec);
  assert.equal(abuseSev.severity, null);
  assert.equal(abuseSev.severityAr, 'غير متوفر');

  // CISA KEV OS Command Injection -> Critical
  const kevOsCmd = normalizeCisaKevEntry({
    cveID: 'CVE-2026-55555',
    vendorProject: 'VendorX',
    product: 'ApplianceY',
    vulnerabilityName: 'VendorX OS Command Injection Vulnerability',
    shortDescription: 'Allows OS command injection via crafted HTTP request.',
    cwes: ['CWE-78'],
    knownRansomwareCampaignUse: 'Unknown',
    dateAdded: '2026-12-20'
  });
  assert.equal(kevOsCmd.threatType, 'OS Command Injection');
  const kevEnriched = enrichRecordForResponse(kevOsCmd);
  assert.equal(kevEnriched.severity, 'Critical');
  assert.equal(kevEnriched.threatTypeAr, 'حقن أوامر نظام التشغيل');

  // Unverified OTX -> severity null (never invented)
  const unverifiedOtx = normalizeOtxPulse({
    id: 'p-unv',
    name: 'Unconfirmed Iraq IP listing',
    description: 'General mention of Basra subnet.',
    targeted_countries: [],
    author_name: 'random_user'
  });
  const unvSev = deriveRecordSeverity(unverifiedOtx);
  assert.equal(unvSev.severity, null);
});

test('deduplicateMergedRecords removes duplicate indicators across CISA KEV, OTX, and AbuseIPDB while retaining primary source and URL', () => {
  const cisaRec = normalizeCisaKevEntry({
    cveID: 'CVE-2026-77777',
    vendorProject: 'Acme',
    product: 'RouterOS',
    vulnerabilityName: 'OS Command Injection',
    shortDescription: 'Command injection flaw.',
    cwes: ['CWE-78'],
    dateAdded: '2026-12-19'
  });
  const otxDuplicateCve = normalizeOtxPulse({
    id: 'pulse-77777',
    name: 'Iraq Telecom Targeted Using CVE-2026-77777',
    description: 'Active campaign targeting telecom infrastructure in Baghdad, Iraq.',
    targeted_countries: ['Iraq'],
    author_name: 'Unit42',
    indicators: [{ type: 'CVE', indicator: 'CVE-2026-77777' }],
    modified: '2026-12-20T00:00:00Z'
  });

  const merged = deduplicateMergedRecords([cisaRec, otxDuplicateCve]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].indicatorValue, 'CVE-2026-77777');
  assert.ok(merged[0].corroboratingSources.includes('CISA KEV'));
  assert.ok(merged[0].corroboratingSources.includes('AlienVault OTX'));
  assert.ok(merged[0].referenceUrl.startsWith('https://'));
});

test('classifyUpstreamError and validateOfficialReferenceUrl handle auth, rate limits, offline errors, and bare homepages properly', () => {
  assert.equal(classifyUpstreamError({ statusCode: 401, message: 'HTTP 401' }, 'AlienVault OTX').status, 'auth_error');
  assert.equal(classifyUpstreamError({ statusCode: 403, message: 'HTTP 403' }, 'AbuseIPDB v2').status, 'auth_error');
  assert.equal(classifyUpstreamError({ statusCode: 429, retryAfter: '60', message: 'HTTP 429' }, 'AbuseIPDB v2').status, 'rate_limited');
  assert.equal(classifyUpstreamError({ name: 'TimeoutError', message: 'The operation was aborted due to timeout' }, 'AlienVault OTX').status, 'offline');

  // Must reject bare homepages and non-http schemes
  assert.equal(validateOfficialReferenceUrl('https://otx.alienvault.com/'), null);
  assert.equal(validateOfficialReferenceUrl('https://www.abuseipdb.com'), null);
  assert.equal(validateOfficialReferenceUrl('javascript:alert(1)'), null);

  // Must accept exact specific record URLs
  assert.equal(
    validateOfficialReferenceUrl('https://nvd.nist.gov/vuln/detail/CVE-2026-146857'),
    'https://nvd.nist.gov/vuln/detail/CVE-2026-146857'
  );
  assert.equal(
    validateOfficialReferenceUrl('https://www.abuseipdb.com/check/37.236.120.14'),
    'https://www.abuseipdb.com/check/37.236.120.14'
  );
});

test('generateIraqCtiPdf produces a valid non-empty Arabic RTL PDF buffer from real overview structure', async () => {
  const sampleOverview = {
    metrics: {
      verifiedIraqIncidents: 0,
      iraqThreatIndicators: 7,
      suspiciousIps: 0,
      globalAdvisories: 25,
      filteredTotal: 1
    },
    sources: [
      { sourceKey: 'otx', sourceName: 'AlienVault OTX', status: 'live', recordsCount: 10, lastSyncedAt: '2026-12-21T17:00:00Z' },
      { sourceKey: 'cisa_kev', sourceName: 'CISA KEV', status: 'live', recordsCount: 25, lastSyncedAt: '2026-12-21T17:00:00Z' },
      { sourceKey: 'abuseipdb', sourceName: 'AbuseIPDB v2', status: 'api_key_required', recordsCount: 0, lastSyncedAt: null }
    ],
    threatTypes: [{ type: 'OS Command Injection', typeAr: 'حقن أوامر نظام التشغيل', count: 5 }],
    records: [
      {
        title: 'CVE-2026-146857 Test Advisory',
        indicatorValue: 'CVE-2026-146857',
        threatType: 'OS Command Injection',
        classification: 'Threat Intelligence',
        severity: 'Critical',
        confidenceScore: 95,
        source: 'CISA KEV',
        observedAt: '2026-12-20T00:00:00Z'
      }
    ],
    attributionPolicy: {
      ar: 'سياسة صارمة تمنع اختلاق أي حوادث غير موثقة.'
    }
  };

  const pdfBuf = await generateIraqCtiPdf(sampleOverview, { attributionScope: 'all' });
  assert.ok(Buffer.isBuffer(pdfBuf));
  assert.ok(pdfBuf.length > 5000);
  assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
});

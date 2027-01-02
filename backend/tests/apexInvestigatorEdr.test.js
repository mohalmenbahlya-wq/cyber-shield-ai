import test from 'node:test';
import assert from 'node:assert/strict';
import { extractInvestigationArtifacts, runAutonomousInvestigation } from '../src/services/aiInvestigator.js';
import {
  getEdrAgentToken,
  verifyEdrAgentToken,
  ingestEdrHeartbeat,
  listEdrHosts,
  listEdrAlerts,
  resetEdrForTests
} from '../src/services/edrEngine.js';

test('Autonomous AI Investigator: Extracts URLs, domains, and IPs, runs tools in parallel, and computes grounded risk score', async () => {
  const artifacts = extractInvestigationArtifacts(
    'حققلي في https://uomus.edu.iq/login والنطاق evil-clone.xyz وعنوان 203.0.113.42'
  );
  assert.deepEqual(artifacts.urls, ['https://uomus.edu.iq/login']);
  assert.ok(artifacts.domains.includes('uomus.edu.iq'));
  assert.ok(artifacts.domains.includes('evil-clone.xyz'));
  assert.deepEqual(artifacts.ips, ['203.0.113.42']);

  const result = await runAutonomousInvestigation({
    query: 'Investigate https://evil-login.example/pay and 203.0.113.42',
    lang: 'en',
    toolsOverride: {
      phishing: async (u) => ({
        riskScore: 86,
        riskLevel: 'critical',
        confidenceLevel: 'high',
        brandImpersonation: { brand: 'Almarai' },
        indicators: [{ id: 'brand-spoof' }],
        finalUrl: u
      }),
      brand: async (d) => ({
        rootDomain: d,
        registeredLookalikesCount: 2,
        registeredLookalikes: [{ domain: 'evil-login-pay.com' }],
        emailAndDnsPosture: { readinessScore: 40, dmarc: { policy: 'none' }, spf: { present: false } },
        certificateTransparency: { subdomains: [] }
      }),
      ip: async () => ({
        riskScore: 70,
        geo: { country: 'DE', org: 'Demo Hosting' },
        verdict: 'suspicious',
        dshield: { attacks: 12 },
        feodoListed: false
      }),
      ai: async () => ({ reply: 'Grounded Executive Summary: High-risk phishing campaign confirmed by tool telemetry.' })
    }
  });

  assert.equal(result.ok, true);
  assert.equal(result.toolsExecuted, 3);
  assert.equal(result.toolsSucceeded, 3);
  assert.equal(result.overallRiskScore, 86);
  assert.equal(result.verdict, 'CRITICAL_RISK');
  assert.ok(result.aiBriefing.includes('Grounded Executive Summary'));
});

test('Live EDR Host Agent: Verifies token, ingests Windows telemetry, detects Mimikatz + Brute-Force, and dispatches Telegram alert', async () => {
  resetEdrForTests();
  const tok = getEdrAgentToken();
  assert.equal(verifyEdrAgentToken(tok), true);
  assert.equal(verifyEdrAgentToken('wrong-token'), false);

  const prevTgTok = process.env.TELEGRAM_BOT_TOKEN;
  const prevTgChat = process.env.TELEGRAM_CHAT_ID;
  process.env.TELEGRAM_BOT_TOKEN = 'edr-test-bot';
  process.env.TELEGRAM_CHAT_ID = '987654321';

  const tgCalls = [];
  const mockFetch = async (url, init) => {
    tgCalls.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  try {
    const out = await ingestEdrHeartbeat(
      {
        hostname: 'LAB-WIN11-01',
        os: 'Microsoft Windows 11 Pro',
        cpuPct: 48.2,
        ramPct: 62.5,
        failedLogins: 16,
        processes: [
          { name: 'explorer.exe', pid: 1024, cpu: 2.1 },
          { name: 'mimikatz.exe', pid: 9912, cpu: 14.0 }
        ],
        connections: [{ remoteIp: '198.51.100.22', remotePort: 4444, process: 'mimikatz.exe' }]
      },
      { fetchImpl: mockFetch }
    );

    assert.equal(out.host.hostname, 'LAB-WIN11-01');
    assert.equal(out.host.status, 'alert');
    assert.ok(out.host.riskScore >= 80);
    assert.ok(out.alerts.some((a) => a.category === 'suspicious_process'));
    assert.ok(out.alerts.some((a) => a.category === 'brute_force'));
    assert.equal(tgCalls.length, 2);

    const hosts = await listEdrHosts();
    assert.equal(hosts.length, 1);
    assert.equal(hosts[0].online, true);

    const alerts = await listEdrAlerts(10);
    assert.ok(alerts.length >= 2);
  } finally {
    if (prevTgTok === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = prevTgTok;
    if (prevTgChat === undefined) delete process.env.TELEGRAM_CHAT_ID;
    else process.env.TELEGRAM_CHAT_ID = prevTgChat;
    resetEdrForTests();
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  runUsernameOsint,
  runEmailOsint,
  runImageReverseOsint,
  runAdvancedOsintSearch
} from '../src/services/osintEngine.js';
import { generateOsintDossierPdf } from '../src/services/pdfReport.js';

test('Username OSINT rejects invalid handles and distinguishes confirmed, not_found, and unverified honestly', async () => {
  await assert.rejects(() => runUsernameOsint({ username: 'a' }), /Username must be/);
  await assert.rejects(() => runUsernameOsint({ username: 'bad user!' }), /Username must be/);

  const mockFetch = async (url) => {
    if (String(url).includes('api.github.com/users/testuser')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ login: 'testuser', name: 'Test User', html_url: 'https://github.com/testuser', public_repos: 12, followers: 5 })
      };
    }
    return { ok: false, status: 404, text: async () => '' };
  };

  const res = await runUsernameOsint({ username: 'testuser', includeUnverified: true, fetchImpl: mockFetch });
  const gh = res.results.find((r) => r.platform === 'GitHub');
  assert.equal(gh.status, 'confirmed');
  assert.equal(gh.matchScore, 98);
  assert.ok(res.summary.unverified >= 5); // manual bot-protected social networks kept honest

  const filtered = await runUsernameOsint({ username: 'testuser', includeUnverified: false, fetchImpl: mockFetch });
  assert.ok(filtered.results.every((r) => r.status === 'confirmed' || r.status === 'probable'));

  // Test SERPAPI_API_KEY indexed social hit upgrading Instagram & TikTok to probable (92%) + stats extraction!
  const prevSerp = process.env.SERPAPI_API_KEY;
  process.env.SERPAPI_API_KEY = 'test_serp_key';
  try {
    const serpFetch = async (url) => {
      if (String(url).includes('serpapi.com')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            organic_results: [
              {
                title: 'Test User (@testuser) • Instagram',
                link: 'https://www.instagram.com/testuser/',
                snippet: '12.5K Followers, 340 Following, 89 Posts - Security Researcher'
              },
              {
                title: 'Test User (@testuser) | TikTok',
                link: 'https://www.tiktok.com/@testuser',
                snippet: '4.2K Followers • Tech clips'
              }
            ]
          })
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };
    const serpRes = await runUsernameOsint({ username: 'testuser', includeUnverified: false, fetchImpl: serpFetch });
    assert.equal(serpRes.summary.totalChecked, 30);
    const ig = serpRes.found.find((r) => r.platform === 'Instagram');
    const tt = serpRes.found.find((r) => r.platform === 'TikTok');
    assert.equal(ig.status, 'probable');
    assert.equal(ig.matchScore, 92);
    assert.equal(ig.meta.followersText, '12.5K');
    assert.equal(ig.meta.postsText, '89');
    assert.equal(tt.status, 'probable');
    assert.equal(tt.meta.followersText, '4.2K');
    // Zero not_found cards leaked into `found`!
    assert.ok(serpRes.results.every((r) => r.status === 'confirmed' || r.status === 'probable'));

    // Test localized Instagram subdomain + title (@handle) match + real reel hit going to otherIndexedHits
    const mentionFetch = async (url) => {
      if (String(url).includes('serpapi.com')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            organic_results: [
              {
                title: 'Ali (@800o_800o) • Instagram photos and videos',
                link: 'https://z-p42.www.instagram.com/_u/800o_800o/?hl=ar',
                snippet: '1.2K Followers, 120 Following, 15 Posts'
              },
              {
                title: 'Video by @800o_800o',
                link: 'https://www.instagram.com/reel/Cxyz123/',
                snippet: 'Posted by @800o_800o'
              }
            ]
          })
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };
    const mentionRes = await runUsernameOsint({ username: '800o_800o', includeUnverified: false, fetchImpl: mentionFetch });
    const igMention = mentionRes.found.find((r) => r.platform === 'Instagram');
    assert.equal(igMention.status, 'probable');
    assert.equal(igMention.matchScore, 92);
    assert.equal(mentionRes.otherIndexedHits.length, 1);
    assert.equal(mentionRes.otherIndexedHits[0].domain, 'instagram.com');

    // Test SerpAPI 429 / quota error marks social platforms as unverified (NOT not_found!) and surfaces socialIndexError
    const quotaFetch = async (url) => {
      if (String(url).includes('serpapi.com')) {
        return {
          ok: false,
          status: 429,
          text: async () => JSON.stringify({ error: 'Your account has run out of searches.' })
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };
    const quotaRes = await runUsernameOsint({ username: '800o_800o', includeUnverified: true, fetchImpl: quotaFetch });
    assert.equal(quotaRes.socialIndexStatus, 'rate_limited');
    assert.ok(quotaRes.socialIndexError);
    assert.equal(quotaRes.results.find((r) => r.platform === 'Instagram').status, 'unverified');
    assert.equal(quotaRes.socialIndexDebug.queriesRan, 1);

    // Test post-only indexed mentions (like 800o_800o returning /p/ posts) synthesize honest post-evidence card
    // and generic login/help/terms pages are filtered out of otherIndexedHits!
    const postsOnlyFetch = async (url) => {
      if (String(url).includes('serpapi.com')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            organic_results: [
              { title: 'Cyber exhibition post', link: 'https://www.instagram.com/p/DXe4nzEjnK9/', snippet: 'Posted by @800o_800o at cybersecurity fair' },
              { title: 'Linux workshop', link: 'https://www.instagram.com/p/DfiJFdvDHNo/', snippet: 'Teamwork with 800o_800o' },
              { title: 'Log in', link: 'https://www.instagram.com/accounts/login/', snippet: 'instagram login' },
              { title: 'Terms', link: 'https://help.instagram.com/581066165581870/', snippet: '800o_800o terms' }
            ]
          })
        };
      }
      return { ok: false, status: 404, text: async () => '' };
    };
    const postsRes = await runUsernameOsint({ username: '800o_800o', includeUnverified: false, fetchImpl: postsOnlyFetch });
    const igPosts = postsRes.found.find((r) => r.platform === 'Instagram');
    assert.ok(igPosts);
    assert.equal(igPosts.status, 'probable');
    assert.equal(igPosts.verificationMode, 'index_serpapi_posts');
    assert.equal(igPosts.matchScore, 72);
    assert.equal(postsRes.otherIndexedHits.length, 2);
    assert.ok(postsRes.otherIndexedHits.every((h) => !h.url.includes('accounts/login') && !h.url.includes('help.instagram.com')));
  } finally {
    if (prevSerp !== undefined) process.env.SERPAPI_API_KEY = prevSerp;
    else delete process.env.SERPAPI_API_KEY;
  }
});

test('Email OSINT parses MX, SPF, DMARC, DKIM, disposable flags & XposedOrNot breach names without passwords', async () => {
  await assert.rejects(() => runEmailOsint({ email: 'not-an-email' }), /valid email/);

  const mockDns = {
    resolveMx: async () => [{ exchange: 'aspmx.l.google.com', priority: 1 }],
    resolveTxt: async (host) => {
      if (host === 'example.com') return [['v=spf1 include:_spf.google.com -all']];
      if (host === '_dmarc.example.com') return [['v=DMARC1; p=reject; rua=mailto:dmarc@example.com']];
      if (host === 'google._domainkey.example.com') return [['v=DKIM1; k=rsa; p=MIIBIj...']];
      throw new Error('ENOTFOUND');
    },
    resolve4: async () => ['93.184.216.34']
  };

  const mockFetch = async (url) => {
    if (String(url).includes('xposedornot.com')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ breaches: [['Canva', 'Dropbox']] })
      };
    }
    return { ok: false, status: 404, text: async () => '' };
  };

  const res = await runEmailOsint({ email: 'alice@example.com', dnsImpl: mockDns, fetchImpl: mockFetch });
  assert.equal(res.postureScore, 100);
  assert.equal(res.dns.mailProvider, 'Google Workspace / Gmail');
  assert.equal(res.dns.spf.policy, 'strict_reject (-all)');
  assert.equal(res.dns.dmarc.policy, 'reject');
  assert.equal(res.dns.dkim.foundSelectors[0].selector, 'google');
  assert.equal(res.breachExposure.sources[0].status, 'checked_exposed');
  assert.equal(res.breachExposure.sources[0].count, 2);
});

test('Image OSINT enforces zero face recognition, blocks SSRF URLs, and returns honest manual launchers', async () => {
  const localOnly = await runImageReverseOsint({ imageUrl: '' });
  assert.equal(localOnly.faceRecognitionUsed, false);
  assert.ok(localOnly.launchers.googleLens);

  await assert.rejects(() => runImageReverseOsint({ imageUrl: 'http://127.0.0.1/img.png' }), /blocked/);
  await assert.rejects(() => runImageReverseOsint({ imageUrl: 'http://169.254.169.254/latest/meta-data' }), /blocked/);
});

test('Multi-source search deduplicates results and generates valid Arabic RTL OSINT PDF buffer', async () => {
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes('api.github.com/search')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ items: [{ full_name: 'cybershield/core', html_url: 'https://github.com/cybershield/core', description: 'Cyber security tool', stargazers_count: 10 }] })
      };
    }
    if (u.includes('hn.algolia.com')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ hits: [{ title: 'Duplicate GH Hit', url: 'https://github.com/cybershield/core/', author: 'alice', points: 42 }] })
      };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ query: { search: [] }, RelatedTopics: [] }) };
  };

  const res = await runAdvancedOsintSearch({ query: 'cybershield', fetchImpl: mockFetch });
  assert.equal(res.duplicatesRemoved, 1);
  assert.equal(res.results.length, 1);

  const pdfBuf = await generateOsintDossierPdf({
    investigationType: 'search',
    target: 'cybershield',
    kpis: [{ label: 'النتائج', value: 1 }],
    findings: [{ title: 'cybershield/core', status: 'confirmed', score: 90, detail: 'https://github.com/cybershield/core' }],
    aiSummary: 'ملخص استخباراتي تجريبي للتحقق من توليد ملف PDF باللغة العربية.'
  });
  assert.ok(Buffer.isBuffer(pdfBuf));
  assert.equal(pdfBuf.subarray(0, 4).toString('ascii'), '%PDF');
  assert.ok(pdfBuf.length > 5000);
});

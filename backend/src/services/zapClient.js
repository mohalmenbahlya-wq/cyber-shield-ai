const ZAP_TIMEOUT_MS = 8000;

export function isZapConfigured() {
  return Boolean(process.env.ZAP_API_URL && process.env.ZAP_API_URL.trim());
}

function buildZapUrl(endpointPath, params = {}) {
  const base = process.env.ZAP_API_URL.trim().replace(/\/+$/, '');
  const url = new URL(`${base}${endpointPath}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) {
      url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

function zapHeaders() {
  const headers = { Accept: 'application/json' };
  if (process.env.ZAP_API_KEY) {
    headers['X-ZAP-API-Key'] = process.env.ZAP_API_KEY.trim();
  }
  return headers;
}

async function zapFetchJson(endpointPath, params = {}) {
  const res = await fetch(buildZapUrl(endpointPath, params), {
    headers: zapHeaders(),
    signal: AbortSignal.timeout(ZAP_TIMEOUT_MS)
  });
  if (!res.ok) {
    throw new Error(`OWASP ZAP API responded with HTTP ${res.status}`);
  }
  return res.json();
}

export async function checkZapHealth() {
  if (!isZapConfigured()) {
    return { configured: false, reachable: false, version: null };
  }
  try {
    const data = await zapFetchJson('/JSON/core/view/version/');
    return {
      configured: true,
      reachable: true,
      version: data?.version || 'unknown'
    };
  } catch (err) {
    return {
      configured: true,
      reachable: false,
      version: null,
      error: err.message
    };
  }
}

/**
 * Triggers non-intrusive ZAP URL access + passive alert retrieval for an authorized target.
 * Does NOT launch active attack modules automatically.
 */
export async function runZapPassiveScan(targetUrl) {
  if (!isZapConfigured()) {
    return {
      configured: false,
      executed: false,
      status: 'not_configured',
      alerts: [],
      message: {
        en: 'OWASP ZAP is not configured on the backend (set ZAP_API_URL and optional ZAP_API_KEY to enable).',
        ar: 'لم يتم تهيئة OWASP ZAP في الخادم (اضبط متغير ZAP_API_URL و ZAP_API_KEY الاختياري لتفعيله).'
      }
    };
  }

  try {
    // 1. Access the target URL through ZAP to trigger passive scanners
    await zapFetchJson('/JSON/core/action/accessUrl/', {
      url: targetUrl,
      followRedirects: 'true'
    });

    // 2. Brief wait for ZAP passive scanner queue (up to 4s)
    for (let i = 0; i < 4; i += 1) {
      const records = await zapFetchJson('/JSON/pscan/view/recordsToScan/');
      if (Number(records?.recordsToScan || 0) === 0) break;
      await new Promise((r) => setTimeout(r, 1000));
    }

    // 3. Retrieve real alerts recorded by ZAP for this base URL
    const alertsRes = await zapFetchJson('/JSON/core/view/alerts/', {
      baseurl: targetUrl,
      start: 0,
      count: 50
    });

    const rawAlerts = Array.isArray(alertsRes?.alerts) ? alertsRes.alerts : [];
    const alerts = rawAlerts.map((a) => ({
      id: a.pluginId || a.alertRef || a.name,
      name: a.alert || a.name,
      risk: a.risk || 'Informational',
      confidence: a.confidence || 'Medium',
      cweId: a.cweid || null,
      wascId: a.wascid || null,
      url: a.url || targetUrl,
      description: a.description || '',
      solution: a.solution || ''
    }));

    return {
      configured: true,
      executed: true,
      status: 'completed',
      alertCount: alerts.length,
      alerts
    };
  } catch (err) {
    return {
      configured: true,
      executed: false,
      status: 'error',
      alerts: [],
      error: err.message
    };
  }
}

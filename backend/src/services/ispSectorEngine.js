import {
  upsertIspSector,
  listIspSectors,
  deleteIspSector,
  markSectorBackupToday,
  addSectorBlacklistFreq,
  listSectorBlacklist,
  removeSectorBlacklistFreq,
  insertSectorChange,
  updateSectorChange,
  listSectorChanges,
  insertIspAlert,
  appendIspAuditLog
} from './ispDb.js';
import { sendTelegramNocAlert } from './ispTelegram.js';

// =========================================================================
// SECTOR DIAGNOSTICS & SELF-HEALING ENGINE (MikroTik & UBNT)
// - 3-minute Moving Average stabilization (no jumpy single-sample scores!)
// - Transparent Sector Health Score (0-100): CCQ + Noise + Tower Overlap + Signals
// - Tower Co-Channel Interference (< 10 MHz edge gap across MikroTik & UBNT)
// - Wireless Clients Inspector (Registration Table) + Rule-Based Diagnosis
// - Spectrum Scan Analyzer & Cleanest Frequency Recommender + Blacklist
// - Daily Auto-Backup (/system backup + /export) before first daily change
// - Safe Apply + 3-Minute Auto-Rollback if < 50% of clients return
// =========================================================================

const MOVING_AVG_WINDOW_MS = 3 * 60 * 1000;
const AUTO_ROLLBACK_WINDOW_MS = 3 * 60 * 1000;
const MIN_RETURN_RATIO = 0.5; // >= 50% clients must return within 3 minutes
const SAFE_CHANNEL_EDGE_GAP_MHZ = 10;

// In-memory rolling telemetry windows, spectrum scans, command queue & rollback monitors
const sState = {
  readings: new Map(),         // sectorId -> [{ tsMs, ccq, noiseFloor, freqMhz, widthMhz, aniMode, ssid, hwRetries, distanceMode, clients: [...] }]
  spectrumScans: new Map(),    // sectorId -> { scannedAt, channels: [{ freqMhz, noiseDbm, busyPct }] }
  beforeSnapshots: new Map(),  // sectorId -> { capturedAt, healthScore, ccq, noiseFloor, frequencyMhz, channelWidthMhz, clientsCount, steps: [] }
  pendingCommands: [],         // queued RouterOS / UBNT safe-apply commands pulled by router/collector
  rollbackMonitors: new Map(), // sectorId -> { changeId, sectorId, sectorName, interfaceName, oldFreq, newFreq, baselineClients, returnedClients, startedAtMs, deadlineMs }
  broadcaster: null
};

export function resetSectorEngineForTests() {
  sState.readings.clear();
  sState.spectrumScans.clear();
  sState.beforeSnapshots.clear();
  sState.pendingCommands.length = 0;
  sState.rollbackMonitors.clear();
}

export function isNonStandard5GhzFreq(freqMhz) {
  const f = Number(freqMhz) || 0;
  if (f < 5000 || f > 6000) return false;
  // Standard 5 GHz 20 MHz channel grid is spaced every 20 MHz starting at 5180 (5180, 5200, 5220, ..., 5880)
  return (f - 5180) % 20 !== 0;
}

export function setSectorLiveBroadcaster(fn) {
  sState.broadcaster = typeof fn === 'function' ? fn : null;
}

function broadcast(event) {
  if (sState.broadcaster) {
    try { sState.broadcaster(event); } catch { /* ignore */ }
  }
}

function parseMetricNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (v === null || v === undefined) return NaN;
  const s = String(v).trim();
  if (!s) return NaN;
  const m = /^-?\d+(?:\.\d+)?/.exec(s);
  return m ? Number(m[0]) : NaN;
}

function clamp(v, min, max, fb = 0) {
  const n = parseMetricNum(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
}

function avg(arr) {
  if (!arr.length) return 0;
  return arr.reduce((s, x) => s + x, 0) / arr.length;
}

/**
 * Rule-Based Diagnosis for an individual wireless client (Registration Table)
 */
export function diagnoseWirelessClient(client) {
  const notes = [];
  const rxSig = Number(client.signalStrength);     // Tower received signal (dBm)
  const txSig = Number(client.txSignalStrength);   // Client received signal (dBm)
  const worstSig = Math.min(
    Number.isFinite(rxSig) && rxSig < 0 ? rxSig : 0,
    Number.isFinite(txSig) && txSig < 0 ? txSig : 0
  );
  const txCcq = Number(client.txCcq || 0);
  const rxCcq = Number(client.rxCcq || 0);
  const snr = Number(client.snr || 0);
  const ch0 = Number(client.ch0);
  const ch1 = Number(client.ch1);

  if (worstSig < -75) {
    notes.push({
      severity: 'critical',
      code: 'weak_signal',
      ar: `إشارة ضعيفة (${worstSig} dBm): راجع التوجيه أو العوائق`,
      en: `Weak signal (${worstSig} dBm): check antenna alignment or line-of-sight obstructions`
    });
  }

  if (worstSig >= -68 && worstSig < 0 && snr >= 25 && txCcq > 0 && txCcq < 75) {
    notes.push({
      severity: 'warning',
      code: 'client_area_interference',
      ar: 'تداخل في منطقة المشترك: إشارة البرج تصله ممتازة وSNR عالٍ لكن TX CCQ منخفض',
      en: 'Interference in client area: strong signal & high SNR but low TX CCQ'
    });
  }

  if (rxCcq > 0 && rxCcq < 75) {
    notes.push({
      severity: 'warning',
      code: 'tower_or_cpe_tx_issue',
      ar: 'تداخل عند البرج أو ضعف إرسال من جهاز المشترك (RX CCQ منخفض)',
      en: 'Interference at tower or weak transmit from client CPE (low RX CCQ)'
    });
  }

  if (Number.isFinite(ch0) && Number.isFinite(ch1) && ch0 < 0 && ch1 < 0 && Math.abs(ch0 - ch1) >= 8) {
    notes.push({
      severity: 'warning',
      code: 'chain_imbalance',
      ar: `عدم توازن بين القناتين ch0/ch1 (${ch0}/${ch1} dBm): راجع الاستقطاب أو الكابل`,
      en: `Chain imbalance ch0/ch1 (${ch0}/${ch1} dBm): check polarization or feed cable`
    });
  }

  if (notes.length === 0) {
    notes.push({
      severity: 'ok',
      code: 'healthy',
      ar: 'اتصال مستقر وسليم بدون تداخل ظاهر',
      en: 'Link is stable and healthy with no detected interference'
    });
  }

  return notes;
}

/**
 * Computes edge-to-edge channel separation (MHz) between two sectors on the same tower.
 * Edge gap < 10 MHz or identical center frequency => co-channel / adjacent interference.
 */
export function computeChannelEdgeGapMhz(freqA, widthA, freqB, widthB) {
  if (!freqA || !freqB) return 999;
  const halfA = (Number(widthA) || 20) / 2;
  const halfB = (Number(widthB) || 20) / 2;
  const lowA = freqA - halfA;
  const highA = freqA + halfA;
  const lowB = freqB - halfB;
  const highB = freqB + halfB;
  if (lowA <= highB && lowB <= highA) {
    const overlap = Math.round(Math.min(highA, highB) - Math.max(lowA, lowB));
    return overlap === 0 ? 0 : -overlap; // negative or 0 = direct overlap
  }
  return Math.round(Math.min(Math.abs(lowA - highB), Math.abs(lowB - highA)));
}

export function detectTowerInterference(sector, allSectors) {
  if (!sector.frequencyMhz) return [];
  const conflicts = [];
  for (const other of allSectors) {
    if (other.id === sector.id) continue;
    if (String(other.towerName || '').trim().toLowerCase() !== String(sector.towerName || '').trim().toLowerCase()) {
      continue;
    }
    if (!other.frequencyMhz) continue;
    const edgeGapMhz = computeChannelEdgeGapMhz(
      sector.frequencyMhz,
      sector.channelWidthMhz,
      other.frequencyMhz,
      other.channelWidthMhz
    );
    if (other.frequencyMhz === sector.frequencyMhz || edgeGapMhz < SAFE_CHANNEL_EDGE_GAP_MHZ) {
      conflicts.push({
        sectorId: other.id,
        sectorName: other.name,
        vendor: other.vendor,
        frequencyMhz: other.frequencyMhz,
        channelWidthMhz: other.channelWidthMhz,
        edgeGapMhz,
        status: 'overlap'
      });
    }
  }
  return conflicts;
}

/**
 * Compute transparent Sector Health Score (0-100) from 3-minute Moving Average metrics:
 *  - CCQ weight: 35%
 *  - Noise floor weight: 20%
 *  - Zero tower co-channel interference: 25%
 *  - Healthy client signal ratio (>= -75 dBm): 20%
 */
export function computeSectorHealthScore({ ccq, noiseFloor, conflictsCount, totalClients, weakClients }) {
  const ccqPts = clamp((ccq / 100) * 35, 0, 35, 0);

  // Noise floor: <= -100 dBm => full 20 pts, -80 dBm or worse => 0 pts
  const nf = Number(noiseFloor || -100);
  const noiseRatio = clamp((-80 - nf) / 20, 0, 1, 0.5);
  const noisePts = noiseRatio * 20;

  // Tower co-channel interference penalty
  const towerPts = conflictsCount === 0 ? 25 : conflictsCount === 1 ? 4 : 0;

  // Weak clients signal ratio
  const healthyRatio = totalClients > 0 ? Math.max(0, (totalClients - weakClients) / totalClients) : 1;
  const sigPts = healthyRatio * 20;

  return Math.max(0, Math.min(100, Math.round(ccqPts + noisePts + towerPts + sigPts)));
}

/**
 * Smooth readings over the last 3 minutes (Moving Average) to stop random single-sample jumps
 */
function computeSmoothedSectorSnapshot(sectorId, nowMs = Date.now()) {
  const list = sState.readings.get(sectorId) || [];
  const cutoff = nowMs - MOVING_AVG_WINDOW_MS;
  const recent = list.filter((r) => r.tsMs >= cutoff);
  if (recent.length > 0) {
    sState.readings.set(sectorId, recent);
  }
  const latest = list[list.length - 1] || null;
  if (!latest) return null;

  const windowList = recent.length > 0 ? recent : [latest];
  const avgCcq = Math.round(avg(windowList.map((r) => r.ccq)));
  const avgNoise = Math.round(avg(windowList.map((r) => r.noiseFloor)));

  // Smooth per-client signal / CCQ / SNR across the 3-minute window
  const clientAgg = new Map();
  for (const sample of windowList) {
    for (const c of sample.clients || []) {
      const key = c.mac || c.ip || c.name;
      if (!clientAgg.has(key)) clientAgg.set(key, []);
      clientAgg.get(key).push(c);
    }
  }

  const latestClients = (latest.clients || []).map((c) => {
    const key = c.mac || c.ip || c.name;
    const hist = clientAgg.get(key) || [c];
    const smoothed = {
      ...c,
      signalStrength: Math.round(avg(hist.map((x) => x.signalStrength))),
      txSignalStrength: Math.round(avg(hist.map((x) => x.txSignalStrength))),
      txCcq: Math.round(avg(hist.map((x) => x.txCcq))),
      rxCcq: Math.round(avg(hist.map((x) => x.rxCcq))),
      snr: Math.round(avg(hist.map((x) => x.snr)))
    };
    smoothed.diagnosis = diagnoseWirelessClient(smoothed);
    smoothed.rate = smoothed.txRate || smoothed.rxRate || '—';
    smoothed.severity = smoothed.diagnosis.some((d) => d.severity === 'critical')
      ? 'critical'
      : smoothed.diagnosis.some((d) => d.severity === 'warning')
        ? 'warning'
        : 'ok';
    return smoothed;
  });

  return {
    lastSeenAt: new Date(latest.tsMs).toISOString(),
    samplesInWindow: windowList.length,
    ccq: avgCcq,
    noiseFloor: avgNoise,
    frequencyMhz: latest.freqMhz,
    channelWidthMhz: latest.widthMhz,
    aniMode: latest.aniMode,
    ssid: latest.ssid || '',
    hwRetries: latest.hwRetries ?? null,
    distanceMode: latest.distanceMode || '',
    clients: latestClients
  };
}

/**
 * Cleanest Frequency Recommender from Spectrum Scan:
 *   - Ranks by lowest congestion (busyPct) and lowest noiseDbm
 *   - Excludes frequencies conflicting (< 10 MHz edge gap) with any sector on the same tower
 *   - Excludes blacklisted frequencies where clients previously failed to return
 */
export function recommendCleanestFrequency({ sector, allSectors, scan, blacklistFreqs = [] }) {
  const channels = scan?.channels || [];
  if (!channels.length) return null;
  const blockedSet = new Set(blacklistFreqs.map((f) => Number(f)));
  const width = Number(sector.channelWidthMhz || 20);
  const sameTower = allSectors.filter(
    (s) => s.id !== sector.id && String(s.towerName || '').toLowerCase() === String(sector.towerName || '').toLowerCase()
  );

  const currentChan = channels.find((c) => Number(c.freqMhz) === Number(sector.frequencyMhz)) || null;

  const scored = channels.map((ch) => {
    const freq = Number(ch.freqMhz);
    const blacklisted = blockedSet.has(freq);
    const towerOverlap = sameTower.some((other) => {
      if (!other.frequencyMhz) return false;
      const gap = computeChannelEdgeGapMhz(freq, width, other.frequencyMhz, other.channelWidthMhz);
      return other.frequencyMhz === freq || gap < SAFE_CHANNEL_EDGE_GAP_MHZ;
    });
    // Lower score = cleaner channel
    const rankScore = Number(ch.busyPct || 0) * 1.6 + Math.max(0, Number(ch.noiseDbm || -95) + 110);
    return {
      ...ch,
      freqMhz: freq,
      blacklisted,
      towerOverlap,
      eligible: !blacklisted && !towerOverlap && freq !== Number(sector.frequencyMhz),
      rankScore
    };
  });

  const eligible = scored.filter((c) => c.eligible).sort((a, b) => a.rankScore - b.rankScore);
  const best = eligible[0] || null;
  if (!best) return { recommended: null, channels: scored };

  const quieterDb = currentChan ? Math.max(0, Math.round(Number(currentChan.noiseDbm) - Number(best.noiseDbm))) : 0;
  return {
    recommended: {
      frequencyMhz: best.freqMhz,
      noiseDbm: best.noiseDbm,
      busyPct: best.busyPct,
      currentBusyPct: currentChan ? currentChan.busyPct : null,
      quieterDb,
      summaryAr: currentChan
        ? `${best.freqMhz} MHz أهدأ من الحالي بـ ${quieterDb} dB، وازدحامه ${best.busyPct}% بدل ${currentChan.busyPct}% وبعيد عن كل سكاتر البرج.`
        : `${best.freqMhz} MHz أنظف تردد متاح (ازدحام ${best.busyPct}% وضجيج ${best.noiseDbm} dBm) وبعيد عن سكاتر البرج.`,
      summaryEn: `${best.freqMhz} MHz is cleanest (${best.busyPct}% busy, ${best.noiseDbm} dBm noise) with zero tower overlap.`
    },
    channels: scored
  };
}

/**
 * Ingest real sector telemetry (MikroTik RouterOS or UBNT SNMP/SSH collector)
 * Also feeds the live 3-minute Auto-Rollback monitor!
 */
export async function ingestSectorTelemetry(payload = {}) {
  const nowMs = Date.now();
  const sectorList = Array.isArray(payload.sectors) ? payload.sectors : [payload];
  const existingSectors = await listIspSectors();
  const processed = [];

  for (const raw of sectorList) {
    const rawId = String(raw.id || raw.sectorId || '').trim().slice(0, 64);
    const rawIp = String(raw.ipAddress || raw.ip || '').trim();
    const rawName = String(raw.name || '').trim();
    const matched =
      existingSectors.find((s) => rawId && s.id === rawId) ||
      existingSectors.find((s) => rawIp && s.ip_address && s.ip_address.trim() === rawIp) ||
      existingSectors.find((s) => rawName && s.name.trim().toLowerCase() === rawName.toLowerCase());

    const id = matched?.id || rawId || rawName.slice(0, 64);
    if (!id) continue;

    const parsedFreq = Math.round(clamp(raw.frequencyMhz ?? raw.frequency, 2400, 7000, Number(matched?.frequency_mhz) || 0));
    const parsedWidth = Math.round(clamp(raw.channelWidthMhz ?? raw.channelWidth, 5, 160, Number(matched?.channel_width_mhz) || 20));
    const saved = await upsertIspSector({
      id,
      name: matched?.name || rawName || id,
      towerName: matched?.tower_name || raw.towerName || raw.tower || 'Main Tower',
      vendor: raw.vendor || matched?.vendor || 'mikrotik',
      ipAddress: rawIp || matched?.ip_address || '',
      interfaceName: raw.interfaceName || raw.interface || matched?.interface_name || 'wlan1',
      model: raw.model || matched?.model || (String(raw.vendor || matched?.vendor).toLowerCase() === 'ubnt' ? 'LiteAP AC' : 'BaseBox 5'),
      firmware: raw.firmware || raw.routerOsVersion || matched?.firmware || '',
      protocol: raw.protocol || matched?.protocol || '802.11',
      frequencyMhz: parsedFreq,
      channelWidthMhz: parsedWidth,
      aniMode: raw.aniMode || raw.adaptiveNoiseImmunity || matched?.ani_mode || 'none'
    });

    const clients = Array.isArray(raw.clients)
      ? raw.clients.slice(0, 200).map((c) => ({
          name: String(c.name || c.radioName || c.mac || 'client').slice(0, 80),
          ip: String(c.ip || c.lastIp || '').slice(0, 48),
          mac: String(c.mac || c.macAddress || '').slice(0, 32),
          signalStrength: Math.round(clamp(c.signalStrength ?? c.signal ?? -65, -110, -10, -65)),
          txSignalStrength: Math.round(clamp(c.txSignalStrength ?? c.txSignal ?? c.signalStrength ?? -65, -110, -10, -65)),
          txCcq: Math.round(clamp(c.txCcq ?? c.ccq ?? 90, 0, 100, 90)),
          rxCcq: Math.round(clamp(c.rxCcq ?? c.ccq ?? 90, 0, 100, 90)),
          snr: Math.round(clamp(c.snr ?? 30, 0, 80, 30)),
          txRate: String(c.txRate || c.rate || '—').slice(0, 28),
          rxRate: String(c.rxRate || '').slice(0, 28),
          distanceKm: Number(clamp(c.distanceKm ?? c.distance ?? 0, 0, 100, 0).toFixed(1)),
          uptime: String(c.uptime || '—').slice(0, 40),
          ch0: Number.isFinite(Number(c.ch0)) ? Math.round(Number(c.ch0)) : null,
          ch1: Number.isFinite(Number(c.ch1)) ? Math.round(Number(c.ch1)) : null
        }))
      : [];

    const reading = {
      tsMs: nowMs,
      ccq: Math.round(clamp(raw.ccq ?? raw.overallCcq ?? 100, 0, 100, 100)),
      noiseFloor: Math.round(clamp(raw.noiseFloor ?? -102, -120, -50, -102)),
      freqMhz: Math.round(clamp(raw.frequencyMhz ?? raw.frequency ?? saved.frequency_mhz ?? 0, 0, 7000, 0)),
      widthMhz: Math.round(clamp(raw.channelWidthMhz ?? raw.channelWidth ?? saved.channel_width_mhz ?? 20, 5, 160, 20)),
      aniMode: String(raw.aniMode || raw.adaptiveNoiseImmunity || saved.ani_mode || 'none').slice(0, 40),
      ssid: String(raw.ssid || '').trim().slice(0, 80),
      hwRetries: raw.hwRetries !== undefined ? Math.round(clamp(raw.hwRetries, 1, 15, 7)) : null,
      distanceMode: String(raw.distanceMode || raw.distance || '').trim().slice(0, 24),
      clients
    };

    const arr = sState.readings.get(id) || [];
    arr.push(reading);
    if (arr.length > 60) arr.splice(0, arr.length - 60);
    sState.readings.set(id, arr);

    if (Array.isArray(raw.spectrumScan) && raw.spectrumScan.length > 0) {
      sState.spectrumScans.set(id, {
        scannedAt: new Date(nowMs).toISOString(),
        channels: raw.spectrumScan.slice(0, 64).map((ch) => ({
          freqMhz: Math.round(clamp(ch.freqMhz ?? ch.frequency, 2400, 6900, 5180)),
          noiseDbm: Math.round(clamp(ch.noiseDbm ?? ch.noise ?? -90, -120, -20, -90)),
          busyPct: Number(clamp(ch.busyPct ?? ch.busy ?? 0, 0, 100, 0).toFixed(1))
        }))
      });
    }

    // Feed live Auto-Rollback monitor if active for this sector!
    await evaluateRollbackMonitor(id, clients.length, nowMs);
    processed.push(id);
  }

  // Evaluate alerts for poor health or tower interference
  const overview = await getSectorsOverview();
  for (const sec of overview.sectors) {
    if (sec.online && sec.healthScore < 55) {
      const a = await insertIspAlert({
        severity: 'critical',
        category: `sector_poor_${sec.id}`,
        titleEn: `Sector ${sec.name} Health Dropped (${sec.healthScore}/100)`,
        titleAr: `هبوط صحة سكتر ${sec.name} (${sec.healthScore}/100)`,
        detail: sec.topIssueAr || 'Low CCQ or tower interference detected.',
        metricValue: `${sec.healthScore}/100`
      });
      await sendTelegramNocAlert({
        category: `sector_poor_${sec.id}`,
        severity: 'critical',
        titleAr: a.title_ar,
        titleEn: a.title_en,
        detail: a.detail,
        metricValue: a.metric_value
      });
    }
  }

  broadcast({ type: 'isp_sectors_update', sectors: overview.sectors, summary: overview.summary });
  return { processedCount: processed.length, sectorIds: processed };
}

/**
 * Evaluate active 3-minute Auto-Rollback monitor for a sector
 */
export async function evaluateRollbackMonitor(sectorId, currentClientCount, nowMs = Date.now()) {
  const mon = sState.rollbackMonitors.get(sectorId);
  if (!mon) return null;

  mon.returnedClients = Math.max(mon.returnedClients, Number(currentClientCount || 0));
  const targetMin = Math.max(1, Math.ceil(mon.baselineClients * MIN_RETURN_RATIO));
  const returnedRatio = mon.baselineClients > 0 ? mon.returnedClients / mon.baselineClients : 1;

  // Success: >= 50% of clients already returned!
  if (mon.baselineClients === 0 || mon.returnedClients >= targetMin) {
    sState.rollbackMonitors.delete(sectorId);
    const updated = await updateSectorChange(mon.changeId, {
      status: 'confirmed',
      returnedClients: mon.returnedClients,
      detail: `رجع ${mon.returnedClients} من ${mon.baselineClients} مشترك (${Math.round(returnedRatio * 100)}%) بنجاح وتم تثبيت التردد ${mon.newFreq} MHz.`,
      resolved: true
    });
    broadcast({ type: 'isp_sector_change', change: updated, rollbackState: null });
    return { outcome: 'confirmed', change: updated };
  }

  // Deadline expired (< 50% returned after 3 minutes) => AUTO-ROLLBACK + BLACKLIST!
  if (nowMs >= mon.deadlineMs) {
    sState.rollbackMonitors.delete(sectorId);
    const rollbackCmd = `/interface wireless set ${mon.interfaceName} frequency=${mon.oldFreq}`;
    sState.pendingCommands.push({
      id: `rb-${Date.now()}`,
      sectorId: mon.sectorId,
      command: rollbackCmd,
      createdAt: new Date(nowMs).toISOString(),
      reason: 'auto_rollback'
    });
    if (sState.pendingCommands.length > 100) sState.pendingCommands.shift();

    const allSecs = await listIspSectors();
    const existingSec = allSecs.find((s) => s.id === mon.sectorId);
    await upsertIspSector({
      ...(existingSec || {}),
      id: mon.sectorId,
      name: existingSec?.name || mon.sectorName,
      towerName: existingSec?.tower_name || 'Main Tower',
      vendor: existingSec?.vendor || 'mikrotik',
      ipAddress: existingSec?.ip_address || '',
      interfaceName: existingSec?.interface_name || mon.interfaceName,
      frequencyMhz: mon.oldFreq
    });
    const winArr = sState.readings.get(mon.sectorId);
    if (Array.isArray(winArr) && winArr.length > 0) {
      winArr[winArr.length - 1].freqMhz = mon.oldFreq;
    }
    await addSectorBlacklistFreq({
      sectorId: mon.sectorId,
      frequencyMhz: mon.newFreq,
      reason: `رجع ${mon.returnedClients} من ${mon.baselineClients} مشترك فقط خلال 3 دقائق`
    });

    const detailAr = `رجع ${mon.returnedClients} من ${mon.baselineClients} مشترك خلال 3 دقائق (< 50%)، فأعيد التردد السابق ${mon.oldFreq} MHz تلقائياً وأُضيف ${mon.newFreq} MHz للقائمة السوداء.`;
    const updated = await updateSectorChange(mon.changeId, {
      status: 'rolled_back',
      returnedClients: mon.returnedClients,
      detail: detailAr,
      resolved: true
    });
    await appendIspAuditLog({
      username: 'self-healing-engine',
      action: 'sector_auto_rollback',
      detail: `${mon.sectorName}: ${mon.newFreq} -> ${mon.oldFreq} MHz (${mon.returnedClients}/${mon.baselineClients} clients)`
    });
    await sendTelegramNocAlert({
      category: `sector_rollback_${mon.sectorId}`,
      severity: 'warning',
      titleAr: `تراجع تلقائي لتردد سكتر ${mon.sectorName}`,
      titleEn: `Auto-Rollback on Sector ${mon.sectorName}`,
      detail: detailAr,
      metricValue: `${mon.newFreq} → ${mon.oldFreq} MHz`
    });

    broadcast({ type: 'isp_sector_change', change: updated, rollbackState: null });
    return { outcome: 'rolled_back', change: updated, rollbackCmd };
  }

  // Still monitoring
  await updateSectorChange(mon.changeId, { returnedClients: mon.returnedClients });
  return { outcome: 'monitoring', monitor: mon };
}

/**
 * Trigger Safe Apply (frequency move or wireless setting fix like ANI)
 * Automatically triggers daily backup before first edit of the day + 3-min Auto-Rollback for frequency changes!
 */
export async function applySectorSafeChange({
  sectorId,
  actionType = 'frequency_change',
  settingKey = 'frequency',
  newValue,
  autoRollback = true,
  operator = 'isp_admin',
  nowMs = Date.now()
}) {
  const sectors = await listIspSectors();
  const sector = sectors.find((s) => s.id === sectorId);
  if (!sector) throw new Error('Sector not found.');

  const snap = computeSmoothedSectorSnapshot(sectorId, nowMs);
  const iface = sector.interface_name || 'wlan1';
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const needsBackup = sector.last_backup_date !== today;

  // Daily Auto-Backup before first change of the day
  if (needsBackup) {
    const backupName = `cybershield-${sector.id}-${today}`;
    sState.pendingCommands.push({
      id: `bk-${nowMs}`,
      sectorId: sector.id,
      command: `/system backup save name=${backupName}; /export file=${backupName}`,
      createdAt: new Date(nowMs).toISOString(),
      reason: 'daily_auto_backup'
    });
    await markSectorBackupToday(sector.id, today);
  }

  // Capture real "Before" snapshot the first time a fix is applied to this sector
  if (snap && !sState.beforeSnapshots.has(sector.id)) {
    const preScore = computeSectorHealthScore({
      ccq: snap.ccq,
      noiseFloor: snap.noiseFloor,
      conflictsCount: 0,
      totalClients: snap.clients?.length || 0,
      weakClients: (snap.clients || []).filter((c) => Math.min(c.signalStrength, c.txSignalStrength) < -75).length
    });
    sState.beforeSnapshots.set(sector.id, {
      capturedAt: new Date(nowMs).toISOString(),
      healthScore: preScore,
      ccq: snap.ccq,
      noiseFloor: snap.noiseFloor,
      frequencyMhz: snap.frequencyMhz || Number(sector.frequency_mhz || 0),
      channelWidthMhz: snap.channelWidthMhz || Number(sector.channel_width_mhz || 20),
      clientsCount: snap.clients?.length || 0,
      steps: []
    });
  }
  const preRef = sState.beforeSnapshots.get(sector.id);
  if (preRef) {
    const stepLabel = actionType === 'frequency_change' ? 'نقل التردد' : actionType === 'fix_all_settings' ? 'تصحيح الإعدادات' : 'إصلاح ANI';
    if (!preRef.steps.includes(stepLabel)) preRef.steps.push(stepLabel);
  }

  let oldValue = '';
  let commandText = '';
  const baselineClients = snap?.clients?.length || 0;

  if (actionType === 'frequency_change') {
    const targetFreq = Math.round(Number(newValue) || 0);
    if (targetFreq < 2400 || targetFreq > 6900) throw new Error('Invalid frequency (MHz).');
    oldValue = String(snap?.frequencyMhz || sector.frequency_mhz || 0);
    commandText =
      sector.vendor === 'ubnt'
        ? `ubnt-set-freq ${iface} ${targetFreq}`
        : `/interface wireless set ${iface} frequency=${targetFreq}`;
    await upsertIspSector({ ...sector, frequencyMhz: targetFreq });
  } else if (actionType === 'fix_ani') {
    oldValue = snap?.aniMode || sector.ani_mode || 'none';
    const targetMode = String(newValue || 'ap-and-client-mode').replace(/[^a-z0-9-]/gi, '');
    commandText = `/interface wireless set ${iface} adaptive-noise-immunity=${targetMode}`;
    await upsertIspSector({ ...sector, aniMode: targetMode });
  } else if (actionType === 'fix_all_settings') {
    oldValue = `ani=${snap?.aniMode || sector.ani_mode || 'none'}`;
    settingKey = 'wireless-settings';
    newValue = 'ani=ap-and-client-mode,hw-retries=7,distance=dynamic';
    commandText = `/interface wireless set ${iface} adaptive-noise-immunity=ap-and-client-mode hw-retries=7 distance=dynamic`;
    await upsertIspSector({ ...sector, aniMode: 'ap-and-client-mode' });
  } else {
    throw new Error('Unsupported sector action type.');
  }

  sState.pendingCommands.push({
    id: `cmd-${nowMs}`,
    sectorId: sector.id,
    command: commandText,
    createdAt: new Date(nowMs).toISOString(),
    reason: actionType
  });
  if (sState.pendingCommands.length > 100) sState.pendingCommands.shift();

  const isFreqRollback = actionType === 'frequency_change' && Boolean(autoRollback);
  const change = await insertSectorChange({
    sectorId: sector.id,
    sectorName: sector.name,
    actionType,
    settingKey,
    oldValue,
    newValue: String(newValue),
    commandText,
    status: isFreqRollback ? 'monitoring' : 'applied',
    autoRollback: isFreqRollback,
    baselineClients,
    returnedClients: 0,
    backupTaken: needsBackup,
    operator,
    detail: isFreqRollback
      ? `تم تطبيق التردد ${newValue} MHz وجاري متابعة رجوع المشتركين لمدة 3 دقائق (المطلوب ≥ 50%).`
      : `تم تطبيق التعديل الآمن (${settingKey}: ${oldValue} → ${newValue}).`
  });

  if (isFreqRollback) {
    sState.rollbackMonitors.set(sector.id, {
      changeId: change.id,
      sectorId: sector.id,
      sectorName: sector.name,
      interfaceName: iface,
      oldFreq: Number(oldValue),
      newFreq: Math.round(Number(newValue)),
      baselineClients,
      returnedClients: 0,
      startedAtMs: nowMs,
      deadlineMs: nowMs + AUTO_ROLLBACK_WINDOW_MS
    });
  }

  await appendIspAuditLog({
    username: operator,
    action: `sector_${actionType}`,
    detail: `${sector.name}: ${settingKey} ${oldValue} -> ${newValue} (backup=${needsBackup})`
  });

  broadcast({ type: 'isp_sector_change', change });
  return { change, backupTaken: needsBackup, commandText };
}

/**
 * Manual One-Click Rollback of any recorded sector change
 */
export async function rollbackSectorChangeById(changeId, operator = 'isp_admin') {
  const all = await listSectorChanges(null, 150);
  const target = all.find((c) => Number(c.id) === Number(changeId));
  if (!target) throw new Error('Change record not found.');

  sState.rollbackMonitors.delete(target.sector_id);
  const sectors = await listIspSectors();
  const sector = sectors.find((s) => s.id === target.sector_id);
  const iface = sector?.interface_name || 'wlan1';

  let cmd = '';
  if (target.action_type === 'frequency_change' && Number(target.old_value) > 0) {
    cmd = `/interface wireless set ${iface} frequency=${target.old_value}`;
    if (sector) await upsertIspSector({ ...sector, frequencyMhz: Number(target.old_value) });
  } else if (target.action_type === 'fix_ani' && target.old_value) {
    cmd = `/interface wireless set ${iface} adaptive-noise-immunity=${target.old_value}`;
    if (sector) await upsertIspSector({ ...sector, aniMode: target.old_value });
  }

  if (cmd) {
    sState.pendingCommands.push({
      id: `mrb-${Date.now()}`,
      sectorId: target.sector_id,
      command: cmd,
      createdAt: new Date().toISOString(),
      reason: 'manual_rollback'
    });
  }

  const updated = await updateSectorChange(target.id, {
    status: 'rolled_back',
    detail: `تم التراجع اليدوي بلمسة واحدة بواسطة ${operator} وإعادة القيمة السابقة (${target.old_value}).`,
    resolved: true
  });
  await appendIspAuditLog({
    username: operator,
    action: 'sector_manual_rollback',
    detail: `Rolled back change #${target.id} on ${target.sector_name} -> ${target.old_value}`
  });
  return { change: updated, commandText: cmd };
}

export function pollPendingSectorCommands(sectorId = null) {
  if (!sectorId) {
    const out = sState.pendingCommands.splice(0, 20);
    return out;
  }
  const matched = [];
  const rest = [];
  for (const c of sState.pendingCommands) {
    if (c.sectorId === sectorId) matched.push(c);
    else rest.push(c);
  }
  sState.pendingCommands = rest;
  return matched;
}

export async function recordSpectrumScan(sectorId, channels = []) {
  const clean = (Array.isArray(channels) ? channels : []).slice(0, 64).map((ch) => ({
    freqMhz: Math.round(clamp(ch.freqMhz ?? ch.frequency, 2400, 6900, 5180)),
    noiseDbm: Math.round(clamp(ch.noiseDbm ?? ch.noise ?? -90, -120, -20, -90)),
    busyPct: Number(clamp(ch.busyPct ?? ch.busy ?? 0, 0, 100, 0).toFixed(1))
  }));
  const entry = { scannedAt: new Date().toISOString(), channels: clean };
  sState.spectrumScans.set(sectorId, entry);
  return entry;
}

export async function requestSpectrumScan(sectorId, operator = 'isp_admin') {
  const sectors = await listIspSectors();
  const sector = sectors.find((s) => s.id === sectorId);
  if (!sector) throw new Error('Sector not found.');
  const iface = sector.interface_name || 'wlan1';
  const cmd =
    sector.vendor === 'ubnt'
      ? `ubnt-airview-scan ${iface}`
      : `/interface wireless frequency-monitor ${iface} duration=10s`;
  sState.pendingCommands.push({
    id: `scan-${Date.now()}`,
    sectorId: sector.id,
    command: cmd,
    createdAt: new Date().toISOString(),
    reason: 'spectrum_scan_request'
  });
  if (sState.pendingCommands.length > 100) sState.pendingCommands.shift();
  await appendIspAuditLog({
    username: operator,
    action: 'sector_spectrum_scan_requested',
    detail: `Queued spectrum scan for ${sector.name}: ${cmd}`
  });
  return { queued: true, command: cmd, sectorName: sector.name };
}

/**
 * Full Sector Diagnostics Overview for UI (Health 0-100, Root Cause, Clients, Spectrum, Rollback, Blacklist)
 */
export async function getSectorsOverview() {
  const nowMs = Date.now();
  // Check any expired rollback monitors proactively
  for (const [secId, mon] of Array.from(sState.rollbackMonitors.entries())) {
    if (nowMs >= mon.deadlineMs) {
      await evaluateRollbackMonitor(secId, mon.returnedClients, nowMs);
    }
  }

  const [dbSectors, blacklistAll, changesAll] = await Promise.all([
    listIspSectors(),
    listSectorBlacklist(),
    listSectorChanges(null, 50)
  ]);

  // First build normalized list so tower interference can compare ALL sectors on the same tower
  const baseSectors = dbSectors.map((row) => {
    const snap = computeSmoothedSectorSnapshot(row.id, nowMs);
    const online = Boolean(snap && nowMs - Date.parse(snap.lastSeenAt) <= 10 * 60 * 1000);
    return {
      id: row.id,
      name: row.name,
      towerName: row.tower_name || 'Main Tower',
      vendor: row.vendor || 'mikrotik',
      ipAddress: row.ip_address || '',
      interfaceName: row.interface_name || 'wlan1',
      model: row.model || (row.vendor === 'ubnt' ? 'LiteAP AC' : 'BaseBox 5'),
      firmware: row.firmware || '',
      protocol: row.protocol || '802.11',
      frequencyMhz: snap?.frequencyMhz || Number(row.frequency_mhz || 0),
      channelWidthMhz: snap?.channelWidthMhz || Number(row.channel_width_mhz || 20),
      aniMode: snap?.aniMode || row.ani_mode || 'none',
      ssid: snap?.ssid || '',
      hwRetries: snap?.hwRetries ?? null,
      distanceMode: snap?.distanceMode || '',
      lastBackupDate: row.last_backup_date || null,
      online,
      lastSeenAt: snap?.lastSeenAt || null,
      samplesInWindow: snap?.samplesInWindow || 0,
      ccq: snap?.ccq ?? 0,
      noiseFloor: snap?.noiseFloor ?? -100,
      clients: snap?.clients || []
    };
  });

  const enriched = baseSectors.map((sec) => {
    const towerConflicts = detectTowerInterference(sec, baseSectors);
    const weakClients = sec.clients.filter(
      (c) => Math.min(c.signalStrength, c.txSignalStrength) < -75
    );
    const lowTxCcqClients = sec.clients.filter(
      (c) => Math.min(c.signalStrength, c.txSignalStrength) >= -68 && c.snr >= 25 && c.txCcq < 75
    );
    const healthScore = sec.online
      ? computeSectorHealthScore({
          ccq: sec.ccq,
          noiseFloor: sec.noiseFloor,
          conflictsCount: towerConflicts.length,
          totalClients: sec.clients.length,
          weakClients: weakClients.length
        })
      : 0;

    const tier = !sec.online
      ? 'offline'
      : healthScore >= 80
        ? 'excellent'
        : healthScore >= 55
          ? 'acceptable'
          : 'poor';

    const secBlacklist = blacklistAll.filter((b) => b.sector_id === sec.id);
    const scan = sState.spectrumScans.get(sec.id) || null;
    const spectrum = recommendCleanestFrequency({
      sector: sec,
      allSectors: baseSectors,
      scan,
      blacklistFreqs: secBlacklist.map((b) => b.frequency_mhz)
    });

    // Build ordered Root Cause & Prioritized Action Steps
    const issues = [];
    const actions = [];
    let rootCauseAr = 'السكتر يعمل بحالة مستقرة دون مشاكل حرجة.';
    let rootCauseEn = 'Sector is operating stably without critical issues.';
    let confidencePct = 88;

    if (!sec.online) {
      rootCauseAr = 'السكتر غير متصل حالياً — بانتظار قراءات MikroTik / UBNT الحقيقية.';
      rootCauseEn = 'Sector offline — awaiting live telemetry from MikroTik / UBNT.';
      confidencePct = 100;
    } else {
      if (towerConflicts.length > 0) {
        const c0 = towerConflicts[0];
        issues.push({
          severity: 'critical',
          ar: `تداخل مع سكتر في البرج نفسه (${c0.sectorName} على ${c0.frequencyMhz} MHz)`,
          en: `Tower co-channel interference with ${c0.sectorName} (${c0.frequencyMhz} MHz)`
        });
        rootCauseAr = `تداخل مع سكتر في البرج نفسه (${c0.sectorName} • ${c0.frequencyMhz} MHz)`;
        rootCauseEn = `Co-channel interference with ${c0.sectorName} on same tower`;
        confidencePct = 95;
        if (spectrum?.recommended) {
          actions.push({
            priority: 1,
            actionType: 'frequency_change',
            newValue: spectrum.recommended.frequencyMhz,
            titleAr: `انقل التردد إلى ${spectrum.recommended.frequencyMhz} MHz`,
            titleEn: `Move frequency to ${spectrum.recommended.frequencyMhz} MHz`,
            detailAr: spectrum.recommended.summaryAr,
            btnAr: 'نقل آمن',
            btnEn: 'Safe Move'
          });
        }
      }

      if (sec.vendor === 'mikrotik' && sec.aniMode === 'none') {
        issues.push({
          severity: 'warning',
          ar: 'مقاومة الضجيج (ANI) مطفأة: adaptive-noise-immunity=none',
          en: 'Adaptive Noise Immunity (ANI) is disabled (none)'
        });
        actions.push({
          priority: actions.length + 1,
          actionType: 'fix_ani',
          newValue: 'ap-and-client-mode',
          titleAr: 'مقاومة الضجيج (ANI) مطفأة',
          titleEn: 'Adaptive Noise Immunity (ANI) Disabled',
          detailAr: 'adaptive-noise-immunity=none. تشغيلها يجعل الكرت يتأقلم مع الضجيج والتداخل تلقائياً، وهي أهم إعداد في الأماكن المزدحمة.',
          settingKey: 'adaptive-noise-immunity',
          oldVal: 'none',
          newVal: 'ap-and-client-mode',
          disconnectsBriefly: true,
          fixable: true,
          btnAr: 'إصلاح',
          btnEn: 'Fix'
        });
      }

      if (sec.frequencyMhz > 0 && isNonStandard5GhzFreq(sec.frequencyMhz)) {
        issues.push({
          severity: 'warning',
          ar: `التردد خارج الشبكة القياسية (${sec.frequencyMhz} MHz)`,
          en: `Non-standard off-grid frequency (${sec.frequencyMhz} MHz)`
        });
        actions.push({
          priority: actions.length + 1,
          actionType: 'frequency_change',
          newValue: spectrum?.recommended?.frequencyMhz || Math.round((sec.frequencyMhz - 5180) / 20) * 20 + 5180,
          titleAr: 'التردد خارج الشبكة القياسية',
          titleEn: 'Frequency Outside Standard 5 GHz Grid',
          detailAr: `${sec.frequencyMhz} MHz يتداخل جزئياً مع القنوات القياسية المجاورة، والشبكات التي عليها لا يفهم الجهاز إطاراتها ولا ينسق معها، فتحسب ضجيجاً صافياً. افحص الترددات واختر تردداً قياسياً.`,
          settingKey: 'frequency',
          oldVal: `${sec.frequencyMhz} MHz`,
          newVal: `${spectrum?.recommended?.frequencyMhz || Math.round((sec.frequencyMhz - 5180) / 20) * 20 + 5180} MHz`,
          disconnectsBriefly: true,
          fixable: false,
          btnAr: 'فحص الترددات',
          btnEn: 'Scan Frequencies'
        });
      }

      if (sec.hwRetries !== null && sec.hwRetries < 7) {
        issues.push({
          severity: 'warning',
          ar: `قيمة hw-retries منخفضة (${sec.hwRetries} ← 7)`,
          en: `Low hw-retries (${sec.hwRetries} → 7)`
        });
        actions.push({
          priority: actions.length + 1,
          actionType: 'fix_all_settings',
          newValue: '7',
          titleAr: 'قيمة إعادة المحاولة (hw-retries) منخفضة',
          titleEn: 'Low HW Retries Setting',
          detailAr: `الإعداد الحالي hw-retries=${sec.hwRetries} يسبب فصلاً سريعاً للمشتركين عند وجود تداخل لحظي؛ رفعه إلى 7 يزيد استقرار الاتصال.`,
          settingKey: 'hw-retries',
          oldVal: String(sec.hwRetries),
          newVal: '7',
          disconnectsBriefly: true,
          fixable: true,
          btnAr: 'إصلاح',
          btnEn: 'Fix'
        });
      }

      if (weakClients.length > 0) {
        issues.push({
          severity: 'warning',
          ar: `${weakClients.length} مشترك إشارتهم ضعيفة (< -75 dBm): راجع التوجيه أو العوائق`,
          en: `${weakClients.length} client(s) with weak signal (< -75 dBm): review alignment`
        });
        if (towerConflicts.length === 0) {
          rootCauseAr = `ضعف إشارة عند ${weakClients.length} مشتركين يؤدي لهبوط CCQ السكتر`;
          rootCauseEn = `Weak signal on ${weakClients.length} client(s) pulling down sector CCQ`;
          confidencePct = 90;
        }
        actions.push({
          priority: actions.length + 1,
          actionType: 'inspect_clients',
          titleAr: `راجع توجيه ${weakClients.length} مشتركين ذوي إشارة ضعيفة`,
          titleEn: `Align ${weakClients.length} weak-signal client(s)`,
          detailAr: weakClients.slice(0, 3).map((w) => `${w.name} (${w.txSignalStrength} dBm)`).join(' • '),
          btnAr: 'عرض المشتركين',
          btnEn: 'Inspect Clients'
        });
      }

      if (lowTxCcqClients.length > 0) {
        issues.push({
          severity: 'warning',
          ar: `تداخل في منطقة ${lowTxCcqClients.length} مشترك (SNR عالٍ لكن TX CCQ منخفض)`,
          en: `Local interference near ${lowTxCcqClients.length} client(s) (high SNR, low TX CCQ)`
        });
      }
    }

    const mon = sState.rollbackMonitors.get(sec.id) || null;
    const rollbackMonitor = mon
      ? {
          changeId: mon.changeId,
          oldFreq: mon.oldFreq,
          newFreq: mon.newFreq,
          baselineClients: mon.baselineClients,
          returnedClients: mon.returnedClients,
          returnPct: mon.baselineClients > 0 ? Math.min(100, Math.round((mon.returnedClients / mon.baselineClients) * 100)) : 100,
          remainingSec: Math.max(0, Math.ceil((mon.deadlineMs - nowMs) / 1000))
        }
      : null;

    // Peer comparison list on same tower
    const towerPeers = baseSectors
      .filter((o) => String(o.towerName || '').toLowerCase() === String(sec.towerName || '').toLowerCase())
      .map((o) => {
        const gap = o.id === sec.id ? null : computeChannelEdgeGapMhz(sec.frequencyMhz, sec.channelWidthMhz, o.frequencyMhz, o.channelWidthMhz);
        return {
          id: o.id,
          name: o.name,
          vendor: o.vendor,
          frequencyMhz: o.frequencyMhz,
          channelWidthMhz: o.channelWidthMhz,
          isSelf: o.id === sec.id,
          edgeGapMhz: gap,
          overlaps: o.id !== sec.id && gap !== null && (o.frequencyMhz === sec.frequencyMhz || gap < SAFE_CHANNEL_EDGE_GAP_MHZ)
        };
      });

    return {
      ...sec,
      healthScore,
      tier,
      topIssueAr: issues[0]?.ar || (sec.online ? 'ممتاز • لا توجد مشاكل ظاهرة' : 'بانتظار اتصال السكتر'),
      topIssueEn: issues[0]?.en || (sec.online ? 'Excellent • No active issues' : 'Awaiting sector telemetry'),
      issuesCount: issues.length,
      issues,
      rootCause: { ar: rootCauseAr, en: rootCauseEn, confidencePct },
      actions,
      towerConflicts,
      towerPeers,
      spectrum: spectrum || { recommended: null, channels: [] },
      spectrumScannedAt: scan?.scannedAt || null,
      blacklist: secBlacklist,
      rollbackMonitor,
      beforeSnapshot: sState.beforeSnapshots.get(sec.id) || null,
      fixableSettingsCount: actions.filter((a) => a.fixable).length
    };
  });

  const towers = Array.from(new Set(enriched.map((s) => s.towerName)));
  const summary = {
    total: enriched.length,
    online: enriched.filter((s) => s.online).length,
    offline: enriched.filter((s) => !s.online).length,
    excellent: enriched.filter((s) => s.tier === 'excellent').length,
    acceptable: enriched.filter((s) => s.tier === 'acceptable').length,
    poor: enriched.filter((s) => s.tier === 'poor').length,
    totalClients: enriched.reduce((sum, s) => sum + s.clients.length, 0),
    mikrotikCount: enriched.filter((s) => s.vendor === 'mikrotik').length,
    ubntCount: enriched.filter((s) => s.vendor === 'ubnt').length
  };

  return {
    sectors: enriched,
    towers,
    summary,
    changes: changesAll,
    blacklist: blacklistAll
  };
}

export { upsertIspSector, deleteIspSector, removeSectorBlacklistFreq };

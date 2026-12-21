// Real 16-Tone Audible FSK Acoustic Modem + Cinematic Web Audio SFX Engine
// Matches backend CRC-8 (polynomial 0x07) bit-for-bit.

const PREAMBLE_LOW_HZ = 900;
const PREAMBLE_HIGH_HZ = 3900;
const BASE_SYMBOL_HZ = 1200;
const SYMBOL_STEP_HZ = 150; // 16 tones: 1200 Hz .. 3450 Hz
const SYMBOL_TONE_MS = 130;
const SYMBOL_GAP_MS = 30;
const SYMBOL_SLOT_MS = SYMBOL_TONE_MS + SYMBOL_GAP_MS; // 160ms per nibble

export function computeCrc8Hex(hexStr) {
  const clean = String(hexStr || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  let crc = 0x00;
  for (let i = 0; i < clean.length; i += 2) {
    const byte = parseInt(clean.slice(i, i + 2).padEnd(2, '0'), 16);
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x80) !== 0 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(2, '0');
}

export function playOmegaSfx(kind = 'click', muted = false) {
  if (muted || typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq, startOffset, dur, type = 'sine', gainVal = 0.08, endFreq = null) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + dur);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.03);
    };

    if (kind === 'match') {
      playTone(523.25, 0, 0.16, 'triangle', 0.09);
      playTone(659.25, 0.09, 0.18, 'triangle', 0.09);
      playTone(783.99, 0.18, 0.34, 'sine', 0.11);
    } else if (kind === 'impostor') {
      playTone(440, 0, 0.18, 'sawtooth', 0.06, 220);
      playTone(390, 0.18, 0.18, 'sawtooth', 0.06, 180);
      playTone(310, 0.36, 0.28, 'sawtooth', 0.06, 140);
    } else if (kind === 'node_join') {
      playTone(660, 0, 0.09, 'sine', 0.06);
      playTone(990, 0.07, 0.15, 'sine', 0.07);
    } else if (kind === 'hardware_verified') {
      playTone(587.33, 0, 0.14, 'triangle', 0.08);
      playTone(880, 0.08, 0.18, 'triangle', 0.08);
      playTone(1174.66, 0.16, 0.38, 'sine', 0.1);
    } else if (kind === 'tamper') {
      playTone(210, 0, 0.25, 'square', 0.05, 110);
      playTone(160, 0.22, 0.32, 'square', 0.05, 95);
    } else if (kind === 'lockdown') {
      playTone(820, 0, 0.45, 'sawtooth', 0.07, 95);
      playTone(180, 0.15, 0.65, 'sine', 0.12, 55);
    } else {
      playTone(720, 0, 0.08, 'sine', 0.04);
    }
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Non-fatal audio block
  }
}

export async function transmitSonicFrame(code6Hex, { onProgress, onSpectrum } = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) throw new Error('Web Audio API is not supported in this browser.');

  const cleanCode = String(code6Hex || '').toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 6);
  if (cleanCode.length !== 6) throw new Error('Sonic transmission requires a 6-character hex code.');
  const crc = computeCrc8Hex(cleanCode);
  const fullFrame = `${cleanCode}${crc}`; // 8 hex nibbles

  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.35;

  const master = ctx.createGain();
  master.gain.value = 0.68;
  master.connect(analyser);
  analyser.connect(ctx.destination);

  const scheduleTone = (freq, startSec, durationSec) => {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startSec);
    env.gain.setValueAtTime(0.0001, startSec);
    env.gain.linearRampToValueAtTime(1.0, startSec + 0.014);
    env.gain.setValueAtTime(1.0, startSec + Math.max(0.02, durationSec - 0.014));
    env.gain.linearRampToValueAtTime(0.0001, startSec + durationSec);
    osc.connect(env);
    env.connect(master);
    osc.start(startSec);
    osc.stop(startSec + durationSec + 0.01);
  };

  let cursor = ctx.currentTime + 0.08;
  const startTime = cursor;

  // Preamble: LOW -> HIGH sync beacon
  scheduleTone(PREAMBLE_LOW_HZ, cursor, 0.22);
  cursor += 0.24;
  scheduleTone(PREAMBLE_HIGH_HZ, cursor, 0.22);
  cursor += 0.26;

  // 8 FSK nibbles
  for (let i = 0; i < fullFrame.length; i += 1) {
    const nibble = parseInt(fullFrame[i], 16);
    const freq = BASE_SYMBOL_HZ + nibble * SYMBOL_STEP_HZ;
    scheduleTone(freq, cursor, SYMBOL_TONE_MS / 1000);
    cursor += SYMBOL_SLOT_MS / 1000;
  }

  // Terminator chirp
  scheduleTone(PREAMBLE_HIGH_HZ, cursor, 0.14);
  const totalSec = cursor + 0.18 - startTime;

  const freqBins = new Uint8Array(analyser.frequencyBinCount);
  let rafId = null;

  return new Promise((resolve) => {
    const tick = () => {
      const elapsed = Math.max(0, ctx.currentTime - startTime);
      const pct = Math.min(100, Math.round((elapsed / totalSec) * 100));
      if (typeof onSpectrum === 'function') {
        analyser.getByteFrequencyData(freqBins);
        onSpectrum(Array.from(freqBins.slice(0, 96)));
      }
      if (typeof onProgress === 'function') onProgress(pct, fullFrame);

      if (elapsed >= totalSec) {
        if (rafId) cancelAnimationFrame(rafId);
        ctx.close().catch(() => {});
        resolve({ frameHex: fullFrame, code: cleanCode, crc8: crc, durationMs: Math.round(totalSec * 1000) });
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  });
}

export async function startSonicReceiver({ onSpectrum, onStatus, onSnr, onDecoded, onError }) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Microphone API is unavailable on this browser (requires HTTPS).');
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported on this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false
    }
  });

  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') await ctx.resume();

  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.2;
  source.connect(analyser);

  const bins = new Float32Array(analyser.frequencyBinCount);
  const byteBins = new Uint8Array(analyser.frequencyBinCount);
  const hzPerBin = ctx.sampleRate / analyser.fftSize;

  const getBandEnergy = (targetHz, halfWidthHz = 45) => {
    const start = Math.max(0, Math.floor((targetHz - halfWidthHz) / hzPerBin));
    const end = Math.min(bins.length - 1, Math.ceil((targetHz + halfWidthHz) / hzPerBin));
    let peak = -140;
    for (let i = start; i <= end; i += 1) {
      if (bins[i] > peak) peak = bins[i];
    }
    return peak;
  };

  const getNoiseFloor = () => {
    const start = Math.floor(800 / hzPerBin);
    const end = Math.min(bins.length - 1, Math.ceil(4200 / hzPerBin));
    let sum = 0;
    let count = 0;
    for (let i = start; i <= end; i += 2) {
      sum += bins[i];
      count += 1;
    }
    return count ? sum / count : -90;
  };

  let stopped = false;
  let rafId = null;
  let state = 'waiting_low'; // waiting_low | waiting_high | reading
  let lowStart = 0;
  let highStart = 0;
  let payloadStartMs = 0;
  const symbolVotes = Array.from({ length: 8 }, () => new Array(16).fill(0));
  const snrSamples = [];

  onStatus?.('listening', 'بانتظار إشارة البدء الصوتية (900 → 3900 Hz)...');

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
  };

  const loop = () => {
    if (stopped) return;
    analyser.getFloatFrequencyData(bins);
    analyser.getByteFrequencyData(byteBins);

    if (onSpectrum) {
      onSpectrum(Array.from(byteBins.slice(0, 96)));
    }

    const nowMs = performance.now();
    const noiseFloor = getNoiseFloor();
    const eLow = getBandEnergy(PREAMBLE_LOW_HZ, 55);
    const eHigh = getBandEnergy(PREAMBLE_HIGH_HZ, 75);
    const snrLow = eLow - noiseFloor;
    const snrHigh = eHigh - noiseFloor;

    let maxSymbolEnergy = -140;
    let bestNibble = 0;
    for (let n = 0; n < 16; n += 1) {
      const e = getBandEnergy(BASE_SYMBOL_HZ + n * SYMBOL_STEP_HZ, 48);
      if (e > maxSymbolEnergy) {
        maxSymbolEnergy = e;
        bestNibble = n;
      }
    }
    const currentSnr = Math.max(snrLow, snrHigh, maxSymbolEnergy - noiseFloor);
    onSnr?.(Math.max(0, Math.round(currentSnr)));

    if (state === 'waiting_low') {
      if (snrLow > 13 && eLow > eHigh + 6 && eLow > -72) {
        if (!lowStart) lowStart = nowMs;
        if (nowMs - lowStart >= 75) {
          state = 'waiting_high';
          highStart = 0;
          onStatus?.('syncing', 'تم التقاط موجة المزامنة الأولى — جاري قفل التردد...');
        }
      } else {
        lowStart = 0;
      }
    } else if (state === 'waiting_high') {
      if (snrHigh > 13 && eHigh > eLow + 5 && eHigh > -72) {
        if (!highStart) highStart = nowMs;
        if (nowMs - highStart >= 70) {
          state = 'reading';
          payloadStartMs = nowMs + 165; // skip remaining high preamble + guard
          symbolVotes.forEach((v) => v.fill(0));
          snrSamples.length = 0;
          onStatus?.('decoding', 'تم القفل على الإشارة! جاري فك تشفير النبضات...');
        }
      } else if (nowMs - lowStart > 1400) {
        state = 'waiting_low';
        lowStart = 0;
        onStatus?.('listening', 'بانتظار إشارة البدء الصوتية (900 → 3900 Hz)...');
      }
    } else if (state === 'reading') {
      const relMs = nowMs - payloadStartMs;
      if (relMs >= 0) {
        const slotIdx = Math.floor(relMs / SYMBOL_SLOT_MS);
        const withinSlotMs = relMs % SYMBOL_SLOT_MS;

        if (slotIdx >= 0 && slotIdx < 8) {
          // Majority-vote inside middle stable region of each 130ms symbol tone
          if (withinSlotMs >= 26 && withinSlotMs <= 108) {
            const symSnr = maxSymbolEnergy - noiseFloor;
            if (symSnr > 6) {
              symbolVotes[slotIdx][bestNibble] += symSnr;
              snrSamples.push(symSnr);
            }
          }
        } else if (slotIdx >= 8) {
          const nibbles = symbolVotes.map((votes) => {
            let best = 0;
            let bestVal = -1;
            for (let i = 0; i < 16; i += 1) {
              if (votes[i] > bestVal) {
                bestVal = votes[i];
                best = i;
              }
            }
            return best.toString(16).toUpperCase();
          });
          const frameHex = nibbles.join('');
          const code = frameHex.slice(0, 6);
          const rxCrc = frameHex.slice(6, 8);
          const calcCrc = computeCrc8Hex(code);
          const avgSnr = snrSamples.length
            ? snrSamples.reduce((a, b) => a + b, 0) / snrSamples.length
            : 0;

          if (rxCrc === calcCrc) {
            cleanup();
            onStatus?.('decoded', `نجاح التحقق CRC-8! تم التقاط المفتاح ${code}`);
            onDecoded?.({ code, crc8: rxCrc, frameHex, crcValid: true, snrDb: Number(avgSnr.toFixed(1)) });
            return;
          }

          // CRC failed — reset and stay ready for clean re-transmit
          state = 'waiting_low';
          lowStart = 0;
          highStart = 0;
          onError?.(`تعذر التحقق من CRC-8 (التشويش مرتفع) — استمر بالاستماع وأعد الإرسال. الإطار الملتقط: ${frameHex}`);
          onStatus?.('listening', 'أعد الضغط على «إرسال» من جهاز العرض على مسافة 0.5 – 1.5م...');
        }
      }
    }

    rafId = requestAnimationFrame(loop);
  };

  rafId = requestAnimationFrame(loop);
  return { stop: cleanup };
}

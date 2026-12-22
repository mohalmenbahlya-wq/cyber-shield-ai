// Pure-JS Audio Signal Forensics Engine (Real Radix-2 FFT + Spectrogram + 16kHz PCM Encoder)
// Memory-safe for long files: downsamples/windows analysis cleanly without crashing the browser.
// IMPORTANT: DSP metrics are OBJECTIVE acoustic properties ONLY — never used alone to declare audio "fake".

const FFT_SIZE = 512;
const MAX_SPECTROGRAM_FRAMES = 260;
const MAX_WAVEFORM_BARS = 240;
const MAX_ML_SNIPPET_SECONDS = 15;
const TARGET_ML_RATE = 16000;

function hannWindow(n) {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  }
  return w;
}

const HANN_512 = hannWindow(FFT_SIZE);

// In-place Radix-2 Cooley-Tukey FFT
export function fftRadix2(real, imag) {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = real[i]; real[i] = real[j]; real[j] = tr;
      const ti = imag[i]; imag[i] = imag[j]; imag[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wCos = Math.cos(angle);
    const wSin = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let curCos = 1;
      let curSin = 0;
      for (let j = 0; j < half; j += 1) {
        const evenIdx = i + j;
        const oddIdx = evenIdx + half;
        const tr = curCos * real[oddIdx] - curSin * imag[oddIdx];
        const ti = curCos * imag[oddIdx] + curSin * real[oddIdx];
        real[oddIdx] = real[evenIdx] - tr;
        imag[oddIdx] = imag[evenIdx] - ti;
        real[evenIdx] += tr;
        imag[evenIdx] += ti;
        const nextCos = curCos * wCos - curSin * wSin;
        curSin = curCos * wSin + curSin * wCos;
        curCos = nextCos;
      }
    }
  }
}

export function mixToMono(audioBuffer) {
  const len = audioBuffer.length;
  const chCount = audioBuffer.numberOfChannels;
  if (chCount === 1) return audioBuffer.getChannelData(0);
  const mono = new Float32Array(len);
  for (let c = 0; c < chCount; c += 1) {
    const data = audioBuffer.getChannelData(c);
    for (let i = 0; i < len; i += 1) {
      mono[i] += data[i];
    }
  }
  const inv = 1 / chCount;
  for (let i = 0; i < len; i += 1) mono[i] *= inv;
  return mono;
}

export function encodeMonoPcmWav(samples, sampleRate) {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

function downsampleMonoTo16k(mono, srcRate, maxSeconds = MAX_ML_SNIPPET_SECONDS) {
  const totalSec = mono.length / srcRate;
  const useSec = Math.min(totalSec, maxSeconds);
  const useSrcSamples = Math.floor(useSec * srcRate);

  // Choose the most energetic speech window if file is longer than 15s
  let startSample = 0;
  if (mono.length > useSrcSamples) {
    const hop = Math.max(1, Math.floor(srcRate * 1));
    let bestEnergy = -1;
    for (let s = 0; s + useSrcSamples <= mono.length; s += hop) {
      let e = 0;
      const step = Math.max(1, Math.floor(useSrcSamples / 2000));
      for (let i = s; i < s + useSrcSamples; i += step) e += mono[i] * mono[i];
      if (e > bestEnergy) {
        bestEnergy = e;
        startSample = s;
      }
    }
  }

  const ratio = srcRate / TARGET_ML_RATE;
  const outLen = Math.max(1, Math.floor(useSrcSamples / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const srcIdx = startSample + i * ratio;
    const i0 = Math.floor(srcIdx);
    const i1 = Math.min(mono.length - 1, i0 + 1);
    const frac = srcIdx - i0;
    out[i] = mono[i0] * (1 - frac) + mono[i1] * frac;
  }
  return {
    samples: out,
    sampleRate: TARGET_ML_RATE,
    startSec: Number((startSample / srcRate).toFixed(2)),
    durationSec: Number((out.length / TARGET_ML_RATE).toFixed(2))
  };
}

export function computeSignalForensics(mono, sampleRate) {
  const len = mono.length;
  if (!len || !sampleRate) throw new Error('Audio buffer contains no playable samples.');

  // 1. Streaming Waveform Envelope + Global Energy Metrics
  const blockSize = Math.max(1, Math.floor(len / MAX_WAVEFORM_BARS));
  const waveformPeaks = [];
  let sumSq = 0;
  let maxAbs = 0;
  let clippedCount = 0;
  let silentCount = 0;
  let zcrTotal = 0;

  for (let b = 0; b < MAX_WAVEFORM_BARS; b += 1) {
    const start = b * blockSize;
    const end = b === MAX_WAVEFORM_BARS - 1 ? len : Math.min(len, start + blockSize);
    let peak = 0;
    for (let i = start; i < end; i += 1) {
      const v = mono[i];
      const av = Math.abs(v);
      if (av > peak) peak = av;
      if (av > maxAbs) maxAbs = av;
      sumSq += v * v;
      if (av >= 0.99) clippedCount += 1;
      if (av < 0.008) silentCount += 1;
      if (i > 0 && ((mono[i - 1] >= 0 && v < 0) || (mono[i - 1] < 0 && v >= 0))) zcrTotal += 1;
    }
    waveformPeaks.push(Number(peak.toFixed(4)));
  }

  const rms = Math.sqrt(sumSq / len);
  const rmsDb = rms > 1e-8 ? Number((20 * Math.log10(rms)).toFixed(2)) : -96;
  const crestFactorDb = rms > 1e-8 && maxAbs > 1e-8 ? Number((20 * Math.log10(maxAbs / rms)).toFixed(2)) : 0;
  const silenceRatioPct = Number(((silentCount / len) * 100).toFixed(2));
  const clippingRatioPct = Number(((clippedCount / len) * 100).toFixed(3));
  const avgZcr = Number((zcrTotal / Math.max(1, len - 1)).toFixed(4));

  // 2. Real Windowed FFT Spectrogram & Spectral Feature Averages
  const halfBins = FFT_SIZE / 2;
  const frameCount = Math.min(MAX_SPECTROGRAM_FRAMES, Math.max(1, Math.floor((len - FFT_SIZE) / FFT_SIZE) + 1));
  const stride = frameCount > 1 ? Math.max(1, Math.floor((len - FFT_SIZE) / (frameCount - 1))) : FFT_SIZE;
  const spectrogram = new Array(frameCount); // Each frame: Float32Array(halfBins) normalized dB [0..1]

  const real = new Float32Array(FFT_SIZE);
  const imag = new Float32Array(FFT_SIZE);
  const hzPerBin = sampleRate / FFT_SIZE;

  let centroidSum = 0;
  let rolloffSum = 0;
  let flatnessSum = 0;
  let high4kRatioSum = 0;
  let high7kRatioSum = 0;
  let fluxSum = 0;
  let fluxMax = 0;
  let prevMag = null;
  let validFrames = 0;

  for (let f = 0; f < frameCount; f += 1) {
    const start = Math.min(Math.max(0, len - FFT_SIZE), f * stride);
    for (let i = 0; i < FFT_SIZE; i += 1) {
      real[i] = (mono[start + i] || 0) * HANN_512[i];
      imag[i] = 0;
    }
    fftRadix2(real, imag);

    const mag = new Float32Array(halfBins);
    const dbNorm = new Float32Array(halfBins);
    let magSum = 0;
    let powerSum = 0;
    let high4kPower = 0;
    let high7kPower = 0;
    let weightedFreqSum = 0;
    let logMagSum = 0;

    for (let k = 0; k < halfBins; k += 1) {
      const m = Math.hypot(real[k], imag[k]) / halfBins;
      const p = m * m;
      mag[k] = m;
      const db = 20 * Math.log10(m + 1e-7);
      dbNorm[k] = Math.max(0, Math.min(1, (db + 90) / 80));

      const freq = k * hzPerBin;
      magSum += m;
      powerSum += p;
      weightedFreqSum += freq * m;
      logMagSum += Math.log(m + 1e-9);
      if (freq >= 4000) high4kPower += p;
      if (freq >= 7000) high7kPower += p;
    }

    spectrogram[f] = dbNorm;

    if (magSum > 1e-6) {
      validFrames += 1;
      centroidSum += weightedFreqSum / magSum;

      // 85% Spectral Rolloff
      let cum = 0;
      const target = powerSum * 0.85;
      let rollFreq = 0;
      for (let k = 0; k < halfBins; k += 1) {
        cum += mag[k] * mag[k];
        if (cum >= target) {
          rollFreq = k * hzPerBin;
          break;
        }
      }
      rolloffSum += rollFreq;

      // Wiener Entropy / Spectral Flatness
      const geoMean = Math.exp(logMagSum / halfBins);
      const arithMean = magSum / halfBins;
      flatnessSum += Math.max(0, Math.min(1, geoMean / (arithMean + 1e-9)));

      high4kRatioSum += powerSum > 1e-12 ? high4kPower / powerSum : 0;
      high7kRatioSum += powerSum > 1e-12 ? high7kPower / powerSum : 0;

      if (prevMag) {
        let flux = 0;
        for (let k = 0; k < halfBins; k += 1) {
          const diff = mag[k] - prevMag[k];
          if (diff > 0) flux += diff * diff;
        }
        const fVal = Math.sqrt(flux);
        fluxSum += fVal;
        if (fVal > fluxMax) fluxMax = fVal;
      }
      prevMag = mag;
    }
  }

  const denom = Math.max(1, validFrames);
  const metrics = {
    sampleRate,
    durationSec: Number((len / sampleRate).toFixed(2)),
    totalSamples: len,
    rmsDb,
    peakAmplitude: Number(maxAbs.toFixed(4)),
    crestFactorDb,
    silenceRatioPct,
    clippingRatioPct,
    zeroCrossingRate: avgZcr,
    spectralCentroidHz: Math.round(centroidSum / denom),
    spectralRolloff85Hz: Math.round(rolloffSum / denom),
    spectralFlatness: Number((flatnessSum / denom).toFixed(4)),
    highFreqAbove4kPct: Number(((high4kRatioSum / denom) * 100).toFixed(2)),
    highFreqAbove7kPct: Number(((high7kRatioSum / denom) * 100).toFixed(2)),
    avgSpectralFlux: Number((fluxSum / Math.max(1, validFrames - 1)).toFixed(4)),
    maxSpectralFlux: Number(fluxMax.toFixed(4)),
    nyquistHz: Math.round(sampleRate / 2)
  };

  // Objective signal observations (STRICTLY non-accusatory — never claims "AI fake" alone!)
  const observations = [];
  if (metrics.clippingRatioPct > 0.5) {
    observations.push({
      tone: 'warn',
      ar: `رُصد تشبّع/قصّ صوتي (Clipping) بنسبة ${metrics.clippingRatioPct}% مما قد يؤثر على دقة النماذج.`,
      en: `Audio clipping detected (${metrics.clippingRatioPct}%), which can reduce ML detector accuracy.`
    });
  }
  if (metrics.silenceRatioPct > 55) {
    observations.push({
      tone: 'info',
      ar: `نسبة الصمت مرتفعة (${metrics.silenceRatioPct}%) — يُفضّل تحليل مقطع يحتوي كلاماً مستمراً.`,
      en: `High silence ratio (${metrics.silenceRatioPct}%) — active speech segments yield better analysis.`
    });
  }
  if (sampleRate <= 16000 || metrics.spectralRolloff85Hz < 3800) {
    observations.push({
      tone: 'info',
      ar: `نطاق ترددي ضيّق (Rolloff 85%: ${metrics.spectralRolloff85Hz} Hz) — شائع في تسجيلات الهاتف، الضغط (MP3/WhatsApp)، وبعض نماذج التوليد.`,
      en: `Narrow frequency rolloff (${metrics.spectralRolloff85Hz} Hz) — typical of phone audio, heavy compression, or vocoders.`
    });
  }
  if (metrics.highFreqAbove7kPct < 0.25 && sampleRate >= 22050) {
    observations.push({
      tone: 'info',
      ar: `طاقة الترددات فوق 7 kHz منخفضة جداً (${metrics.highFreqAbove7kPct}%) — قد تعكس ضغطاً رقمياً أو تصفية صوتية ولا تُعد وحدها دليلاً على التزييف.`,
      en: `Very low energy above 7 kHz (${metrics.highFreqAbove7kPct}%) — may reflect compression/filtering and is NOT proof of synthesis alone.`
    });
  }

  return { waveformPeaks, spectrogram, frameCount, fftBins: halfBins, metrics, observations };
}

export async function analyzeAudioFileLocally(file, onProgress) {
  if (!file) throw new Error('الرجاء اختيار ملف صوتي.');
  if (file.size > 40 * 1024 * 1024) {
    throw new Error('حجم الملف الصوتي يتجاوز الحد الآمن (40 ميجابايت).');
  }
  const allowedExt = /\.(wav|mp3|m4a|mp4|ogg|flac|webm)$/i;
  if (!file.type.startsWith('audio/') && !allowedExt.test(file.name)) {
    throw new Error('صيغة الملف غير مدعومة. استخدم WAV أو MP3 أو M4A.');
  }

  onProgress?.(20, 'Reading audio buffer...');
  const arrayBuffer = await file.arrayBuffer();

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API غير مدعوم في هذا المتصفح.');
  }

  onProgress?.(45, 'Decoding audio samples...');
  const ctx = new AudioCtx();
  let audioBuffer;
  try {
    audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    await ctx.close().catch(() => {});
    throw new Error('تعذر فك ترميز الملف الصوتي (قد يكون تالفاً أو بترميز غير مدعوم من المتصفح).');
  } finally {
    await ctx.close().catch(() => {});
  }

  onProgress?.(70, 'Computing FFT spectrogram & DSP metrics...');
  const mono = mixToMono(audioBuffer);
  const dsp = computeSignalForensics(mono, audioBuffer.sampleRate);

  onProgress?.(90, 'Preparing compact 16kHz WAV snippet for ML...');
  const mlSlice = downsampleMonoTo16k(mono, audioBuffer.sampleRate, MAX_ML_SNIPPET_SECONDS);
  const mlWavBlob = encodeMonoPcmWav(mlSlice.samples, mlSlice.sampleRate);

  onProgress?.(100, 'Complete');

  return {
    fileInfo: {
      name: file.name,
      sizeBytes: file.size,
      mime: file.type || 'audio/*',
      channels: audioBuffer.numberOfChannels,
      sampleRate: audioBuffer.sampleRate,
      durationSec: Number(audioBuffer.duration.toFixed(2))
    },
    ...dsp,
    mlSnippetInfo: {
      startSec: mlSlice.startSec,
      durationSec: mlSlice.durationSec,
      sampleRate: mlSlice.sampleRate,
      sizeBytes: mlWavBlob.size
    },
    mlWavBlob
  };
}

export function buildVoiceForensicsReport(localResult, mlResult, lang = 'ar') {
  const isAr = lang === 'ar';
  const m = localResult.metrics;
  const lines = [];
  lines.push('========================================================');
  lines.push('CYBER SHIELD LAB — VOICE DEEPFAKE LAB TECHNICAL REPORT');
  lines.push('========================================================');
  lines.push(`${isAr ? 'الملف' : 'File'}: ${localResult.fileInfo.name} (${localResult.fileInfo.sizeBytes} bytes)`);
  lines.push(`${isAr ? 'المدة / التردد / القنوات' : 'Duration / Rate / Channels'}: ${m.durationSec}s | ${m.sampleRate} Hz | ${localResult.fileInfo.channels}ch`);
  lines.push('');
  lines.push(`[1] ${isAr ? 'مؤشرات الإشارة الرقمية (DSP — ليست إثبات تزييف وحدها)' : 'Acoustic DSP Metrics (Signal Only)'}`);
  lines.push(`  - RMS Energy: ${m.rmsDb} dBFS`);
  lines.push(`  - Crest Factor (Dynamic Range): ${m.crestFactorDb} dB`);
  lines.push(`  - Silence Ratio: ${m.silenceRatioPct}% | Clipping: ${m.clippingRatioPct}%`);
  lines.push(`  - Zero-Crossing Rate: ${m.zeroCrossingRate}`);
  lines.push(`  - Spectral Centroid: ${m.spectralCentroidHz} Hz`);
  lines.push(`  - Spectral Rolloff (85%): ${m.spectralRolloff85Hz} Hz`);
  lines.push(`  - Spectral Flatness: ${m.spectralFlatness}`);
  lines.push(`  - Energy > 4 kHz: ${m.highFreqAbove4kPct}% | > 7 kHz: ${m.highFreqAbove7kPct}%`);
  lines.push(`  - Spectral Flux (avg/max): ${m.avgSpectralFlux} / ${m.maxSpectralFlux}`);
  lines.push('');
  lines.push(`[2] ${isAr ? 'نموذج التعلم الآلي (ML Deepfake Detector)' : 'External ML Deepfake Model'}`);
  if (mlResult?.status === 'ok') {
    lines.push(`  - Model: ${mlResult.model} (${mlResult.provider})`);
    lines.push(`  - Fake/Synthetic Probability: ${(mlResult.fakeProbability * 100).toFixed(1)}%`);
    lines.push(`  - Real/Authentic Probability: ${(mlResult.realProbability * 100).toFixed(1)}%`);
    lines.push(`  - Model Confidence: ${(mlResult.confidence * 100).toFixed(1)}%`);
  } else {
    lines.push(`  - Status: ${mlResult?.status || 'not_run'}`);
    lines.push(`  - Note: ${mlResult?.message?.[lang] || 'No ML probability produced.'}`);
  }
  lines.push('');
  lines.push(
    isAr
      ? 'تنويه: أي نتيجة هي احتمالية فقط وليست إثباتاً قطعياً لهوية المتحدث أو مصدر الصوت.'
      : 'DISCLAIMER: Results are probabilistic only and do NOT constitute definitive proof of identity or audio origin.'
  );
  lines.push('========================================================');
  return lines.join('\n');
}

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AudioWaveform,
  ArrowRight,
  ArrowLeft,
  Upload,
  Loader2,
  AlertTriangle,
  Info,
  Cpu,
  Download,
  FileText,
  Activity,
  CheckCircle2
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { analyzeAudioFileLocally, buildVoiceForensicsReport } from '../../utils/audioForensicsEngine';
import { downloadJsonReport, downloadTextReport } from '../../utils/downloadReport';

function WaveformCanvas({ peaks = [] }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !peaks.length) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, Math.floor(rect.width));
    const h = 110;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#050411';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(34,211,238,0.18)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const step = w / peaks.length;
    const maxP = Math.max(0.05, ...peaks);
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#a855f7');
    grad.addColorStop(0.5, '#22d3ee');
    grad.addColorStop(1, '#fbbf24');
    ctx.fillStyle = grad;

    peaks.forEach((p, idx) => {
      const barH = Math.max(2, (p / maxP) * (h - 16));
      const x = idx * step;
      ctx.fillRect(x, (h - barH) / 2, Math.max(1.5, step - 1), barH);
    });
  }, [peaks]);

  return <canvas ref={ref} className="w-full h-[110px] rounded-2xl border border-cyan-400/25" />;
}

function colorForDb(norm) {
  // Obsidian -> Deep Purple -> Magenta -> Gold -> White
  const t = Math.max(0, Math.min(1, norm));
  if (t < 0.25) {
    const k = t / 0.25;
    return [Math.round(5 + k * 45), Math.round(4 + k * 8), Math.round(18 + k * 85)];
  }
  if (t < 0.55) {
    const k = (t - 0.25) / 0.3;
    return [Math.round(50 + k * 145), Math.round(12 + k * 30), Math.round(103 + k * 75)];
  }
  if (t < 0.85) {
    const k = (t - 0.55) / 0.3;
    return [Math.round(195 + k * 55), Math.round(42 + k * 165), Math.round(178 - k * 130)];
  }
  const k = (t - 0.85) / 0.15;
  return [255, Math.round(207 + k * 48), Math.round(48 + k * 195)];
}

function SpectrogramCanvas({ spectrogram = [], frameCount = 0, fftBins = 256, nyquistHz = 22050 }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !frameCount || !spectrogram.length) return;
    const ctx = canvas.getContext('2d');
    const w = frameCount;
    const h = fftBins;
    canvas.width = w;
    canvas.height = h;
    const img = ctx.createImageData(w, h);
    const data = img.data;

    for (let x = 0; x < w; x += 1) {
      const col = spectrogram[x];
      if (!col) continue;
      for (let y = 0; y < h; y += 1) {
        const binIdx = h - 1 - y; // low freq at bottom, high freq at top
        const [r, g, b] = colorForDb(col[binIdx] || 0);
        const idx = (y * w + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [spectrogram, frameCount, fftBins]);

  return (
    <div className="space-y-1">
      <div className="relative rounded-2xl overflow-hidden border border-purple-500/35 bg-[#050411]">
        <canvas ref={ref} className="w-full h-[210px] block" style={{ imageRendering: 'auto' }} />
        <span dir="ltr" className="absolute top-2 start-2 px-2 py-0.5 rounded bg-[#050411]/85 text-[10px] font-mono text-amber-200">
          {(nyquistHz / 1000).toFixed(1)} kHz
        </span>
        <span dir="ltr" className="absolute bottom-2 start-2 px-2 py-0.5 rounded bg-[#050411]/85 text-[10px] font-mono text-cyan-200">
          0 Hz
        </span>
      </div>
    </div>
  );
}

export function VoiceDeepfakeLabPage() {
  const { lang, isRTL } = useApp();
  const isAr = lang === 'ar';
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const [mlStatusInfo, setMlStatusInfo] = useState(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [mlBusy, setMlBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [localResult, setLocalResult] = useState(null);
  const [mlResult, setMlResult] = useState(null);

  useEffect(() => {
    fetch('/api/lab/voice-deepfake/status')
      .then((r) => r.json())
      .then((json) => setMlStatusInfo(json))
      .catch(() => setMlStatusInfo({ configured: false, provider: 'unreachable' }));
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const runMlInference = async (wavBlob) => {
    if (!wavBlob) return;
    setMlBusy(true);
    try {
      const res = await fetch('/api/lab/voice-deepfake/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'audio/wav' },
        body: wavBlob
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMlResult({
          configured: true,
          status: 'upstream_error',
          message: { ar: json.error || `HTTP ${res.status}`, en: json.error || `HTTP ${res.status}` }
        });
        return;
      }
      setMlResult(json);
    } catch (err) {
      setMlResult({
        configured: false,
        status: 'network_error',
        message: { ar: `خطأ شبكة: ${err.message}`, en: `Network error: ${err.message}` }
      });
    } finally {
      setMlBusy(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setErrorMsg('');
    setLocalResult(null);
    setMlResult(null);
    setProgress(5);
    setProgressLabel(isAr ? 'جاري فحص الملف...' : 'Inspecting file...');
    setBusy(true);

    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const nextUrl = URL.createObjectURL(file);
    setAudioUrl(nextUrl);

    try {
      const res = await analyzeAudioFileLocally(file, (pct, msg) => {
        setProgress(pct);
        setProgressLabel(msg);
      });
      setLocalResult(res);
      setBusy(false);
      await runMlInference(res.mlWavBlob);
    } catch (err) {
      setErrorMsg(err.message || (isAr ? 'تعذر تحليل الملف الصوتي.' : 'Audio analysis failed.'));
      setBusy(false);
    }
  };

  const m = localResult?.metrics;

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/cyber-shield-lab"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0920] border border-cyan-500/35 hover:border-cyan-400/70 text-xs font-bold text-slate-200 transition-colors"
        >
          <BackIcon className="w-4 h-4 text-cyan-300" />
          <span>{isAr ? 'العودة إلى Cyber Shield Lab' : 'Back to Cyber Shield Lab'}</span>
        </Link>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold ${
            mlStatusInfo?.configured
              ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
              : 'bg-amber-500/15 border-amber-400/45 text-amber-200'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          <span>
            {mlStatusInfo?.configured
              ? isAr ? `نموذج ML متصل (${mlStatusInfo.provider})` : `ML Connected (${mlStatusInfo.provider})`
              : isAr ? 'DSP حقيقي يعمل • ML غير مهيأ على الخادم' : 'Real DSP Live • ML Not Configured'}
          </span>
        </span>
      </div>

      <section className="rounded-3xl bg-[#070618] border border-cyan-500/35 p-5 sm:p-7 space-y-6 shadow-[0_20px_60px_-20px_rgba(34,211,238,0.28)]">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/45 text-cyan-300 flex items-center justify-center shrink-0">
            <AudioWaveform className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/45 text-cyan-300 text-[10px] font-bold">
                {isAr ? 'DSP حقيقي + تكامل ML' : 'REAL DSP + ML INTEGRATION'}
              </span>
              <span dir="ltr" className="font-mono text-[10px] text-cyan-300">Radix-2 FFT • Spectrogram • HF Router API</span>
            </div>
            <h1 className="font-display font-black text-2xl sm:text-3xl text-white">
              {isAr ? 'مختبر كشف التزييف الصوتي (Voice Deepfake Lab)' : 'Voice Deepfake Lab'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              {isAr
                ? 'يحلل الإشارة الصوتية فعلياً (موجة، Spectrogram، خصائص طيفية) داخل المتصفح ويربط المقطع بنموذج كشف التزييف (ML) عبر الخادم عند تهيئته. لا يتم توليد أي نسبة تزييف وهمية.'
                : 'Computes real waveform, FFT spectrogram, and DSP metrics in-browser, and invokes an external deepfake ML model via the backend when configured.'}
            </p>
          </div>
        </div>

        {/* Upload Zone */}
        <label className="cursor-pointer w-full py-8 px-5 rounded-2xl bg-[#0B0920] hover:bg-cyan-500/10 border-2 border-dashed border-cyan-400/40 flex flex-col items-center justify-center text-center gap-2 transition-colors">
          <Upload className="w-9 h-9 text-cyan-300" />
          <span className="text-sm sm:text-base font-bold text-white">
            {localResult ? localResult.fileInfo.name : isAr ? 'ارفع ملفاً صوتياً للتحليل (WAV / MP3 / M4A)' : 'Upload audio file (WAV / MP3 / M4A)'}
          </span>
          <span className="text-[11px] text-slate-400">
            {isAr ? 'معالجة ذكية للذاكرة للملفات الطويلة (≤ 40 MB) — لا تُحفظ التسجيلات على الخادم.' : 'Memory-safe processing for long recordings (≤ 40 MB) — zero server storage.'}
          </span>
          <input type="file" accept="audio/wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/ogg,audio/flac,.wav,.mp3,.m4a,.ogg,.flac" onChange={handleFileChange} className="hidden" />
        </label>

        {busy && (
          <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-cyan-200">
              <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> {progressLabel}</span>
              <span className="font-mono">{progress}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-cyan-400 to-purple-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-400/50 p-4 text-xs sm:text-sm text-rose-200 flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {localResult && m && (
          <div className="space-y-5">
            {/* Audio Player */}
            {audioUrl && (
              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between text-xs text-slate-300">
                  <span className="font-bold text-white">{localResult.fileInfo.name}</span>
                  <span dir="ltr" className="font-mono text-cyan-300">
                    {m.durationSec}s • {(m.sampleRate / 1000).toFixed(1)} kHz • {localResult.fileInfo.channels}ch
                  </span>
                </div>
                <audio controls src={audioUrl} className="w-full" />
              </div>
            )}

            {/* Honest ML Prediction Card */}
            <div
              className={`rounded-2xl border p-5 space-y-3 ${
                mlResult?.status === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-400/45'
                  : 'bg-amber-500/10 border-amber-400/45'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sm text-white">
                  <Cpu className="w-5 h-5 text-amber-300" />
                  <span>{isAr ? 'نتيجة نموذج التعلم الآلي (ML Deepfake Detection)' : 'ML Deepfake Model Result'}</span>
                </div>
                {mlBusy && <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />}
              </div>

              {mlBusy ? (
                <p className="text-xs text-cyan-200">
                  {isAr ? 'جاري إرسال مقطع 16kHz مضغوط لنموذج الكشف...' : 'Sending compact 16kHz WAV snippet to ML inference endpoint...'}
                </p>
              ) : mlResult?.status === 'ok' ? (
                <div className="space-y-3">
                  <div className="grid sm:grid-cols-3 gap-3 text-center font-mono">
                    <div className="rounded-xl bg-[#050411] border border-rose-400/35 p-3">
                      <div className="text-[10px] text-slate-400">{isAr ? 'احتمال التزييف / AI' : 'Synthetic Probability'}</div>
                      <div className="text-2xl font-black text-rose-300 mt-1">{(mlResult.fakeProbability * 100).toFixed(1)}%</div>
                    </div>
                    <div className="rounded-xl bg-[#050411] border border-emerald-400/35 p-3">
                      <div className="text-[10px] text-slate-400">{isAr ? 'احتمال الصوت الطبيعي' : 'Real Probability'}</div>
                      <div className="text-2xl font-black text-emerald-300 mt-1">{(mlResult.realProbability * 100).toFixed(1)}%</div>
                    </div>
                    <div className="rounded-xl bg-[#050411] border border-cyan-400/35 p-3">
                      <div className="text-[10px] text-slate-400">{isAr ? 'درجة الثقة' : 'Model Confidence'}</div>
                      <div className="text-2xl font-black text-cyan-300 mt-1">{(mlResult.confidence * 100).toFixed(1)}%</div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-300 flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-cyan-300" />
                    <span>{mlResult.probabilisticNotice?.[lang]}</span>
                  </p>
                </div>
              ) : mlResult ? (
                <div className="space-y-2 text-xs text-amber-100 leading-relaxed">
                  <p className="font-semibold">{mlResult.message?.[lang]}</p>
                  <p className="text-[11px] text-amber-200/80">
                    {isAr
                      ? 'المؤشرات الطيفية بالأسفل هي قياسات حقيقية للإشارة الصوتية فقط ولا تُستخدم وحدها لإعلان أن الصوت مزيف أو بشري.'
                      : 'The spectral DSP charts below are real acoustic measurements only and are NOT used alone to declare audio fake or genuine.'}
                  </p>
                </div>
              ) : null}
            </div>

            {/* Real Waveform & Spectrogram */}
            <div className="grid lg:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-cyan-200">
                  <span className="flex items-center gap-1.5"><Activity className="w-4 h-4" /> {isAr ? 'الموجة الصوتية الحقيقية (Waveform)' : 'Real Audio Waveform'}</span>
                  <span dir="ltr" className="font-mono text-[10px] text-slate-400">Peak: {m.peakAmplitude}</span>
                </div>
                <WaveformCanvas peaks={localResult.waveformPeaks} />
              </div>

              <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-purple-200">
                  <span>{isAr ? 'المخطط الطيفي (FFT Spectrogram)' : 'FFT Spectrogram'}</span>
                  <span dir="ltr" className="font-mono text-[10px] text-slate-400">{localResult.frameCount} × {localResult.fftBins} bins</span>
                </div>
                <SpectrogramCanvas
                  spectrogram={localResult.spectrogram}
                  frameCount={localResult.frameCount}
                  fftBins={localResult.fftBins}
                  nyquistHz={m.nyquistHz}
                />
              </div>
            </div>

            {/* Objective DSP Metrics Grid */}
            <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">
                {isAr ? 'خصائص الإشارة الرقمية المستخرجة فعلياً (DSP)' : 'Measured Acoustic Signal Features (DSP)'}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 font-mono text-xs">
                {[
                  { label: 'RMS Energy', val: `${m.rmsDb} dBFS` },
                  { label: 'Crest Factor', val: `${m.crestFactorDb} dB` },
                  { label: 'Silence Ratio', val: `${m.silenceRatioPct}%` },
                  { label: 'Clipping', val: `${m.clippingRatioPct}%` },
                  { label: 'Zero-Crossing', val: String(m.zeroCrossingRate) },
                  { label: 'Centroid', val: `${m.spectralCentroidHz} Hz` },
                  { label: 'Rolloff 85%', val: `${m.spectralRolloff85Hz} Hz` },
                  { label: 'Flatness', val: String(m.spectralFlatness) },
                  { label: 'Energy > 4kHz', val: `${m.highFreqAbove4kPct}%` },
                  { label: 'Energy > 7kHz', val: `${m.highFreqAbove7kPct}%` }
                ].map((k) => (
                  <div key={k.label} className="rounded-xl bg-[#050411] border border-white/10 p-3">
                    <div className="text-[10px] text-slate-400">{k.label}</div>
                    <div className="text-cyan-200 font-bold mt-0.5">{k.val}</div>
                  </div>
                ))}
              </div>

              {localResult.observations?.length > 0 && (
                <div className="space-y-2 pt-2">
                  {localResult.observations.map((obs, idx) => (
                    <div key={idx} className="rounded-xl bg-[#050411] border border-purple-400/25 p-3 text-xs text-slate-200 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                      <span>{obs[lang]}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Download Reports */}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => downloadTextReport('CyberShieldLab-VoiceForensics-Report.txt', buildVoiceForensicsReport(localResult, mlResult, lang))}
                className="py-2.5 px-4 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/45 text-purple-200 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <FileText className="w-4 h-4" />
                <span>{isAr ? 'تنزيل التقرير الفني TXT' : 'TXT Technical Report'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadJsonReport('CyberShieldLab-VoiceForensics-Report.json', {
                    fileInfo: localResult.fileInfo,
                    metrics: localResult.metrics,
                    observations: localResult.observations,
                    mlSnippetInfo: localResult.mlSnippetInfo,
                    mlResult
                  })
                }
                className="py-2.5 px-4 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>{isAr ? 'تنزيل JSON' : 'JSON Report'}</span>
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

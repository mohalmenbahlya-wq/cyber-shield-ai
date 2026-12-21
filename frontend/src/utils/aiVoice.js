// Neural Arabic TTS (Backend: Azure ar-IQ native OR Groq Orpheus Arabic Neural)
// with graceful fallback to Browser SpeechSynthesis + SpeechRecognition Voice Input.

let activeAudio = null;
let activeAudioUrl = null;

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported() {
  if (typeof window === 'undefined') return false;
  return true; // Backend neural TTS works on all modern browsers with HTMLAudioElement
}

export function cleanTextForSpeech(raw = '') {
  return String(raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/[*_~#>|[\]]/g, ' ')
    .replace(/[-•]{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

function pickBestVoice(lang = 'ar') {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  if (lang === 'ar') {
    return (
      voices.find((v) => /^ar-IQ/i.test(v.lang)) ||
      voices.find((v) => /^ar-(JO|SY|LB|EG)/i.test(v.lang)) ||
      voices.find((v) => /^ar-SA/i.test(v.lang)) ||
      voices.find((v) => /^ar/i.test(v.lang)) ||
      null
    );
  }
  return (
    voices.find((v) => /^en-US/i.test(v.lang) && /natural|google|samantha|microsoft/i.test(v.name)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    null
  );
}

export function stopAiSpeech() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = '';
    } catch {
      // Ignore
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // Ignore
    }
    activeAudioUrl = null;
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Non-fatal
    }
  }
}

function speakWithBrowserFallback(cleaned, lang, { onStart, onEnd } = {}) {
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance === 'undefined') {
    onEnd?.();
    return false;
  }
  try {
    const utter = new SpeechSynthesisUtterance(cleaned);
    const voice = pickBestVoice(lang);
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    }
    utter.rate = lang === 'ar' ? 1.03 : 1.02;
    utter.pitch = lang === 'ar' ? 1.04 : 1.0;
    utter.onstart = () => onStart?.();
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

export function speakAiText(text, lang = 'ar', { onStart, onEnd, onNotice, voice = 'fahad' } = {}) {
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) return false;
  stopAiSpeech();

  // For Arabic, prefer expressive server neural TTS (Azure ar-IQ if set, else Groq Orpheus Arabic Neural)
  if (lang === 'ar') {
    onStart?.();
    fetch('/api/ai-analyst/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleaned, voice })
    })
      .then(async (res) => {
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          if (errJson?.code === 'GROQ_TTS_TERMS_REQUIRED') {
            onNotice?.('GROQ_TTS_TERMS_REQUIRED');
          }
          throw new Error(errJson?.error || `TTS HTTP ${res.status}`);
        }
        const blob = await res.blob();
        if (!blob.size) throw new Error('Empty audio blob');
        const url = URL.createObjectURL(blob);
        activeAudioUrl = url;
        const audio = new Audio(url);
        activeAudio = audio;
        audio.onended = () => {
          stopAiSpeech();
          onEnd?.();
        };
        audio.onerror = () => {
          stopAiSpeech();
          speakWithBrowserFallback(cleaned, lang, { onStart, onEnd });
        };
        await audio.play();
      })
      .catch(() => {
        speakWithBrowserFallback(cleaned, lang, { onStart, onEnd });
      });
    return true;
  }

  return speakWithBrowserFallback(cleaned, lang, { onStart, onEnd });
}

export function startVoiceRecognition({ lang = 'ar', onInterim, onFinal, onError, onEnd }) {
  const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
  if (!SR) {
    throw new Error(
      lang === 'ar'
        ? 'المتصفح لا يدعم الكتابة بالصوت (جرّب Google Chrome أو Microsoft Edge).'
        : 'Speech recognition is not supported in this browser (try Chrome or Edge).'
    );
  }

  const recognition = new SR();
  recognition.lang = lang === 'ar' ? 'ar-IQ' : 'en-US';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const piece = event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) {
        finalTranscript += `${piece} `;
      } else {
        interim += piece;
      }
    }
    const merged = `${finalTranscript}${interim}`.trim();
    if (interim) onInterim?.(merged);
  };

  recognition.onerror = (evt) => {
    const code = evt?.error || 'unknown';
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      onError?.(
        lang === 'ar'
          ? 'يرجى السماح بصلاحية المايكروفون في المتصفح للتحدث مع الذكاء الاصطناعي.'
          : 'Please allow microphone permission in your browser.'
      );
    } else if (code === 'no-speech') {
      onError?.(lang === 'ar' ? 'لم أسمع صوتاً واضحاً — حاول مرة أخرى.' : 'No speech detected — please try again.');
    } else if (code !== 'aborted') {
      onError?.(lang === 'ar' ? `خطأ في التقاط الصوت (${code})` : `Speech error (${code})`);
    }
  };

  recognition.onend = () => {
    const cleaned = finalTranscript.trim();
    if (cleaned) onFinal?.(cleaned);
    onEnd?.();
  };

  recognition.start();
  return recognition;
}

// High-accuracy Iraqi Arabic transcription via Groq Whisper (whisper-large-v3-turbo)
// with automatic Voice Activity Detection (starts recording on speech, stops on 0.9s silence).
export async function recordAndTranscribeWhisper({
  lang = 'ar',
  onStatus,
  onTranscribed,
  onError,
  maxDurationMs = 8500
}) {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder unavailable');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks = [];
  let stopped = false;
  let heardSpeech = false;
  let silenceSince = 0;
  let rafId = null;
  let hardStopTimer = null;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const audioCtx = AudioCtx ? new AudioCtx() : null;
  let analyser = null;
  let timeBins = null;

  if (audioCtx) {
    if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
    const src = audioCtx.createMediaStreamSource(stream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);
    timeBins = new Uint8Array(analyser.fftSize);
  }

  const cleanupStreams = () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (hardStopTimer) clearTimeout(hardStopTimer);
    stream.getTracks().forEach((t) => t.stop());
    if (audioCtx) audioCtx.close().catch(() => {});
  };

  const stopRecording = () => {
    if (stopped) return;
    stopped = true;
    if (recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupStreams();
      }
    } else {
      cleanupStreams();
    }
  };

  recorder.ondataavailable = (evt) => {
    if (evt.data && evt.data.size > 0) chunks.push(evt.data);
  };

  recorder.onstop = async () => {
    cleanupStreams();
    if (!heardSpeech || chunks.length === 0) {
      onTranscribed?.('');
      return;
    }
    try {
      onStatus?.('transcribing');
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = String(reader.result || '');
          resolve(res.includes(',') ? res.split(',')[1] : res);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const resp = await fetch('/api/ai-analyst/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' })
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json.error || `Whisper HTTP ${resp.status}`);
      onTranscribed?.(String(json.text || '').trim());
    } catch (err) {
      onError?.(err.message || (lang === 'ar' ? 'تعذر تحويل الصوت لنص' : 'Transcription failed'));
      onTranscribed?.('');
    }
  };

  recorder.start();
  onStatus?.('listening');

  const startTs = performance.now();
  const monitor = () => {
    if (stopped) return;
    if (analyser && timeBins) {
      analyser.getByteTimeDomainData(timeBins);
      let sumSq = 0;
      for (let i = 0; i < timeBins.length; i += 1) {
        const v = (timeBins[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / timeBins.length);
      const now = performance.now();
      if (rms > 0.032) {
        heardSpeech = true;
        silenceSince = 0;
      } else if (heardSpeech) {
        if (!silenceSince) silenceSince = now;
        else if (now - silenceSince >= 900) {
          stopRecording();
          return;
        }
      } else if (now - startTs > 4500) {
        stopRecording();
        return;
      }
    }
    rafId = requestAnimationFrame(monitor);
  };
  if (analyser) rafId = requestAnimationFrame(monitor);
  hardStopTimer = setTimeout(() => {
    if (!heardSpeech) heardSpeech = true;
    stopRecording();
  }, maxDurationMs);

  return {
    stop: stopRecording,
    cancel: () => {
      heardSpeech = false;
      stopRecording();
    }
  };
}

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

// Subtle Luxury UI Sound Engine (Pure Web Audio API — ZERO external audio files)
// Strictly opt-in: muted by default so there is zero surprise noise.

const UI_SOUND_KEY = 'cs_luxury_ui_sound_v1';
let sharedCtx = null;

function getAudioCtx() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) sharedCtx = new AudioCtx();
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function isUiSoundEnabled() {
  try {
    return localStorage.getItem(UI_SOUND_KEY) === 'on';
  } catch {
    return false;
  }
}

export function setUiSoundEnabled(enabled) {
  try {
    localStorage.setItem(UI_SOUND_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
  if (enabled) playGlassTone(740, 0.045, 0.032, 'sine');
}

function playGlassTone(freq = 640, duration = 0.04, volume = 0.025, type = 'sine') {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  } catch {
    // Silently skip if browser blocks Web Audio
  }
}

export function playLuxuryTick() {
  if (!isUiSoundEnabled()) return;
  playGlassTone(880, 0.032, 0.02, 'triangle');
}

export function playLuxuryOpenChime() {
  if (!isUiSoundEnabled()) return;
  playGlassTone(587.33, 0.06, 0.022, 'sine');
  setTimeout(() => playGlassTone(880, 0.09, 0.018, 'sine'), 48);
}

export function playLuxuryToggleTone() {
  if (!isUiSoundEnabled()) return;
  playGlassTone(660, 0.038, 0.022, 'sine');
}

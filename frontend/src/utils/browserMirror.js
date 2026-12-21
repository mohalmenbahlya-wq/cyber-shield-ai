// Honest, Consent-First Local Browser Privacy Mirror + WebAuthn Encoding Utilities
// ZERO camera, ZERO microphone, ZERO file/photo access.

export function arrayBufferToBase64Url(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToArrayBuffer(b64url) {
  const padded = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function getWebglRenderer() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return 'Unavailable';
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      return String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || 'Masked').slice(0, 64);
    }
    return String(gl.getParameter(gl.RENDERER) || 'Standard WebGL').slice(0, 64);
  } catch {
    return 'Unavailable';
  }
}

async function computeLocalAudioFingerprintHash() {
  try {
    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineCtx) return 'Unavailable';
    const ctx = new OfflineCtx(1, 4410, 44100);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 10000;
    const comp = ctx.createDynamicsCompressor();
    osc.connect(comp);
    comp.connect(ctx.destination);
    osc.start(0);
    const rendered = await ctx.startRendering();
    const channel = rendered.getChannelData(0).slice(1000, 1256);
    const digest = await crypto.subtle.digest('SHA-256', channel.buffer);
    return Array.from(new Uint8Array(digest))
      .slice(0, 8)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  } catch {
    return 'Unavailable';
  }
}

async function detectWebRtcLocalCandidates() {
  if (typeof RTCPeerConnection === 'undefined') {
    return { webrtcLeakDetected: false, localIpsFound: [] };
  }
  return new Promise((resolve) => {
    const found = new Set();
    let settled = false;
    let pc = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (pc) {
        try {
          pc.close();
        } catch {
          // Ignore close error
        }
      }
      const list = Array.from(found);
      resolve({
        webrtcLeakDetected: list.some((addr) => /\d+\.\d+\.\d+\.\d+/.test(addr)),
        localIpsFound: list.slice(0, 4)
      });
    };

    try {
      pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel('omega-leak-probe');
      pc.onicecandidate = (evt) => {
        if (!evt?.candidate?.candidate) {
          finish();
          return;
        }
        const cand = evt.candidate.candidate;
        const ipv4Match = cand.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/);
        const mdnsMatch = cand.match(/\b([a-f0-9-]+\.local)\b/i);
        if (ipv4Match && ipv4Match[1] !== '0.0.0.0') found.add(ipv4Match[1]);
        else if (mdnsMatch) found.add(mdnsMatch[1]);
      };
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => finish());
      setTimeout(finish, 1400);
    } catch {
      finish();
    }
  });
}

export async function collectConsentedPrivacyMirror() {
  const [audioHash, webrtc] = await Promise.all([
    computeLocalAudioFingerprintHash(),
    detectWebRtcLocalCandidates()
  ]);

  let timezone = 'Unknown';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  } catch {
    timezone = 'Unknown';
  }

  return {
    screenWidth: window.screen?.width || null,
    screenHeight: window.screen?.height || null,
    dpr: window.devicePixelRatio || 1,
    cpuCores: navigator.hardwareConcurrency || null,
    memoryBucket: navigator.deviceMemory || null,
    maxTouchPoints: navigator.maxTouchPoints || 0,
    timezone,
    locale: navigator.language || 'en',
    platform: navigator.platform || 'Unknown',
    doNotTrack: navigator.doNotTrack || '0',
    httpsEnabled: window.location.protocol === 'https:',
    webglRenderer: getWebglRenderer(),
    audioHash,
    webrtcLeakDetected: webrtc.webrtcLeakDetected,
    localIpsFound: webrtc.localIpsFound
  };
}

// Real Browser-Side AES-256-GCM + LSB Image Steganography Vault (Zero Server Upload!)
// Format: Magic 'CSO2' (4B) + PayloadLength BE uint32 (4B) + Salt(16B) + IV(12B) + AES-256-GCM Ciphertext+Tag

const MAGIC = new Uint8Array([0x43, 0x53, 0x4f, 0x32]); // "CSO2"
const PBKDF2_ITERATIONS = 100000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const HEADER_BYTES = 8;
const MAX_ENCODE_DIM = 1280;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function requireSubtleCrypto() {
  if (typeof window === 'undefined' || !window.crypto || !window.crypto.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser (requires HTTPS or localhost).');
  }
  return window.crypto.subtle;
}

async function deriveAesKey(passphrase, saltBytes) {
  const subtle = requireSubtleCrypto();
  const baseKey = await subtle.importKey(
    'raw',
    encoder.encode(String(passphrase || '')),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptPayloadBytes(secretText, passphrase) {
  const subtle = requireSubtleCrypto();
  const salt = window.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = window.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAesKey(passphrase, salt);
  const cipherBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(String(secretText || ''))
  );
  const cipher = new Uint8Array(cipherBuf);
  const payload = new Uint8Array(SALT_BYTES + IV_BYTES + cipher.length);
  payload.set(salt, 0);
  payload.set(iv, SALT_BYTES);
  payload.set(cipher, SALT_BYTES + IV_BYTES);

  const packet = new Uint8Array(HEADER_BYTES + payload.length);
  packet.set(MAGIC, 0);
  const view = new DataView(packet.buffer);
  view.setUint32(4, payload.length, false); // big-endian
  packet.set(payload, HEADER_BYTES);
  return { packet, payloadBytes: payload.length };
}

async function decryptPayloadBytes(payload, passphrase) {
  if (payload.length <= SALT_BYTES + IV_BYTES + 16) {
    throw new Error('البيانات المخفية تالفة أو غير مكتملة.');
  }
  const subtle = requireSubtleCrypto();
  const salt = payload.slice(0, SALT_BYTES);
  const iv = payload.slice(SALT_BYTES, SALT_BYTES + IV_BYTES);
  const cipher = payload.slice(SALT_BYTES + IV_BYTES);
  const key = await deriveAesKey(passphrase, salt);
  try {
    const plainBuf = await subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return decoder.decode(plainBuf);
  } catch {
    throw new Error('كلمة السر غير صحيحة أو أن الصورة تم ضغطها/تعديلها.');
  }
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('فشل تحميل الملف من جهازك.'));
    reader.readAsDataURL(file);
  });
}

function readBitFromRgba(data, bitIdx) {
  const pixelIdx = Math.floor(bitIdx / 3);
  const channel = bitIdx % 3; // R=0, G=1, B=2
  return data[pixelIdx * 4 + channel] & 1;
}

function readBytesFromRgba(data, startByte, count) {
  const out = new Uint8Array(count);
  for (let b = 0; b < count; b += 1) {
    let val = 0;
    for (let bit = 0; bit < 8; bit += 1) {
      val = (val << 1) | readBitFromRgba(data, (startByte + b) * 8 + bit);
    }
    out[b] = val;
  }
  return out;
}

export function generateSampleCoverDataUrl() {
  const w = 960;
  const h = 540;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rich royal obsidian / violet / gold atmospheric cyber artwork
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#070518');
  bg.addColorStop(0.5, '#190c3d');
  bg.addColorStop(1, '#071c34');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Luminous radial nebulas
  const glow1 = ctx.createRadialGradient(w * 0.28, h * 0.35, 20, w * 0.28, h * 0.35, 340);
  glow1.addColorStop(0, 'rgba(245,158,11,0.48)');
  glow1.addColorStop(0.45, 'rgba(168,85,247,0.22)');
  glow1.addColorStop(1, 'rgba(7,5,24,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, w, h);

  const glow2 = ctx.createRadialGradient(w * 0.74, h * 0.62, 16, w * 0.74, h * 0.62, 320);
  glow2.addColorStop(0, 'rgba(34,211,238,0.45)');
  glow2.addColorStop(0.5, 'rgba(99,102,241,0.2)');
  glow2.addColorStop(1, 'rgba(7,5,24,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, w, h);

  // Subtle geometric mesh lines & horizon grid
  ctx.strokeStyle = 'rgba(251,191,36,0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Stylized digital shield silhouette in center
  ctx.save();
  ctx.translate(w / 2, h / 2 - 12);
  const shieldGrad = ctx.createLinearGradient(-90, -110, 90, 120);
  shieldGrad.addColorStop(0, 'rgba(253,224,71,0.85)');
  shieldGrad.addColorStop(0.5, 'rgba(168,85,247,0.85)');
  shieldGrad.addColorStop(1, 'rgba(34,211,238,0.85)');

  ctx.beginPath();
  ctx.arc(0, 0, 148, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(251,191,36,0.38)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(34,211,238,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.lineTo(84, -60);
  ctx.lineTo(84, 8);
  ctx.bezierCurveTo(84, 62, 46, 102, 0, 118);
  ctx.bezierCurveTo(-46, 102, -84, 62, -84, 8);
  ctx.lineTo(-84, -60);
  ctx.closePath();
  ctx.fillStyle = 'rgba(9,7,28,0.75)';
  ctx.fill();
  ctx.strokeStyle = shieldGrad;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('CYBER', 0, -14);
  ctx.fillStyle = '#67e8f9';
  ctx.fillText('SHIELD AI', 0, 20);
  ctx.restore();

  // Scattered subtle stars/nodes (natural visual texture)
  for (let i = 0; i < 95; i += 1) {
    const px = ((i * 197 + 43) % w);
    const py = ((i * 313 + 71) % h);
    const r = (i % 3) * 0.8 + 0.8;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(253,230,138,0.32)' : 'rgba(103,232,249,0.32)';
    ctx.fill();
  }

  ctx.font = '600 13px monospace';
  ctx.fillStyle = 'rgba(226,232,240,0.48)';
  ctx.textAlign = 'center';
  ctx.fillText('CYBER SHIELD LAB • COVER SAMPLE 960×540 • LOSSLESS PNG', w / 2, h - 22);

  return canvas.toDataURL('image/png');
}

export async function hideSecretInImage(sourceDataUrl, secretText, passphrase) {
  const cleanSecret = String(secretText || '');
  const cleanPass = String(passphrase || '');
  if (!cleanSecret.trim()) {
    throw new Error('اكتب الرسالة السرية أولاً قبل الإخفاء.');
  }
  if (cleanPass.length < 4) {
    throw new Error('استخدم كلمة سر لا تقل عن 4 أحرف لحماية الخزنة.');
  }

  const img = await loadImageElement(sourceDataUrl);
  const scale = Math.min(1, MAX_ENCODE_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(32, Math.round((img.naturalWidth || 640) * scale));
  const height = Math.max(32, Math.round((img.naturalHeight || 480) * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = width;
  workCanvas.height = height;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, width, height);

  // Force alpha = 255 for lossless PNG RGB round-trip
  const origImgData = ctx.getImageData(0, 0, width, height);
  const origData = origImgData.data;
  for (let i = 3; i < origData.length; i += 4) {
    origData[i] = 255;
  }
  ctx.putImageData(origImgData, 0, 0);
  const originalDataUrl = workCanvas.toDataURL('image/png');

  const { packet, payloadBytes } = await encryptPayloadBytes(cleanSecret, cleanPass);
  const totalBits = packet.length * 8;
  const maxBits = width * height * 3;
  const capacityBytes = Math.floor(maxBits / 8) - HEADER_BYTES;

  if (totalBits > maxBits) {
    throw new Error(`الرسالة كبيرة جداً على هذه الصورة. السعة المتاحة: ${Math.max(0, capacityBytes)} بايت.`);
  }

  const stegoImgData = ctx.createImageData(width, height);
  const stegoData = stegoImgData.data;
  stegoData.set(origData);

  const diffImgData = ctx.createImageData(width, height);
  const diffData = diffImgData.data;
  // Dark obsidian base for X-Ray canvas so modified bits glow brightly
  for (let i = 0; i < diffData.length; i += 4) {
    diffData[i] = 8;
    diffData[i + 1] = 6;
    diffData[i + 2] = 22;
    diffData[i + 3] = 255;
  }

  let sumSqError = 0;
  let changedChannels = 0;
  const touchedPixels = new Set();

  for (let bitIdx = 0; bitIdx < totalBits; bitIdx += 1) {
    const byteVal = packet[bitIdx >> 3];
    const bitVal = (byteVal >> (7 - (bitIdx & 7))) & 1;
    const pixelIdx = Math.floor(bitIdx / 3);
    const channel = bitIdx % 3;
    const arrIdx = pixelIdx * 4 + channel;
    const before = stegoData[arrIdx];
    const after = (before & 0xfe) | bitVal;
    stegoData[arrIdx] = after;

    // Highlight every carrier bit slot in X-Ray map:
    // Header/changed bit = bright gold/magenta, unchanged carrier slot = subtle electric cyan
    const dBase = pixelIdx * 4;
    if (after !== before) {
      sumSqError += 1;
      changedChannels += 1;
      touchedPixels.add(pixelIdx);
      diffData[dBase] = Math.min(255, diffData[dBase] + 245);
      diffData[dBase + 1] = Math.min(255, diffData[dBase + 1] + (bitIdx < HEADER_BYTES * 8 ? 185 : 55));
      diffData[dBase + 2] = Math.min(255, diffData[dBase + 2] + (bitIdx < HEADER_BYTES * 8 ? 40 : 210));
    } else if (!touchedPixels.has(pixelIdx)) {
      diffData[dBase] = Math.max(diffData[dBase], 18);
      diffData[dBase + 1] = Math.max(diffData[dBase + 1], 95);
      diffData[dBase + 2] = Math.max(diffData[dBase + 2], 145);
    }
  }

  ctx.putImageData(stegoImgData, 0, 0);
  const stegoDataUrl = workCanvas.toDataURL('image/png');

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = width;
  diffCanvas.height = height;
  const diffCtx = diffCanvas.getContext('2d');
  diffCtx.putImageData(diffImgData, 0, 0);
  const diffDataUrl = diffCanvas.toDataURL('image/png');

  const mse = sumSqError / (width * height * 3);
  const psnrDb = mse === 0 ? 99.9 : Number((10 * Math.log10((255 * 255) / mse)).toFixed(2));
  const changedPixels = touchedPixels.size;
  const changedPct = Number(((changedPixels / (width * height)) * 100).toFixed(3));

  return {
    originalDataUrl,
    stegoDataUrl,
    diffDataUrl,
    width,
    height,
    payloadBytes,
    packetBytes: packet.length,
    capacityBytes,
    changedChannels,
    changedPixels,
    changedPct,
    psnrDb,
    encryption: 'AES-256-GCM + PBKDF2-SHA256 (100k)',
    createdAt: new Date().toISOString()
  };
}

export async function hideSecretInImageFile(file, secretText, passphrase) {
  const dataUrl = await readFileAsDataUrl(file);
  return hideSecretInImage(dataUrl, secretText, passphrase);
}

export async function revealSecretFromDataUrl(dataUrl, passphrase) {
  if (!String(passphrase || '')) {
    throw new Error('أدخل كلمة سر فك التشفير أولاً.');
  }
  const img = await loadImageElement(dataUrl);
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  if (!width || !height) throw new Error('أبعاد الصورة غير صالحة.');

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;

  const capacityTotalBytes = Math.floor((width * height * 3) / 8);
  if (capacityTotalBytes < HEADER_BYTES + 32) {
    throw new Error('هذه الصورة صغيرة جداً ولا تحتوي على خزنة مشفرة.');
  }

  const header = readBytesFromRgba(data, 0, HEADER_BYTES);
  const magicMatch =
    header[0] === MAGIC[0] &&
    header[1] === MAGIC[1] &&
    header[2] === MAGIC[2] &&
    header[3] === MAGIC[3];

  if (!magicMatch) {
    throw new Error('لم يتم العثور على توقيع خزنة CSO2 داخل هذه الصورة (تأكد من رفع ملف PNG الأصلي بدون ضغط واتساب/تليجرام).');
  }

  const view = new DataView(header.buffer);
  const payloadLen = view.getUint32(4, false);
  if (payloadLen <= 28 || HEADER_BYTES + payloadLen > capacityTotalBytes) {
    throw new Error('طول البيانات المخفية غير صالح أو أن الصورة تالفة.');
  }

  const payload = readBytesFromRgba(data, HEADER_BYTES, payloadLen);
  const secretText = await decryptPayloadBytes(payload, passphrase);
  return {
    secretText,
    payloadBytes: payloadLen,
    width,
    height
  };
}

export async function revealSecretFromImageFile(file, passphrase) {
  const dataUrl = await readFileAsDataUrl(file);
  return revealSecretFromDataUrl(dataUrl, passphrase);
}

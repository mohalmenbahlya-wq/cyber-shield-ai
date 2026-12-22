import exifr from 'exifr';

// Browser-side Image Intelligence Engine
// Includes: Real EXIF/GPS, SHA-256, 64-bit Perceptual dHash, 2-image Similarity Comparator,
// and real Error Level Analysis (ELA) tampering heatmap!
// STRICT PRIVACY: ZERO facial recognition, person identification, or external auto-upload!

async function computeSha256Hex(arrayBuffer) {
  if (!window.crypto?.subtle) return null;
  const hashBuf = await window.crypto.subtle.digest('SHA-256', arrayBuffer);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر قراءة الصورة لتحليل البصمة البصرية.'));
    img.src = url;
  });
}

function computeDHashFromImg(img) {
  const c = document.createElement('canvas');
  c.width = 9;
  c.height = 8;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 9, 8);
  const data = ctx.getImageData(0, 0, 9, 8).data;
  const gray = [];
  for (let i = 0; i < data.length; i += 4) {
    gray.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }
  let bits = '';
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      bits += gray[y * 9 + x] > gray[y * 9 + x + 1] ? '1' : '0';
    }
  }
  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex.toUpperCase();
}

export function compareDHashes(hexA, hexB) {
  const a = String(hexA || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  const b = String(hexB || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  if (a.length !== 16 || b.length !== 16) return null;
  let dist = 0;
  for (let i = 0; i < 16; i += 1) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      dist += x & 1;
      x >>= 1;
    }
  }
  const similarityPct = Math.round(((64 - dist) / 64) * 100);
  return { hammingDistance: dist, similarityPct };
}

// Real Error Level Analysis (ELA) — re-saves image at JPEG Q=90 and highlights pixel-level compression deltas
async function computeErrorLevelAnalysis(img, maxDim = 900) {
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(32, Math.round((img.naturalWidth || 320) * scale));
  const h = Math.max(32, Math.round((img.naturalHeight || 240) * scale));

  const origCanvas = document.createElement('canvas');
  origCanvas.width = w;
  origCanvas.height = h;
  const origCtx = origCanvas.getContext('2d', { willReadFrequently: true });
  origCtx.drawImage(img, 0, 0, w, h);
  const origData = origCtx.getImageData(0, 0, w, h).data;

  const resavedUrl = origCanvas.toDataURL('image/jpeg', 0.9);
  const resavedImg = await loadImage(resavedUrl);
  const reCanvas = document.createElement('canvas');
  reCanvas.width = w;
  reCanvas.height = h;
  const reCtx = reCanvas.getContext('2d', { willReadFrequently: true });
  reCtx.drawImage(resavedImg, 0, 0, w, h);
  const reData = reCtx.getImageData(0, 0, w, h).data;

  const elaCanvas = document.createElement('canvas');
  elaCanvas.width = w;
  elaCanvas.height = h;
  const elaCtx = elaCanvas.getContext('2d');
  const elaImg = elaCtx.createImageData(w, h);
  const out = elaImg.data;

  const amplify = 14;
  let sumErr = 0;
  let maxErr = 0;
  let hotspots = 0;
  const pixelCount = w * h;

  for (let i = 0; i < origData.length; i += 4) {
    const dr = Math.abs(origData[i] - reData[i]);
    const dg = Math.abs(origData[i + 1] - reData[i + 1]);
    const db = Math.abs(origData[i + 2] - reData[i + 2]);
    const avg = (dr + dg + db) / 3;
    sumErr += avg;
    if (avg > maxErr) maxErr = avg;
    if (avg > 12) hotspots += 1;

    out[i] = Math.min(255, dr * amplify);
    out[i + 1] = Math.min(255, dg * amplify);
    out[i + 2] = Math.min(255, db * amplify);
    out[i + 3] = 255;
  }

  elaCtx.putImageData(elaImg, 0, 0);
  return {
    elaDataUrl: elaCanvas.toDataURL('image/png'),
    meanError: Number((sumErr / pixelCount).toFixed(2)),
    maxError: Number(maxErr.toFixed(1)),
    hotspotPct: Number(((hotspots / pixelCount) * 100).toFixed(2)),
    width: w,
    height: h
  };
}

export async function analyzeLocalImageOsint(file) {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('يرجى رفع ملف صورة صالح (JPG, PNG, WebP, TIFF).');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('حجم الصورة يتجاوز الحد المسموح (25 ميجابايت).');
  }

  const ab = await file.arrayBuffer();
  const sha256 = await computeSha256Hex(ab);
  const previewUrl = URL.createObjectURL(file);

  let dimensions = { width: null, height: null };
  let dHash = null;
  let ela = null;
  try {
    const img = await loadImage(previewUrl);
    dimensions = { width: img.naturalWidth, height: img.naturalHeight };
    dHash = computeDHashFromImg(img);
    ela = await computeErrorLevelAnalysis(img);
  } catch {
    // Non-renderable (e.g. TIFF in Chromium) — still parse EXIF cleanly
  }

  let rawMeta = null;
  try {
    rawMeta = await exifr.parse(new Uint8Array(ab), {
      tiff: true,
      exif: true,
      gps: true,
      xmp: true,
      iptc: true,
      icc: true,
      translateValues: true,
      mergeOutput: true
    });
  } catch {
    rawMeta = null;
  }

  const hasGps = rawMeta && Number.isFinite(Number(rawMeta.latitude)) && Number.isFinite(Number(rawMeta.longitude));

  return {
    fileName: file.name,
    mime: file.type,
    sizeBytes: file.size,
    dimensions,
    sha256,
    dHash,
    ela,
    previewUrl,
    metadata: {
      make: rawMeta?.Make || null,
      model: rawMeta?.Model || null,
      software: rawMeta?.Software || rawMeta?.CreatorTool || null,
      dateTimeOriginal: rawMeta?.DateTimeOriginal ? String(rawMeta.DateTimeOriginal) : null,
      artist: rawMeta?.Artist || rawMeta?.Creator || null,
      gps: hasGps
        ? {
            latitude: Number(Number(rawMeta.latitude).toFixed(6)),
            longitude: Number(Number(rawMeta.longitude).toFixed(6))
          }
        : null,
      tagCount: rawMeta ? Object.keys(rawMeta).length : 0
    },
    faceRecognitionUsed: false
  };
}

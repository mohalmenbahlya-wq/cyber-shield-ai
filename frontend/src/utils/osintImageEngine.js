import exifr from 'exifr';

// Browser-side Image Intelligence helper (EXIF + SHA-256 + 64-bit dHash perceptual fingerprint)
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

// 64-bit perceptual difference hash (dHash) on a 9×8 grayscale canvas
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
  try {
    const img = await loadImage(previewUrl);
    dimensions = { width: img.naturalWidth, height: img.naturalHeight };
    dHash = computeDHashFromImg(img);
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

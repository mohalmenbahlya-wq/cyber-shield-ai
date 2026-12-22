import jsQR from 'jsqr';

// Multi-pass browser-side QR decoder (full resolution, downscaled, and center crop)
function decodeCanvasData(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: 'attemptBoth'
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image file.'));
    img.src = src;
  });
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function decodeQrFromImageData(imageData) {
  if (!imageData || !imageData.data || !imageData.width || !imageData.height) return null;
  const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth'
  });
  return decoded ? { data: decoded.data, location: decoded.location } : null;
}

export async function decodeQrFromImageFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('الرجاء رفع ملف صورة صالح (PNG, JPG, WebP, GIF, BMP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('حجم الصورة يتجاوز الحد الآمن (15 ميجابايت).');
  }

  const dataUrl = await readAsDataUrl(file);
  const img = await loadImage(dataUrl);
  const natW = img.naturalWidth || 0;
  const natH = img.naturalHeight || 0;
  if (!natW || !natH) {
    throw new Error('تعذر قراءة أبعاد الصورة.');
  }

  // Pass 1: native resolution (capped at 1800px to keep memory safe)
  const capScale = Math.min(1, 1800 / Math.max(natW, natH));
  const w1 = Math.max(1, Math.round(natW * capScale));
  const h1 = Math.max(1, Math.round(natH * capScale));
  const c1 = document.createElement('canvas');
  c1.width = w1;
  c1.height = h1;
  const ctx1 = c1.getContext('2d', { willReadFrequently: true });
  // Paint white backdrop for transparent PNG QRs!
  ctx1.fillStyle = '#ffffff';
  ctx1.fillRect(0, 0, w1, h1);
  ctx1.drawImage(img, 0, 0, w1, h1);

  let hit = decodeCanvasData(c1);
  if (hit?.data) {
    return { found: true, data: hit.data, previewDataUrl: dataUrl, pass: 'native', width: natW, height: natH };
  }

  // Pass 2: downscaled pass (often helps noisy high-res camera shots)
  if (Math.max(w1, h1) > 720) {
    const s2 = 720 / Math.max(w1, h1);
    const c2 = document.createElement('canvas');
    c2.width = Math.max(1, Math.round(w1 * s2));
    c2.height = Math.max(1, Math.round(h1 * s2));
    const ctx2 = c2.getContext('2d', { willReadFrequently: true });
    ctx2.fillStyle = '#ffffff';
    ctx2.fillRect(0, 0, c2.width, c2.height);
    ctx2.drawImage(c1, 0, 0, c2.width, c2.height);
    hit = decodeCanvasData(c2);
    if (hit?.data) {
      return { found: true, data: hit.data, previewDataUrl: dataUrl, pass: 'downscaled', width: natW, height: natH };
    }
  }

  // Pass 3: center crop (60%) for small QR inside a photo
  const cw = Math.round(w1 * 0.6);
  const ch = Math.round(h1 * 0.6);
  if (cw > 80 && ch > 80) {
    const c3 = document.createElement('canvas');
    c3.width = cw;
    c3.height = ch;
    const ctx3 = c3.getContext('2d', { willReadFrequently: true });
    ctx3.fillStyle = '#ffffff';
    ctx3.fillRect(0, 0, cw, ch);
    ctx3.drawImage(c1, Math.round((w1 - cw) / 2), Math.round((h1 - ch) / 2), cw, ch, 0, 0, cw, ch);
    hit = decodeCanvasData(c3);
    if (hit?.data) {
      return { found: true, data: hit.data, previewDataUrl: dataUrl, pass: 'center-crop', width: natW, height: natH };
    }
  }

  return { found: false, data: null, previewDataUrl: dataUrl, width: natW, height: natH };
}

export function buildSafeQrTextReport(analysis, lang = 'ar') {
  const isAr = lang === 'ar';
  const lines = [];
  lines.push('=================================================');
  lines.push('CYBER SHIELD LAB — SAFE QR DECODER SECURITY REPORT');
  lines.push('=================================================');
  lines.push(`${isAr ? 'تاريخ الفحص' : 'Analyzed At'}: ${analysis.analyzedAt}`);
  lines.push(`${isAr ? 'نوع المحتوى' : 'Payload Type'}: ${analysis.payload?.summary?.[lang] || analysis.payload?.type}`);
  lines.push(`${isAr ? 'مستوى التقييم' : 'Risk Verdict'}: ${analysis.verdictLabel?.[lang] || analysis.verdict}`);
  lines.push(`${isAr ? 'المحتوى الأصلي' : 'Raw Content'}: ${analysis.rawContent}`);
  if (analysis.defangedPreview) {
    lines.push(`${isAr ? 'الرابط الآمن (Defanged)' : 'Defanged URL'}: ${analysis.defangedPreview}`);
  }
  lines.push('');
  lines.push(`${isAr ? 'تنبيه الأمان' : 'Safety Notice'}: ${analysis.neverSafeGuarantee?.[lang] || ''}`);
  lines.push('');
  lines.push(`${isAr ? 'المؤشرات المرصودة' : 'Findings'} (${analysis.findings?.length || 0}):`);
  (analysis.findings || []).forEach((f, idx) => {
    lines.push(`  ${idx + 1}. [${String(f.severity || 'info').toUpperCase()}] ${f.title?.[lang] || ''}`);
    if (f.reason?.[lang]) lines.push(`     - ${f.reason[lang]}`);
  });
  if (analysis.redirectTrace?.hops?.length) {
    lines.push('');
    lines.push(`${isAr ? 'سلسلة إعادة التوجيه' : 'Redirect Chain'}:`);
    analysis.redirectTrace.hops.forEach((h) => {
      lines.push(`  Hop ${h.hop}: ${h.defangedUrl} [HTTP ${h.status ?? 'BLOCKED/ERR'}]${h.blocked ? ` BLOCKED: ${h.reason}` : ''}`);
    });
  }
  lines.push('=================================================');
  return lines.join('\n');
}

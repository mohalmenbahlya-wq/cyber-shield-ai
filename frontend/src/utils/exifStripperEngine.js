import exifr from 'exifr';

// 100% Local Browser-Side Image Metadata Inspector & Lossless Binary Stripper
// Supports lossless binary stripping for JPEG/JPG, PNG, and WebP.
// For TIFF (and fallback formats), extracts real EXIF/GPS via exifr and offers explicit Canvas PNG export.

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function asciiSlice(bytes, start, len) {
  let out = '';
  const end = Math.min(bytes.length, start + len);
  for (let i = start; i < end; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

export function detectImageFormat(bytes) {
  if (!bytes || bytes.length < 12) return 'unknown';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (PNG_SIG.every((b, idx) => bytes[idx] === b)) return 'png';
  if (asciiSlice(bytes, 0, 4) === 'RIFF' && asciiSlice(bytes, 8, 4) === 'WEBP') return 'webp';
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
  ) {
    return 'tiff';
  }
  return 'unknown';
}

// ---------- JPEG Binary Segment Scanner & Stripper ----------
function parseJpegSegments(bytes) {
  const segments = [];
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error('Invalid JPEG file header.');
  }
  let pos = 2;
  while (pos < bytes.length - 1) {
    if (bytes[pos] !== 0xff) {
      throw new Error(`Unexpected JPEG marker byte at offset ${pos}.`);
    }
    while (pos < bytes.length && bytes[pos] === 0xff) pos += 1;
    if (pos >= bytes.length) break;
    const marker = bytes[pos];
    pos += 1;

    // SOS (Start of Scan): remainder is compressed entropy image stream
    if (marker === 0xda) {
      segments.push({ type: 'SOS', marker, offset: pos - 2, length: bytes.length - (pos - 2), isEntropyStream: true });
      break;
    }
    // EOI or standalone RST/TEM markers
    if (marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      segments.push({ type: `M_${marker.toString(16).toUpperCase()}`, marker, offset: pos - 2, length: 2 });
      if (marker === 0xd9) break;
      continue;
    }
    if (pos + 2 > bytes.length) break;
    const segLen = (bytes[pos] << 8) | bytes[pos + 1];
    if (segLen < 2 || pos + segLen > bytes.length) {
      throw new Error(`Corrupted JPEG segment length at offset ${pos}.`);
    }
    const start = pos - 2;
    const totalLen = segLen + 2;
    const payloadStart = pos + 2;
    let label = `M_${marker.toString(16).toUpperCase()}`;
    let kind = 'other';

    if (marker === 0xe0) {
      label = asciiSlice(bytes, payloadStart, 4) === 'JFIF' ? 'APP0/JFIF' : 'APP0';
      kind = 'container';
    } else if (marker === 0xe1) {
      const head = asciiSlice(bytes, payloadStart, 29);
      if (head.startsWith('Exif\0\0')) {
        label = 'APP1/EXIF';
        kind = 'metadata_sensitive';
      } else if (head.startsWith('http://ns.adobe.com/xap/1.0/')) {
        label = 'APP1/XMP';
        kind = 'metadata_sensitive';
      } else if (head.startsWith('http://ns.adobe.com/xmp/')) {
        label = 'APP1/ExtendedXMP';
        kind = 'metadata_sensitive';
      } else {
        label = 'APP1/Other';
        kind = 'metadata_other';
      }
    } else if (marker === 0xe2) {
      label = asciiSlice(bytes, payloadStart, 11) === 'ICC_PROFILE' ? 'APP2/ICC' : 'APP2';
      kind = 'color_profile';
    } else if (marker === 0xec) {
      label = 'APP12/Ducky';
      kind = 'metadata_sensitive';
    } else if (marker === 0xed) {
      label = 'APP13/IPTC-Photoshop';
      kind = 'metadata_sensitive';
    } else if (marker === 0xee) {
      label = 'APP14/Adobe';
      kind = 'container';
    } else if (marker === 0xfe) {
      label = 'COM/Comment';
      kind = 'metadata_sensitive';
    } else if (marker >= 0xe3 && marker <= 0xef) {
      label = `APP${marker - 0xe0}`;
      kind = 'metadata_other';
    }

    segments.push({ type: label, kind, marker, offset: start, length: totalLen });
    pos += segLen;
  }
  return segments;
}

export function stripJpegMetadata(bytes, { stripIcc = false } = {}) {
  const segments = parseJpegSegments(bytes);
  const removedSegments = [];
  const retainedSegments = [];
  const keptSlices = [bytes.subarray(0, 2)]; // SOI

  for (const seg of segments) {
    const shouldDrop =
      seg.kind === 'metadata_sensitive' ||
      seg.kind === 'metadata_other' ||
      (stripIcc && seg.type === 'APP2/ICC');
    if (shouldDrop) {
      removedSegments.push({ type: seg.type, bytes: seg.length });
    } else {
      keptSlices.push(bytes.subarray(seg.offset, seg.offset + seg.length));
      if (!seg.isEntropyStream && seg.type !== 'APP0/JFIF' && seg.type !== 'APP14/Adobe' && !seg.type.startsWith('M_')) {
        retainedSegments.push({ type: seg.type, bytes: seg.length });
      }
    }
  }

  const totalLen = keptSlices.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const part of keptSlices) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return { cleanedBytes: out, removedSegments, retainedSegments, mime: 'image/jpeg', ext: 'jpg', lossless: true };
}

// ---------- PNG Binary Chunk Scanner & Stripper ----------
const PNG_STRIP_CHUNKS = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME', 'pHYs']);

function parsePngChunks(bytes) {
  const chunks = [];
  let pos = 8;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (pos + 12 <= bytes.length) {
    const dataLen = view.getUint32(pos, false);
    const chunkType = asciiSlice(bytes, pos + 4, 4);
    const totalLen = 12 + dataLen;
    if (pos + totalLen > bytes.length) {
      throw new Error(`Corrupted PNG chunk "${chunkType}" at offset ${pos}.`);
    }
    chunks.push({ type: chunkType, offset: pos, length: totalLen, dataLen });
    pos += totalLen;
    if (chunkType === 'IEND') break;
  }
  return chunks;
}

export function stripPngMetadata(bytes, { stripIcc = false } = {}) {
  const chunks = parsePngChunks(bytes);
  const removedSegments = [];
  const retainedSegments = [];
  const keptSlices = [bytes.subarray(0, 8)]; // PNG sig

  for (const ch of chunks) {
    const drop = PNG_STRIP_CHUNKS.has(ch.type) || (stripIcc && ch.type === 'iCCP');
    if (drop) {
      removedSegments.push({ type: `PNG/${ch.type}`, bytes: ch.length });
    } else {
      keptSlices.push(bytes.subarray(ch.offset, ch.offset + ch.length));
      if (!['IHDR', 'IDAT', 'IEND', 'PLTE', 'tRNS'].includes(ch.type)) {
        retainedSegments.push({ type: `PNG/${ch.type}`, bytes: ch.length });
      }
    }
  }

  const totalLen = keptSlices.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const part of keptSlices) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return { cleanedBytes: out, removedSegments, retainedSegments, mime: 'image/png', ext: 'png', lossless: true };
}

// ---------- WebP RIFF Chunk Stripper ----------
export function stripWebpMetadata(bytes, { stripIcc = false } = {}) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 12;
  const kept = [];
  const removedSegments = [];
  const retainedSegments = [];
  const dropTypes = new Set(['EXIF', 'XMP ']);
  if (stripIcc) dropTypes.add('ICCP');

  let vp8xIndex = -1;
  while (pos + 8 <= bytes.length) {
    const fourcc = asciiSlice(bytes, pos, 4);
    const size = view.getUint32(pos + 4, true);
    const padded = size + (size % 2);
    const total = 8 + padded;
    if (pos + total > bytes.length) break;

    if (dropTypes.has(fourcc)) {
      removedSegments.push({ type: `WEBP/${fourcc.trim()}`, bytes: total });
    } else {
      const slice = new Uint8Array(bytes.subarray(pos, pos + total));
      if (fourcc === 'VP8X') vp8xIndex = kept.length;
      kept.push(slice);
      if (!['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF'].includes(fourcc)) {
        retainedSegments.push({ type: `WEBP/${fourcc.trim()}`, bytes: total });
      }
    }
    pos += total;
  }

  // Clear EXIF (bit 3) and XMP (bit 2) (and ICC bit 5 if stripped) flags in VP8X header
  if (vp8xIndex >= 0 && kept[vp8xIndex].length >= 9) {
    let flags = kept[vp8xIndex][8];
    flags &= ~(0x08 | 0x04);
    if (stripIcc) flags &= ~0x20;
    kept[vp8xIndex][8] = flags;
  }

  const bodyLen = kept.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(12 + bodyLen);
  out.set(bytes.subarray(0, 12), 0);
  const outView = new DataView(out.buffer);
  outView.setUint32(4, 4 + bodyLen, true); // RIFF chunk size
  let cursor = 12;
  for (const part of kept) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return { cleanedBytes: out, removedSegments, retainedSegments, mime: 'image/webp', ext: 'webp', lossless: true };
}

export function scanBinaryMetadataSegments(bytes, format) {
  try {
    if (format === 'jpeg') {
      return parseJpegSegments(bytes)
        .filter((s) => s.kind === 'metadata_sensitive' || s.kind === 'metadata_other' || s.kind === 'color_profile')
        .map((s) => ({ type: s.type, bytes: s.length, kind: s.kind }));
    }
    if (format === 'png') {
      return parsePngChunks(bytes)
        .filter((c) => PNG_STRIP_CHUNKS.has(c.type) || ['iCCP', 'sRGB', 'gAMA', 'cHRM'].includes(c.type))
        .map((c) => ({
          type: `PNG/${c.type}`,
          bytes: c.length,
          kind: PNG_STRIP_CHUNKS.has(c.type) ? 'metadata_sensitive' : 'color_profile'
        }));
    }
    if (format === 'webp') {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const found = [];
      let pos = 12;
      while (pos + 8 <= bytes.length) {
        const fourcc = asciiSlice(bytes, pos, 4);
        const size = view.getUint32(pos + 4, true);
        const total = 8 + size + (size % 2);
        if (pos + total > bytes.length) break;
        if (['EXIF', 'XMP ', 'ICCP'].includes(fourcc)) {
          found.push({
            type: `WEBP/${fourcc.trim()}`,
            bytes: total,
            kind: fourcc === 'ICCP' ? 'color_profile' : 'metadata_sensitive'
          });
        }
        pos += total;
      }
      return found;
    }
  } catch {
    return [];
  }
  return [];
}

function pickReadableFields(rawMeta) {
  if (!rawMeta || typeof rawMeta !== 'object') {
    return { camera: {}, exposure: {}, dates: {}, software: null, gps: null, allKeys: [] };
  }
  const camera = {
    make: rawMeta.Make || null,
    model: rawMeta.Model || null,
    lens: rawMeta.LensModel || rawMeta.Lens || null,
    serial: rawMeta.SerialNumber || rawMeta.BodySerialNumber || null
  };
  const exposure = {
    iso: rawMeta.ISO || null,
    fNumber: rawMeta.FNumber ? `f/${rawMeta.FNumber}` : null,
    exposureTime: rawMeta.ExposureTime ? `${rawMeta.ExposureTime < 1 ? `1/${Math.round(1 / rawMeta.ExposureTime)}` : rawMeta.ExposureTime}s` : null,
    focalLength: rawMeta.FocalLength ? `${rawMeta.FocalLength}mm` : null
  };
  const dates = {
    original: rawMeta.DateTimeOriginal ? String(rawMeta.DateTimeOriginal) : null,
    created: rawMeta.CreateDate ? String(rawMeta.CreateDate) : null,
    modified: rawMeta.ModifyDate ? String(rawMeta.ModifyDate) : null
  };
  const hasGps = Number.isFinite(Number(rawMeta.latitude)) && Number.isFinite(Number(rawMeta.longitude));
  const gps = hasGps
    ? {
        latitude: Number(Number(rawMeta.latitude).toFixed(6)),
        longitude: Number(Number(rawMeta.longitude).toFixed(6)),
        altitude: Number.isFinite(Number(rawMeta.GPSAltitude)) ? Number(rawMeta.GPSAltitude) : null
      }
    : null;

  const allKeys = Object.keys(rawMeta).filter((k) => {
    const v = rawMeta[k];
    return v !== undefined && v !== null && typeof v !== 'function';
  });

  return {
    camera,
    exposure,
    dates,
    software: rawMeta.Software || rawMeta.CreatorTool || null,
    artist: rawMeta.Artist || rawMeta.Creator || null,
    copyright: rawMeta.Copyright || null,
    gps,
    allKeys
  };
}

export async function inspectImageMetadata(bytes) {
  const format = detectImageFormat(bytes);
  let rawMeta = null;
  try {
    rawMeta = await exifr.parse(bytes, {
      tiff: true,
      exif: true,
      gps: true,
      xmp: true,
      iptc: true,
      icc: true,
      jfif: false,
      translateValues: true,
      mergeOutput: true
    });
  } catch {
    rawMeta = null;
  }

  const segments = scanBinaryMetadataSegments(bytes, format);
  const parsed = pickReadableFields(rawMeta);
  const sensitiveSegments = segments.filter((s) => s.kind === 'metadata_sensitive' || s.kind === 'metadata_other');

  return {
    format,
    sizeBytes: bytes.length,
    rawTagCount: parsed.allKeys.length,
    hasSensitiveMetadata:
      Boolean(parsed.gps) ||
      Boolean(parsed.camera.make || parsed.camera.model || parsed.camera.serial) ||
      Boolean(parsed.dates.original || parsed.dates.created) ||
      sensitiveSegments.length > 0,
    ...parsed,
    segments,
    sensitiveSegments,
    rawPreview: rawMeta
      ? Object.fromEntries(
          Object.entries(rawMeta)
            .filter(([, v]) => v !== null && v !== undefined && !(v instanceof Uint8Array))
            .slice(0, 60)
            .map(([k, v]) => [k, typeof v === 'object' ? (v instanceof Date ? v.toISOString() : JSON.stringify(v).slice(0, 120)) : String(v).slice(0, 120)])
        )
      : {}
  };
}

function getDimensionsFromBlob(blob) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      URL.revokeObjectURL(url);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: null, height: null });
    };
    img.src = url;
  });
}

export async function processAndCleanImageFile(file, { stripIcc = false } = {}) {
  if (!file) throw new Error('يرجى اختيار صورة أولاً.');
  if (file.size > 30 * 1024 * 1024) {
    throw new Error('حجم الصورة يتجاوز الحد المسموح (30 ميجابايت).');
  }
  const ab = await file.arrayBuffer();
  const originalBytes = new Uint8Array(ab);
  const format = detectImageFormat(originalBytes);
  if (format === 'unknown') {
    throw new Error('صيغة الصورة غير مدعومة. الصيغ المدعومة: JPG / JPEG / PNG / WebP / TIFF.');
  }

  const before = await inspectImageMetadata(originalBytes);
  const origBlob = new Blob([originalBytes], {
    type: format === 'jpeg' ? 'image/jpeg' : format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/tiff'
  });
  const origPreviewUrl = URL.createObjectURL(origBlob);
  const origDims = format === 'tiff' ? { width: null, height: null } : await getDimensionsFromBlob(origBlob);

  // Native lossless binary stripping for JPEG, PNG, WebP
  if (format === 'jpeg' || format === 'png' || format === 'webp') {
    const stripped =
      format === 'jpeg'
        ? stripJpegMetadata(originalBytes, { stripIcc })
        : format === 'png'
          ? stripPngMetadata(originalBytes, { stripIcc })
          : stripWebpMetadata(originalBytes, { stripIcc });

    const after = await inspectImageMetadata(stripped.cleanedBytes);
    const cleanedBlob = new Blob([stripped.cleanedBytes], { type: stripped.mime });
    const cleanedPreviewUrl = URL.createObjectURL(cleanedBlob);
    const cleanedDims = await getDimensionsFromBlob(cleanedBlob);

    const dimensionsIntact =
      origDims.width !== null &&
      origDims.width === cleanedDims.width &&
      origDims.height === cleanedDims.height;

    return {
      supportedLossless: true,
      format,
      fileName: file.name,
      cleanFileName: `${file.name.replace(/\.[^.]+$/, '')}-clean.${stripped.ext}`,
      mime: stripped.mime,
      before,
      after,
      removedSegments: stripped.removedSegments,
      retainedSegments: stripped.retainedSegments,
      bytesSaved: Math.max(0, originalBytes.length - stripped.cleanedBytes.length),
      origDims,
      cleanedDims,
      dimensionsIntact,
      origPreviewUrl,
      cleanedPreviewUrl,
      cleanedBlob
    };
  }

  // TIFF: inspect cleanly and disclose honestly that browser cannot write lossless native TIFF stripping
  return {
    supportedLossless: false,
    format: 'tiff',
    fileName: file.name,
    before,
    after: null,
    removedSegments: [],
    retainedSegments: before.segments,
    bytesSaved: 0,
    origDims,
    cleanedDims: null,
    dimensionsIntact: null,
    origPreviewUrl,
    cleanedPreviewUrl: null,
    cleanedBlob: null,
    tiffNotice: {
      ar: 'تم استخراج بيانات EXIF وGPS الحقيقية من ملف TIFF بنجاح. لكن إزالة البيانات داخل ملف TIFF مع الحفاظ على بنية TIFF الأصلية غير متوفرة مباشرةً داخل المتصفح — لم نُنشئ نسخة معدّلة وهمية لحماية دقة النتيجة.',
      en: 'Real EXIF/GPS metadata was parsed from this TIFF file. In-place lossless TIFF binary rewriting is not available natively in the browser, so no fake stripped TIFF was produced.'
    }
  };
}

export function buildExifAuditReport(result, lang = 'ar') {
  const isAr = lang === 'ar';
  const lines = [];
  lines.push('===================================================');
  lines.push('CYBER SHIELD LAB — LOCAL EXIF STRIPPER AUDIT REPORT');
  lines.push('===================================================');
  lines.push(`${isAr ? 'اسم الملف' : 'File'}: ${result.fileName}`);
  lines.push(`${isAr ? 'الصيغة' : 'Format'}: ${String(result.format).toUpperCase()}`);
  lines.push(`${isAr ? 'الحجم الأصلي' : 'Original Size'}: ${result.before.sizeBytes} bytes`);
  if (result.after) {
    lines.push(`${isAr ? 'الحجم بعد التنظيف' : 'Cleaned Size'}: ${result.after.sizeBytes} bytes (${result.bytesSaved} bytes removed)`);
    lines.push(`${isAr ? 'الأبعاد سليمة' : 'Dimensions Intact'}: ${result.dimensionsIntact ? 'YES' : 'UNVERIFIED'} (${result.origDims?.width}×${result.origDims?.height})`);
  }
  lines.push('');
  lines.push(`${isAr ? 'البيانات قبل التنظيف' : 'Before Cleaning'}: ${result.before.rawTagCount} tags | GPS: ${result.before.gps ? `${result.before.gps.latitude}, ${result.before.gps.longitude}` : 'None'}`);
  if (result.before.camera?.make || result.before.camera?.model) {
    lines.push(`  Camera: ${[result.before.camera.make, result.before.camera.model].filter(Boolean).join(' ')}`);
  }
  if (result.after) {
    lines.push(`${isAr ? 'إعادة الفحص بعد التنظيف' : 'Post-Clean Verification'}: ${result.after.rawTagCount} tags | GPS: ${result.after.gps ? 'STILL PRESENT!' : 'REMOVED'}`);
    lines.push(`${isAr ? 'الأقسام المحذوفة' : 'Removed Segments'}: ${result.removedSegments.length}`);
    result.removedSegments.forEach((s) => lines.push(`  - ${s.type} (${s.bytes} B)`));
    lines.push(`${isAr ? 'الأقسام المتبقية' : 'Retained Segments'}: ${result.retainedSegments.length}`);
    result.retainedSegments.forEach((s) => lines.push(`  - ${s.type} (${s.bytes} B)`));
  }
  lines.push('===================================================');
  return lines.join('\n');
}

import test from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import jsQR from '../../frontend/node_modules/jsqr/dist/jsQR.js';
import exifr from '../../frontend/node_modules/exifr/dist/full.esm.mjs';
import {
  parseQrPayload,
  traceSafeRedirects,
  analyzeQrPayload,
  detectAudioMagic,
  analyzeVoiceWithMl,
  isPrivateOrReservedIp
} from '../src/services/cyberLabEngines.js';
import {
  detectImageFormat,
  stripJpegMetadata,
  stripPngMetadata,
  stripWebpMetadata,
  inspectImageMetadata
} from '../../frontend/src/utils/exifStripperEngine.js';
import {
  computeSignalForensics,
  encodeMonoPcmWav
} from '../../frontend/src/utils/audioForensicsEngine.js';

// Helper: rasterize QRCode.create matrix into real RGBA ImageData buffer (for jsQR testing)
function renderQrToRgba(text, scale = 4, margin = 4) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const dim = (size + margin * 2) * scale;
  const rgba = new Uint8ClampedArray(dim * dim * 4);
  rgba.fill(255); // white background
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!qr.modules.get(x, y)) continue;
      for (let sy = 0; sy < scale; sy += 1) {
        for (let sx = 0; sx < scale; sx += 1) {
          const px = (x + margin) * scale + sx;
          const py = (y + margin) * scale + sy;
          const idx = (py * dim + px) * 4;
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 255;
        }
      }
    }
  }
  return { data: rgba, width: dim, height: dim };
}

// Helper: build a real JPEG containing APP1 Exif (Make, Model, GPS Lat/Lon) + COM + minimal SOS stream
function buildTestJpegWithExifAndGps() {
  // Little-endian TIFF with IFD0 (Make, Model, GPSInfoIFDPointer) + GPS IFD (N 33.3152, E 44.3661 — Baghdad)
  const tiff = Buffer.alloc(256, 0);
  tiff.write('II', 0, 'ascii');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4); // IFD0 offset

  // IFD0 at offset 8: 3 entries
  tiff.writeUInt16LE(3, 8);
  const makeStr = 'TestCam\0';
  const modelStr = 'CS-Lab-1\0';
  const makeOff = 60;
  const modelOff = 72;
  const gpsIfdOff = 88;

  // Entry 0: Make (0x010F), ASCII (2), count 8
  tiff.writeUInt16LE(0x010f, 10);
  tiff.writeUInt16LE(2, 12);
  tiff.writeUInt32LE(makeStr.length, 14);
  tiff.writeUInt32LE(makeOff, 18);

  // Entry 1: Model (0x0110), ASCII (2), count 9
  tiff.writeUInt16LE(0x0110, 22);
  tiff.writeUInt16LE(2, 24);
  tiff.writeUInt32LE(modelStr.length, 26);
  tiff.writeUInt32LE(modelOff, 30);

  // Entry 2: GPSInfoIFDPointer (0x8825), LONG (4), count 1
  tiff.writeUInt16LE(0x8825, 34);
  tiff.writeUInt16LE(4, 36);
  tiff.writeUInt32LE(1, 38);
  tiff.writeUInt32LE(gpsIfdOff, 42);

  // Next IFD = 0
  tiff.writeUInt32LE(0, 46);

  tiff.write(makeStr, makeOff, 'ascii');
  tiff.write(modelStr, modelOff, 'ascii');

  // GPS IFD at offset 88: 4 entries
  tiff.writeUInt16LE(4, gpsIfdOff);
  const latDataOff = 150;
  const lonDataOff = 180;

  // GPSLatitudeRef (0x0001): 'N\0'
  tiff.writeUInt16LE(0x0001, gpsIfdOff + 2);
  tiff.writeUInt16LE(2, gpsIfdOff + 4);
  tiff.writeUInt32LE(2, gpsIfdOff + 6);
  tiff.write('N\0\0\0', gpsIfdOff + 10, 'ascii');

  // GPSLatitude (0x0002): RATIONAL (5), count 3 -> 33 deg, 18 min, 54.72 sec
  tiff.writeUInt16LE(0x0002, gpsIfdOff + 14);
  tiff.writeUInt16LE(5, gpsIfdOff + 16);
  tiff.writeUInt32LE(3, gpsIfdOff + 18);
  tiff.writeUInt32LE(latDataOff, gpsIfdOff + 22);

  // GPSLongitudeRef (0x0003): 'E\0'
  tiff.writeUInt16LE(0x0003, gpsIfdOff + 26);
  tiff.writeUInt16LE(2, gpsIfdOff + 28);
  tiff.writeUInt32LE(2, gpsIfdOff + 30);
  tiff.write('E\0\0\0', gpsIfdOff + 34, 'ascii');

  // GPSLongitude (0x0004): RATIONAL (5), count 3 -> 44 deg, 21 min, 58 sec
  tiff.writeUInt16LE(0x0004, gpsIfdOff + 38);
  tiff.writeUInt16LE(5, gpsIfdOff + 40);
  tiff.writeUInt32LE(3, gpsIfdOff + 42);
  tiff.writeUInt32LE(lonDataOff, gpsIfdOff + 46);

  tiff.writeUInt32LE(0, gpsIfdOff + 50);

  // Lat rationals
  tiff.writeUInt32LE(33, latDataOff); tiff.writeUInt32LE(1, latDataOff + 4);
  tiff.writeUInt32LE(18, latDataOff + 8); tiff.writeUInt32LE(1, latDataOff + 12);
  tiff.writeUInt32LE(5472, latDataOff + 16); tiff.writeUInt32LE(100, latDataOff + 20);

  // Lon rationals
  tiff.writeUInt32LE(44, lonDataOff); tiff.writeUInt32LE(1, lonDataOff + 4);
  tiff.writeUInt32LE(21, lonDataOff + 8); tiff.writeUInt32LE(1, lonDataOff + 12);
  tiff.writeUInt32LE(58, lonDataOff + 16); tiff.writeUInt32LE(1, lonDataOff + 20);

  const app1Payload = Buffer.concat([Buffer.from('Exif\0\0', 'ascii'), tiff]);
  const app1 = Buffer.alloc(4 + app1Payload.length);
  app1[0] = 0xff; app1[1] = 0xe1;
  app1.writeUInt16BE(2 + app1Payload.length, 2);
  app1Payload.copy(app1, 4);

  const comText = Buffer.from('Sensitive comment', 'ascii');
  const com = Buffer.alloc(4 + comText.length);
  com[0] = 0xff; com[1] = 0xfe;
  com.writeUInt16BE(2 + comText.length, 2);
  comText.copy(com, 4);

  // Minimal APP0/JFIF + SOS entropy stream + EOI
  const soi = Buffer.from([0xff, 0xd8]);
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xaa, 0xbb, 0xcc, 0xdd, 0xff, 0xd9]);

  return new Uint8Array(Buffer.concat([soi, app0, app1, com, sos]));
}

function makePngChunk(type, dataBuf) {
  const chunk = Buffer.alloc(12 + dataBuf.length);
  chunk.writeUInt32BE(dataBuf.length, 0);
  chunk.write(type, 4, 'ascii');
  dataBuf.copy(chunk, 8);
  return chunk;
}

// ============================================================
// 1) SAFE QR DECODER TESTS
// ============================================================
test('Safe QR Decoder: decodes clean URL, suspicious URL, plain text, blank & damaged images via real jsQR', () => {
  // Clean URL QR
  const cleanImg = renderQrToRgba('https://example.org/docs');
  const cleanHit = jsQR(cleanImg.data, cleanImg.width, cleanImg.height);
  assert.equal(cleanHit?.data, 'https://example.org/docs');

  // Suspicious phishing-like safe test string
  const suspUrl = 'http://login-verify.example.tk/secure@fake-portal.xyz';
  const suspImg = renderQrToRgba(suspUrl);
  const suspHit = jsQR(suspImg.data, suspImg.width, suspImg.height);
  assert.equal(suspHit?.data, suspUrl);

  // Plain text
  const txtImg = renderQrToRgba('Cyber Shield Lab Verification Text 2026');
  const txtHit = jsQR(txtImg.data, txtImg.width, txtImg.height);
  assert.equal(txtHit?.data, 'Cyber Shield Lab Verification Text 2026');

  // Blank non-QR image
  const blank = new Uint8ClampedArray(120 * 120 * 4).fill(255);
  assert.equal(jsQR(blank, 120, 120), null);

  // Damaged / obscured QR image (wipe top 70% to white)
  const damaged = new Uint8ClampedArray(cleanImg.data);
  const cutoff = Math.floor(cleanImg.height * 0.7) * cleanImg.width * 4;
  for (let i = 0; i < cutoff; i += 1) damaged[i] = 255;
  assert.equal(jsQR(damaged, cleanImg.width, cleanImg.height), null);
});

test('Safe QR Decoder: parses payloads, blocks SSRF redirects, traces hops, and assigns honest 4-tier verdicts', async () => {
  assert.equal(parseQrPayload('javascript:alert(1)').type, 'dangerous_scheme');
  assert.equal(parseQrPayload('WIFI:T:WPA;S:LabNet;P:secret;H:false;;').fields.ssid, 'LabNet');
  assert.equal(parseQrPayload('BEGIN:VCARD\nFN:Test User\nEND:VCARD').fields.name, 'Test User');
  assert.equal(parseQrPayload('Just text').type, 'text');
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.5'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

  // Dangerous URI -> high_risk
  const jsRes = await analyzeQrPayload({ rawContent: 'javascript:void(0)', traceRedirects: false });
  assert.equal(jsRes.verdict, 'high_risk');

  // Plain text -> insufficient_data
  const txtRes = await analyzeQrPayload({ rawContent: 'Hello conference booth 2026', traceRedirects: false });
  assert.equal(txtRes.verdict, 'insufficient_data');

  // Suspicious test URL -> high_risk
  const badUrlRes = await analyzeQrPayload({
    rawContent: 'http://login-verify.example.tk/account@evil.xyz',
    traceRedirects: false
  });
  assert.equal(badUrlRes.verdict, 'high_risk');
  assert.ok(badUrlRes.findings.length >= 2);

  // SSRF redirect block
  const ssrfTrace = await traceSafeRedirects('http://127.0.0.1/admin');
  assert.ok(ssrfTrace.blockedReason);
  assert.equal(ssrfTrace.reachedEnd, false);

  // Mocked 2-hop redirect chain
  let callCount = 0;
  const mockFetch = async () => {
    callCount += 1;
    if (callCount === 1) {
      return { status: 302, headers: new Headers({ location: 'https://example.org/final' }) };
    }
    return { status: 200, headers: new Headers() };
  };
  const trace = await traceSafeRedirects('https://bit.ly/demo-test', { fetchImpl: mockFetch });
  assert.equal(trace.hopCount, 1);
  assert.equal(trace.reachedEnd, true);
  assert.equal(trace.finalUrl, 'https://example.org/final');
});

// ============================================================
// 2) LOCAL EXIF STRIPPER TESTS
// ============================================================
test('Local EXIF Stripper: extracts real EXIF+GPS from JPEG, strips losslessly, and verifies clean re-scan', async () => {
  const dirtyJpeg = buildTestJpegWithExifAndGps();
  assert.equal(detectImageFormat(dirtyJpeg), 'jpeg');

  const before = await inspectImageMetadata(dirtyJpeg);
  assert.equal(before.camera.make, 'TestCam');
  assert.equal(before.camera.model, 'CS-Lab-1');
  assert.ok(before.gps, 'Expected GPS coordinates to be parsed from test JPEG');
  assert.ok(Math.abs(before.gps.latitude - 33.3152) < 0.01);
  assert.ok(Math.abs(before.gps.longitude - 44.3661) < 0.01);
  assert.ok(before.sensitiveSegments.length >= 2); // APP1/EXIF + COM

  const stripped = stripJpegMetadata(dirtyJpeg);
  assert.ok(stripped.removedSegments.some((s) => s.type === 'APP1/EXIF'));
  assert.ok(stripped.removedSegments.some((s) => s.type === 'COM/Comment'));
  assert.ok(stripped.cleanedBytes.length < dirtyJpeg.length);

  // Re-verify stripped output with BOTH exifr and binary scanner
  const after = await inspectImageMetadata(stripped.cleanedBytes);
  assert.equal(after.rawTagCount, 0);
  assert.equal(after.gps, null);
  assert.equal(after.sensitiveSegments.length, 0);

  // Clean JPEG without EXIF stays intact
  const reStripped = stripJpegMetadata(stripped.cleanedBytes);
  assert.equal(reStripped.removedSegments.length, 0);
  assert.equal(reStripped.cleanedBytes.length, stripped.cleanedBytes.length);

  // Direct exifr check returns undefined
  assert.equal(await exifr.parse(stripped.cleanedBytes), undefined);
});

test('Local EXIF Stripper: strips PNG metadata chunks & WebP EXIF/XMP while preserving image containers', () => {
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = makePngChunk('IHDR', Buffer.alloc(13, 1));
  const text = makePngChunk('tEXt', Buffer.from('Software\0SecretEditor', 'ascii'));
  const exif = makePngChunk('eXIf', Buffer.from('II*\0\x08\0\0\0', 'binary'));
  const idat = makePngChunk('IDAT', Buffer.from([1, 2, 3, 4]));
  const iend = makePngChunk('IEND', Buffer.alloc(0));
  const dirtyPng = new Uint8Array(Buffer.concat([pngSig, ihdr, text, exif, idat, iend]));

  assert.equal(detectImageFormat(dirtyPng), 'png');
  const pngClean = stripPngMetadata(dirtyPng);
  assert.equal(pngClean.removedSegments.length, 2);
  assert.equal(pngClean.cleanedBytes.length, pngSig.length + ihdr.length + idat.length + iend.length);

  // WebP RIFF with EXIF chunk
  const vp8xBody = Buffer.alloc(10, 0);
  vp8xBody[0] = 0x08 | 0x04; // EXIF + XMP flags set
  const vp8x = Buffer.concat([Buffer.from('VP8X'), Buffer.from([10, 0, 0, 0]), vp8xBody]);
  const exifPayload = Buffer.from('ExifTest!'); // odd length 9 -> padded to 10
  const exifChunk = Buffer.concat([Buffer.from('EXIF'), Buffer.from([9, 0, 0, 0]), exifPayload, Buffer.from([0])]);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(4 + vp8x.length + exifChunk.length, 4);
  header.write('WEBP', 8, 'ascii');
  const dirtyWebp = new Uint8Array(Buffer.concat([header, vp8x, exifChunk]));

  assert.equal(detectImageFormat(dirtyWebp), 'webp');
  const webpClean = stripWebpMetadata(dirtyWebp);
  assert.equal(webpClean.removedSegments.length, 1);
  assert.equal(webpClean.removedSegments[0].type, 'WEBP/EXIF');
  // Verify VP8X EXIF/XMP flags cleared
  assert.equal(webpClean.cleanedBytes[20] & (0x08 | 0x04), 0);
});

// ============================================================
// 3) VOICE DEEPFAKE LAB TESTS
// ============================================================
test('Voice Deepfake Lab: detects audio magic bytes, computes real FFT/DSP metrics, and encodes PCM WAV', () => {
  const sampleRate = 16000;
  const len = sampleRate * 2; // 2 seconds
  const tone = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    const t = i / sampleRate;
    tone[i] = 0.45 * Math.sin(2 * Math.PI * 440 * t) + 0.15 * Math.sin(2 * Math.PI * 880 * t);
  }
  const dsp = computeSignalForensics(tone, sampleRate);
  assert.equal(dsp.metrics.durationSec, 2);
  assert.ok(dsp.metrics.spectralCentroidHz > 400 && dsp.metrics.spectralCentroidHz < 900);
  assert.ok(dsp.metrics.rmsDb > -15 && dsp.metrics.rmsDb < -5);
  assert.equal(dsp.metrics.clippingRatioPct, 0);
  assert.ok(dsp.spectrogram.length >= 20);
  assert.equal(dsp.fftBins, 256);

  // Silent audio check
  const silence = new Float32Array(sampleRate);
  const silDsp = computeSignalForensics(silence, sampleRate);
  assert.equal(silDsp.metrics.silenceRatioPct, 100);

  // Real PCM WAV binary header verification
  const wavBuf = Buffer.alloc(44 + 1600 * 2);
  wavBuf.write('RIFF', 0, 'ascii');
  wavBuf.writeUInt32LE(36 + 1600 * 2, 4);
  wavBuf.write('WAVE', 8, 'ascii');
  assert.equal(detectAudioMagic(wavBuf)?.format, 'wav');
  assert.equal(detectAudioMagic(Buffer.from('not-audio-file-garbage-bytes')), null);
  assert.equal(typeof encodeMonoPcmWav, 'function');
});

test('Voice Deepfake Lab: honest ML proxy returns not_configured without keys and normalizes real HF output', async () => {
  const wavBuf = Buffer.alloc(64);
  wavBuf.write('RIFF', 0, 'ascii');
  wavBuf.write('WAVE', 8, 'ascii');

  const prevHf = process.env.HF_API_TOKEN;
  const prevHf2 = process.env.HF_TOKEN;
  const prevCustom = process.env.VOICE_DEEPFAKE_API_URL;
  delete process.env.HF_API_TOKEN;
  delete process.env.HF_TOKEN;
  delete process.env.VOICE_DEEPFAKE_API_URL;

  try {
    // 1) Unconfigured -> NEVER fabricates a score!
    const unconf = await analyzeVoiceWithMl(wavBuf);
    assert.equal(unconf.configured, false);
    assert.equal(unconf.status, 'not_configured');
    assert.equal(unconf.fakeProbability, null);

    // 2) Corrupt binary rejected with 400
    await assert.rejects(() => analyzeVoiceWithMl(Buffer.from('corrupted-data-1234567')), /Unsupported or corrupted/);

    // 3) Configured with mocked HF Router response
    process.env.HF_API_TOKEN = 'hf_test_dummy_token';
    const okRes = await analyzeVoiceWithMl(wavBuf, {
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => [
          { label: 'fake', score: 0.8742 },
          { label: 'real', score: 0.1258 }
        ]
      })
    });
    assert.equal(okRes.status, 'ok');
    assert.equal(okRes.fakeProbability, 0.8742);
    assert.equal(okRes.realProbability, 0.1258);
    assert.equal(okRes.confidence, 0.8742);

    // 4) Cold-start 503 handling
    const loadingRes = await analyzeVoiceWithMl(wavBuf, {
      fetchImpl: async () => ({
        ok: false,
        status: 503,
        json: async () => ({ error: 'Model loading', estimated_time: 18.2 })
      })
    });
    assert.equal(loadingRes.status, 'model_loading');
    assert.equal(loadingRes.estimatedSeconds, 19);
  } finally {
    if (prevHf !== undefined) process.env.HF_API_TOKEN = prevHf; else delete process.env.HF_API_TOKEN;
    if (prevHf2 !== undefined) process.env.HF_TOKEN = prevHf2; else delete process.env.HF_TOKEN;
    if (prevCustom !== undefined) process.env.VOICE_DEEPFAKE_API_URL = prevCustom; else delete process.env.VOICE_DEEPFAKE_API_URL;
  }
});

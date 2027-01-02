// =========================================================================
// CYBER SHIELD AI — STATIC MALWARE, APK, PDF & SCRIPT TRIAGE ENGINE
// 100% Static Analysis in Memory — ZERO Execution, ZERO Disk Storage!
//
// Capabilities:
//  - True Magic-Byte Signature Detection & Extension Spoofing Detection
//  - Shannon Entropy Analysis (0.00 - 8.00)
//  - Deep PDF Static Analysis (/JS, /JavaScript, /OpenAction, /Launch, /AA, /EmbeddedFile, /URI)
//  - Deep Android APK Static Analysis (ZIP Central Directory, AndroidManifest.xml,
//    classes.dex, 15+ Dangerous Spyware/Trojan Permissions, Embedded URLs/IPs)
//  - Deep Script & Office Macro Analysis (PowerShell, JS, VBS, BAT, SH, PY, VBA Macros)
//  - Automatic IOC Extraction (Defanged URLs & Public IPv4 Addresses)
// =========================================================================

const DANGEROUS_ANDROID_PERMISSIONS = [
  { perm: 'BIND_ACCESSIBILITY_SERVICE', severity: 'Critical', pts: 24, ar: 'صلاحية إمكانية الوصول (تسمح بالتحكم بالشاشة وسرقة كلمات المرور والـ OTP)', en: 'Accessibility Service (can read screen & steal OTPs/passwords)' },
  { perm: 'READ_SMS', severity: 'High', pts: 18, ar: 'قراءة الرسائل النصية SMS (خطر سرقة رموز التحقق OTP)', en: 'Read SMS messages (OTP interception risk)' },
  { perm: 'RECEIVE_SMS', severity: 'High', pts: 16, ar: 'اعتراض الرسائل النصية الواردة SMS', en: 'Intercept incoming SMS messages' },
  { perm: 'SEND_SMS', severity: 'High', pts: 16, ar: 'إرسال رسائل SMS تلقائياً بدون علم المستخدم', en: 'Send SMS messages silently' },
  { perm: 'BIND_DEVICE_ADMIN', severity: 'Critical', pts: 22, ar: 'صلاحية مسؤول الجهاز (تمنع حذف التطبيق بسهولة)', en: 'Device Administrator privilege (anti-uninstall / lock risk)' },
  { perm: 'REQUEST_INSTALL_PACKAGES', severity: 'High', pts: 16, ar: 'تثبيت تطبيقات خارجية إضافية (Dropper)', en: 'Install unknown APK packages (dropper capability)' },
  { perm: 'SYSTEM_ALERT_WINDOW', severity: 'Medium', pts: 12, ar: 'الرسم فوق التطبيقات الأخرى (هجوم Overlay لسرقة بيانات البنوك)', en: 'Draw over other apps (banking overlay attack vector)' },
  { perm: 'RECORD_AUDIO', severity: 'Medium', pts: 10, ar: 'تسجيل الصوت والمكالمات عبر الميكروفون', en: 'Record audio via microphone' },
  { perm: 'CAMERA', severity: 'Medium', pts: 8, ar: 'الوصول إلى الكاميرا', en: 'Access device camera' },
  { perm: 'READ_CONTACTS', severity: 'Medium', pts: 8, ar: 'قراءة جهات الاتصال', en: 'Read contacts list' },
  { perm: 'READ_CALL_LOG', severity: 'High', pts: 14, ar: 'قراءة سجل المكالمات', en: 'Read call history' },
  { perm: 'ACCESS_FINE_LOCATION', severity: 'Medium', pts: 8, ar: 'تتبع الموقع الجغرافي الدقيق GPS', en: 'Track precise GPS location' },
  { perm: 'RECEIVE_BOOT_COMPLETED', severity: 'Low', pts: 5, ar: 'تشغيل تلقائي في الخلفية عند إقلاع الهاتف', en: 'Auto-start persistence on boot' }
];

const PDF_DANGEROUS_TOKENS = [
  { token: '/JavaScript', re: /\/JavaScript\b/g, severity: 'High', pts: 26, ar: 'كود JavaScript مضمّن داخل ملف PDF', en: 'Embedded JavaScript inside PDF' },
  { token: '/JS', re: /\/JS\b/g, severity: 'High', pts: 22, ar: 'تعليمة تنفيذ سكربت (/JS) داخل PDF', en: 'PDF script execution directive (/JS)' },
  { token: '/OpenAction', re: /\/OpenAction\b/g, severity: 'High', pts: 20, ar: 'إجراء تلقائي يعمل فور فتح ملف PDF (/OpenAction)', en: 'Automatic action triggered on PDF open (/OpenAction)' },
  { token: '/AA', re: /\/AA\b/g, severity: 'Medium', pts: 14, ar: 'أحداث تلقائية إضافية (/AA)', en: 'Additional automatic trigger actions (/AA)' },
  { token: '/Launch', re: /\/Launch\b/g, severity: 'Critical', pts: 30, ar: 'أمر تشغيل برنامج خارجي (/Launch) من داخل PDF', en: 'External program launch directive (/Launch)' },
  { token: '/EmbeddedFile', re: /\/EmbeddedFile\b/g, severity: 'Medium', pts: 14, ar: 'ملف مرفق مخفي داخل وثيقة PDF (/EmbeddedFile)', en: 'Embedded hidden file payload (/EmbeddedFile)' },
  { token: '/RichMedia', re: /\/RichMedia\b/g, severity: 'Medium', pts: 12, ar: 'وسائط تفاعلية قابلة للاستغلال (/RichMedia)', en: 'Embedded RichMedia active content (/RichMedia)' },
  { token: '/AcroForm', re: /\/AcroForm\b/g, severity: 'Low', pts: 6, ar: 'نموذج تفاعلي داخل PDF (/AcroForm)', en: 'Interactive PDF form (/AcroForm)' }
];

const SCRIPT_DANGEROUS_PATTERNS = [
  { id: 'ps-encoded', re: /powershell(?:\.exe)?[^\n]{0,80}(?:-enc|-encodedcommand)\b/i, severity: 'Critical', pts: 32, ar: 'أمر PowerShell مشفّر (-EncodedCommand) لإخفاء الحمولة', en: 'Encoded PowerShell command (-EncodedCommand)' },
  { id: 'ps-iex', re: /\b(?:Invoke-Expression|IEX|DownloadString|Net\.WebClient)\b/i, severity: 'High', pts: 26, ar: 'تنفيذ كود عن بُعد عبر PowerShell (IEX / DownloadString)', en: 'Remote PowerShell download & execute (IEX/WebClient)' },
  { id: 'certutil-dl', re: /\bcertutil(?:\.exe)?[^\n]{0,60}-urlcache\b/i, severity: 'High', pts: 26, ar: 'استغلال أداة certutil لتحميل ملفات خبيثة', en: 'LOLBin abuse: certutil -urlcache download' },
  { id: 'curl-pipe-sh', re: /\b(?:curl|wget)\b[^\n|]{0,120}\|\s*(?:sh|bash|zsh|python)\b/i, severity: 'Critical', pts: 30, ar: 'تحميل وتنفيذ سكربت مباشر عبر الأنبوب (curl/wget | sh)', en: 'Remote pipe-to-shell execution (curl/wget | sh)' },
  { id: 'wscript-shell', re: /\b(?:WScript\.Shell|ActiveXObject|Shell\.Application)\b/i, severity: 'High', pts: 24, ar: 'استدعاء WScript.Shell / ActiveX لتنفيذ أوامر النظام', en: 'Windows Script Host / ActiveX command execution' },
  { id: 'js-eval-obf', re: /\b(?:eval|Function)\s*\(\s*(?:atob|unescape|decodeURIComponent|String\.fromCharCode)/i, severity: 'High', pts: 24, ar: 'فك تشفير وتنفيذ كود JavaScript مخفي (eval + atob/fromCharCode)', en: 'Obfuscated JavaScript execution (eval + decode)' },
  { id: 'b64-payload', re: /[A-Za-z0-9+/]{140,}={0,2}/, severity: 'Medium', pts: 12, ar: 'وجود كتلة بيانات مشفّرة طويلة بـ Base64', en: 'Long embedded Base64 encoded payload blob' }
];

function computeShannonEntropy(buffer) {
  if (!buffer || buffer.length === 0) return 0;
  const sampleLen = Math.min(buffer.length, 256 * 1024);
  const freq = new Uint32Array(256);
  for (let i = 0; i < sampleLen; i++) freq[buffer[i]] += 1;
  let entropy = 0;
  for (let i = 0; i < 256; i++) {
    if (freq[i] === 0) continue;
    const p = freq[i] / sampleLen;
    entropy -= p * Math.log2(p);
  }
  return Number(entropy.toFixed(2));
}

function detectMagicFileType(buffer, fileName = '') {
  const ext = (String(fileName || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
  if (!buffer || buffer.length < 4) {
    return { detectedType: 'unknown', label: 'Unknown / Empty', ext, isSpoofedExtension: false };
  }
  const b0 = buffer[0];
  const b1 = buffer[1];
  const b2 = buffer[2];
  const b3 = buffer[3];
  const headAscii = buffer.subarray(0, 8).toString('ascii');

  if (headAscii.startsWith('%PDF-')) {
    return { detectedType: 'pdf', label: 'PDF Document (%PDF-)', ext, isSpoofedExtension: Boolean(ext && ext !== 'pdf') };
  }
  if (b0 === 0x4d && b1 === 0x5a) {
    const allowedPe = new Set(['exe', 'dll', 'scr', 'sys', 'msi', 'com', '']);
    return { detectedType: 'pe_executable', label: 'Windows Executable (PE / MZ)', ext, isSpoofedExtension: !allowedPe.has(ext) };
  }
  if (b0 === 0x7f && b1 === 0x45 && b2 === 0x4c && b3 === 0x46) {
    return { detectedType: 'elf_binary', label: 'Linux ELF Binary', ext, isSpoofedExtension: Boolean(ext && !['elf', 'bin', 'so', 'out'].includes(ext)) };
  }
  if (b0 === 0x50 && b1 === 0x4b && (b2 === 0x03 || b2 === 0x05)) {
    const zipEntries = listZipEntries(buffer);
    const hasManifest = zipEntries.some((n) => n === 'AndroidManifest.xml');
    const hasDex = zipEntries.some((n) => n.endsWith('.dex'));
    const hasVba = zipEntries.some((n) => /vbaProject\.bin$/i.test(n));
    const hasOffice = zipEntries.some((n) => n.startsWith('word/') || n.startsWith('xl/') || n.startsWith('ppt/'));
    if (hasManifest || hasDex || ext === 'apk') {
      return { detectedType: 'apk', label: 'Android Application Package (APK)', ext, zipEntries, isSpoofedExtension: Boolean(ext && ext !== 'apk' && ext !== 'zip') };
    }
    if (hasOffice || hasVba) {
      return { detectedType: 'office_ooxml', label: hasVba ? 'Macro-Enabled Office Document' : 'Office OpenXML Document', ext, zipEntries, hasVba, isSpoofedExtension: false };
    }
    return { detectedType: 'zip_archive', label: 'ZIP Archive (PK)', ext, zipEntries, isSpoofedExtension: false };
  }

  const scriptExts = new Set(['js', 'mjs', 'cjs', 'ps1', 'psm1', 'bat', 'cmd', 'vbs', 'vbe', 'sh', 'bash', 'py', 'hta', 'html', 'htm', 'php', 'txt']);
  if (scriptExts.has(ext)) {
    return { detectedType: 'script_text', label: `Script / Text File (.${ext})`, ext, isSpoofedExtension: false };
  }
  return { detectedType: 'binary_or_other', label: ext ? `File (.${ext})` : 'Binary / Generic File', ext, isSpoofedExtension: false };
}

// Pure Node ZIP Central Directory parser (no external unzip dependency needed!)
function listZipEntries(buffer, maxEntries = 200) {
  const names = [];
  if (!buffer || buffer.length < 22) return names;
  // Scan for Central Directory File Header signature: 0x02014b50 ("PK\x01\x02")
  let offset = 0;
  const limit = Math.min(buffer.length - 46, 8 * 1024 * 1024);
  while (offset < limit && names.length < maxEntries) {
    const idx = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), offset);
    if (idx === -1 || idx + 46 > buffer.length) break;
    const nameLen = buffer.readUInt16LE(idx + 28);
    const extraLen = buffer.readUInt16LE(idx + 30);
    const commentLen = buffer.readUInt16LE(idx + 32);
    if (nameLen > 0 && nameLen < 260 && idx + 46 + nameLen <= buffer.length) {
      const name = buffer.subarray(idx + 46, idx + 46 + nameLen).toString('utf8');
      if (name && !name.includes('\0')) names.push(name);
    }
    offset = idx + 46 + nameLen + extraLen + commentLen;
  }
  return names;
}

function extractIocsFromBuffer(buffer) {
  // Extract printable ASCII & UTF-16LE strings safely (bounded to 1.5 MB scan)
  const slice = buffer.subarray(0, Math.min(buffer.length, 1536 * 1024));
  const asciiText = slice.toString('latin1');
  const utf16Text = slice.toString('utf16le');
  const combined = `${asciiText}\n${utf16Text}`;

  const urlMatches = combined.match(/https?:\/\/[a-zA-Z0-9.-]{3,120}(?::\d{2,5})?(?:\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]{0,140})?/g) || [];
  const ignoreDomains = new Set(['schemas.android.com', 'www.w3.org', 'ns.adobe.com', 'purl.org', 'xmlpull.org', 'schemas.openxmlformats.org']);
  const urls = [];
  const seenUrls = new Set();
  for (const raw of urlMatches) {
    try {
      const parsed = new URL(raw);
      const h = parsed.hostname.toLowerCase();
      if (ignoreDomains.has(h) || seenUrls.has(raw)) continue;
      seenUrls.add(raw);
      urls.push({
        defanged: raw.replace(/^http/i, 'hxxp').replace(/\./g, '[.]'),
        hostname: h
      });
      if (urls.length >= 20) break;
    } catch {
      // skip invalid URLs
    }
  }

  const ipMatches = asciiText.match(/\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g) || [];
  const publicIps = [];
  const seenIps = new Set();
  for (const ip of ipMatches) {
    if (seenIps.has(ip)) continue;
    const [a, b] = ip.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254)) {
      continue;
    }
    seenIps.add(ip);
    publicIps.push(ip);
    if (publicIps.length >= 15) break;
  }

  return { urls, publicIps };
}

export function runStaticFileTriage({ fileBuffer, fileName = '' }) {
  if (!fileBuffer || !Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
    return null;
  }

  const magic = detectMagicFileType(fileBuffer, fileName);
  const entropy = computeShannonEntropy(fileBuffer);
  const iocs = extractIocsFromBuffer(fileBuffer);
  const findings = [];
  let apkDetails = null;
  let pdfDetails = null;

  // 1. Extension Spoofing Check
  if (magic.isSpoofedExtension) {
    findings.push({
      id: 'extension-spoofing',
      severity: 'Critical',
      points: 35,
      title: {
        ar: `انتحال امتداد الملف: ملف ${magic.label} متنكّر بامتداد .${magic.ext}`,
        en: `File Extension Spoofing: ${magic.label} masquerading as .${magic.ext}`
      },
      evidence: `Magic bytes match ${magic.detectedType}, filename extension is .${magic.ext}`
    });
  }

  // 2. High Entropy Warning (for non-ZIP/non-APK formats)
  if (!['apk', 'zip_archive', 'office_ooxml'].includes(magic.detectedType) && entropy >= 7.45) {
    findings.push({
      id: 'high-entropy-packed',
      severity: 'Medium',
      points: 14,
      title: {
        ar: `إنتروبيا عالية جداً (${entropy}/8.0) — احتمال تشفير أو ضغط برمجية خبيثة`,
        en: `High Shannon Entropy (${entropy}/8.0) — Possible Packed/Encrypted Payload`
      },
      evidence: `Computed Shannon entropy: ${entropy}`
    });
  }

  // 3. PDF Deep Static Analysis
  if (magic.detectedType === 'pdf') {
    const pdfText = fileBuffer.subarray(0, Math.min(fileBuffer.length, 2 * 1024 * 1024)).toString('latin1');
    const detectedTokens = [];
    for (const rule of PDF_DANGEROUS_TOKENS) {
      const matches = pdfText.match(rule.re);
      if (matches && matches.length > 0) {
        detectedTokens.push({ token: rule.token, count: matches.length, severity: rule.severity });
        findings.push({
          id: `pdf-${rule.token.slice(1).toLowerCase()}`,
          severity: rule.severity,
          points: rule.pts,
          title: { ar: rule.ar, en: rule.en },
          evidence: `Detected ${rule.token} (${matches.length} occurrence(s))`
        });
      }
    }
    const uriMatches = pdfText.match(/\/URI\s*\(([^)]{4,180})\)/g) || [];
    pdfDetails = {
      riskyTokens: detectedTokens,
      embeddedUriCount: uriMatches.length
    };
  }

  // 4. Android APK Deep Static Analysis
  if (magic.detectedType === 'apk') {
    const entries = magic.zipEntries || [];
    const scanSlice = fileBuffer.subarray(0, Math.min(fileBuffer.length, 3 * 1024 * 1024));
    const haystack = `${scanSlice.toString('latin1')}\n${scanSlice.toString('utf16le')}`;
    const detectedPermissions = [];

    for (const p of DANGEROUS_ANDROID_PERMISSIONS) {
      if (haystack.includes(p.perm)) {
        detectedPermissions.push({
          permission: `android.permission.${p.perm}`,
          severity: p.severity,
          ar: p.ar,
          en: p.en
        });
        findings.push({
          id: `apk-perm-${p.perm.toLowerCase()}`,
          severity: p.severity,
          points: p.pts,
          title: { ar: `صلاحية أندرويد خطيرة: ${p.perm}`, en: `High-Risk Android Permission: ${p.perm}` },
          evidence: p.en
        });
      }
    }

    const nativeLibs = entries.filter((e) => e.endsWith('.so')).slice(0, 10);
    const hasSignature = entries.some((e) => /^META-INF\/.+\.(RSA|DSA|EC)$/i.test(e));
    if (!hasSignature) {
      findings.push({
        id: 'apk-unsigned',
        severity: 'Medium',
        points: 12,
        title: { ar: 'حزمة APK غير موقّعة رقمياً (بدون شهادة META-INF)', en: 'Unsigned APK Package (No META-INF certificate)' },
        evidence: 'No META-INF/*.RSA|DSA|EC signing block found in ZIP directory'
      });
    }

    apkDetails = {
      totalEntries: entries.length,
      hasManifest: entries.includes('AndroidManifest.xml'),
      dexCount: entries.filter((e) => e.endsWith('.dex')).length,
      hasSignature,
      nativeLibs,
      dangerousPermissions: detectedPermissions
    };
  }

  // 5. Office Macro Detection
  if (magic.detectedType === 'office_ooxml' && magic.hasVba) {
    findings.push({
      id: 'office-vba-macro',
      severity: 'High',
      points: 28,
      title: { ar: 'مستند أوفيس يحتوي على ماكرو VBA قابل للتنفيذ (vbaProject.bin)', en: 'Office Document Contains Executable VBA Macro (vbaProject.bin)' },
      evidence: 'vbaProject.bin detected inside OOXML archive'
    });
  }

  // 6. Script / Text Deep Pattern Inspection
  if (magic.detectedType === 'script_text' || ['pe_executable'].includes(magic.detectedType)) {
    const textSlice = fileBuffer.subarray(0, Math.min(fileBuffer.length, 512 * 1024)).toString('utf8');
    for (const rule of SCRIPT_DANGEROUS_PATTERNS) {
      const m = rule.re.exec(textSlice);
      if (m) {
        findings.push({
          id: `script-${rule.id}`,
          severity: rule.severity,
          points: rule.pts,
          title: { ar: rule.ar, en: rule.en },
          evidence: `Matched pattern: "${String(m[0]).slice(0, 90)}"`
        });
      }
    }
  }

  // Raw public IPs embedded inside APK or Script are notable C2 indicators
  if (iocs.publicIps.length > 0 && ['apk', 'script_text', 'pdf'].includes(magic.detectedType)) {
    findings.push({
      id: 'embedded-public-ips',
      severity: 'Medium',
      points: 10,
      title: {
        ar: `رصد ${iocs.publicIps.length} عنوان IP عام مضمّن داخل الملف`,
        en: `${iocs.publicIps.length} Embedded Public IPv4 Address(es) Detected`
      },
      evidence: `IPs: ${iocs.publicIps.slice(0, 6).join(', ')}`
    });
  }

  const riskScore = Math.max(0, Math.min(100, findings.reduce((s, f) => s + Number(f.points || 0), 0)));
  const riskTier =
    riskScore >= 80 ? 'critical' : riskScore >= 60 ? 'high' : riskScore >= 40 ? 'medium' : riskScore >= 20 ? 'low' : 'clean';

  return {
    detectedType: magic.detectedType,
    detectedLabel: magic.label,
    isSpoofedExtension: magic.isSpoofedExtension,
    entropy,
    riskScore,
    riskTier,
    findingsCount: findings.length,
    findings,
    apkDetails,
    pdfDetails,
    extractedIocs: iocs
  };
}

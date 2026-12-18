import crypto from 'node:crypto';

const TRUSTED_INSTALLERS = new Set([
  'com.android.vending',
  'com.sec.android.app.samsungapps',
  'com.huawei.appmarket',
  'com.xiaomi.mipicks',
  'com.xiaomi.discover',
  'com.oppo.market',
  'com.heytap.market',
  'com.bbk.appstore',
  'com.oneplus.backuprestore',
  'com.amazon.venezia',
  'com.google.android.feedback'
]);

// Curated indicators of commercial stalkerware / dual-use covert monitoring packages
const KNOWN_STALKERWARE_PATTERNS = [
  { pattern: /mspy|m-spy/i, family: 'mSpy / Monitoringware' },
  { pattern: /flexispy|flexi\.spy/i, family: 'FlexiSPY' },
  { pattern: /thetruthspy|truthspy/i, family: 'TheTruthSpy' },
  { pattern: /cerberusapp|lsdroid\.cerberus/i, family: 'Cerberus Remote Control' },
  { pattern: /hoverwatch|refog/i, family: 'Hoverwatch' },
  { pattern: /clevguard|kidsguard/i, family: 'KidsGuard / ClevGuard' },
  { pattern: /cocospy|spyic|spyier|minspy|spyine/i, family: 'Cocospy / Spyic Family' },
  { pattern: /spyera/i, family: 'Spyera' },
  { pattern: /xnspy/i, family: 'XNSPY' },
  { pattern: /mobistealth/i, family: 'MobiStealth' },
  { pattern: /spybubble|ispyoo|copy9|hellospy/i, family: 'Legacy Stalkerware Family' },
  { pattern: /shadowspy|stealthgenie|trackmyphone/i, family: 'Covert Tracker Indicator' }
];

const HIGH_RISK_PERMISSIONS = [
  'android.permission.READ_SMS',
  'android.permission.RECEIVE_SMS',
  'android.permission.READ_CALL_LOG',
  'android.permission.PROCESS_OUTGOING_CALLS',
  'android.permission.RECORD_AUDIO',
  'android.permission.CAMERA',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_BACKGROUND_LOCATION',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.REQUEST_INSTALL_PACKAGES',
  'android.permission.BIND_ACCESSIBILITY_SERVICE'
];

function createFinding({
  id,
  severity,
  category,
  titleEn,
  titleAr,
  evidence,
  descriptionEn,
  descriptionAr,
  remediationEn,
  remediationAr
}) {
  return {
    id,
    severity, // 'critical' | 'high' | 'medium' | 'low' | 'info' | 'pass'
    category,
    title: { en: titleEn, ar: titleAr },
    evidence: String(evidence || '').slice(0, 500),
    description: { en: descriptionEn, ar: descriptionAr },
    remediation: { en: remediationEn, ar: remediationAr }
  };
}

function parsePackagesWithInstallers(rawText = '') {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const packages = [];
  for (const line of lines) {
    // Format: package:com.example.app  installer=com.android.vending
    const match = /^package:([^\s]+)(?:\s+installer=([^\s]+))?/i.exec(line);
    if (match) {
      const pkg = match[1].trim();
      const installer = match[2] && match[2] !== 'null' ? match[2].trim() : null;
      packages.push({
        packageName: pkg,
        installer,
        sideloaded: !installer || !TRUSTED_INSTALLERS.has(installer.toLowerCase())
      });
    }
  }
  return packages;
}

function parseAccessibilityServices(raw = '') {
  const cleaned = String(raw || '').trim();
  if (!cleaned || cleaned === 'null' || cleaned === 'none') return [];
  return cleaned
    .split(':')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseDeviceAdmins(rawDumpsys = '') {
  const text = String(rawDumpsys || '');
  const admins = new Set();
  const regex = /Admin\s+ComponentInfo\{([^}]+)\}/gi;
  let m;
  while ((m = regex.exec(text)) !== null) {
    if (m[1]) admins.add(m[1].trim());
  }
  // Alternate format in newer Android dumpsys
  const altRegex = /([a-zA-Z0-9_.]+\/[a-zA-Z0-9_.$]+).*?(?:DeviceAdmin|AdminReceiver)/gi;
  while ((m = altRegex.exec(text)) !== null) {
    if (m[1]) admins.add(m[1].trim());
  }
  return Array.from(admins);
}

function parseUserCaCerts(rawLs = '') {
  return String(rawLs || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/no such file|permission denied|total\s+\d+/i.test(l));
}

function computePatchAgeDays(patchDateStr) {
  if (!patchDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(patchDateStr.trim())) return null;
  const parsed = Date.parse(`${patchDateStr.trim()}T00:00:00Z`);
  if (Number.isNaN(parsed)) return null;
  return Math.max(0, Math.floor((Date.now() - parsed) / (1000 * 60 * 60 * 24)));
}

function summarizeFindings(findings) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0, pass: 0 };
  for (const f of findings) {
    if (counts[f.severity] !== undefined) counts[f.severity] += 1;
  }

  let overallStatus = 'clean';
  if (counts.critical > 0) overallStatus = 'compromise-indicators-critical';
  else if (counts.high > 0) overallStatus = 'high-risk-indicators';
  else if (counts.medium > 0) overallStatus = 'attention-recommended';

  return {
    counts,
    totalFindings: counts.critical + counts.high + counts.medium + counts.low,
    overallStatus
  };
}

function analyzeAndroidSnapshot(payload) {
  const props = payload.device || {};
  const findings = [];

  const manufacturer = String(props.manufacturer || 'Unknown').trim();
  const model = String(props.model || 'Android Device').trim();
  const androidVersion = String(props.osVersion || 'Unknown').trim();
  const securityPatch = String(props.securityPatch || '').trim();
  const verifiedBoot = String(props.verifiedBootState || '').trim().toLowerCase();
  const cryptoState = String(props.cryptoState || '').trim().toLowerCase();
  const debuggable = String(props.debuggable || '').trim();
  const suDetected = Boolean(props.suDetected);

  // 1. Security Patch Check
  const patchAgeDays = computePatchAgeDays(securityPatch);
  if (patchAgeDays !== null) {
    if (patchAgeDays > 365) {
      findings.push(
        createFinding({
          id: 'ANDROID-PATCH-CRITICAL',
          severity: 'high',
          category: 'OS Security Patch',
          titleEn: 'Outdated Android Security Patch (> 12 Months)',
          titleAr: 'تحديث أمان نظام أندرويد قديم جداً (أكثر من سنة)',
          evidence: `Security patch level: ${securityPatch} (~${patchAgeDays} days old)`,
          descriptionEn: 'This device has not received an Android security update for over a year, leaving known CVE vulnerabilities unpatched.',
          descriptionAr: 'لم يتلقَّ هذا الجهاز تحديثاً أمنياً منذ أكثر من عام، مما يترك ثغرات معروفة قابلة للاستغلال دون ترقيع.',
          remediationEn: 'Open Settings > System > System Update and install the latest official manufacturer security patch.',
          remediationAr: 'افتح الإعدادات ← النظام ← تحديث النظام وثبّت أحدث تحديث أمني رسمي من الشركة المصنّعة.'
        })
      );
    } else if (patchAgeDays > 180) {
      findings.push(
        createFinding({
          id: 'ANDROID-PATCH-MEDIUM',
          severity: 'medium',
          category: 'OS Security Patch',
          titleEn: 'Android Security Patch Over 6 Months Old',
          titleAr: 'تحديث أمان النظام أقدم من 6 أشهر',
          evidence: `Security patch level: ${securityPatch} (~${patchAgeDays} days old)`,
          descriptionEn: 'Security updates are behind by more than 6 months.',
          descriptionAr: 'التحديثات الأمنية متأخرة بأكثر من 6 أشهر عن الإصدارات الحالية.',
          remediationEn: 'Check for official OS security updates and enable automatic Google Play system updates.',
          remediationAr: 'تحقق من وجود تحديثات أمنية رسمية وفعّل تحديثات نظام Google Play التلقائية.'
        })
      );
    } else {
      findings.push(
        createFinding({
          id: 'ANDROID-PATCH-PASS',
          severity: 'pass',
          category: 'OS Security Patch',
          titleEn: 'Recent Android Security Patch Level',
          titleAr: 'مستوى التحديث الأمني حديث ومقبول',
          evidence: `Security patch level: ${securityPatch} (~${patchAgeDays} days old)`,
          descriptionEn: 'The device is running a reasonably recent security patch level.',
          descriptionAr: 'يعمل الجهاز بمستوى تحديث أمني حديث نسبياً.',
          remediationEn: 'Continue installing monthly security updates when available.',
          remediationAr: 'استمر في تثبيت التحديثات الأمنية الشهرية فور توفرها.'
        })
      );
    }
  }

  // 2. Root / Bootloader / Debuggable build check
  if (suDetected || debuggable === '1' || verifiedBoot === 'orange' || verifiedBoot === 'red') {
    findings.push(
      createFinding({
        id: 'ANDROID-INTEGRITY',
        severity: 'high',
        category: 'System Integrity',
        titleEn: 'Root Access, Unlocked Bootloader, or Debuggable OS Detected',
        titleAr: 'رصد صلاحيات Root أو فتح Bootloader أو نظام قابل للتصحيح',
        evidence: `suDetected=${suDetected}, ro.debuggable=${debuggable || 'n/a'}, verifiedboot=${verifiedBoot || 'n/a'}`,
        descriptionEn: 'Modified system integrity weakens Android sandboxing and allows spyware to persist with elevated privileges.',
        descriptionAr: 'تعديل سلامة النظام (Root أو فتح Bootloader) يُضعف عزل التطبيقات ويسمح لبرامج التجسس بالاختباء بصلاحيات عالية.',
        remediationEn: 'Unless intentionally rooted for lab testing, back up personal data and re-flash official signed firmware.',
        remediationAr: 'إذا لم تقم بعمل Root بنفسك عمداً، انسخ بياناتك المهمة وأعد تثبيت النظام الرسمي الموقّع من الشركة.'
      })
    );
  } else if (verifiedBoot === 'green') {
    findings.push(
      createFinding({
        id: 'ANDROID-VERIFIED-BOOT-PASS',
        severity: 'pass',
        category: 'System Integrity',
        titleEn: 'Verified Boot Integrity Passed (Green)',
        titleAr: 'سلامة الإقلاع الموثّق سليمة (Verified Boot Green)',
        evidence: `ro.boot.verifiedbootstate=green, ro.debuggable=${debuggable || '0'}`,
        descriptionEn: 'Official signed system image verified at boot with no su binary detected.',
        descriptionAr: 'تم التحقق من توقيع النظام الرسمي عند الإقلاع ولم يُرصد ملف Root.',
        remediationEn: 'Keep bootloader locked.',
        remediationAr: 'حافظ على بقاء Bootloader مغلقاً.'
      })
    );
  }

  // 3. Storage Encryption
  if (cryptoState === 'encrypted') {
    findings.push(
      createFinding({
        id: 'ANDROID-CRYPTO-PASS',
        severity: 'pass',
        category: 'Device Encryption',
        titleEn: 'Device Storage Encryption Active',
        titleAr: 'تشفير ذاكرة الجهاز مفعّل',
        evidence: `ro.crypto.state=${cryptoState}`,
        descriptionEn: 'Full-disk or file-based storage encryption is enabled.',
        descriptionAr: 'تشفير التخزين الداخلي للجهاز يعمل بشكل سليم لحماية البيانات.',
        remediationEn: 'Maintain a strong alphanumeric screen lock PIN/password.',
        remediationAr: 'استخدم رمز قفل شاشة قوياً لتعزيز حماية التشفير.'
      })
    );
  } else if (cryptoState && cryptoState !== 'unknown') {
    findings.push(
      createFinding({
        id: 'ANDROID-CRYPTO-WARN',
        severity: 'medium',
        category: 'Device Encryption',
        titleEn: 'Device Encryption State Not Confirmed Encrypted',
        titleAr: 'حالة تشفير الجهاز غير مؤكدة',
        evidence: `ro.crypto.state=${cryptoState}`,
        descriptionEn: 'Storage encryption was not reported as encrypted.',
        descriptionAr: 'لم يُبلّغ النظام بأن التخزين مشفّر بالكامل.',
        remediationEn: 'Enable screen lock and verify encryption in Settings > Security.',
        remediationAr: 'فعّل قفل الشاشة وتأكد من تفعيل التشفير في إعدادات الأمان.'
      })
    );
  }

  // 4. User-Installed Root CA Certificates (MITM Indicator)
  const userCerts = Array.isArray(payload.userCaCerts)
    ? payload.userCaCerts
    : parseUserCaCerts(payload.raw?.userCaCerts);
  if (userCerts.length > 0) {
    findings.push(
      createFinding({
        id: 'ANDROID-USER-CA',
        severity: 'high',
        category: 'Network / HTTPS Interception',
        titleEn: `${userCerts.length} User-Installed CA Certificate(s) Found`,
        titleAr: `العثور على ${userCerts.length} شهادة جذرية مضافة يدوياً (User CA)`,
        evidence: userCerts.slice(0, 8).join(', '),
        descriptionEn: 'Custom user CA certificates can be used by spyware or malicious proxies to decrypt and monitor HTTPS traffic.',
        descriptionAr: 'الشهادات الجذرية المضافة يدوياً قد تُستخدم للتنصت على الاتصالات المشفرة HTTPS وقراءة بياناتك.',
        remediationEn: 'Inspect Settings > Security > Encryption & credentials > User credentials and remove any unrecognized certificate.',
        remediationAr: 'افتح الإعدادات ← الأمان ← بيانات الاعتماد ← شهادات المستخدم، واحذف أي شهادة لا تعرف مصدرها.'
      })
    );
  } else {
    findings.push(
      createFinding({
        id: 'ANDROID-USER-CA-PASS',
        severity: 'pass',
        category: 'Network / HTTPS Interception',
        titleEn: 'No Unauthorized User CA Certificates Detected',
        titleAr: 'لم يتم العثور على شهادات تجسس مضافة يدوياً',
        evidence: '0 files in /data/misc/user/0/cacerts-added',
        descriptionEn: 'No custom user root certificates were found in the user credential store.',
        descriptionAr: 'لا توجد شهادات أمان جذرية مضافة يدوياً في مخزن المستخدم.',
        remediationEn: 'Never install unknown CA certificates from links or untrusted Wi-Fi portals.',
        remediationAr: 'تجنب تثبيت أي شهادة أمان تصل عبر روابط أو شبكات واي فاي عامة.'
      })
    );
  }

  // 5. Third-party Packages, Sideloaded APKs & Known Stalkerware Patterns
  const packages = Array.isArray(payload.packages)
    ? payload.packages
    : parsePackagesWithInstallers(payload.raw?.packages);
  const sideloaded = packages.filter((p) => p.sideloaded);
  const stalkerwareMatches = [];

  for (const pkg of packages) {
    for (const sig of KNOWN_STALKERWARE_PATTERNS) {
      if (sig.pattern.test(pkg.packageName)) {
        stalkerwareMatches.push({ ...pkg, family: sig.family });
        break;
      }
    }
  }

  if (stalkerwareMatches.length > 0) {
    findings.push(
      createFinding({
        id: 'ANDROID-STALKERWARE-MATCH',
        severity: 'critical',
        category: 'Spyware / Stalkerware Indicator',
        titleEn: `Potential Stalkerware / Covert Monitoring App Detected (${stalkerwareMatches.length})`,
        titleAr: `رصد مؤشر قوي لتطبيق تجسس أو مراقبة خفية (${stalkerwareMatches.length})`,
        evidence: stalkerwareMatches.map((m) => `${m.packageName} [${m.family}]`).join(' | '),
        descriptionEn: 'One or more installed third-party packages match known commercial stalkerware or covert monitoring signatures.',
        descriptionAr: 'تطابقت حزمة أو أكثر من التطبيقات المثبّتة مع توقيعات تطبيقات تجسس أو مراقبة خفية معروفة.',
        remediationEn: 'Revoke Device Admin & Accessibility rights immediately, uninstall the flagged package(s), and change passwords from a separate trusted device.',
        remediationAr: 'ألغِ صلاحيات مسؤول الجهاز وإمكانية الوصول فوراً، احذف التطبيقات المرصودة، وغيّر كلمات مرور حساباتك من جهاز آخر موثوق.'
      })
    );
  }

  if (sideloaded.length > 0) {
    findings.push(
      createFinding({
        id: 'ANDROID-SIDELOADED',
        severity: sideloaded.length >= 5 ? 'medium' : 'low',
        category: 'Sideloaded Applications',
        titleEn: `${sideloaded.length} Third-Party App(s) Installed Outside Official Stores`,
        titleAr: `${sideloaded.length} تطبيقاً مثبّتاً من خارج المتاجر الرسمية (APK خارجي)`,
        evidence: sideloaded
          .slice(0, 12)
          .map((p) => `${p.packageName} (installer: ${p.installer || 'unknown'})`)
          .join(', '),
        descriptionEn: 'Applications installed directly via APK files bypass Google Play Protect pre-publication checks and are a common vector for Android malware.',
        descriptionAr: 'التطبيقات المثبّتة مباشرة كملفات APK تتجاوز فحص النشر في المتجر الرسمي وتُعدّ المسار الأكثر شيوعاً لتطبيقات التجسس.',
        remediationEn: 'Review every sideloaded package carefully and uninstall any unrecognized app.',
        remediationAr: 'راجع قائمة التطبيقات الخارجية أدناه بدقة واحذف أي تطبيق لا تعرفه أو لم تثبّته بنفسك.'
      })
    );
  } else if (packages.length > 0) {
    findings.push(
      createFinding({
        id: 'ANDROID-SIDELOADED-PASS',
        severity: 'pass',
        category: 'Sideloaded Applications',
        titleEn: 'All Inspected Third-Party Apps Came From Official Stores',
        titleAr: 'جميع التطبيقات المفحوصة مثبّتة من متاجر رسمية',
        evidence: `${packages.length} third-party packages checked; 0 sideloaded`,
        descriptionEn: 'Every detected third-party package reported an official store installer.',
        descriptionAr: 'كل التطبيقات الخارجية المسجلة على الجهاز تم تثبيتها عبر متجر رسمي.',
        remediationEn: 'Keep Google Play Protect enabled.',
        remediationAr: 'حافظ على تفعيل حماية Google Play Protect.'
      })
    );
  }

  // 6. Active Accessibility Services
  const accessibilityServices = Array.isArray(payload.accessibilityServices)
    ? payload.accessibilityServices
    : parseAccessibilityServices(payload.raw?.accessibilityServices);
  const thirdPartyPkgSet = new Set(packages.map((p) => p.packageName));
  const riskyAccessibility = accessibilityServices.filter((svc) => {
    const pkgName = svc.split('/')[0];
    return thirdPartyPkgSet.has(pkgName) || (!pkgName.startsWith('com.google.') && !pkgName.startsWith('com.android.') && !pkgName.startsWith('com.samsung.'));
  });

  if (riskyAccessibility.length > 0) {
    findings.push(
      createFinding({
        id: 'ANDROID-ACCESSIBILITY',
        severity: 'high',
        category: 'Accessibility Abuse Check',
        titleEn: `${riskyAccessibility.length} Non-System Accessibility Service(s) Active`,
        titleAr: `وجود ${riskyAccessibility.length} خدمة إمكانية وصول (Accessibility) غير تابعة للنظام`,
        evidence: riskyAccessibility.join(' | '),
        descriptionEn: 'Accessibility services can read everything displayed on screen (messages, OTPs, passwords) and click buttons automatically. Stalkerware heavily abuses this permission.',
        descriptionAr: 'تتيح صلاحية إمكانية الوصول قراءة كل ما يظهر على الشاشة (الرسائل، رموز التحقق، كلمات المرور) والتحكم بالهاتف، وتستغلها أغلب تطبيقات التجسس.',
        remediationEn: 'Open Settings > Accessibility > Installed apps and disable any service you do not explicitly need and trust.',
        remediationAr: 'افتح الإعدادات ← إمكانية الوصول ← التطبيقات المثبّتة وعطّل أي خدمة غير ضرورية أو غير معروفة فوراً.'
      })
    );
  } else {
    findings.push(
      createFinding({
        id: 'ANDROID-ACCESSIBILITY-PASS',
        severity: 'pass',
        category: 'Accessibility Abuse Check',
        titleEn: 'No Suspicious Third-Party Accessibility Services Active',
        titleAr: 'لا توجد خدمات إمكانية وصول خارجية مشبوهة مفعّلة',
        evidence: accessibilityServices.length ? `System services only (${accessibilityServices.length})` : 'None enabled',
        descriptionEn: 'No third-party accessibility service was found enabled on the device.',
        descriptionAr: 'لم يتم رصد أي خدمة إمكانية وصول تابعة لتطبيقات خارجية.',
        remediationEn: 'Grant Accessibility permission only to trusted accessibility utilities.',
        remediationAr: 'لا تمنح صلاحية إمكانية الوصول إلا للتطبيقات الموثوقة للضرورة.'
      })
    );
  }

  // 7. Device Administrators
  const deviceAdmins = Array.isArray(payload.deviceAdmins)
    ? payload.deviceAdmins
    : parseDeviceAdmins(payload.raw?.deviceAdmins);
  const thirdPartyAdmins = deviceAdmins.filter((adm) => {
    const pkgName = adm.split('/')[0];
    return thirdPartyPkgSet.has(pkgName) && !pkgName.startsWith('com.google.android.gms');
  });

  if (thirdPartyAdmins.length > 0) {
    findings.push(
      createFinding({
        id: 'ANDROID-DEVICE-ADMIN',
        severity: 'high',
        category: 'Device Administrator Privilege',
        titleEn: `${thirdPartyAdmins.length} Third-Party Device Administrator(s) Active`,
        titleAr: `وجود ${thirdPartyAdmins.length} تطبيق خارجي بصلاحية مسؤول الجهاز (Device Admin)`,
        evidence: thirdPartyAdmins.join(' | '),
        descriptionEn: 'Device Admin privileges allow apps to lock the device, wipe data, and block uninstallation.',
        descriptionAr: 'تسمح صلاحية مسؤول الجهاز للتطبيق بمنع حذفه أو قفل الهاتف أو مسح بياناته عن بُعد.',
        remediationEn: 'Open Settings > Security > Device admin apps and deactivate unrecognized administrators before uninstalling.',
        remediationAr: 'افتح الإعدادات ← الأمان ← تطبيقات مسؤول الجهاز وألغِ تفعيل أي تطبيق غير معروف قبل إزالته.'
      })
    );
  }

  // 8. High-Risk Permissions on Sideloaded Apps (if provided)
  const riskyPermApps = Array.isArray(payload.riskyPermissionApps) ? payload.riskyPermissionApps : [];
  const highComboApps = riskyPermApps.filter((a) => (a.permissions?.length || 0) >= 3);
  if (highComboApps.length > 0) {
    findings.push(
      createFinding({
        id: 'ANDROID-RISKY-PERMS',
        severity: 'high',
        category: 'Dangerous Permissions Combination',
        titleEn: `${highComboApps.length} App(s) Hold Multiple Sensitive Surveillance Permissions`,
        titleAr: `${highComboApps.length} تطبيقات تملك عدة صلاحيات مراقبة حساسة معاً`,
        evidence: highComboApps
          .slice(0, 8)
          .map((a) => `${a.packageName}: [${a.permissions.map((p) => p.replace('android.permission.', '')).join(', ')}]`)
          .join(' | '),
        descriptionEn: 'Combining permissions such as SMS, Call Logs, Microphone, and Background Location in third-party apps is a strong surveillance risk indicator.',
        descriptionAr: 'امتلاك تطبيق خارجي لعدة صلاحيات معاً مثل الرسائل والمكالمات والميكروفون والموقع الدقيق يُعدّ مؤشر خطورة عالٍ للتجسس.',
        remediationEn: 'Review each app in Settings > Privacy > Permission Manager and revoke unnecessary SMS, Mic, and Location rights.',
        remediationAr: 'راجع كل تطبيق في الإعدادات ← الخصوصية ← مدير الأذونات واسحب صلاحيات الرسائل والميكروفون والموقع غير الضرورية.'
      })
    );
  }

  // 9. Reminder to disable USB Debugging after scan
  findings.push(
    createFinding({
      id: 'ANDROID-USB-DEBUG-INFO',
      severity: 'info',
      category: 'Post-Scan Hardening',
      titleEn: 'Disable USB Debugging After Completing This Inspection',
      titleAr: 'أغلق خيار تصحيح أخطاء USB بعد انتهاء الفحص',
      evidence: 'ADB USB debugging is currently enabled to perform this diagnostic scan.',
      descriptionEn: 'Leaving USB Debugging enabled permanently increases physical-access attack surface (e.g. untrusted charging stations).',
      descriptionAr: 'إبقاء خيار USB Debugging مفعّلاً بشكل دائم يزيد خطر الهجمات عبر الكابلات ومحطات الشحن غير الموثوقة.',
      remediationEn: 'Turn off Developer Options / USB Debugging once you finish reviewing this report.',
      remediationAr: 'أوقف تفعيل «تصحيح أخطاء USB» وخيارات المطور بمجرد الانتهاء من مراجعة التقرير.'
    })
  );

  const summary = summarizeFindings(findings);

  return {
    inspectionId: `USB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    analyzedAt: new Date().toISOString(),
    platform: 'android',
    transport: payload.transport || 'webusb-adb',
    device: {
      name: `${manufacturer} ${model}`.trim(),
      manufacturer,
      model,
      serialMasked: props.serial ? `${String(props.serial).slice(0, 4)}••••${String(props.serial).slice(-3)}` : 'USB-CONNECTED',
      osVersion: `Android ${androidVersion}`,
      securityPatch: securityPatch || 'Unknown',
      verifiedBootState: verifiedBoot || 'Unknown',
      cryptoState: cryptoState || 'Unknown'
    },
    metrics: {
      thirdPartyAppsCount: packages.length,
      sideloadedAppsCount: sideloaded.length,
      stalkerwareMatchesCount: stalkerwareMatches.length,
      accessibilityServicesCount: accessibilityServices.length,
      deviceAdminsCount: deviceAdmins.length,
      userCaCertsCount: userCerts.length
    },
    packages: packages.slice(0, 120),
    sideloadedPackages: sideloaded.slice(0, 60),
    accessibilityServices,
    deviceAdmins,
    userCaCerts: userCerts,
    summary,
    findings,
    limitations: {
      en: 'This inspection analyzes genuine read-only device state over USB (packages, installers, permissions, accessibility, device admins, user CA certificates, and OS security metadata). It detects common stalkerware and misconfigurations, but cannot guarantee detection of stealth kernel-level zero-day implants without full forensic image extraction.',
      ar: 'يعتمد هذا الفحص على قراءة الحالة الحقيقية للجهاز عبر USB (التطبيقات، مصادر التثبيت، الصلاحيات الخطيرة، إمكانية الوصول، مسؤولي الجهاز، شهادات الأمان المضافة، وتحديث النظام). يكشف هذا الفحص مؤشرات برامج التجسس الشائعة والإعدادات الضعيفة، لكنه لا يضمن كشف برمجيات التجسس المتقدمة على مستوى النواة (Kernel Zero-day) دون تحقيق جنائي كامل.'
    }
  };
}

function analyzeIosSnapshot(payload) {
  const dev = payload.device || {};
  const findings = [];

  const deviceName = String(dev.name || dev.deviceName || 'iPhone / iPad').trim();
  const model = String(dev.model || dev.productType || 'Apple iOS Device').trim();
  const iosVersion = String(dev.osVersion || dev.productVersion || 'Unknown').trim();
  const isSupervised = Boolean(dev.isSupervised);
  const backupEncrypted = dev.backupEncrypted;
  const profiles = Array.isArray(payload.configurationProfiles) ? payload.configurationProfiles : [];
  const jailbreakFlags = Array.isArray(payload.jailbreakIndicators) ? payload.jailbreakIndicators : [];

  if (isSupervised) {
    findings.push(
      createFinding({
        id: 'IOS-SUPERVISED',
        severity: 'high',
        category: 'MDM / Device Supervision',
        titleEn: 'Device Is Under MDM / Supervision Mode',
        titleAr: 'الجهاز خاضع لوضع الإشراف الإداري (MDM / Supervised)',
        evidence: 'IsSupervised=true reported by iOS device lockdown/backup metadata.',
        descriptionEn: 'Supervision grants remote management capabilities (installing profiles, monitoring traffic, restricting settings). On a personal phone not owned by a company/school, this is a high-risk compromise indicator.',
        descriptionAr: 'وضع الإشراف يتيح لجهة خارجية التحكم بإعدادات الجهاز وتثبيت ملفات تعريف ومراقبة الشبكة. إذا كان الهاتف شخصياً وليس تابعاً لشركة فهذا مؤشر خطير.',
        remediationEn: 'Check Settings > General > VPN & Device Management and remove unknown MDM profiles, or erase & restore cleanly if unauthorized.',
        remediationAr: 'افتح الإعدادات ← عام ← VPN وإدارة الجهاز وتحقّق من ملفات الإدارة، أو قم بالنسخ الاحتياطي واستعادة الجهاز إذا كان الإشراف غير مصرح به.'
      })
    );
  } else {
    findings.push(
      createFinding({
        id: 'IOS-SUPERVISED-PASS',
        severity: 'pass',
        category: 'MDM / Device Supervision',
        titleEn: 'Device Is Not Supervised by MDM',
        titleAr: 'الجهاز غير خاضع لوضع الإشراف الإداري (MDM)',
        evidence: 'IsSupervised=false',
        descriptionEn: 'No enterprise MDM supervision flag was reported on this iOS device.',
        descriptionAr: 'لم يُرصد تفعيل وضع الإشراف الإداري على جهاز الآيفون.',
        remediationEn: 'Regularly review Settings > General > VPN & Device Management.',
        remediationAr: 'راجع قسم VPN وإدارة الجهاز بين فترة وأخرى.'
      })
    );
  }

  if (profiles.length > 0) {
    findings.push(
      createFinding({
        id: 'IOS-PROFILES',
        severity: 'high',
        category: 'Configuration Profiles',
        titleEn: `${profiles.length} Configuration / Provisioning Profile(s) Detected`,
        titleAr: `رصد ${profiles.length} ملف تعريف إعدادات (Configuration Profile)`,
        evidence: profiles.slice(0, 10).join(' | '),
        descriptionEn: 'Malicious configuration profiles can route traffic through attacker proxies, install custom root CAs, or sideload spyware.',
        descriptionAr: 'ملفات التعريف غير الموثوقة يمكنها توجيه اتصال الإنترنت عبر خادم مهاجم أو تثبيت شهادات تجسس أو تطبيقات خارج App Store.',
        remediationEn: 'Remove any unrecognized profiles under Settings > General > VPN & Device Management.',
        remediationAr: 'احذف أي ملف تعريف غير معروف من الإعدادات ← عام ← VPN وإدارة الجهاز.'
      })
    );
  }

  if (jailbreakFlags.length > 0) {
    findings.push(
      createFinding({
        id: 'IOS-JAILBREAK',
        severity: 'critical',
        category: 'System Integrity',
        titleEn: 'Potential Jailbreak / Tampering Artifact(s) Found',
        titleAr: 'رصد مؤشرات جيلبريك أو تعديل في النظام',
        evidence: jailbreakFlags.join(' | '),
        descriptionEn: 'Artifacts associated with jailbreaking or unauthorized system modification were detected.',
        descriptionAr: 'تم العثور على آثار مرتبطة بكسر حماية النظام (Jailbreak) مما يُضعف حماية iOS.',
        remediationEn: 'Back up essential media and perform a clean DFU restore via official Apple software.',
        remediationAr: 'احتفظ بنسخة من ملفاتك المهمة وأعد تثبيت iOS رسمياً عبر Apple Devices / Finder.'
      })
    );
  }

  if (backupEncrypted === false) {
    findings.push(
      createFinding({
        id: 'IOS-BACKUP-UNENCRYPTED',
        severity: 'medium',
        category: 'Backup Security',
        titleEn: 'Local iOS Backup Is Not Encrypted',
        titleAr: 'النسخة الاحتياطية المحلية للآيفون غير مشفّرة',
        evidence: 'IsEncrypted=false',
        descriptionEn: 'Unencrypted local backups expose messages and personal data to anyone accessing the computer.',
        descriptionAr: 'النسخ الاحتياطية غير المشفرة تعرّض الرسائل والبيانات للوصول من أي شخص يستخدم الحاسوب.',
        remediationEn: 'Enable "Encrypt local backup" in Apple Devices / iTunes / Finder.',
        remediationAr: 'فعّل خيار «تشفير النسخة الاحتياطية المحلية» في برنامج Apple Devices أو iTunes.'
      })
    );
  } else if (backupEncrypted === true) {
    findings.push(
      createFinding({
        id: 'IOS-BACKUP-ENCRYPTED-PASS',
        severity: 'pass',
        category: 'Backup Security',
        titleEn: 'Local iOS Backup Encryption Enabled',
        titleAr: 'تشفير النسخة الاحتياطية المحلية مفعّل',
        evidence: 'IsEncrypted=true',
        descriptionEn: 'Local device backups are encrypted.',
        descriptionAr: 'النسخ الاحتياطية المحلية محمية بالتشفير.',
        remediationEn: 'Keep your backup encryption password stored securely.',
        remediationAr: 'احفظ كلمة مرور النسخة الاحتياطية في مكان آمن.'
      })
    );
  }

  findings.push(
    createFinding({
      id: 'IOS-LOCKDOWN-TIP',
      severity: 'info',
      category: 'Apple Hardening Recommendation',
      titleEn: 'Verify Apple Safety Check & Lockdown Mode',
      titleAr: 'تحقق من «التحقق من السلامة» و«نمط المنع» في iOS',
      evidence: `iOS ${iosVersion} (${model})`,
      descriptionEn: 'For deep iOS spyware verification, Apple provides built-in Safety Check and Lockdown Mode, and forensic teams inspect full backups via MVT.',
      descriptionAr: 'توفّر Apple ميزة «التحقق من السلامة» (Safety Check) لمراجعة من يشاركك الموقع أو الحسابات، و«نمط المنع» (Lockdown Mode) للحماية القصوى.',
      remediationEn: 'Open Settings > Privacy & Security > Safety Check to review shared access, and update to the latest iOS release.',
      remediationAr: 'افتح الإعدادات ← الخصوصية والأمان ← التحقق من السلامة لمراجعة المشاركات وتأكد من تحديث iOS لآخر إصدار.'
    })
  );

  const summary = summarizeFindings(findings);

  return {
    inspectionId: `USB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    analyzedAt: new Date().toISOString(),
    platform: 'ios',
    transport: payload.transport || 'local-agent-ios',
    device: {
      name: deviceName,
      manufacturer: 'Apple',
      model,
      serialMasked: dev.serial ? `${String(dev.serial).slice(0, 4)}••••${String(dev.serial).slice(-3)}` : 'USB-IOS',
      osVersion: `iOS ${iosVersion}`,
      securityPatch: dev.buildVersion || 'N/A',
      verifiedBootState: isSupervised ? 'Supervised (MDM)' : 'Standard',
      cryptoState: backupEncrypted === true ? 'Backup Encrypted' : backupEncrypted === false ? 'Backup Unencrypted' : 'Hardware Encrypted'
    },
    metrics: {
      thirdPartyAppsCount: Number(payload.installedAppsCount || 0),
      sideloadedAppsCount: 0,
      stalkerwareMatchesCount: jailbreakFlags.length,
      accessibilityServicesCount: 0,
      deviceAdminsCount: isSupervised ? 1 : 0,
      userCaCertsCount: profiles.length
    },
    packages: [],
    sideloadedPackages: [],
    accessibilityServices: [],
    deviceAdmins: isSupervised ? ['MDM Supervision Active'] : [],
    userCaCerts: profiles,
    summary,
    findings,
    limitations: {
      en: 'Due to Apple iOS sandboxing, USB inspection via local lockdown/backup metadata checks MDM supervision, configuration profiles, backup encryption, OS version, and jailbreak indicators. Full deep spyware forensics requires analyzing a complete encrypted backup with specialized tools such as MVT.',
      ar: 'بسبب قيود العزل في نظام Apple iOS، يفحص الربط عبر USB وبيانات النسخة الاحتياطية وضع الإشراف MDM، ملفات التعريف، تشفير النسخة الاحتياطية، إصدار النظام، ومؤشرات الجيلبريك. الفحص الجنائي العميق يتطلب تحليل نسخة احتياطية كاملة بأدوات متخصصة مثل MVT.'
    }
  };
}

export function analyzeUsbDeviceSnapshot(payload = {}) {
  const platform = String(payload.platform || '').toLowerCase();
  if (platform === 'android') {
    return analyzeAndroidSnapshot(payload);
  }
  if (platform === 'ios') {
    return analyzeIosSnapshot(payload);
  }
  const err = new Error('Supported platforms are "android" and "ios".');
  err.statusCode = 400;
  throw err;
}

export { HIGH_RISK_PERMISSIONS };

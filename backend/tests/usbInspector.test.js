import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeUsbDeviceSnapshot } from '../src/services/usbInspector.js';
import { generateUsbInspectionPdf } from '../src/services/pdfReport.js';

test('USB Inspector flags Android spyware indicators, accessibility abuse, and user CA certs accurately', async () => {
  const report = analyzeUsbDeviceSnapshot({
    platform: 'android',
    transport: 'webusb-adb',
    device: {
      serial: 'R58N1234567',
      manufacturer: 'Samsung',
      model: 'SM-S918B',
      osVersion: '14',
      securityPatch: '2024-01-05',
      verifiedBootState: 'green',
      cryptoState: 'encrypted',
      debuggable: '0',
      suDetected: false
    },
    raw: {
      packages: [
        'package:com.whatsapp installer=com.android.vending',
        'package:com.covert.mspy.agent installer=null',
        'package:com.unknown.sideload installer=com.google.android.packageinstaller'
      ].join('\n'),
      accessibilityServices: 'com.covert.mspy.agent/.SpyAccessibilityService',
      deviceAdmins: 'Admin ComponentInfo{com.covert.mspy.agent/.AdminReceiver}',
      userCaCerts: '9a5ba575.0\n'
    },
    riskyPermissionApps: [
      {
        packageName: 'com.covert.mspy.agent',
        permissions: [
          'android.permission.READ_SMS',
          'android.permission.RECORD_AUDIO',
          'android.permission.ACCESS_FINE_LOCATION'
        ]
      }
    ]
  });

  assert.equal(report.platform, 'android');
  assert.equal(report.device.name, 'Samsung SM-S918B');
  assert.equal(report.metrics.thirdPartyAppsCount, 3);
  assert.equal(report.metrics.sideloadedAppsCount, 2);
  assert.equal(report.metrics.stalkerwareMatchesCount, 1);
  assert.equal(report.metrics.userCaCertsCount, 1);
  assert.equal(report.summary.overallStatus, 'compromise-indicators-critical');

  const pdfBuf = await generateUsbInspectionPdf(report);
  assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
});

test('USB Inspector analyzes iOS supervision, profiles, and unencrypted backup cleanly', () => {
  const report = analyzeUsbDeviceSnapshot({
    platform: 'ios',
    transport: 'local-agent-ios-backup',
    device: {
      name: 'Muhaimin iPhone',
      model: 'iPhone15,3',
      osVersion: '17.6',
      buildVersion: '21G80',
      isSupervised: true,
      backupEncrypted: false
    },
    configurationProfiles: ['Unknown Enterprise Profile'],
    jailbreakIndicators: []
  });

  assert.equal(report.platform, 'ios');
  assert.equal(report.summary.overallStatus, 'high-risk-indicators');
  assert.ok(report.findings.some((f) => f.id === 'IOS-SUPERVISED'));
  assert.ok(report.findings.some((f) => f.id === 'IOS-PROFILES'));
  assert.ok(report.findings.some((f) => f.id === 'IOS-BACKUP-UNENCRYPTED'));
});

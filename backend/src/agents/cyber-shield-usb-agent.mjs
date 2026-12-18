#!/usr/bin/env node
/**
 * CYBER SHIELD AI — Local USB Security Agent (Read-Only)
 * Supports:
 *  - Android devices over USB via local ADB (adb.exe / adb)
 *  - iPhone / iPad over USB via libimobiledevice (idevice_id / ideviceinfo)
 *    AND local Apple Devices / iTunes Backup metadata inspection.
 *
 * Security Guarantees:
 *  - Binds strictly to 127.0.0.1:47821 (loopback only, never exposed on LAN/Internet).
 *  - Read-only inspection commands only (zero writes, zero wipes, zero installs).
 *  - Never fabricates devices or findings.
 */

import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.USB_AGENT_PORT) || 47821;
const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/[a-z0-9-]+\.onrender\.com$/i,
  /^http:\/\/localhost(:\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/i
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

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));
}

function sendJson(req, res, statusCode, payload) {
  const origin = req.headers.origin || '';
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.writeHead(statusCode);
  res.end(JSON.stringify(payload));
}

async function runCmd(bin, args = [], timeout = 12000) {
  try {
    const { stdout, stderr } = await execFileAsync(bin, args, {
      timeout,
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true
    });
    return { ok: true, stdout: String(stdout || ''), stderr: String(stderr || '') };
  } catch (err) {
    return {
      ok: false,
      code: err.code,
      stdout: String(err.stdout || ''),
      stderr: String(err.stderr || err.message || '')
    };
  }
}

function getIosBackupDirectories() {
  const dirs = [];
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || '';
    const userProfile = process.env.USERPROFILE || os.homedir();
    dirs.push(path.join(appData, 'Apple Computer', 'MobileSync', 'Backup'));
    dirs.push(path.join(userProfile, 'Apple', 'MobileSync', 'Backup'));
  } else if (process.platform === 'darwin') {
    dirs.push(path.join(os.homedir(), 'Library', 'Application Support', 'MobileSync', 'Backup'));
  }
  return dirs.filter((d) => d && fs.existsSync(d));
}

function extractPlistString(xml, key) {
  const re = new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`, 'i');
  const m = re.exec(xml);
  return m ? m[1].trim() : null;
}

function extractPlistBool(xml, key) {
  const re = new RegExp(`<key>${key}</key>\\s*<(true|false)\\s*/>`, 'i');
  const m = re.exec(xml);
  return m ? m[1].toLowerCase() === 'true' : null;
}

function listIosLocalBackups() {
  const backups = [];
  for (const baseDir of getIosBackupDirectories()) {
    try {
      const entries = fs.readdirSync(baseDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const folder = path.join(baseDir, entry.name);
        const infoPath = path.join(folder, 'Info.plist');
        const manifestPath = path.join(folder, 'Manifest.plist');
        if (!fs.existsSync(infoPath)) continue;
        const infoXml = fs.readFileSync(infoPath, 'utf8');
        const manifestXml = fs.existsSync(manifestPath) ? fs.readFileSync(manifestPath, 'utf8') : '';
        const deviceName = extractPlistString(infoXml, 'Device Name') || 'Apple iPhone Backup';
        const productType = extractPlistString(infoXml, 'Product Type') || 'iPhone';
        const productVersion = extractPlistString(infoXml, 'Product Version') || 'Unknown';
        const buildVersion = extractPlistString(infoXml, 'Build Version') || '';
        const encrypted = extractPlistBool(manifestXml, 'IsEncrypted');
        const supervised = extractPlistBool(manifestXml, 'IsSupervised') || false;
        backups.push({
          id: `ios-backup:${entry.name}`,
          platform: 'ios',
          source: 'ios-backup',
          name: `${deviceName} (Local Backup)`,
          model: productType,
          osVersion: productVersion,
          buildVersion,
          serial: entry.name,
          status: 'ready',
          backupEncrypted: encrypted,
          isSupervised: supervised,
          backupPath: folder
        });
      }
    } catch {
      // Ignore unreadable directories
    }
  }
  return backups;
}

function resolveAdbBinary() {
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || '';
    const candidates = [
      path.join(localApp, 'Programs', 'platform-tools', 'adb.exe'),
      path.join(localApp, 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
      'C:\\platform-tools\\adb.exe'
    ];
    for (const c of candidates) {
      if (c && fs.existsSync(c)) return c;
    }
  }
  return 'adb';
}

const ADB_BIN = resolveAdbBinary();

async function detectCapabilities() {
  const [adbRes, iosIdRes] = await Promise.all([runCmd(ADB_BIN, ['version'], 4000), runCmd('idevice_id', ['-v'], 4000)]);
  const iosBackups = listIosLocalBackups();
  return {
    adb: adbRes.ok,
    ideviceinfo: iosIdRes.ok,
    iosBackupsCount: iosBackups.length
  };
}

async function listWindowsMtpPhones() {
  if (process.platform !== 'win32') return [];
  const psCmd =
    "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-PnpDevice -PresentOnly -Class WPD -ErrorAction SilentlyContinue | Select-Object FriendlyName, InstanceId | ConvertTo-Json -Compress";
  const r = await runCmd('powershell.exe', ['-NoProfile', '-Command', psCmd], 5000);
  if (!r.ok || !r.stdout.trim()) return [];
  try {
    const parsed = JSON.parse(r.stdout.trim());
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    return arr
      .filter((d) => d && d.FriendlyName)
      .map((d) => ({
        name: String(d.FriendlyName).trim(),
        instanceId: String(d.InstanceId || '')
      }));
  } catch {
    return [];
  }
}

async function listAllDevices() {
  const devices = [];

  // 1. Android devices via local ADB
  const adbRes = await runCmd(ADB_BIN, ['devices', '-l'], 6000);
  if (adbRes.ok) {
    const lines = adbRes.stdout.split(/\r?\n/).slice(1);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      const parts = line.split(/\s+/);
      const serial = parts[0];
      const state = parts[1];
      if (!serial || !state) continue;
      const modelMatch = /model:([^\s]+)/i.exec(line);
      const deviceMatch = /device:([^\s]+)/i.exec(line);
      const modelName = (modelMatch?.[1] || deviceMatch?.[1] || 'Android Device').replace(/_/g, ' ');
      devices.push({
        id: `android:${serial}`,
        serial,
        platform: 'android',
        source: 'local-adb',
        name: modelName,
        model: modelName,
        status: state === 'device' ? 'ready' : state // 'unauthorized' | 'offline' | 'ready'
      });
    }
  }

  // 1b. If no ADB Android devices are seen yet, detect MTP-connected Windows phones so user sees their phone name + guidance
  if (devices.filter((d) => d.platform === 'android').length === 0) {
    const mtpPhones = await listWindowsMtpPhones();
    for (const p of mtpPhones) {
      const isApple = /iphone|ipad|apple/i.test(p.name) || /VID_05AC/i.test(p.instanceId);
      devices.push({
        id: `mtp:${p.instanceId}`,
        serial: p.instanceId,
        platform: isApple ? 'ios' : 'android',
        source: 'usb-mtp-only',
        name: p.name,
        model: p.name,
        status: isApple ? 'needs-ios-trust-or-backup' : 'enable-usb-debugging'
      });
    }
  }

  // 2. iOS devices via libimobiledevice (if installed)
  const iosList = await runCmd('idevice_id', ['-l'], 5000);
  if (iosList.ok) {
    const udids = iosList.stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const udid of udids) {
      const infoRes = await runCmd('ideviceinfo', ['-u', udid], 6000);
      const infoText = infoRes.stdout || '';
      const getVal = (key) => {
        const m = new RegExp(`^${key}:\\s*(.+)$`, 'mi').exec(infoText);
        return m ? m[1].trim() : null;
      };
      devices.push({
        id: `ios-usb:${udid}`,
        serial: udid,
        platform: 'ios',
        source: 'local-libimobiledevice',
        name: getVal('DeviceName') || 'Apple iPhone',
        model: getVal('ProductType') || 'iPhone',
        osVersion: getVal('ProductVersion') || 'Unknown',
        status: infoRes.ok ? 'ready' : 'locked'
      });
    }
  }

  // 3. Local iOS Backups (if present on PC)
  for (const b of listIosLocalBackups()) {
    devices.push(b);
  }

  return devices;
}

async function inspectAndroidDevice(serial) {
  const shell = async (cmd) => {
    const r = await runCmd(ADB_BIN, ['-s', serial, 'shell', cmd], 15000);
    return r.ok ? r.stdout.trim() : '';
  };

  const [
    manufacturer,
    model,
    osVersion,
    securityPatch,
    verifiedBootState,
    cryptoState,
    debuggable,
    suCheck,
    packagesRaw,
    accessibilityRaw,
    deviceAdminsRaw,
    userCaCertsRaw
  ] = await Promise.all([
    shell('getprop ro.product.manufacturer'),
    shell('getprop ro.product.model'),
    shell('getprop ro.build.version.release'),
    shell('getprop ro.build.version.security_patch'),
    shell('getprop ro.boot.verifiedbootstate'),
    shell('getprop ro.crypto.state'),
    shell('getprop ro.debuggable'),
    shell('which su 2>/dev/null || true'),
    shell('pm list packages -3 -i'),
    shell('settings get secure enabled_accessibility_services'),
    shell('dumpsys device_policy'),
    shell('ls /data/misc/user/0/cacerts-added 2>/dev/null || true')
  ]);

  // Inspect runtime permissions on up to 12 sideloaded / third-party packages
  const pkgLines = packagesRaw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const candidatePkgs = [];
  for (const line of pkgLines) {
    const m = /^package:([^\s]+)(?:\s+installer=([^\s]+))?/i.exec(line);
    if (m) {
      const pkg = m[1];
      const installer = m[2] && m[2] !== 'null' ? m[2] : null;
      if (!installer || installer !== 'com.android.vending') {
        candidatePkgs.push(pkg);
      }
    }
  }

  const riskyPermissionApps = [];
  for (const pkg of candidatePkgs.slice(0, 12)) {
    const dump = await shell(`dumpsys package ${pkg}`);
    const granted = HIGH_RISK_PERMISSIONS.filter((perm) =>
      new RegExp(`${perm.replace(/\./g, '\\.')}:\\s*granted=true`, 'i').test(dump)
    );
    if (granted.length > 0) {
      riskyPermissionApps.push({ packageName: pkg, permissions: granted });
    }
  }

  return {
    platform: 'android',
    transport: 'local-agent-adb',
    device: {
      serial,
      manufacturer: manufacturer || 'Unknown',
      model: model || 'Android Device',
      osVersion: osVersion || 'Unknown',
      securityPatch,
      verifiedBootState,
      cryptoState,
      debuggable,
      suDetected: Boolean(suCheck && /\/su\b/.test(suCheck))
    },
    raw: {
      packages: packagesRaw,
      accessibilityServices: accessibilityRaw,
      deviceAdmins: deviceAdminsRaw,
      userCaCerts: userCaCertsRaw
    },
    riskyPermissionApps
  };
}

async function inspectIosUsbDevice(udid) {
  const infoRes = await runCmd('ideviceinfo', ['-u', udid], 8000);
  if (!infoRes.ok) {
    throw new Error('Could not read iPhone metadata. Unlock the iPhone and tap "Trust This Computer".');
  }
  const infoText = infoRes.stdout;
  const getVal = (key) => {
    const m = new RegExp(`^${key}:\\s*(.+)$`, 'mi').exec(infoText);
    return m ? m[1].trim() : '';
  };

  const backupInfo = await runCmd('ideviceinfo', ['-u', udid, '-q', 'com.apple.mobile.backup'], 5000);
  const encrypted = /WillEncrypt:\s*true/i.test(backupInfo.stdout || '');

  return {
    platform: 'ios',
    transport: 'local-agent-ios-usb',
    device: {
      serial: udid,
      name: getVal('DeviceName') || 'Apple iPhone',
      model: getVal('ProductType') || 'iPhone',
      osVersion: getVal('ProductVersion') || 'Unknown',
      buildVersion: getVal('BuildVersion') || '',
      isSupervised: /true/i.test(getVal('IsSupervised')),
      backupEncrypted: backupInfo.ok ? encrypted : null
    },
    configurationProfiles: [],
    jailbreakIndicators: []
  };
}

function inspectIosBackupById(backupId) {
  const backups = listIosLocalBackups();
  const target = backups.find((b) => b.id === backupId);
  if (!target) {
    throw new Error('Selected iOS backup directory was not found.');
  }
  const profiles = [];
  const jailbreakIndicators = [];
  try {
    const manifestPath = path.join(target.backupPath, 'Manifest.plist');
    if (fs.existsSync(manifestPath)) {
      const xml = fs.readFileSync(manifestPath, 'utf8');
      if (/cydia|sileo|zebra|checkra1n/i.test(xml)) {
        jailbreakIndicators.push('Jailbreak package manager reference in Manifest.plist');
      }
      if (/ConfigurationProfiles|MDM/i.test(xml)) {
        profiles.push('Configuration/MDM profile entry in Manifest.plist');
      }
    }
  } catch {
    // Ignore optional scan error
  }

  return {
    platform: 'ios',
    transport: 'local-agent-ios-backup',
    device: {
      serial: target.serial,
      name: target.name,
      model: target.model,
      osVersion: target.osVersion,
      buildVersion: target.buildVersion,
      isSupervised: target.isSupervised,
      backupEncrypted: target.backupEncrypted
    },
    configurationProfiles: profiles,
    jailbreakIndicators
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  if (origin && !isAllowedOrigin(origin)) {
    return sendJson(req, res, 403, { error: 'Origin not permitted by CYBER SHIELD AI Local USB Agent.' });
  }

  if (req.method === 'OPTIONS') {
    return sendJson(req, res, 204, {});
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  try {
    if (req.method === 'GET' && url.pathname === '/health') {
      const capabilities = await detectCapabilities();
      return sendJson(req, res, 200, {
        ok: true,
        agent: 'CYBER SHIELD AI Local USB Agent',
        version: '1.0.0',
        platform: process.platform,
        capabilities
      });
    }

    if (req.method === 'GET' && url.pathname === '/devices') {
      const [capabilities, devices] = await Promise.all([detectCapabilities(), listAllDevices()]);
      return sendJson(req, res, 200, { ok: true, capabilities, devices });
    }

    if (req.method === 'POST' && url.pathname === '/inspect') {
      const body = await readBody(req);
      const id = String(body.id || '');
      if (id.startsWith('android:')) {
        const serial = id.slice('android:'.length);
        const snapshot = await inspectAndroidDevice(serial);
        return sendJson(req, res, 200, { ok: true, snapshot });
      }
      if (id.startsWith('ios-usb:')) {
        const udid = id.slice('ios-usb:'.length);
        const snapshot = await inspectIosUsbDevice(udid);
        return sendJson(req, res, 200, { ok: true, snapshot });
      }
      if (id.startsWith('ios-backup:')) {
        const snapshot = inspectIosBackupById(id);
        return sendJson(req, res, 200, { ok: true, snapshot });
      }
      return sendJson(req, res, 400, { error: 'Unsupported or missing device ID.' });
    }

    return sendJson(req, res, 404, { error: 'Endpoint not found.' });
  } catch (err) {
    return sendJson(req, res, 500, { error: err.message || 'USB inspection failed.' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n=============================================================`);
  console.log(` CYBER SHIELD AI — Local USB Security Agent v1.0.0`);
  console.log(` Listening strictly on: http://127.0.0.1:${PORT}`);
  console.log(` Connect your Android (USB Debugging) or iPhone (Trust PC)`);
  console.log(` Keep this window open while scanning from the website.`);
  console.log(`=============================================================\n`);
});

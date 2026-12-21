import React, { useMemo, useRef, useState } from 'react';
import {
  Usb,
  Smartphone,
  ShieldAlert,
  ShieldCheck,
  Laptop,
  Download,
  RefreshCw,
  Loader2,
  Play,
  FileDown,
  FileJson,
  AlertTriangle,
  CheckCircle2,
  Info,
  Unplug,
  Cpu,
  Terminal,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Package
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { downloadJsonReport } from '../utils/downloadReport';

const LOCAL_AGENT_URL = 'http://127.0.0.1:47821';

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

const SEVERITY_STYLES = {
  critical: {
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/45',
    border: 'border-rose-500/35',
    label: { en: 'CRITICAL', ar: 'حرج' }
  },
  high: {
    badge: 'bg-orange-500/20 text-orange-300 border-orange-500/45',
    border: 'border-orange-500/35',
    label: { en: 'HIGH', ar: 'مرتفع' }
  },
  medium: {
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/45',
    border: 'border-amber-500/30',
    label: { en: 'MEDIUM', ar: 'متوسط' }
  },
  low: {
    badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    border: 'border-sky-500/25',
    label: { en: 'LOW', ar: 'منخفض' }
  },
  info: {
    badge: 'bg-slate-500/20 text-slate-300 border-slate-400/35',
    border: 'border-slate-500/25',
    label: { en: 'INFO', ar: 'معلومة' }
  },
  pass: {
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    border: 'border-emerald-500/25',
    label: { en: 'VERIFIED PASS', ar: 'سليم' }
  }
};

export function UsbInspectorPage() {
  const { lang } = useApp();
  const [mode, setMode] = useState('webusb'); // 'webusb' | 'local-agent'
  const [showGuide, setShowGuide] = useState(false);

  // Clean Report Tab & Filter State
  const [activeReportTab, setActiveReportTab] = useState('findings'); // 'findings' | 'sideloaded' | 'scope'
  const [findingFilter, setFindingFilter] = useState('all'); // 'all' | 'risks' | 'safe'

  // WebUSB Direct State
  const webUsbSupported = useMemo(() => typeof navigator !== 'undefined' && 'usb' in navigator, []);
  const [usbDeviceInfo, setUsbDeviceInfo] = useState(null);
  const [webUsbConnecting, setWebUsbConnecting] = useState(false);
  const [webUsbError, setWebUsbError] = useState('');
  const adbRef = useRef(null);
  const usbDeviceRef = useRef(null);

  // Local Agent State
  const [agentOnline, setAgentOnline] = useState(false);
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentCapabilities, setAgentCapabilities] = useState(null);
  const [agentDevices, setAgentDevices] = useState([]);
  const [agentError, setAgentError] = useState('');

  // Shared Scan Progress & Report State
  const [scanning, setScanning] = useState(false);
  const [scanStageText, setScanStageText] = useState('');
  const [scanProgress, setScanProgress] = useState(0);
  const [report, setReport] = useState(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  const disconnectWebUsb = async () => {
    try {
      if (adbRef.current) {
        await adbRef.current.close();
      }
    } catch {
      // Ignore close errors
    } finally {
      adbRef.current = null;
      usbDeviceRef.current = null;
      setUsbDeviceInfo(null);
      setWebUsbError('');
    }
  };

  const handleConnectWebUsb = async () => {
    setWebUsbError('');
    setReport(null);
    if (!webUsbSupported) {
      setWebUsbError(
        lang === 'ar'
          ? 'هذا المتصفح لا يدعم WebUSB. استخدم Google Chrome أو Microsoft Edge على الحاسوب، أو انتقل إلى تبويب «الوكيل المحلي».'
          : 'This browser does not support WebUSB. Use Google Chrome or Microsoft Edge on desktop, or switch to the Local USB Agent tab.'
      );
      return;
    }

    setWebUsbConnecting(true);
    try {
      await disconnectWebUsb();
      const [{ Adb, AdbDaemonTransport }, { AdbDaemonWebUsbDeviceManager }, { default: AdbWebCredentialStore }] =
        await Promise.all([
          import('@yume-chan/adb'),
          import('@yume-chan/adb-daemon-webusb'),
          import('@yume-chan/adb-credential-web')
        ]);

      const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
      if (!manager) {
        throw new Error(lang === 'ar' ? 'واجهة WebUSB غير متاحة في هذا المتصفح.' : 'WebUSB manager unavailable.');
      }

      const device = await manager.requestDevice();
      if (!device) {
        setWebUsbConnecting(false);
        return;
      }

      usbDeviceRef.current = device;
      setUsbDeviceInfo({
        name: device.name || 'Android USB Device',
        serial: device.serial || 'USB',
        status: 'authorizing'
      });

      const connection = await device.connect();
      const credentialStore = new AdbWebCredentialStore('CYBER SHIELD AI');
      const transport = await AdbDaemonTransport.authenticate({
        serial: device.serial,
        connection,
        credentialStore
      });

      const adb = new Adb(transport);
      adbRef.current = adb;

      const shellText = async (cmd) => {
        try {
          const out = await adb.subprocess.noneProtocol.spawnWaitText(cmd);
          return String(out || '').trim();
        } catch {
          return '';
        }
      };

      const [manufacturer, model, androidVer] = await Promise.all([
        shellText('getprop ro.product.manufacturer'),
        shellText('getprop ro.product.model'),
        shellText('getprop ro.build.version.release')
      ]);

      setUsbDeviceInfo({
        name: `${manufacturer} ${model}`.trim() || device.name || 'Android Device',
        manufacturer: manufacturer || 'Android',
        model: model || device.name || 'USB Device',
        osVersion: androidVer ? `Android ${androidVer}` : 'Android',
        serial: device.serial || 'USB',
        status: 'connected'
      });
    } catch (err) {
      const msg = err?.message || String(err);
      if (/claim|busy|access denied|unable to claim/i.test(msg)) {
        setWebUsbError(
          lang === 'ar'
            ? 'منفذ USB محجوز حالياً ببرنامج آخر (مثل ADB على الويندوز). أوقف adb عبر الأمر (adb kill-server) أو استخدم تبويب «الوكيل المحلي».'
            : 'USB interface is currently claimed by another program (such as local adb). Run "adb kill-server" or switch to the Local USB Agent tab.'
        );
      } else if (/no device selected/i.test(msg)) {
        setWebUsbError('');
      } else {
        setWebUsbError(
          lang === 'ar'
            ? `تعذر الاتصال بالجهاز: ${msg}. تأكد من تفعيل USB Debugging والضغط على «السماح / Allow» على شاشة الهاتف.`
            : `Connection failed: ${msg}. Make sure USB Debugging is enabled and tap "Allow" on the phone screen.`
        );
      }
      setUsbDeviceInfo(null);
    } finally {
      setWebUsbConnecting(false);
    }
  };

  const handleRunWebUsbScan = async () => {
    if (!adbRef.current) return;
    setWebUsbError('');
    setReport(null);
    setScanning(true);
    setScanProgress(10);

    const adb = adbRef.current;
    const shell = async (cmd) => {
      try {
        const out = await adb.subprocess.noneProtocol.spawnWaitText(cmd);
        return String(out || '').trim();
      } catch {
        return '';
      }
    };

    try {
      setScanStageText(lang === 'ar' ? '1/6 قراءة هوية الجهاز ومستوى التحديث الأمني...' : '1/6 Reading device identity & OS security patch...');
      const [manufacturer, model, osVersion, securityPatch] = await Promise.all([
        shell('getprop ro.product.manufacturer'),
        shell('getprop ro.product.model'),
        shell('getprop ro.build.version.release'),
        shell('getprop ro.build.version.security_patch')
      ]);
      setScanProgress(25);

      setScanStageText(lang === 'ar' ? '2/6 فحص سلامة الإقلاع والتشفير ومؤشرات Root...' : '2/6 Checking verified boot, encryption & root indicators...');
      const [verifiedBootState, cryptoState, debuggable, suCheck] = await Promise.all([
        shell('getprop ro.boot.verifiedbootstate'),
        shell('getprop ro.crypto.state'),
        shell('getprop ro.debuggable'),
        shell('which su 2>/dev/null || true')
      ]);
      setScanProgress(45);

      setScanStageText(lang === 'ar' ? '3/6 فحص التطبيقات المثبّتة ومصادر التثبيت (APK)...' : '3/6 Enumerating third-party & sideloaded packages...');
      const packagesRaw = await shell('pm list packages -3 -i');
      setScanProgress(60);

      setScanStageText(lang === 'ar' ? '4/6 تدقيق خدمات إمكانية الوصول ومسؤولي الجهاز وشهادات CA...' : '4/6 Auditing Accessibility services, Device Admins & User CAs...');
      const [accessibilityRaw, deviceAdminsRaw, userCaCertsRaw] = await Promise.all([
        shell('settings get secure enabled_accessibility_services'),
        shell('dumpsys device_policy'),
        shell('ls /data/misc/user/0/cacerts-added 2>/dev/null || true')
      ]);
      setScanProgress(78);

      setScanStageText(lang === 'ar' ? '5/6 فحص الصلاحيات الخطيرة للتطبيقات الخارجية...' : '5/6 Inspecting sensitive surveillance permissions...');
      const pkgLines = packagesRaw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const nonPlayPkgs = [];
      for (const line of pkgLines) {
        const m = /^package:([^\s]+)(?:\s+installer=([^\s]+))?/i.exec(line);
        if (m && m[2] !== 'com.android.vending') {
          nonPlayPkgs.push(m[1]);
        }
      }

      const riskyPermissionApps = [];
      for (const pkg of nonPlayPkgs.slice(0, 10)) {
        const dump = await shell(`dumpsys package ${pkg}`);
        const granted = HIGH_RISK_PERMISSIONS.filter((perm) =>
          new RegExp(`${perm.replace(/\./g, '\\.')}:\\s*granted=true`, 'i').test(dump)
        );
        if (granted.length > 0) {
          riskyPermissionApps.push({ packageName: pkg, permissions: granted });
        }
      }
      setScanProgress(92);

      setScanStageText(lang === 'ar' ? '6/6 تحليل مؤشرات الاختراق وتوليد التقرير الأمني...' : '6/6 Analyzing compromise indicators & generating report...');
      const res = await fetch('/api/usb-inspector/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'android',
          transport: 'webusb-adb',
          device: {
            serial: usbDeviceInfo?.serial || 'USB',
            manufacturer,
            model,
            osVersion,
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
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analysis failed.');

      setScanProgress(100);
      setReport(data);
      setActiveReportTab('findings');
      setFindingFilter('all');
    } catch (err) {
      setWebUsbError(err.message || 'Scan failed.');
    } finally {
      setScanning(false);
    }
  };

  // Mode 2: Local USB Security Agent (Android ADB + iPhone iOS)
  const handleDetectLocalAgent = async () => {
    setAgentError('');
    setAgentLoading(true);
    try {
      const res = await fetch(`${LOCAL_AGENT_URL}/devices`, {
        signal: AbortSignal.timeout(6000)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Local agent returned an error.');
      setAgentOnline(true);
      setAgentCapabilities(data.capabilities || null);
      setAgentDevices(Array.isArray(data.devices) ? data.devices : []);
    } catch {
      setAgentOnline(false);
      setAgentDevices([]);
      setAgentCapabilities(null);
      setAgentError(
        lang === 'ar'
          ? 'لم يتم العثور على الوكيل المحلي يعمل على 127.0.0.1:47821. قم بتحميله وتشغيله على حاسوبك ثم اضغط «فحص الأجهزة المتصلة».'
          : 'Local USB Agent was not detected on 127.0.0.1:47821. Download and launch it on your PC, then click Detect Connected Devices.'
      );
    } finally {
      setAgentLoading(false);
    }
  };

  const handleInspectLocalDevice = async (dev) => {
    setAgentError('');
    setReport(null);
    setScanning(true);
    setScanProgress(25);
    setScanStageText(
      lang === 'ar'
        ? `جاري قراءة البيانات الأمنية الحقيقية من ${dev.name}...`
        : `Reading real security telemetry from ${dev.name}...`
    );

    try {
      const inspectRes = await fetch(`${LOCAL_AGENT_URL}/inspect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: dev.id })
      });
      const inspectData = await inspectRes.json();
      if (!inspectRes.ok || !inspectData.ok) {
        throw new Error(inspectData.error || 'Failed to read device via local agent.');
      }

      setScanProgress(75);
      setScanStageText(
        lang === 'ar'
          ? 'تحليل مؤشرات الاختراق والتطبيقات والصلاحيات عبر الخادم...'
          : 'Analyzing compromise indicators & generating security report...'
      );

      const analyzeRes = await fetch('/api/usb-inspector/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inspectData.snapshot)
      });
      const reportData = await analyzeRes.json();
      if (!analyzeRes.ok) throw new Error(reportData.error || 'Analysis failed.');

      setScanProgress(100);
      setReport(reportData);
      setActiveReportTab('findings');
      setFindingFilter('all');
    } catch (err) {
      setAgentError(err.message || 'Inspection failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!report) return;
    setPdfLoading(true);
    try {
      const res = await fetch('/api/usb-inspector/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report })
      });
      if (!res.ok) throw new Error('PDF export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CyberShieldAI-USB-Report-${report.inspectionId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      if (mode === 'webusb') setWebUsbError(err.message);
      else setAgentError(err.message);
    } finally {
      setPdfLoading(false);
    }
  };

  const postureBanner = useMemo(() => {
    if (!report) return null;
    const status = report.summary?.overallStatus;
    if (status === 'compromise-indicators-critical') {
      return {
        tone: 'border-rose-500/45 bg-rose-500/15 text-rose-200',
        title: lang === 'ar' ? 'تحذير حرج: تم رصد مؤشرات تجسس أو اختراق محتمل!' : 'CRITICAL ALERT: Compromise / Stalkerware Indicators Detected',
        icon: ShieldAlert
      };
    }
    if (status === 'high-risk-indicators') {
      return {
        tone: 'border-orange-500/45 bg-orange-500/15 text-orange-200',
        title: lang === 'ar' ? 'تنبيه مرتفع الخطورة: توجد صلاحيات أو إعدادات تستدعي المراجعة الفورية' : 'HIGH RISK: Security Indicators Require Immediate Review',
        icon: AlertTriangle
      };
    }
    if (status === 'attention-recommended') {
      return {
        tone: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
        title: lang === 'ar' ? 'ملاحظات أمنية متوسطة: يُنصح بتحديث النظام ومراجعة التطبيقات الخارجية' : 'ATTENTION RECOMMENDED: Moderate Security Findings Observed',
        icon: Info
      };
    }
    return {
      tone: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
      title: lang === 'ar' ? 'لم تُرصد مؤشرات اختراق واضحة ضمن نطاق فحص USB' : 'No Obvious Compromise Indicators Detected Within USB Scan Scope',
      icon: CheckCircle2
    };
  }, [report, lang]);

  const filteredFindings = useMemo(() => {
    const all = report?.findings || [];
    if (findingFilter === 'risks') return all.filter((f) => ['critical', 'high', 'medium'].includes(f.severity));
    if (findingFilter === 'safe') return all.filter((f) => ['pass', 'info', 'low'].includes(f.severity));
    return all;
  }, [report, findingFilter]);

  return (
    <div className="space-y-5">
      {/* Unified Executive Header & Segmented Mode Console */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/95 dark:bg-[#070B1E] dark:bg-gradient-to-b dark:from-[#0A1128] dark:to-[#050816] backdrop-blur-2xl shadow-xl overflow-hidden">
        {/* Header Bar */}
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-cyan-400/15 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
                <Usb className="w-6 h-6 text-cyan-400" />
                <span>{lang === 'ar' ? 'فاحص الأجهزة عبر USB' : 'USB Device Security Inspector'}</span>
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-500 dark:text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>LIVE HARDWARE SCAN</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              {lang === 'ar'
                ? 'فحص حقيقي لهواتف الأندرويد والآيفون عبر كابل USB لكشف برامج التجسس، الصلاحيات الخطيرة، وشهادات التنصت.'
                : 'Real read-only USB inspection for Android & iPhone devices checking stalkerware, surveillance permissions & rogue CAs.'}
            </p>
          </div>

          {/* Clean Compact Segmented Mode Switcher (Replaces 2 Huge Paragraph Cards!) */}
          <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-[#040715] border border-slate-200 dark:border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setMode('webusb')}
              className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                mode === 'webusb'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-cyan-400'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'مباشر WebUSB (أندرويد)' : 'Direct WebUSB'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('local-agent')}
              className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                mode === 'local-agent'
                  ? 'bg-gradient-to-r from-indigo-600 to-cyan-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-indigo-400'
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'الوكيل المحلي (أندرويد+آيفون)' : 'Local Agent (iOS+ADB)'}</span>
            </button>
          </div>
        </div>

        {/* Focused Primary Action Stage */}
        <div className="p-5 sm:p-6 space-y-4">
          {mode === 'webusb' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleConnectWebUsb}
                    disabled={webUsbConnecting || scanning}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold text-sm shadow-glow hover:brightness-110 disabled:opacity-55 transition-all"
                  >
                    {webUsbConnecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Usb className="w-4 h-4" />}
                    <span>
                      {webUsbConnecting
                        ? lang === 'ar'
                          ? 'بانتظار موافقة الهاتف...'
                          : 'Waiting for phone authorization...'
                        : lang === 'ar'
                          ? 'توصيل جهاز أندرويد عبر USB'
                          : 'Connect Android via USB'}
                    </span>
                  </button>

                  {usbDeviceInfo?.status === 'connected' && (
                    <>
                      <button
                        type="button"
                        onClick={handleRunWebUsbScan}
                        disabled={scanning}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg disabled:opacity-55 transition-all"
                      >
                        {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                        <span>{lang === 'ar' ? 'بدء الفحص الأمني الحقيقي' : 'Start Real Security Scan'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={disconnectWebUsb}
                        disabled={scanning}
                        className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/5 text-xs font-semibold hover:border-rose-400"
                      >
                        <Unplug className="w-4 h-4" />
                        <span>{lang === 'ar' ? 'فصل' : 'Disconnect'}</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                      webUsbSupported
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500 dark:text-emerald-300'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                    }`}
                  >
                    {webUsbSupported ? 'WebUSB Ready' : 'Chrome / Edge'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowGuide((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-cyan-400/50"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{lang === 'ar' ? 'خطوات التوصيل' : 'Setup Guide'}</span>
                    {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Collapsible 3-Step Guide (Hidden by Default for Zero Noise!) */}
              {showGuide && (
                <div className="grid md:grid-cols-3 gap-3 text-xs pt-1">
                  {[
                    {
                      step: '01',
                      ar: 'فعّل «خيارات المطور» ← «تصحيح أخطاء USB (USB Debugging)» في هاتف الأندرويد.',
                      en: 'Enable Developer Options > USB Debugging on your Android phone.'
                    },
                    {
                      step: '02',
                      ar: 'اربط الهاتف بالحاسوب بكابل نقل بيانات واضغط «توصيل جهاز أندرويد عبر USB».',
                      en: 'Connect via data USB cable, click Connect Android via USB, and pick the device.'
                    },
                    {
                      step: '03',
                      ar: 'اضغط «السماح / Allow» على شاشة الهاتف ثم اضغط «بدء الفحص الأمني الحقيقي».',
                      en: 'Tap "Allow USB Debugging" on the phone screen, then click Start Real Security Scan.'
                    }
                  ].map((item) => (
                    <div key={item.step} className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200 dark:border-cyan-400/15 p-3.5 flex gap-2.5">
                      <span className="font-mono text-xs font-bold text-cyan-500 dark:text-cyan-400">{item.step}</span>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{item[lang]}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Connected USB Device Badge */}
              {usbDeviceInfo && (
                <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-display font-bold text-sm sm:text-base">{usbDeviceInfo.name}</div>
                      <div className="text-xs text-emerald-600 dark:text-emerald-200/90 font-mono">
                        {usbDeviceInfo.osVersion || 'Android'} • Serial: {usbDeviceInfo.serial}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-600 dark:text-emerald-200 text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {usbDeviceInfo.status === 'connected'
                        ? lang === 'ar'
                          ? 'متصل وجاهز للفحص'
                          : 'Connected & Ready'
                        : lang === 'ar'
                          ? 'اضغط Allow على الهاتف'
                          : 'Tap Allow on Phone'}
                    </span>
                  </span>
                </div>
              )}

              {webUsbError && (
                <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs sm:text-sm text-rose-600 dark:text-rose-200 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{webUsbError}</span>
                </div>
              )}
            </>
          ) : (
            /* MODE 2: LOCAL AGENT */
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDetectLocalAgent}
                    disabled={agentLoading || scanning}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 text-white font-bold text-sm shadow-glow hover:brightness-110 disabled:opacity-55 transition-all"
                  >
                    {agentLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    <span>
                      {agentLoading
                        ? lang === 'ar'
                          ? 'جاري البحث عن الأجهزة...'
                          : 'Scanning USB ports...'
                        : lang === 'ar'
                          ? 'فحص الأجهزة المتصلة بالكابل'
                          : 'Detect Connected USB Devices'}
                    </span>
                  </button>

                  <a
                    href="/api/usb-inspector/agent-download"
                    download="cyber-shield-usb-agent.mjs"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-200 text-xs font-semibold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'الوكيل (.mjs)' : 'Agent (.mjs)'}</span>
                  </a>
                  <a
                    href="/api/usb-inspector/agent-launcher"
                    download="start-usb-agent.bat"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-indigo-400/35 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-200 text-xs font-semibold transition-colors"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'المشغّل (.bat)' : 'Launcher (.bat)'}</span>
                  </a>
                </div>

                <button
                  type="button"
                  onClick={() => setShowGuide((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-400/50"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{lang === 'ar' ? 'طريقة تشغيل الوكيل' : 'How to Launch'}</span>
                  {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {showGuide && (
                <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 p-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  <div className="font-bold text-indigo-500 dark:text-cyan-300">
                    {lang === 'ar' ? 'تشغيل الوكيل المحلي (127.0.0.1:47821 — للقراءة فقط):' : 'Local Read-Only Agent (127.0.0.1:47821):'}
                  </div>
                  <ol className="list-decimal list-inside space-y-1">
                    <li>
                      {lang === 'ar'
                        ? 'حمّل الملفين (.mjs و .bat) في نفس المجلد ثم شغّل start-usb-agent.bat.'
                        : 'Download both (.mjs & .bat) into the same folder and run start-usb-agent.bat.'}
                    </li>
                    <li>
                      {lang === 'ar'
                        ? 'اربط الأندرويد (مع USB Debugging) أو الآيفون (اضغط Trust This Computer) ثم اضغط «فحص الأجهزة المتصلة».'
                        : 'Connect Android (USB Debugging) or iPhone (Trust This Computer), then click Detect Connected USB Devices.'}
                    </li>
                  </ol>
                </div>
              )}

              {agentCapabilities && (
                <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                  <span className={`px-2.5 py-1 rounded-full border ${agentCapabilities.adb ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-500 dark:text-emerald-200' : 'border-amber-400/40 bg-amber-500/15 text-amber-500'}`}>
                    ADB: {agentCapabilities.adb ? 'Ready' : 'Not Installed'}
                  </span>
                  <span className={`px-2.5 py-1 rounded-full border ${agentCapabilities.ideviceinfo ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-500 dark:text-emerald-200' : 'border-slate-400/35 bg-white/5 text-slate-400'}`}>
                    iOS USB: {agentCapabilities.ideviceinfo ? 'Ready' : 'Optional'}
                  </span>
                  <span className="px-2.5 py-1 rounded-full border border-cyan-400/35 bg-cyan-500/10 text-cyan-600 dark:text-cyan-200">
                    iOS Backups: {agentCapabilities.iosBackupsCount || 0}
                  </span>
                </div>
              )}

              {agentOnline && (
                <div className="space-y-2.5">
                  {agentDevices.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 p-4 text-xs text-slate-600 dark:text-slate-300">
                      {lang === 'ar'
                        ? 'الوكيل المحلي متصل، لكن لم يُرصد أي جهاز متصل حالياً عبر USB أو نسخة iOS. تأكد من توصيل الكابل وتثبيت ADB.'
                        : 'Local Agent is online, but no connected USB devices or local iOS backups were detected yet.'}
                    </div>
                  ) : (
                    <div className="grid md:grid-cols-2 gap-3">
                      {agentDevices.map((dev) => (
                        <div key={dev.id} className="rounded-2xl border border-cyan-400/25 bg-slate-50 dark:bg-white/5 p-4 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-400 shrink-0">
                              <Smartphone className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-display font-bold text-sm truncate">{dev.name}</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-300 font-mono truncate">
                                {dev.platform.toUpperCase()} • {dev.source} • {dev.status}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={scanning || dev.status !== 'ready'}
                            onClick={() => handleInspectLocalDevice(dev)}
                            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>{dev.status === 'ready' ? (lang === 'ar' ? 'فحص الجهاز' : 'Scan') : dev.status}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {agentError && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-xs sm:text-sm text-amber-700 dark:text-amber-200 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>{agentError}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Live Scan Progress Bar */}
      {scanning && (
        <div className="glass-panel rounded-2xl p-5 space-y-2.5 border border-cyan-400/35">
          <div className="flex items-center justify-between text-xs sm:text-sm font-semibold">
            <span className="flex items-center gap-2 text-cyan-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{scanStageText}</span>
            </span>
            <span className="font-mono text-cyan-300">{scanProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-600 via-cyan-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${scanProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* ORGANIZED TABBED REAL INSPECTION REPORT */}
      {report && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/85 dark:bg-[#070B1E]/95 backdrop-blur-2xl shadow-2xl overflow-hidden">
          {postureBanner && (
            <div className={`p-5 sm:p-6 border-b flex flex-col md:flex-row md:items-center justify-between gap-4 ${postureBanner.tone}`}>
              <div className="flex items-start gap-3">
                <postureBanner.icon className="w-6 h-6 shrink-0 mt-0.5" />
                <div>
                  <div className="font-display font-bold text-base sm:text-lg">{postureBanner.title}</div>
                  <div className="text-xs opacity-90 mt-0.5 font-mono">
                    {report.device?.name} • {report.device?.osVersion} • ID: {report.inspectionId}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={pdfLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold"
                >
                  {pdfLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                  <span>{lang === 'ar' ? 'تصدير PDF' : 'Export PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadJsonReport(`usb-report-${report.inspectionId}.json`, report)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>
              </div>
            </div>
          )}

          {/* Unified Single 6-Metric Hardware Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y lg:divide-y-0 divide-x rtl:divide-x-reverse divide-slate-200/70 dark:divide-white/10 border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-[#050817]/90">
            {[
              { label: lang === 'ar' ? 'الجهاز' : 'Device', value: report.device?.name },
              { label: lang === 'ar' ? 'النظام' : 'OS', value: report.device?.osVersion },
              { label: lang === 'ar' ? 'خارج المتجر' : 'Sideloaded', value: report.metrics?.sideloadedAppsCount ?? 0 },
              { label: lang === 'ar' ? 'مؤشرات تجسس' : 'Stalkerware', value: report.metrics?.stalkerwareMatchesCount ?? 0 },
              { label: lang === 'ar' ? 'إمكانية الوصول' : 'Accessibility', value: report.metrics?.accessibilityServicesCount ?? 0 },
              { label: lang === 'ar' ? 'شهادات CA' : 'User CAs', value: report.metrics?.userCaCertsCount ?? 0 }
            ].map((m, idx) => (
              <div key={idx} className="p-3 text-center">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{m.label}</div>
                <div className="font-display font-bold text-xs sm:text-sm mt-0.5 text-slate-900 dark:text-white truncate">
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          {/* Clean 3-Tab Switcher */}
          <div className="p-2 bg-slate-100/80 dark:bg-[#040714] border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'findings', icon: Cpu, label: lang === 'ar' ? `النتائج الأمنية (${report.findings?.length || 0})` : `Findings (${report.findings?.length || 0})` },
                { id: 'sideloaded', icon: Package, label: lang === 'ar' ? `تطبيقات خارج المتجر (${report.sideloadedPackages?.length || 0})` : `Sideloaded (${report.sideloadedPackages?.length || 0})` },
                { id: 'scope', icon: Info, label: lang === 'ar' ? 'نطاق وحدود الفحص' : 'Scope & Limits' }
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeReportTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveReportTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                      active
                        ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {activeReportTab === 'findings' && (
              <div className="flex items-center gap-1 text-[11px]">
                {[
                  { id: 'all', ar: 'الكل', en: 'All' },
                  { id: 'risks', ar: 'المخاطر فقط', en: 'Risks Only' },
                  { id: 'safe', ar: 'السليم', en: 'Passed' }
                ].map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setFindingFilter(flt.id)}
                    className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors ${
                      findingFilter === flt.id
                        ? 'border-cyan-400/55 bg-cyan-500/15 text-cyan-600 dark:text-cyan-200'
                        : 'border-transparent text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {flt[lang]}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tab Body */}
          <div className="p-5 sm:p-6">
            {activeReportTab === 'findings' && (
              <div className="space-y-3">
                {filteredFindings.length === 0 ? (
                  <div className="py-8 text-center text-xs sm:text-sm text-emerald-500">
                    {lang === 'ar' ? 'لا توجد عناصر ضمن هذا التصنيف.' : 'No findings match this filter.'}
                  </div>
                ) : (
                  filteredFindings.map((f) => {
                    const style = SEVERITY_STYLES[f.severity] || SEVERITY_STYLES.info;
                    return (
                      <div key={f.id} className={`rounded-2xl border p-4 bg-slate-50/70 dark:bg-white/[0.03] space-y-2 ${style.border}`}>
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                            {f.title[lang]}
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${style.badge}`}>
                            {style.label[lang]}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{f.description[lang]}</p>
                        {f.evidence && (
                          <div className="rounded-xl bg-slate-900/90 text-cyan-200 font-mono text-[11px] px-3 py-2 break-all" dir="ltr">
                            {f.evidence}
                          </div>
                        )}
                        <div className="text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-1.5 pt-0.5">
                          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            <strong>{lang === 'ar' ? 'التوصية:' : 'Remediation:'}</strong> {f.remediation[lang]}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeReportTab === 'sideloaded' && (
              <div>
                {report.sideloadedPackages?.length > 0 ? (
                  <div className="grid sm:grid-cols-2 gap-2" dir="ltr">
                    {report.sideloadedPackages.map((pkg) => (
                      <div
                        key={pkg.packageName}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-900/80 px-3 py-2 text-xs font-mono text-cyan-200 flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{pkg.packageName}</span>
                        <span className="text-[10px] text-amber-300 shrink-0">{pkg.installer || 'unknown'}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs sm:text-sm text-emerald-500">
                    {lang === 'ar'
                      ? 'لم تُرصد تطبيقات مثبّتة من خارج المتجر الرسمي.'
                      : 'No sideloaded third-party packages detected.'}
                  </div>
                )}
              </div>
            )}

            {activeReportTab === 'scope' && (
              <div className="rounded-2xl border border-cyan-400/20 bg-cyan-500/5 p-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2.5">
                <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span>{report.limitations?.[lang]}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

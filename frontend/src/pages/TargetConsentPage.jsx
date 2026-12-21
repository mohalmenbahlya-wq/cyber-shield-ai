import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  MapPin,
  BatteryCharging,
  Monitor,
  Loader2,
  Languages,
  Lock,
  Gauge,
  Radar
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { AcademicLogos } from '../components/AcademicLogos';
import { useApp } from '../context/AppContext';

export function TargetConsentPage() {
  const { token } = useParams();
  const { lang, toggleLang } = useApp();
  const [sessionMeta, setSessionMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Separate explicit optional permissions (OFF by default)
  const [coreAgreed, setCoreAgreed] = useState(true);
  const [gpsOptIn, setGpsOptIn] = useState(false);
  const [batteryOptIn, setBatteryOptIn] = useState(false);
  const [batterySupported] = useState(() => typeof navigator !== 'undefined' && typeof navigator.getBattery === 'function');

  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState(null); // 'consented' | 'declined'
  const [submittedReceipt, setSubmittedReceipt] = useState(null);
  const [openedAt] = useState(() => new Date().toISOString());

  useEffect(() => {
    // Strictly fetches ONLY session label/policy/validity — collects ZERO visitor/device info before consent
    fetch(`/api/target-links/public/${encodeURIComponent(token || '')}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Link unavailable');
        setSessionMeta(data);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  const handleDecline = async () => {
    setSubmitting(true);
    try {
      await fetch(`/api/target-links/public/${encodeURIComponent(token || '')}/decline`, {
        method: 'POST'
      });
      setOutcome('declined');
    } catch {
      setOutcome('declined');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConsentSubmit = async () => {
    if (!coreAgreed) {
      setError(lang === 'ar' ? 'يرجى تأكيد الموافقة الصريحة أولاً.' : 'Please confirm explicit consent first.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const opts = sessionMeta?.options || {};
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      const connectionInfo = conn
        ? `${conn.effectiveType || 'unknown'}${conn.downlink ? ` (~${conn.downlink} Mbps)` : ''}`
        : 'Not exposed by browser';

      // Non-invasive RTT network latency check (only after consent and if enabled in policy)
      let latencyMs = null;
      if (opts.includeLatencyTest !== false) {
        try {
          const t0 = performance.now();
          await fetch('/api/health', { cache: 'no-store' });
          latencyMs = Math.max(1, Math.round(performance.now() - t0));
        } catch {
          latencyMs = null;
        }
      }

      // Non-invasive Browser Security Readiness metadata (zero camera/mic/screen/files)
      const browserSecurity =
        opts.includeBrowserAudit !== false
          ? {
              secureContext: Boolean(window.isSecureContext),
              webCryptoSupported: Boolean(window.crypto && window.crypto.subtle),
              cookiesEnabled: Boolean(navigator.cookieEnabled),
              doNotTrack: navigator.doNotTrack || 'Unspecified',
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown',
              language: navigator.language || 'Unknown',
              hardwareConcurrency: navigator.hardwareConcurrency || null,
              pixelRatio: window.devicePixelRatio || 1
            }
          : null;

      let gpsData = null;
      if (opts.offerGpsOptIn !== false && gpsOptIn && 'geolocation' in navigator) {
        gpsData = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) =>
              resolve({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracy: pos.coords.accuracy
              }),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 7000 }
          );
        });
      }

      let batteryData = null;
      if (opts.offerBatteryOptIn !== false && batteryOptIn && batterySupported) {
        try {
          const bat = await navigator.getBattery();
          batteryData = {
            levelPercent: Math.round(bat.level * 100),
            charging: Boolean(bat.charging)
          };
        } catch {
          batteryData = null;
        }
      }

      const res = await fetch(`/api/target-links/public/${encodeURIComponent(token || '')}/consent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consentConfirmed: true,
          clientData: {
            openedAt,
            screenResolution: `${window.screen.width} × ${window.screen.height}`,
            connectionInfo,
            latencyMs,
            browserSecurity,
            gpsConsented: Boolean(gpsOptIn && gpsData),
            gps: gpsData,
            batteryConsented: Boolean(batteryOptIn && batteryData),
            battery: batteryData
          }
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed.');
      setSubmittedReceipt(data.submission || null);
      setOutcome('consented');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const opts = sessionMeta?.options || {};

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen bg-[#030816] text-slate-100 cyber-grid-bg flex flex-col justify-between p-4 sm:p-6">
      <header className="max-w-3xl w-full mx-auto flex items-center justify-between py-2">
        <BrandLogo lightText />
        <div className="flex items-center gap-3">
          <AcademicLogos size="sm" className="hidden sm:inline-flex" />
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-cyan-400/25 bg-[#0A132C] text-cyan-200"
          >
            <Languages className="w-4 h-4 text-cyan-400" />
            <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
          </button>
        </div>
      </header>

      <main className="max-w-2xl w-full mx-auto my-8">
        <div className="rounded-3xl border border-cyan-400/25 bg-[#070E22] bg-gradient-to-b from-[#0A132C] to-[#050916] p-6 sm:p-8 space-y-5 shadow-2xl">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-3 text-cyan-300">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{lang === 'ar' ? 'جاري التحقق من الرابط...' : 'Validating diagnostic link...'}</span>
            </div>
          ) : error && !sessionMeta ? (
            <div className="py-8 text-center space-y-3">
              <XCircle className="w-10 h-10 text-rose-400 mx-auto" />
              <h1 className="font-display text-xl font-bold text-white">
                {lang === 'ar' ? 'الرابط غير متاح أو تم إغلاقه' : 'Diagnostic Link Unavailable'}
              </h1>
              <p className="text-sm text-slate-300">{error}</p>
            </div>
          ) : outcome === 'consented' ? (
            <div className="py-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-bold text-white">
                  {lang === 'ar' ? 'تم إرسال التشخيص التقني بموافقتك' : 'Technical Diagnostics Shared'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300">
                  {lang === 'ar'
                    ? 'ظهرت النتائج الآن مباشرة في لوحة تحكم المسؤول عبر WebSocket.'
                    : 'Your consented diagnostics have been delivered live to the administrator dashboard.'}
                </p>
              </div>

              {submittedReceipt && (
                <div className="rounded-2xl border border-cyan-400/20 bg-white/[0.03] p-4 text-start text-xs space-y-2">
                  <div className="font-bold text-cyan-300">
                    {lang === 'ar' ? 'ملخص ما تم إرساله بشفافية:' : 'Transparent Receipt of Shared Info:'}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2 font-mono text-[11px] text-slate-200">
                    <div>IP: {submittedReceipt.publicIp}</div>
                    <div>Device: {submittedReceipt.deviceType} • {submittedReceipt.os}</div>
                    {submittedReceipt.latencyMs && <div>Latency (RTT): {submittedReceipt.latencyMs} ms</div>}
                    {submittedReceipt.threatIntel?.checked && (
                      <div className={submittedReceipt.threatIntel.standing === 'clean' ? 'text-emerald-300' : 'text-amber-300'}>
                        IP Reputation: {submittedReceipt.threatIntel.standing.toUpperCase()}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : outcome === 'declined' ? (
            <div className="py-8 text-center space-y-3">
              <XCircle className="w-12 h-12 text-amber-400 mx-auto" />
              <h1 className="font-display text-2xl font-bold text-white">
                {lang === 'ar' ? 'تم رفض المشاركة' : 'Sharing Declined'}
              </h1>
              <p className="text-sm text-slate-300">
                {lang === 'ar'
                  ? 'لم يتم جمع أو إرسال أي معلومات عن جهازك أو عنوان IP الخاص بك.'
                  : 'No device, network, IP, location, or battery information was collected or sent.'}
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6 text-cyan-300" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-cyan-300 uppercase">
                      {sessionMeta?.label} ({sessionMeta?.id})
                    </span>
                    {opts.singleUse && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-400/35">
                        {lang === 'ar' ? 'استخدام مرة واحدة' : 'Single-Use'}
                      </span>
                    )}
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
                    {lang === 'ar'
                      ? 'طلب موافقة صريحة للتشخيص التقني للجهاز'
                      : 'Explicit Consent Request — Device Diagnostics'}
                  </h1>
                </div>
              </div>

              {/* Strict Privacy & Zero-Surveillance Guarantee Banner */}
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <span>
                  {lang === 'ar'
                    ? 'ضمان الخصوصية: لا يجمع الموقع أي بيانات قبل موافقتك، ولا يطلب أبداً الوصول إلى الكاميرا أو الميكروفون أو الصور أو الشاشة أو الملفات الخاصة.'
                    : 'Privacy Guarantee: Zero data is collected prior to consent. This link never requests access to your camera, microphone, photos, screen, or local files.'}
                </span>
              </div>

              {/* Transparent Disclosure of Requested Non-Invasive Checks */}
              <div className="rounded-2xl border border-cyan-400/20 bg-white/[0.04] p-4 space-y-2.5 text-xs sm:text-sm">
                <div className="font-semibold text-cyan-300 flex items-center gap-2">
                  <Monitor className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'نطاق التشخيص التقني المشمول عند الموافقة:' : 'Diagnostic Telemetry Included Upon Consent:'}</span>
                </div>
                <ul className="space-y-1.5 text-slate-300 text-xs">
                  <li className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                    <span>{lang === 'ar' ? 'عنوان Public IP، الدولة التقريبية، مزود الخدمة (ISP)، نوع الجهاز والنظام والمتصفح ودقة الشاشة.' : 'Public IP, approximate country/region, ISP, device type, OS, browser & screen resolution.'}</span>
                  </li>
                  {opts.includeThreatIntel !== false && (
                    <li className="flex items-center gap-2">
                      <Radar className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                      <span>{lang === 'ar' ? 'فحص سمعة عنوان IP في قواعد التهديدات العامة (SANS DShield وFeodo وOTX).' : 'Public IP reputation lookup via SANS DShield, Feodo Tracker & AlienVault OTX.'}</span>
                    </li>
                  )}
                  {opts.includeBrowserAudit !== false && (
                    <li className="flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>{lang === 'ar' ? 'جاهزية أمان المتصفح (HTTPS، دعم WebCrypto، الكوكيز، المنطقة الزمنية، اللغة).' : 'Browser security posture (HTTPS context, WebCrypto, cookies, timezone, language).'}</span>
                    </li>
                  )}
                  {opts.includeLatencyTest !== false && (
                    <li className="flex items-center gap-2">
                      <Gauge className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{lang === 'ar' ? 'قياس زمن استجابة الشبكة (Latency RTT) مع الخادم بالميلي ثانية.' : 'Live network round-trip latency measurement (ms) to the server.'}</span>
                    </li>
                  )}
                </ul>
              </div>

              {/* Explicit Core & Separate Optional Toggles */}
              <div className="space-y-2.5 text-xs sm:text-sm">
                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-cyan-400/30 bg-white/[0.04] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={coreAgreed}
                    onChange={(e) => setCoreAgreed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-cyan-500"
                  />
                  <span>
                    {lang === 'ar'
                      ? 'أوافق صراحةً على جمع وإرسال معلومات التشخيص التقني المذكورة أعلاه.'
                      : 'I explicitly consent to share the technical diagnostic information listed above.'}
                  </span>
                </label>

                {opts.offerGpsOptIn !== false && (
                  <label className="flex items-start gap-3 p-3.5 rounded-xl border border-white/10 bg-white/[0.02] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gpsOptIn}
                      onChange={(e) => setGpsOptIn(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-cyan-500"
                    />
                    <span className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-sky-400 shrink-0" />
                      <span>
                        {lang === 'ar'
                          ? 'اختياري: أوافق بشكل منفصل على مشاركة الموقع الجغرافي الدقيق (GPS).'
                          : 'Optional: Separately consent to share precise GPS location.'}
                      </span>
                    </span>
                  </label>
                )}

                {opts.offerBatteryOptIn !== false && batterySupported && (
                  <label className="flex items-start gap-3 p-3.5 rounded-xl border border-white/10 bg-white/[0.02] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={batteryOptIn}
                      onChange={(e) => setBatteryOptIn(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-cyan-500"
                    />
                    <span className="flex items-center gap-2">
                      <BatteryCharging className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>
                        {lang === 'ar'
                          ? 'اختياري: أوافق على مشاركة مستوى البطارية وحالة الشحن.'
                          : 'Optional: Separately consent to share battery level & charging status.'}
                      </span>
                    </span>
                  </label>
                )}
              </div>

              {error && (
                <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleConsentSubmit}
                  disabled={submitting || !coreAgreed}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold text-sm shadow-glow hover:brightness-110 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{lang === 'ar' ? 'أوافق وأرسل التشخيص التقني' : 'Agree & Share Diagnostics'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDecline}
                  disabled={submitting}
                  className="px-6 py-3 rounded-xl border border-white/15 bg-white/5 text-slate-200 text-sm font-semibold hover:bg-white/10"
                >
                  {lang === 'ar' ? 'رفض' : 'Decline'}
                </button>
              </div>
            </>
          )}
        </div>
      </main>

      <footer className="max-w-3xl w-full mx-auto text-center text-xs text-slate-500">
        CYBER SHIELD AI • Consent-First Ethical Device Diagnostics
      </footer>
    </div>
  );
}

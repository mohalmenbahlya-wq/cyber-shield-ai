import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ShieldCheck, CheckCircle2, XCircle, MapPin, BatteryCharging, Monitor, Loader2, Languages } from 'lucide-react';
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
  const [openedAt] = useState(() => new Date().toISOString());

  useEffect(() => {
    // Strictly fetches ONLY session label/validity — collects ZERO device/IP info here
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
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      const connectionInfo = conn
        ? `${conn.effectiveType || 'unknown'}${conn.downlink ? ` (~${conn.downlink} Mbps)` : ''}`
        : 'Not exposed by browser';

      let gpsData = null;
      if (gpsOptIn && 'geolocation' in navigator) {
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
      if (batteryOptIn && batterySupported) {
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
            gpsConsented: Boolean(gpsOptIn && gpsData),
            gps: gpsData,
            batteryConsented: Boolean(batteryOptIn && batteryData),
            battery: batteryData
          }
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed.');
      setOutcome('consented');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#030816] text-slate-100 cyber-grid-bg flex flex-col justify-between p-4 sm:p-6">
      <header className="max-w-3xl w-full mx-auto flex items-center justify-between py-2">
        <BrandLogo lightText />
        <div className="flex items-center gap-3">
          <AcademicLogos size="sm" className="hidden sm:inline-flex" />
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-cyan-400/25 bg-navy-850/80 text-cyan-200"
          >
            <Languages className="w-4 h-4 text-cyan-400" />
            <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
          </button>
        </div>
      </header>

      <main className="max-w-2xl w-full mx-auto my-8">
        <div className="hybrid-navy-surface rounded-3xl p-6 sm:p-9 space-y-6 shadow-2xl">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-3 text-cyan-300">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{lang === 'ar' ? 'جاري التحقق من الرابط...' : 'Validating diagnostic link...'}</span>
            </div>
          ) : error && !sessionMeta ? (
            <div className="py-8 text-center space-y-3">
              <XCircle className="w-10 h-10 text-rose-400 mx-auto" />
              <h1 className="font-display text-xl font-bold text-white">
                {lang === 'ar' ? 'الرابط غير صالح أو منتهي الصلاحية' : 'Link Unavailable'}
              </h1>
              <p className="text-sm text-slate-300">{error}</p>
            </div>
          ) : outcome === 'consented' ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <h1 className="font-display text-2xl font-bold text-white">
                {lang === 'ar' ? 'تم إرسال المعلومات التقنية بموافقتك' : 'Technical Information Shared'}
              </h1>
              <p className="text-sm text-slate-300">
                {lang === 'ar'
                  ? 'تم إرسال تفاصيل التشخيص المصرح بها إلى لوحة تحكم المسؤول بنجاح.'
                  : 'Your consented device diagnostic details have been delivered to the administrator dashboard.'}
              </p>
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
                <div>
                  <div className="text-xs font-mono text-cyan-300 uppercase">
                    {sessionMeta?.label} ({sessionMeta?.id})
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
                    {lang === 'ar'
                      ? 'طلب موافقة صريحة لجمع معلومات تقنية عن الجهاز'
                      : 'Explicit Consent Request — Device Technical Information'}
                  </h1>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {lang === 'ar'
                  ? 'يوضح لك موقع CYBER SHIELD AI أنه لن يتم جمع أو إرسال أي بيانات عن جهازك قبل موافقتك الصريحة أدناه. لا نحاول استخراج عنوان MAC أو أي بيانات مخفية.'
                  : 'CYBER SHIELD AI collects zero device or network telemetry until you grant explicit consent below. No hidden identifiers or MAC addresses are requested.'}
              </p>

              {/* Transparent Disclosure of Data Requested */}
              <div className="rounded-2xl border border-cyan-400/20 bg-white/[0.04] p-4 space-y-2.5 text-xs sm:text-sm">
                <div className="font-semibold text-cyan-300 flex items-center gap-2">
                  <Monitor className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'المعلومات التقنية الأساسية المشمولة عند الموافقة:' : 'Core Technical Information Shared Upon Consent:'}</span>
                </div>
                <ul className="list-disc ps-5 text-slate-300 space-y-1 text-xs">
                  <li>{lang === 'ar' ? 'عنوان Public IP، الدولة التقريبية، ومزود الخدمة (ISP)' : 'Public IP address, approximate country/region, and ISP'}</li>
                  <li>{lang === 'ar' ? 'نوع الجهاز (Mobile/Desktop/Tablet)، نظام التشغيل، المتصفح وإصداره' : 'Device type, operating system, browser and version'}</li>
                  <li>{lang === 'ar' ? 'دقة الشاشة، معلومات الاتصال، ووقت فتح الرابط' : 'Screen resolution, browser connection info, and link open time'}</li>
                </ul>
              </div>

              {/* Explicit Core & Separate Optional Toggles */}
              <div className="space-y-2.5 text-xs sm:text-sm">
                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-cyan-400/25 bg-white/[0.03] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={coreAgreed}
                    onChange={(e) => setCoreAgreed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-cyan-500"
                  />
                  <span>
                    {lang === 'ar'
                      ? 'أوافق صراحةً على جمع وإرسال المعلومات التقنية الأساسية المذكورة أعلاه.'
                      : 'I explicitly consent to share the core technical & network information listed above.'}
                  </span>
                </label>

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

                {batterySupported && (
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

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleConsentSubmit}
                  disabled={submitting || !coreAgreed}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold text-sm shadow-glow hover:brightness-110 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{lang === 'ar' ? 'أوافق وأرسل المعلومات' : 'Agree & Share Technical Info'}</span>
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
        CYBER SHIELD AI • Consent-First Technical Diagnostics
      </footer>
    </div>
  );
}

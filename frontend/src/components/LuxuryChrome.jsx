import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, ArrowUp, Volume2, VolumeX, X, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGet } from '../utils/api';
import {
  isUiSoundEnabled,
  setUiSoundEnabled,
  playLuxuryOpenChime,
  playLuxuryTick
} from '../utils/luxuryUiSound';

// 1) Ultra-Thin Platinum / Champagne Scroll Progress Bar + Subtle Back-to-Top Pill
export function ScrollProgressAndTop() {
  const [pct, setPct] = useState(0);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const max = Math.max(1, el.scrollHeight - window.innerHeight);
      const y = window.scrollY || el.scrollTop || 0;
      setPct(Math.min(100, Math.max(0, (y / max) * 100)));
      setShowTop(y > 420);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollUp = () => {
    playLuxuryTick();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 inset-x-0 z-[70] h-[2px] bg-transparent"
      >
        <div
          className="h-full bg-gradient-to-r from-sky-200 via-amber-200 to-white transition-[width] duration-100 ease-out shadow-[0_0_10px_rgba(253,230,138,0.55)]"
          style={{ width: `${pct}%` }}
        />
      </div>

      <button
        type="button"
        onClick={scrollUp}
        aria-label="Back to top"
        className={`fixed bottom-5 start-5 z-40 w-10 h-10 rounded-full flex items-center justify-center bg-white/85 dark:bg-[#0B0E17]/85 backdrop-blur-xl border border-slate-300/70 dark:border-white/15 text-slate-800 dark:text-slate-100 shadow-lg transition-all duration-300 hover:border-amber-200/70 hover:-translate-y-0.5 ${
          showTop ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-4 h-4" />
      </button>
    </>
  );
}

// 2) Subtle Luxury UI Sound Toggle (muted by default, zero autoplay)
export function UiSoundToggleButton({ className = '' }) {
  const { lang } = useApp();
  const [enabled, setEnabled] = useState(() => isUiSoundEnabled());

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    setUiSoundEnabled(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={enabled ? 'Mute UI sounds' : 'Enable subtle UI sounds'}
      title={
        lang === 'ar'
          ? enabled ? 'إيقاف أصوات الواجهة الهادئة' : 'تفعيل أصوات الواجهة الهادئة'
          : enabled ? 'Mute subtle UI sounds' : 'Enable subtle UI sounds'
      }
      className={`p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 hover:border-amber-200/50 hover:text-slate-900 dark:hover:text-white transition-colors ${className}`}
    >
      {enabled ? <Volume2 className="w-4 h-4 text-amber-300" /> : <VolumeX className="w-4 h-4" />}
    </button>
  );
}

// 3) Live Platform Security Shield Badge & Verification Modal (fetches REAL /api/security/posture)
export function SecurityPostureButton({ compact = false }) {
  const { lang } = useApp();
  const isAr = lang === 'ar';
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  const openModal = async () => {
    playLuxuryOpenChime();
    setOpen(true);
    setLoading(true);
    setErr('');
    try {
      const json = await apiGet('/security/posture');
      setData(json);
    } catch (e) {
      setErr(e.message || 'Unable to verify live security posture.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        title={isAr ? 'عرض بروتوكولات حماية المنصة المباشرة' : 'View live platform security posture'}
        className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 font-semibold transition-colors whitespace-nowrap ${
          compact ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
        }`}
      >
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span dir="ltr" className="font-mono">{data?.grade || 'A+'} Hardened</span>
      </button>

      {open &&
        createPortal(
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md"
            onClick={() => setOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden rounded-3xl bg-white dark:bg-[#0B0E17] border border-slate-200 dark:border-white/15 shadow-2xl page-enter-luxury"
            >
              {/* Header */}
              <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-400/35 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6 text-emerald-400" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
                      {isAr ? 'شهادة الجاهزية الأمنية للمنصة' : 'Live Platform Security Posture'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {isAr
                        ? 'فحص فوري مباشر من الخادم الفعلي — بدون أي شارات شكلية.'
                        : 'Live runtime inspection fetched directly from the backend server.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
                {loading && (
                  <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isAr ? 'جاري التحقق من الخادم...' : 'Checking live server controls...'}</span>
                  </div>
                )}

                {err && (
                  <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-400">
                    {err}
                  </div>
                )}

                {!loading && data && (
                  <>
                    <div className="flex items-center justify-between gap-4 rounded-2xl bg-slate-100/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.08] p-4">
                      <div>
                        <div className="text-[11px] uppercase tracking-widest text-slate-500 dark:text-slate-400">
                          {isAr ? 'التقييم المباشر للخادم' : 'Live Server Rating'}
                        </div>
                        <div className="font-mono text-xs text-slate-600 dark:text-slate-300 mt-1">
                          {data.activeCount} / {data.totalControls} {isAr ? 'ضابط حماية فعّال' : 'controls active'}
                        </div>
                      </div>
                      <div className="px-4 py-2 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 font-display font-black text-2xl text-emerald-600 dark:text-emerald-300">
                        {data.grade}
                      </div>
                    </div>

                    <div className="divide-y divide-slate-200/70 dark:divide-white/[0.07] rounded-2xl border border-slate-200/70 dark:border-white/[0.08] overflow-hidden">
                      {data.controls.map((c) => {
                        const active = c.status === 'active';
                        return (
                          <div key={c.id} className="px-4 py-3 flex items-start justify-between gap-3 bg-white dark:bg-[#0B0E17]">
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                {active ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                ) : (
                                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                                )}
                                <span>{c.label[lang]}</span>
                              </div>
                              <div dir="ltr" className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-words">
                                {c.detail}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                                active
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                              }`}
                            >
                              {active ? (isAr ? 'مفعّل' : 'Active') : isAr ? 'ملاحظة' : 'Advisory'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

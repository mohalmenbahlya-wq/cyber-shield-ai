import React from 'react';
import { CheckCircle2, Loader2, Shield, XCircle, Ban, X, Clock } from 'lucide-react';

export function ScanProgressModal({
  open,
  lang,
  targetUrl,
  stages,
  percent,
  elapsedMs,
  currentOperation,
  status, // 'running' | 'completed' | 'error' | 'cancelled'
  errorMessage,
  onCancel,
  onClose
}) {
  if (!open) return null;

  const formattedSeconds = `${(elapsedMs / 1000).toFixed(1)}s`;
  const isRunning = status === 'running';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md">
      <div className="relative w-full max-w-2xl rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-[#040B1E] via-[#081533] to-[#0A1D42] text-slate-100 shadow-2xl shadow-cyan-500/15 overflow-hidden">
        {/* Top animated scan line while active */}
        {isRunning && (
          <div className="h-1 w-full bg-navy-900 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${Math.max(4, percent)}%` }}
            />
          </div>
        )}

        <div className="p-6 sm:p-7 space-y-5">
          {/* Modal Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="relative w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center">
                {isRunning && <span className="absolute inset-0 rounded-2xl border border-cyan-400/50 animate-pulse-ring" />}
                <Shield className="w-5 h-5 text-cyan-300" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  {lang === 'ar' ? 'نافذة الفحص السلبي المباشر' : 'Real-Time Passive Scan Progress'}
                </h2>
                <p className="text-xs font-mono text-cyan-300/85" dir="ltr">
                  {targetUrl} • Passive Scan
                </p>
              </div>
            </div>

            {!isRunning && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl border border-white/10 text-slate-300 hover:bg-white/10"
                aria-label="Close progress window"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Live Progress Bar & Elapsed Time */}
          <div className="rounded-2xl bg-white/5 border border-cyan-400/15 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="font-semibold text-cyan-200">{currentOperation}</span>
              <div className="flex items-center gap-3 font-mono">
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  {formattedSeconds}
                </span>
                <span className="font-bold text-cyan-300">{percent}%</span>
              </div>
            </div>

            <div className="w-full h-2.5 rounded-full bg-navy-950/90 overflow-hidden border border-white/10">
              <div
                className={`h-full transition-all duration-300 ${
                  status === 'error'
                    ? 'bg-rose-500'
                    : status === 'cancelled'
                    ? 'bg-amber-500'
                    : 'bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400'
                }`}
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>

          {/* Stage Checklist */}
          <div className="space-y-2.5">
            {stages.map((st) => {
              const stState = st.state; // 'pending' | 'running' | 'completed' | 'error' | 'cancelled'
              return (
                <div
                  key={st.id}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors ${
                    stState === 'running'
                      ? 'border-cyan-400/45 bg-cyan-500/10 text-white'
                      : stState === 'completed'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : stState === 'error'
                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                      : 'border-white/10 bg-white/[0.03] text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {stState === 'running' ? (
                      <Loader2 className="w-4 h-4 text-cyan-300 animate-spin shrink-0" />
                    ) : stState === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : stState === 'error' ? (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    ) : stState === 'cancelled' ? (
                      <Ban className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-slate-500/60 shrink-0" />
                    )}
                    <span className="font-medium">{st.label[lang]}</span>
                  </div>
                  <span className="text-[11px] font-mono uppercase opacity-80">{stState}</span>
                </div>
              );
            })}
          </div>

          {/* Error Banner if Failed or Cancelled */}
          {(status === 'error' || status === 'cancelled') && errorMessage && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs sm:text-sm ${
                status === 'cancelled'
                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
              }`}
            >
              {errorMessage}
            </div>
          )}

          {/* Footer Controls */}
          <div className="flex items-center justify-end gap-3 pt-1">
            {isRunning ? (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-400/40 bg-rose-500/15 text-rose-200 text-xs sm:text-sm font-semibold hover:bg-rose-500/25 transition-colors"
              >
                <Ban className="w-4 h-4" />
                <span>{lang === 'ar' ? 'إلغاء الفحص' : 'Cancel Scan'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs sm:text-sm font-semibold hover:brightness-110"
              >
                {status === 'completed'
                  ? lang === 'ar'
                    ? 'عرض التقرير الكامل'
                    : 'View Full Report'
                  : lang === 'ar'
                  ? 'إغلاق'
                  : 'Close'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ShieldCheck, ShieldAlert, Loader2, Crown, ArrowRight, CheckCircle2 } from 'lucide-react';

export function VerifyOmegaPage() {
  const { code } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/omega/verify/${encodeURIComponent(code || '')}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'تعذر التحقق من رمز الشهادة');
        setData(json);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [code]);

  return (
    <div dir="rtl" className="min-h-screen bg-[#050411] text-slate-100 p-5 sm:p-8 flex items-center justify-center">
      <div className="max-w-2xl w-full rounded-3xl border border-amber-400/40 bg-[#0A0820] p-6 sm:p-8 space-y-6 shadow-[0_24px_80px_-20px_rgba(168,85,247,0.55)]">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[11px] font-bold tracking-widest">
            <Crown className="w-3.5 h-3.5" />
            <span>CYBER SHIELD AI • PUBLIC CRYPTOGRAPHIC VERIFIER</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-white">
            التحقق الرسمي من ملف PROJECT OMEGA
          </h1>
          <p className="font-mono text-sm text-purple-200">{code}</p>
        </div>

        {loading ? (
          <div className="py-10 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-amber-400 mx-auto" />
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-center space-y-2">
            <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
            <p className="font-bold text-rose-200">{error}</p>
          </div>
        ) : (
          <div className="space-y-5">
            <div
              className={`rounded-2xl border-2 p-5 text-center space-y-2 ${
                data.authentic
                  ? 'border-emerald-400/60 bg-emerald-500/10'
                  : 'border-rose-500/60 bg-rose-500/10'
              }`}
            >
              {data.authentic ? (
                <ShieldCheck className="w-12 h-12 text-emerald-400 mx-auto" />
              ) : (
                <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
              )}
              <h2 className={`font-display text-xl font-black ${data.authentic ? 'text-emerald-300' : 'text-rose-300'}`}>
                {data.authentic
                  ? 'شهادة أصلية وموثّقة — توقيع HMAC-SHA256 سليم 100%'
                  : 'تحذير: فشل التحقق من التوقيع الرقمي!'}
              </h2>
              <p className="font-mono text-xs text-slate-300 break-all">HMAC Prefix: {data.hmacPrefix}...</p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#050411] border border-white/10 p-3.5 space-y-1">
                <div className="text-slate-400">عنوان الجلسة</div>
                <div className="font-bold text-white">{data.report?.roomTitle}</div>
              </div>
              <div className="rounded-xl bg-[#050411] border border-white/10 p-3.5 space-y-1">
                <div className="text-slate-400">تاريخ الإصدار</div>
                <div className="font-mono text-cyan-300">{String(data.createdAt || '').replace('T', ' ').slice(0, 19)} UTC</div>
              </div>
              <div className="rounded-xl bg-[#050411] border border-white/10 p-3.5 space-y-1">
                <div className="text-slate-400">سلامة سلسلة الكتل (SHA-256)</div>
                <div className={`font-bold flex items-center gap-1.5 ${data.report?.chainValid ? 'text-emerald-300' : 'text-rose-300'}`}>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{data.report?.chainValid ? `سليمة (${data.report?.totalBlocks} كتلة)` : 'تم رصد تلاعب بالسلسلة'}</span>
                </div>
              </div>
              <div className="rounded-xl bg-[#050411] border border-white/10 p-3.5 space-y-1">
                <div className="text-slate-400">ملخص الأرقام الحية</div>
                <div className="font-bold text-amber-200">
                  {data.report?.metrics?.totalNodes || 0} عقد • {data.report?.metrics?.hardwareVerifiedNodes || 0} WebAuthn • {data.report?.metrics?.impostorsCaught || 0} انتحال مكتشف
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#050411] border border-purple-500/30 p-3.5 text-[11px] font-mono text-purple-200 break-all">
              ROOT SHA-256: {data.report?.rootHash}
            </div>
          </div>
        )}

        <div className="text-center pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى منصة CYBER SHIELD AI</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

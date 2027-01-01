import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { Crown, ShieldAlert, ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function DynamicSovereignPage() {
  const { slug } = useParams();
  const { lang, controlPlane, isAdmin } = useApp();
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowRight : ArrowLeft;

  const page = (controlPlane?.customPages || []).find((p) => p.slug === slug);

  if (!page || (!page.visible && !isAdmin)) {
    return (
      <div className="rounded-3xl border border-purple-500/30 bg-[#070B1E]/95 p-8 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">
          {isAr ? 'الصفحة غير متوفرة حالياً' : 'Page Not Available'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
          {isAr
            ? 'هذه الصفحة غير موجودة أو تم إخفاؤها من قِبل المالك.'
            : 'This custom page does not exist or has been hidden by the platform owner.'}
        </p>
        <Link
          to="/app"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white text-xs font-bold"
        >
          <ArrowIcon className="w-3.5 h-3.5" />
          <span>{isAr ? 'العودة للوحة القيادة' : 'Back to Dashboard'}</span>
        </Link>
      </div>
    );
  }

  if (!page.enabled && !isAdmin) {
    return (
      <div className="rounded-3xl border border-amber-400/35 bg-[#070B1E]/95 p-8 text-center space-y-4">
        <Crown className="w-10 h-10 text-amber-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">
          {isAr ? 'الصفحة في وضع الصيانة المؤقتة' : 'Page Temporarily Disabled'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-300">
          {isAr ? 'تم إيقاف هذه الوحدة مؤقتاً من لوحة القيادة السيادية.' : 'This module has been temporarily disabled from Sovereign Command.'}
        </p>
      </div>
    );
  }

  const title = isAr ? page.titleAr || page.titleEn : page.titleEn || page.titleAr;
  const subtitle = isAr ? page.subtitleAr || page.subtitleEn : page.subtitleEn || page.subtitleAr;
  const body = isAr ? page.bodyAr || page.bodyEn : page.bodyEn || page.bodyAr;
  const paragraphs = String(body || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-purple-400/30 bg-gradient-to-br from-[#060B1E] via-[#0B102E] to-[#140B29] p-6 sm:p-8 shadow-2xl space-y-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-400/45 bg-amber-500/15 text-[10px] font-extrabold text-amber-300 uppercase tracking-wider">
            <Sparkles className="w-3 h-3" />
            <span>{page.badge || 'SOVEREIGN MODULE'}</span>
          </span>
          {!page.enabled && (
            <span className="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-400/40 text-[10px] font-bold text-rose-200">
              {isAr ? 'معطّل للزوار (وضع المالك)' : 'DISABLED FOR VISITORS (OWNER VIEW)'}
            </span>
          )}
        </div>
        <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-white">{title}</h1>
        {subtitle && <p className="text-sm text-cyan-200/90 max-w-3xl leading-relaxed">{subtitle}</p>}
      </div>

      <div className="rounded-3xl border border-white/10 bg-white/95 dark:bg-[#070B1E]/95 p-6 sm:p-8 shadow-xl space-y-4">
        {paragraphs.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isAr ? 'لا يوجد محتوى نصي مضاف بعد لهذه الصفحة.' : 'No content added to this custom page yet.'}
          </p>
        ) : (
          paragraphs.map((para, idx) => (
            <p key={idx} className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
              {para}
            </p>
          ))
        )}
      </div>
    </div>
  );
}

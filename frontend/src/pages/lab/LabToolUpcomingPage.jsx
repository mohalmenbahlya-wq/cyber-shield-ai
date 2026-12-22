import React from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  ArrowLeft,
  Clock,
  FlaskConical,
  AudioWaveform,
  ImageOff,
  QrCode,
  ShieldCheck,
  Info
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getLabToolById } from '../../data/cyberLabTools';

const ICON_MAP = {
  'audio-waveform': AudioWaveform,
  'image-off': ImageOff,
  'qr-code': QrCode
};

export function LabToolUpcomingPage() {
  const { toolId } = useParams();
  const { lang, isRTL } = useApp();
  const isAr = lang === 'ar';
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const tool = getLabToolById(toolId);

  if (!tool) {
    return (
      <div dir={isAr ? 'rtl' : 'ltr'} className="max-w-2xl mx-auto py-12 text-center space-y-4">
        <p className="text-slate-300 text-sm">
          {isAr ? 'الأداة المطلوبة غير موجودة في سجل المختبر.' : 'Requested lab tool was not found.'}
        </p>
        <Link
          to="/app/cyber-shield-lab"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600/25 border border-purple-400/45 text-sm font-bold text-white"
        >
          <BackIcon className="w-4 h-4" />
          <span>{isAr ? 'العودة إلى Cyber Shield Lab' : 'Back to Cyber Shield Lab'}</span>
        </Link>
      </div>
    );
  }

  const Icon = ICON_MAP[tool.icon] || FlaskConical;
  const roadmap = tool.roadmap?.[lang] || [];

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 pb-8 max-w-4xl mx-auto">
      <Link
        to="/app/cyber-shield-lab"
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0920] border border-purple-500/35 hover:border-cyan-400/60 text-xs font-bold text-slate-200 transition-colors"
      >
        <BackIcon className="w-4 h-4 text-cyan-300" />
        <span>{isAr ? 'العودة إلى Cyber Shield Lab' : 'Back to Cyber Shield Lab'}</span>
      </Link>

      <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-purple-500/15 border border-purple-400/45 text-cyan-300 flex items-center justify-center shrink-0">
            <Icon className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/45 text-amber-200 text-xs font-bold">
                <Clock className="w-3.5 h-3.5" />
                <span>{isAr ? 'قيد التطوير' : 'In Development'}</span>
              </span>
              <span className="text-xs text-purple-300 font-semibold">{tool.category[lang]}</span>
            </div>
            <h1 className="font-display font-black text-2xl sm:text-3xl text-white">{tool.name[lang]}</h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{tool.shortDesc[lang]}</p>
          </div>
        </div>

        {/* Honest Transparency Banner */}
        <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-100">
          <Info className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {isAr
              ? 'هذه الأداة محجوزة كوحدة مستقلة ضمن خارطة تطوير Cyber Shield Lab ولم يتم تفعيل محركها بعد. لا تعرض المنصة أي نتائج وهمية أو فحوصات غير حقيقية قبل اكتمال بنائها واختبارها.'
              : 'This tool is reserved as an independent module on the Cyber Shield Lab roadmap. No simulated or fake scan results are shown until its real engine is implemented and verified.'}
          </p>
        </div>

        {roadmap.length > 0 && (
          <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-5 space-y-3">
            <h2 className="font-display font-bold text-sm sm:text-base text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-300" />
              <span>{isAr ? 'الوظائف المخططة لهذه الأداة المستقلة' : 'Planned Independent Capabilities'}</span>
            </h2>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-300">
              {roadmap.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="mt-0.5 w-5 h-5 rounded-md bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

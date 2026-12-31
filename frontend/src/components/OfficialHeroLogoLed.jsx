import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import { CyberEagleWaterShield } from './CyberEagleWaterShield';

/**
 * Unified CYBER SHIELD AI Hero Lockup featuring the Living Watery-Glass Cyber Shield
 * + Swooping Liquid-Titanium Eagle #3, paired with the on-demand "ROYAL EAGLE AWAKENING"
 * (3.90s) cinematic brand audio experience (zero autoplay, strict user-triggered playback).
 */
export function OfficialHeroLogoLed({ lang = 'ar' }) {
  const containerRef = useRef(null);
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [awakeningRunId, setAwakeningRunId] = useState(0);
  const [audioError, setAudioError] = useState(null);

  const stopAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.pause();
        if (audio.readyState > 0) {
          audio.currentTime = 0;
        }
      } catch {
        // Ignore media reset errors during unmount
      }
    }
    setIsPlaying(false);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  useEffect(() => {
    if (!isPlaying && !isLoading) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry && !entry.isIntersecting) {
          stopAudio();
        }
      },
      { threshold: 0.02 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isPlaying, isLoading, stopAudio]);

  const handleToggleAudio = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying || isLoading) {
      stopAudio();
      return;
    }

    setAudioError(null);
    setIsLoading(true);

    try {
      if (audio.readyState > 0) {
        audio.currentTime = 0;
      }
      audio.volume = 0.95;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          setIsLoading(false);
          setIsPlaying(false);
          setAudioError(
            lang === 'ar'
              ? 'تعذر تشغيل الصوت حالياً. تأكد من عدم كتم صوت الجهاز ثم حاول مجدداً.'
              : 'Unable to play audio right now. Check device sound settings and try again.'
          );
        });
      }
    } catch {
      setIsLoading(false);
      setIsPlaying(false);
      setAudioError(
        lang === 'ar'
          ? 'تعذر تشغيل الصوت على هذا المتصفح.'
          : 'Unable to play audio on this browser.'
      );
    }
  };

  const handleAudioPlaying = () => {
    setIsLoading(false);
    setAudioError(null);
    setIsPlaying(true);
    setAwakeningRunId((prev) => prev + 1);
  };

  const handleAudioEnded = () => {
    setIsPlaying(false);
    setIsLoading(false);
  };

  const handleAudioError = () => {
    setIsLoading(false);
    setIsPlaying(false);
    setAudioError(
      lang === 'ar'
        ? 'تعذر تحميل ملف المؤثر الصوتي. يرجى المحاولة لاحقاً.'
        : 'Unable to load the sound effect file. Please try again later.'
    );
  };

  const isAr = lang === 'ar';

  return (
    <div ref={containerRef} className="w-full flex flex-col items-center">
      <audio
        ref={audioRef}
        src="/audio/royal-eagle-awakening.wav"
        preload="none"
        loop={false}
        playsInline
        onPlaying={handleAudioPlaying}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
      />

      {/* Unified Watery-Glass Cyber Shield & Living Eagle Lockup */}
      <div className="relative z-10 w-full max-w-[780px] mx-auto py-4 sm:py-6 flex flex-col items-center justify-center">
        <div
          dir="ltr"
          className="relative w-full flex items-center justify-center py-4 sm:py-6"
          style={{ perspective: '1000px' }}
        >
          {/* Crisp Background Typography Shining Through Watery-Glass Shield */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none font-display font-black uppercase tracking-[-0.03em] text-white/95 text-[clamp(1.9rem,6.5vw,4.5rem)] flex items-center justify-center gap-4 sm:gap-8 whitespace-nowrap"
          >
            <span>CYBER</span>
            <span className="bg-gradient-to-r from-white via-cyan-200 to-orange-200 bg-clip-text text-transparent">
              SHIELD
            </span>
          </div>

          {/* Transparent Watery-Glass Shield + Living Swooping Eagle */}
          <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
            <CyberEagleWaterShield
              variant="lockup"
              awakening={isPlaying}
              className="w-[210px] h-[210px] sm:w-[270px] sm:h-[270px]"
            />
          </div>
        </div>

        <div
          dir="ltr"
          className="mt-10 sm:mt-14 font-mono text-[11px] sm:text-xs tracking-[0.34em] uppercase text-cyan-200/85"
        >
          CYBER SHIELD AI &bull; INTELLIGENT SECURITY
        </div>
      </div>

      {/* On-Demand Cinematic Brand Audio Trigger */}
      <div className="relative z-20 mt-4 flex flex-col items-center">
        <button
          type="button"
          onClick={handleToggleAudio}
          aria-pressed={isPlaying}
          aria-label={
            isPlaying
              ? isAr
                ? 'إيقاف صوت الشعار الملكي'
                : 'Stop Royal Eagle Awakening audio'
              : isAr
                ? 'تشغيل صوت الشعار الملكي'
                : 'Play Royal Eagle Awakening audio'
          }
          className={`group relative inline-flex items-center gap-2.5 sm:gap-3 px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-medium transition-all duration-300 backdrop-blur-xl overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
            isPlaying
              ? 'bg-gradient-to-r from-sky-500/20 via-indigo-500/25 to-purple-600/25 border border-sky-300/60 text-white shadow-[0_0_26px_rgba(56,189,248,0.45),0_0_40px_rgba(168,85,247,0.3)]'
              : 'bg-slate-950/70 hover:bg-slate-900/85 border border-sky-400/30 hover:border-sky-300/60 text-slate-100 shadow-[0_10px_30px_-10px_rgba(2,6,23,0.9),0_0_18px_rgba(56,189,248,0.18)] hover:shadow-[0_12px_32px_-8px_rgba(56,189,248,0.35)]'
          }`}
        >
          <span
            className={`relative flex items-center justify-center w-6 h-6 rounded-full transition-colors duration-300 shrink-0 ${
              isPlaying
                ? 'bg-sky-400/25 text-sky-200 ring-1 ring-sky-300/60'
                : 'bg-gradient-to-tr from-sky-500/25 to-purple-500/25 text-sky-300 group-hover:text-white ring-1 ring-sky-400/35'
            }`}
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlaying ? (
              <Square className="w-3 h-3 fill-current" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </span>

          <span className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 leading-tight">
            <span className="font-semibold tracking-tight text-white">
              {isLoading
                ? isAr
                  ? 'جاري تجهيز الصوت...'
                  : 'Preparing Audio...'
                : isPlaying
                  ? isAr
                    ? 'إيقاف الصوت'
                    : 'Stop Sound'
                  : isAr
                    ? 'تشغيل صوت الشعار'
                    : 'Play Logo Sound'}
            </span>
            <span className="hidden sm:inline text-sky-400/50" aria-hidden="true">
              •
            </span>
            <span
              dir="ltr"
              className="text-[10px] sm:text-[11px] font-semibold tracking-[0.14em] uppercase bg-gradient-to-r from-slate-200 via-sky-300 to-purple-300 bg-clip-text text-transparent"
            >
              ROYAL EAGLE AWAKENING
            </span>
          </span>

          {isPlaying ? (
            <span className="inline-flex items-end gap-[2.5px] h-3.5 shrink-0" aria-hidden="true">
              <span className="awakening-eq-bar awakening-eq-1" />
              <span className="awakening-eq-bar awakening-eq-2" />
              <span className="awakening-eq-bar awakening-eq-3" />
              <span className="awakening-eq-bar awakening-eq-4" />
            </span>
          ) : (
            <span
              dir="ltr"
              className="text-[10px] font-mono px-1.5 py-0.5 rounded-md border border-slate-400/25 bg-slate-900/60 text-slate-300/90 shrink-0"
            >
              3.9s
            </span>
          )}

          {isPlaying && (
            <span
              key={`prog-${awakeningRunId}`}
              aria-hidden="true"
              className="awakening-btn-progress pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-sky-400 via-white to-purple-400"
            />
          )}
        </button>

        {audioError && (
          <p role="alert" className="mt-2 text-xs text-rose-300/95 text-center max-w-sm">
            {audioError}
          </p>
        )}
      </div>
    </div>
  );
}

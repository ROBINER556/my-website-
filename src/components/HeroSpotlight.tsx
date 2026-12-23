import { useEffect, useState } from 'react';
import { Bookmark, ChevronLeft, ChevronRight, Info, Play } from 'lucide-react';
import type { AnimeSummary } from '../types/anime';
import { formatStatusLabel, getFallbackBanner } from '../utils/format';

interface HeroSpotlightProps {
  slides: AnimeSummary[];
  onWatch: (anime: AnimeSummary) => void;
  onToggleSave: (anime: AnimeSummary) => void;
  isSaved: (id: number) => boolean;
}

export function HeroSpotlight({ slides, onWatch, onToggleSave, isSaved }: HeroSpotlightProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failedIds, setFailedIds] = useState<Set<number>>(() => new Set());

  const safeSlides = slides.length > 0 ? slides : [];
  const currentIndex = activeIndex % Math.max(1, safeSlides.length);
  const active = safeSlides[currentIndex];

  useEffect(() => {
    if (safeSlides.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % safeSlides.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [safeSlides.length, paused]);

  if (!active) return null;

  const rawBackdrop = active.bannerImage || active.coverImage;
  const backdropSrc =
    failedIds.has(active.id) || !rawBackdrop ? getFallbackBanner(active.id) : rawBackdrop;
  const saved = isSaved(active.id);

  const metaParts: string[] = [active.format];
  if (active.seasonYear) metaParts.push(String(active.seasonYear));
  metaParts.push(formatStatusLabel(active.status));
  if (active.averageScore) metaParts.push(`${active.averageScore}% score`);
  if (active.latestEpisode) metaParts.push(`Ep ${active.latestEpisode} out`);

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + safeSlides.length) % safeSlides.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % safeSlides.length);

  return (
    <section
      className="relative w-full min-h-[540px] md:min-h-[620px] lg:min-h-[680px] flex items-end overflow-hidden bg-[#09090b]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="Featured anime spotlight"
    >
      {/* Background artwork */}
      <img
        key={active.id}
        src={backdropSrc}
        alt={active.title}
        referrerPolicy="no-referrer"
        onError={() =>
          setFailedIds((prev) => {
            const next = new Set(prev);
            next.add(active.id);
            return next;
          })
        }
        className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
      />

      {/* Measured contrast scrims */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-[#09090b]/55 to-[#09090b]/25" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#09090b]/95 via-[#09090b]/60 to-transparent" />

      <div className="relative z-10 w-full mx-auto max-w-[1440px] px-5 md:px-10 pt-28 pb-12 md:pb-16 flex flex-col justify-end">
        <div className="max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-amber-400 mb-3 tabular-nums">
            Spotlight {currentIndex + 1} of {safeSlides.length}
            {active.studios[0] ? ` · ${active.studios[0]}` : ''}
          </p>

          <h1 className="headline-balance font-display text-[clamp(2.25rem,4.5vw,3.9rem)] font-bold leading-[1.06] tracking-tight text-zinc-50">
            {active.title}
          </h1>

          {/* Unboxed metadata row */}
          <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-zinc-300 tabular-nums">
            {metaParts.map((part, i) => (
              <span key={part} className="inline-flex items-center gap-2.5">
                {i > 0 && <span aria-hidden="true" className="text-zinc-500">·</span>}
                <span>{part}</span>
              </span>
            ))}
          </div>

          <p className="mt-4 text-[15px] md:text-base leading-relaxed text-zinc-300/95 line-clamp-3 max-w-[60ch]">
            {active.description}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onWatch(active)}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 min-h-[44px]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Watch now</span>
            </button>

            <button
              type="button"
              onClick={() => onWatch(active)}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-zinc-100 bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-700/80 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 min-h-[44px]"
            >
              <Info className="w-4 h-4" />
              <span>Details</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(active)}
              className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 min-h-[44px] ${
                saved
                  ? 'text-amber-300 bg-zinc-900/90 border border-amber-400/50'
                  : 'text-zinc-300 hover:text-zinc-50 hover:bg-zinc-900/60'
              }`}
              aria-label={saved ? 'Remove from watchlist' : 'Add to watchlist'}
            >
              <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
              <span>{saved ? 'Saved' : 'Save'}</span>
            </button>
          </div>
        </div>

        {/* Slide navigation controls */}
        {safeSlides.length > 1 && (
          <div className="mt-8 md:mt-0 md:absolute md:right-10 md:bottom-14 flex items-center gap-4">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Spotlight slides">
              {safeSlides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === currentIndex}
                  aria-label={`Show spotlight ${slide.title}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`h-1 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === currentIndex ? 'w-8 bg-amber-400' : 'w-3 bg-zinc-600 hover:bg-zinc-400'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous spotlight"
                className="w-9 h-9 rounded-md border border-zinc-700/80 bg-zinc-950/70 hover:bg-zinc-800 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next spotlight"
                className="w-9 h-9 rounded-md border border-zinc-700/80 bg-zinc-950/70 hover:bg-zinc-800 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

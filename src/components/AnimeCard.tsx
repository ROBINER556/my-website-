import { useState } from 'react';
import { Bookmark, Play } from 'lucide-react';
import type { AnimeSummary } from '../types/anime';
import { getFallbackPoster } from '../utils/format';

interface AnimeCardProps {
  anime: AnimeSummary;
  onSelect: (anime: AnimeSummary) => void;
  isSaved?: boolean;
  onToggleSave?: (anime: AnimeSummary) => void;
  episodeLabel?: string | null;
  progressText?: string | null;
}

export function AnimeCard({
  anime,
  onSelect,
  isSaved = false,
  onToggleSave,
  episodeLabel,
  progressText,
}: AnimeCardProps) {
  const [imgSrc, setImgSrc] = useState(anime.coverImage || getFallbackPoster(anime.id));

  const epText =
    episodeLabel ??
    (anime.latestEpisode
      ? `Ep ${anime.latestEpisode}`
      : anime.nextAiringEpisode
        ? `Ep ${anime.nextAiringEpisode.episode} soon`
        : anime.episodes
          ? `${anime.episodes} ep`
          : null);

  return (
    <article className="group flex flex-col min-w-0">
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-zinc-900">
        <button
          type="button"
          onClick={() => onSelect(anime)}
          className="block w-full h-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]"
          aria-label={`Open ${anime.title}`}
        >
          <img
            src={imgSrc}
            alt={anime.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgSrc(getFallbackPoster(anime.id))}
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />

          {/* Measured bottom scrim for legibility */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-80 group-hover:opacity-95 transition-opacity duration-200" />

          {/* Hover play affordance */}
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <span className="w-11 h-11 rounded-full bg-amber-400 text-zinc-950 flex items-center justify-center shadow-lg transition-transform duration-200 group-hover:scale-100 scale-90">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </span>
          </div>

          {/* Unboxed episode / progress info inside bottom scrim */}
          {(epText || progressText) && (
            <div className="absolute inset-x-0 bottom-0 px-3 pb-2.5 pt-6 flex items-end justify-between gap-2">
              <span className="text-[12px] font-medium text-zinc-100 font-mono tabular-nums truncate">
                {progressText ?? epText}
              </span>
              {anime.averageScore ? (
                <span className="text-[12px] font-medium text-amber-300 font-mono tabular-nums shrink-0">
                  {anime.averageScore}%
                </span>
              ) : null}
            </div>
          )}
        </button>

        {onToggleSave && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(anime);
            }}
            aria-label={isSaved ? `Remove ${anime.title} from watchlist` : `Save ${anime.title} to watchlist`}
            className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-md flex items-center justify-center transition-opacity duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              isSaved
                ? 'bg-amber-400 text-zinc-950 opacity-100'
                : 'bg-black/65 text-zinc-100 opacity-0 group-hover:opacity-100 hover:bg-black/85'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      {/* Zero-pill typography metadata below poster */}
      <button
        type="button"
        onClick={() => onSelect(anime)}
        className="mt-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm"
      >
        <h3 className="text-[15px] font-semibold leading-snug text-zinc-100 group-hover:text-amber-300 transition-colors line-clamp-1">
          {anime.title}
        </h3>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400 min-w-0">
          <span className="truncate">{anime.genres[0] || anime.format}</span>
          {anime.seasonYear ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums shrink-0">{anime.seasonYear}</span>
            </>
          ) : null}
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{anime.format}</span>
        </div>
      </button>
    </article>
  );
}

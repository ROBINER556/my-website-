import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  ExternalLink,
  Loader2,
  Play,
  SkipForward,
  X,
} from 'lucide-react';
import type { AnimeDetail, AnimeSummary, WatchProgressEntry } from '../types/anime';
import {
  formatCountdown,
  formatStatusLabel,
  getEpisodeCount,
  getFallbackBanner,
  getFallbackPoster,
} from '../utils/format';
import { AnimeCard } from './AnimeCard';

interface WatchModalProps {
  anime: AnimeSummary | null;
  onClose: () => void;
  onSelectAnime: (anime: AnimeSummary) => void;
  isSaved: boolean;
  onToggleSave: (anime: AnimeSummary) => void;
  progress: WatchProgressEntry | undefined;
  onMarkEpisode: (anime: AnimeSummary, episode: number) => void;
}

export function WatchModal({
  anime,
  onClose,
  onSelectAnime,
  isSaved,
  onToggleSave,
  progress,
  onMarkEpisode,
}: WatchModalProps) {
  const [detail, setDetail] = useState<AnimeDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedEp, setSelectedEp] = useState(1);
  const [activeTab, setActiveTab] = useState<'overview' | 'related'>('overview');
  const [playerActive, setPlayerActive] = useState(false);
  const [backdropSrc, setBackdropSrc] = useState('');

  useEffect(() => {
    if (!anime) return;
    setDetail(null);
    setActiveTab('overview');
    setPlayerActive(false);
    setSelectedEp(progress?.episode ?? 1);
    setBackdropSrc(anime.bannerImage || anime.coverImage || getFallbackBanner(anime.id));

    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/anime/detail/${anime.id}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AnimeDetail | null) => {
        if (data) {
          setDetail(data);
          setBackdropSrc(data.bannerImage || data.coverImage || getFallbackBanner(data.id));
        }
      })
      .catch(() => {
        // Keep summary fields rendered cleanly
      })
      .finally(() => setLoading(false));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      controller.abort();
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [anime?.id]);

  const activeData = detail ?? anime;

  const totalEpisodeTiles = useMemo(() => {
    if (!activeData) return [];
    const count = Math.min(100, Math.max(1, getEpisodeCount(activeData)));
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [activeData]);

  if (!anime || !activeData) return null;

  const watchedSet = new Set(progress?.watchedEpisodes ?? []);
  const embedUrl = activeData.trailer?.embedUrl ?? null;
  const streamingLinks = detail?.streamingLinks ?? [];
  const hasNextEp = selectedEp < totalEpisodeTiles.length;
  const youtubeSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${activeData.title} anime official`
  )}`;

  const handleChooseEpisode = (ep: number) => {
    setSelectedEp(ep);
    onMarkEpisode(activeData, ep);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/85 backdrop-blur-sm overflow-y-auto px-3 sm:px-6 py-6 md:py-10"
      role="dialog"
      aria-modal="true"
      aria-label={activeData.title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-[#0e0e12] border border-zinc-800 rounded-xl overflow-hidden shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cinema Player Header */}
        <div className="relative aspect-video w-full bg-black overflow-hidden">
          {playerActive && embedUrl ? (
            <iframe
              src={`${embedUrl}&autoplay=1`}
              title={`${activeData.title} official trailer`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="w-full h-full border-0"
            />
          ) : (
            <>
              <img
                src={backdropSrc || getFallbackBanner(activeData.id)}
                alt={activeData.title}
                referrerPolicy="no-referrer"
                onError={() => setBackdropSrc(getFallbackBanner(activeData.id))}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0e0e12] via-black/45 to-black/30" />

              <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                {embedUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerActive(true);
                      onMarkEpisode(activeData, selectedEp);
                    }}
                    className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold text-sm shadow-xl transition-transform duration-200 hover:scale-[1.03] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Play official trailer</span>
                  </button>
                ) : (
                  <a
                    href={streamingLinks[0]?.url ?? youtubeSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onMarkEpisode(activeData, selectedEp)}
                    className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold text-sm shadow-xl transition-transform duration-200 hover:scale-[1.03]"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      Watch on {streamingLinks[0]?.site ?? 'YouTube'}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <p className="mt-3 text-xs text-zinc-300 font-mono tabular-nums">
                  Episode {selectedEp} selected
                  {activeData.nextAiringEpisode
                    ? ` · Ep ${activeData.nextAiringEpisode.episode} airs in ${formatCountdown(
                        activeData.nextAiringEpisode.airingAt
                      )}`
                    : ''}
                </p>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-md bg-black/75 hover:bg-zinc-900 border border-zinc-700/70 text-zinc-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Title & Action Bar */}
        <div className="px-5 md:px-7 pt-5 pb-6 border-b border-zinc-800/80">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-2xl md:text-3xl font-bold text-zinc-50 leading-tight headline-balance">
                {activeData.title}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-zinc-400 tabular-nums">
                <span>{activeData.format}</span>
                {activeData.seasonYear ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeData.seasonYear}</span>
                  </>
                ) : null}
                <span aria-hidden="true">·</span>
                <span>{formatStatusLabel(activeData.status)}</span>
                {activeData.averageScore ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300">{activeData.averageScore}% score</span>
                  </>
                ) : null}
                {activeData.duration ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeData.duration}m</span>
                  </>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {hasNextEp && (
                <button
                  type="button"
                  onClick={() => handleChooseEpisode(selectedEp + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-100 bg-zinc-800 hover:bg-zinc-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Next ep</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleSave(activeData)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                  isSaved
                    ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                    : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                <span>{isSaved ? 'Saved' : 'Save'}</span>
              </button>
            </div>
          </div>

          {/* Official Streaming Sources */}
          <div className="mt-5 pt-4 border-t border-zinc-800/70">
            <p className="text-xs font-medium text-zinc-400 mb-2.5">Official watch sources</p>
            <div className="flex flex-wrap items-center gap-2">
              {streamingLinks.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-100 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 rounded-md transition-colors whitespace-nowrap"
                >
                  <span>{link.site}</span>
                  <ExternalLink className="w-3 h-3 text-zinc-400" />
                </a>
              ))}
              <a
                href={youtubeSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-300 bg-zinc-900 hover:bg-zinc-800 border border-amber-400/30 rounded-md transition-colors whitespace-nowrap"
              >
                <span>Find official uploads</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              {loading && (
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 ml-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Loading sources
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Episode Selector Grid */}
        <div className="px-5 md:px-7 py-5 border-b border-zinc-800/80">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h3 className="font-display text-base font-semibold text-zinc-100">
              Episodes ({totalEpisodeTiles.length})
            </h3>
            <span className="text-xs text-zinc-400 tabular-nums">
              {watchedSet.size} watched
            </span>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-12 gap-1.5 max-h-40 overflow-y-auto pr-1">
            {totalEpisodeTiles.map((ep) => {
              const isCurrent = ep === selectedEp;
              const isWatched = watchedSet.has(ep);
              return (
                <button
                  key={ep}
                  type="button"
                  onClick={() => handleChooseEpisode(ep)}
                  className={`h-9 rounded-md text-xs font-mono tabular-nums flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-amber-400 text-zinc-950 font-semibold'
                      : isWatched
                        ? 'bg-zinc-800/90 text-amber-300 hover:bg-zinc-700'
                        : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <span>{ep}</span>
                  {isWatched && !isCurrent && <Check className="w-2.5 h-2.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Overview & Related Tabs */}
        <div className="px-5 md:px-7 py-5">
          <div className="flex items-center gap-6 border-b border-zinc-800/80 mb-5">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'overview'
                  ? 'border-amber-400 text-zinc-50'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Overview &amp; Cast
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('related')}
              className={`pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'related'
                  ? 'border-amber-400 text-zinc-50'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              More Like This
            </button>
          </div>

          {activeTab === 'overview' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-6">
                <p className="text-[15px] leading-relaxed text-zinc-300">
                  {activeData.description}
                </p>
                <dl className="space-y-2.5 text-sm">
                  {activeData.genres.length > 0 && (
                    <div>
                      <dt className="text-xs text-zinc-500">Genres</dt>
                      <dd className="text-zinc-200">{activeData.genres.join(' · ')}</dd>
                    </div>
                  )}
                  {activeData.studios.length > 0 && (
                    <div>
                      <dt className="text-xs text-zinc-500">Studio</dt>
                      <dd className="text-zinc-200">{activeData.studios.join(', ')}</dd>
                    </div>
                  )}
                  {detail?.startDate && (
                    <div>
                      <dt className="text-xs text-zinc-500">Premiered</dt>
                      <dd className="text-zinc-200">{detail.startDate}</dd>
                    </div>
                  )}
                  {activeData.romajiTitle && activeData.romajiTitle !== activeData.title && (
                    <div>
                      <dt className="text-xs text-zinc-500">Japanese title</dt>
                      <dd className="text-zinc-200">{activeData.romajiTitle}</dd>
                    </div>
                  )}
                </dl>
              </div>

              {detail && detail.characters.length > 0 && (
                <div>
                  <h4 className="font-display text-sm font-semibold text-zinc-100 mb-3">
                    Featured characters
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {detail.characters.slice(0, 4).map((char) => (
                      <div key={char.id} className="flex items-center gap-3 min-w-0">
                        <img
                          src={char.image || getFallbackPoster(char.id)}
                          alt={char.name}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-md object-cover bg-zinc-900 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-zinc-100 truncate">{char.name}</p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {char.voiceActor ?? char.role.toLowerCase()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              {detail && detail.recommendations.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {detail.recommendations.slice(0, 4).map((rec) => (
                    <AnimeCard
                      key={rec.id}
                      anime={rec}
                      onSelect={(next) => onSelectAnime(next)}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-400 py-6">
                  Recommendations will appear once catalog details finish loading.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import type {
  AiPublishItem,
  AiStateResponse,
  AnimeSummary,
  CatalogResponse,
  HomeFeedResponse,
  ScheduleEntry,
  ScheduleResponse,
  WatchProgressEntry,
} from './types/anime';
import { Header, type NavSection } from './components/Header';
import { HeroSpotlight } from './components/HeroSpotlight';
import { AnimeCard } from './components/AnimeCard';
import { SearchOverlay } from './components/SearchOverlay';
import { WatchModal } from './components/WatchModal';
import { ScheduleSection } from './components/ScheduleSection';
import { AiStudioView } from './components/AiStudioView';
import {
  formatNextRefresh,
  formatRelativeSync,
  formatSourceLabel,
  getFallbackPoster,
} from './utils/format';

const WATCHLIST_KEY = 'kuroreel_watchlist_v1';
const PROGRESS_KEY = 'kuroreel_progress_v1';

const GENRES = [
  'All',
  'Action',
  'Adventure',
  'Fantasy',
  'Sci-Fi',
  'Mystery',
  'Drama',
  'Romance',
  'Slice of Life',
  'Horror',
  'Sports',
];

const SORT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'TRENDING_DESC', label: 'Trending' },
  { value: 'POPULARITY_DESC', label: 'Most popular' },
  { value: 'SCORE_DESC', label: 'Top rated' },
  { value: 'START_DATE_DESC', label: 'Newest releases' },
];

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [homeData, setHomeData] = useState<HomeFeedResponse | null>(null);
  const [scheduleEntries, setScheduleEntries] = useState<ScheduleEntry[]>([]);
  const [loadingHome, setLoadingHome] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Explore catalog filter state
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [selectedSort, setSelectedSort] = useState('TRENDING_DESC');
  const [catalogItems, setCatalogItems] = useState<AnimeSummary[]>([]);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogHasNext, setCatalogHasNext] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);

  // Overlays
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedAnime, setSelectedAnime] = useState<AnimeSummary | null>(null);

  // AI Auto-Publisher state
  const [aiState, setAiState] = useState<AiStateResponse | null>(null);

  // Local persistence for watchlist and watch progress
  const [watchlist, setWatchlist] = useState<AnimeSummary[]>(() =>
    readStorage<AnimeSummary[]>(WATCHLIST_KEY, [])
  );
  const [progressMap, setProgressMap] = useState<Record<string, WatchProgressEntry>>(() =>
    readStorage<Record<string, WatchProgressEntry>>(PROGRESS_KEY, {})
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
    } catch {
      // Ignore storage quota failures
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progressMap));
    } catch {
      // Ignore storage quota failures
    }
  }, [progressMap]);

  const savedIds = useMemo(() => new Set(watchlist.map((a) => a.id)), [watchlist]);
  const isSaved = useCallback((id: number) => savedIds.has(id), [savedIds]);

  const handleToggleSave = useCallback((anime: AnimeSummary) => {
    setWatchlist((prev) => {
      if (prev.some((item) => item.id === anime.id)) {
        return prev.filter((item) => item.id !== anime.id);
      }
      return [anime, ...prev];
    });
  }, []);

  const handleMarkEpisode = useCallback((anime: AnimeSummary, episode: number) => {
    setProgressMap((prev) => {
      const key = String(anime.id);
      const existing = prev[key];
      const watchedSet = new Set(existing?.watchedEpisodes ?? []);
      watchedSet.add(episode);
      return {
        ...prev,
        [key]: {
          anime,
          episode,
          watchedEpisodes: Array.from(watchedSet).sort((a, b) => a - b),
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }, []);

  const continueWatching = useMemo(
    () =>
      Object.values(progressMap)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 6),
    [progressMap]
  );

  const loadFeeds = useCallback(async (forceSync = false) => {
    if (forceSync) {
      setSyncing(true);
    } else {
      setLoadingHome(true);
    }
    setHomeError(null);

    try {
      const [homeRes, schedRes, aiRes] = await Promise.all([
        fetch(forceSync ? '/api/anime/sync' : '/api/anime/home', {
          method: forceSync ? 'POST' : 'GET',
        }),
        fetch('/api/anime/schedule'),
        fetch('/api/ai/state'),
      ]);
      if (!homeRes.ok) throw new Error('Unable to load anime feed');
      const homeJson = (await homeRes.json()) as HomeFeedResponse;
      setHomeData(homeJson);

      if (schedRes.ok) {
        const schedJson = (await schedRes.json()) as ScheduleResponse;
        setScheduleEntries(schedJson.entries ?? []);
      }
      if (aiRes.ok) {
        const aiJson = (await aiRes.json()) as AiStateResponse;
        setAiState(aiJson);
      }
    } catch {
      setHomeError('Could not load the live anime catalog. Click Refresh to try again.');
    } finally {
      setLoadingHome(false);
      setSyncing(false);
    }
  }, []);

  // Initial load + automatic periodic refresh
  useEffect(() => {
    void loadFeeds(false);
    const tickTimer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(tickTimer);
  }, [loadFeeds]);

  useEffect(() => {
    const refreshMinutes = homeData?.autoRefreshMinutes ?? 15;
    const autoTimer = window.setInterval(() => {
      void loadFeeds(false);
    }, refreshMinutes * 60 * 1000);
    return () => window.clearInterval(autoTimer);
  }, [homeData?.autoRefreshMinutes, loadFeeds]);

  // Load filtered explore catalog
  const fetchCatalog = useCallback(
    async (genre: string, sort: string, page: number, append = false) => {
      setCatalogLoading(true);
      try {
        const params = new URLSearchParams({
          genre,
          sort,
          page: String(page),
        });
        const res = await fetch(`/api/anime/catalog?${params.toString()}`);
        if (!res.ok) throw new Error('Catalog fetch failed');
        const data = (await res.json()) as CatalogResponse;
        setCatalogItems((prev) => (append ? [...prev, ...data.items] : data.items));
        setCatalogPage(data.page);
        setCatalogHasNext(data.hasNextPage);
      } catch {
        // Leave existing catalog visible
      } finally {
        setCatalogLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchCatalog(selectedGenre, selectedSort, 1, false);
  }, [selectedGenre, selectedSort, fetchCatalog]);

  // Keyboard shortcut "/" to open search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !searchOpen &&
        !selectedAnime &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, selectedAnime]);

  const aiPendingCount = useMemo(
    () => (aiState?.items ?? []).filter((item) => item.status === 'pending').length,
    [aiState]
  );
  const aiPublishedItems: AiPublishItem[] = useMemo(
    () =>
      (aiState?.items ?? [])
        .filter((item) => item.status === 'published')
        .slice(0, 6),
    [aiState]
  );

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    if (section === 'home' || section === 'studio' || section === 'watchlist') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (section === 'airing') {
      document.getElementById('airing-section')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (section === 'schedule') {
      document.getElementById('schedule-section')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      <Header
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onOpenSearch={() => setSearchOpen(true)}
        watchlistCount={watchlist.length}
        aiPendingCount={aiPendingCount}
      />

      <main className="flex-1">
        {activeSection === 'studio' ? (
          <AiStudioView
            onBackHome={() => setActiveSection('home')}
            onOpenAnime={setSelectedAnime}
            onStateChange={setAiState}
          />
        ) : activeSection === 'watchlist' ? (
          <section className="mx-auto max-w-[1440px] px-5 md:px-10 pt-28 pb-20">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-zinc-800/80 mb-8">
              <div>
                <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-zinc-50">
                  My Watchlist
                </h1>
                <p className="mt-2 text-sm text-zinc-400">
                  Saved titles and episode progress are kept automatically in your browser.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('home')}
                className="text-sm font-medium text-amber-400 hover:text-amber-300 transition-colors self-start sm:self-auto cursor-pointer"
              >
                Back to catalog
              </button>
            </div>

            {watchlist.length === 0 ? (
              <div className="py-20 text-center border border-zinc-800/80 rounded-xl bg-zinc-900/30">
                <p className="text-base font-medium text-zinc-200">Your watchlist is empty</p>
                <p className="mt-2 text-sm text-zinc-400 max-w-md mx-auto">
                  Save any series or film while browsing to keep track of episodes and pick up where you left off.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSection('home')}
                  className="mt-6 px-5 py-2.5 text-sm font-semibold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer"
                >
                  Browse anime
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-7">
                {watchlist.map((anime) => {
                  const prog = progressMap[String(anime.id)];
                  return (
                    <AnimeCard
                      key={anime.id}
                      anime={anime}
                      onSelect={setSelectedAnime}
                      isSaved={true}
                      onToggleSave={handleToggleSave}
                      progressText={prog ? `Resume Ep ${prog.episode}` : null}
                    />
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Spotlight Hero */}
            {loadingHome && !homeData ? (
              <div className="h-[540px] md:h-[620px] w-full bg-zinc-950 flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
              </div>
            ) : homeData ? (
              <HeroSpotlight
                slides={homeData.heroSlides}
                onWatch={setSelectedAnime}
                onToggleSave={handleToggleSave}
                isSaved={isSaved}
              />
            ) : (
              <section className="mx-auto max-w-[1440px] px-5 md:px-10 pt-32 pb-12 text-center">
                <p className="text-zinc-300">{homeError ?? 'No anime loaded yet.'}</p>
                <button
                  type="button"
                  onClick={() => void loadFeeds(true)}
                  className="mt-4 px-5 py-2.5 text-sm font-semibold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-md cursor-pointer"
                >
                  Retry sync
                </button>
              </section>
            )}

            <div className="mx-auto max-w-[1440px] px-5 md:px-10">
              {/* Auto-Update Status Strip */}
              {homeData && (
                <div className="py-5 border-b border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400 tabular-nums">
                    <span className="text-zinc-200 font-medium">
                      Auto-updating catalog
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeSync(homeData.lastSyncedAt, nowMs)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Next refresh in {formatNextRefresh(homeData.nextSyncAt, nowMs)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatSourceLabel(homeData.source)}</span>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => handleNavigate('studio')}
                      className="px-3.5 py-2 text-xs font-medium text-amber-300 bg-zinc-900 hover:bg-zinc-800 border border-amber-400/30 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {aiPendingCount > 0 ? `Review AI (${aiPendingCount})` : 'AI Studio'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadFeeds(true)}
                      disabled={syncing}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin text-amber-400' : ''}`} />
                      <span>{syncing ? 'Updating...' : 'Refresh catalog'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* AI Auto-Published Episodes */}
              {aiPublishedItems.length > 0 && (
                <section className="py-10 md:py-12 border-b border-zinc-800/70">
                  <div className="flex items-end justify-between gap-4 mb-6">
                    <div>
                      <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-zinc-50">
                        Recently Published Episodes
                      </h2>
                      <p className="mt-1 text-sm text-zinc-400">
                        Prepared and approved through your AI Auto-Publisher Studio.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavigate('studio')}
                      className="text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Manage in AI Studio
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {aiPublishedItems.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => setSelectedAnime(entry.animeSnapshot)}
                        className="group p-4 rounded-xl bg-zinc-900/45 border border-zinc-800/80 hover:border-amber-400/40 text-left flex gap-4 transition-colors cursor-pointer"
                      >
                        <img
                          src={entry.coverImage || getFallbackPoster(entry.animeId)}
                          alt={entry.animeTitle}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = getFallbackPoster(entry.animeId);
                          }}
                          className="w-16 h-24 rounded-md object-cover bg-zinc-950 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-amber-400 font-medium tabular-nums">
                            Ep {entry.episode} · {entry.moodLabel}
                          </p>
                          <h3 className="mt-1 text-sm font-semibold text-zinc-100 group-hover:text-amber-300 transition-colors truncate">
                            {entry.animeTitle}
                          </h3>
                          <p className="mt-0.5 text-xs font-medium text-zinc-300 truncate">
                            {entry.episodeTitle}
                          </p>
                          <p className="mt-1.5 text-xs text-zinc-400 line-clamp-2">
                            {entry.editorialSynopsis}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Continue Watching */}
              {continueWatching.length > 0 && (
                <section className="py-10 md:py-12">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-50 mb-5">
                    Continue Watching
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-6">
                    {continueWatching.map((entry) => (
                      <AnimeCard
                        key={entry.anime.id}
                        anime={entry.anime}
                        onSelect={setSelectedAnime}
                        isSaved={isSaved(entry.anime.id)}
                        onToggleSave={handleToggleSave}
                        progressText={`Ep ${entry.episode} · ${entry.watchedEpisodes.length} seen`}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Latest Airing Episodes */}
              {homeData && homeData.recentlyReleased.length > 0 && (
                <section id="airing-section" className="py-10 md:py-12">
                  <div className="flex items-end justify-between gap-4 mb-6">
                    <div>
                      <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-zinc-50">
                        Latest Releases
                      </h2>
                      <p className="mt-1 text-sm text-zinc-400">
                        New episodes appear here automatically as they broadcast.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-7">
                    {homeData.recentlyReleased.slice(0, 12).map((anime) => (
                      <AnimeCard
                        key={`recent-${anime.id}`}
                        anime={anime}
                        onSelect={setSelectedAnime}
                        isSaved={isSaved(anime.id)}
                        onToggleSave={handleToggleSave}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Trending Now */}
              {homeData && homeData.trending.length > 0 && (
                <section className="py-10 md:py-12 border-t border-zinc-800/70">
                  <div className="flex items-end justify-between gap-4 mb-6">
                    <div>
                      <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-zinc-50">
                        Trending This Season
                      </h2>
                      <p className="mt-1 text-sm text-zinc-400">
                        Most watched series climbing the seasonal charts.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-7">
                    {homeData.trending.slice(0, 12).map((anime) => (
                      <AnimeCard
                        key={`trend-${anime.id}`}
                        anime={anime}
                        onSelect={setSelectedAnime}
                        isSaved={isSaved(anime.id)}
                        onToggleSave={handleToggleSave}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Filterable Full Catalog Explorer */}
              <section id="explore-section" className="py-10 md:py-14 border-t border-zinc-800/70">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
                  <div>
                    <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-zinc-50">
                      Explore Catalog
                    </h2>
                    <p className="mt-1 text-sm text-zinc-400">
                      Filter across genres and sort by score, popularity, or release date.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label htmlFor="catalog-sort" className="text-xs text-zinc-400 whitespace-nowrap">
                      Sort by
                    </label>
                    <select
                      id="catalog-sort"
                      value={selectedSort}
                      onChange={(e) => setSelectedSort(e.target.value)}
                      className="bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs font-medium rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer"
                    >
                      {SORT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Interactive genre filter tabs */}
                <div
                  className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-2 mb-6"
                  role="tablist"
                  aria-label="Filter by genre"
                >
                  {GENRES.map((genre) => {
                    const active = genre === selectedGenre;
                    return (
                      <button
                        key={genre}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedGenre(genre)}
                        className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-amber-400 text-zinc-950 font-semibold'
                            : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100'
                        }`}
                      >
                        {genre}
                      </button>
                    );
                  })}
                </div>

                {catalogLoading && catalogItems.length === 0 ? (
                  <div className="py-16 flex justify-center">
                    <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
                  </div>
                ) : catalogItems.length === 0 ? (
                  <div className="py-14 text-center border border-zinc-800/80 rounded-lg bg-zinc-900/30">
                    <p className="text-sm text-zinc-400">
                      No anime matched this filter. Try selecting another genre.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-7">
                      {catalogItems.map((anime) => (
                        <AnimeCard
                          key={`cat-${anime.id}`}
                          anime={anime}
                          onSelect={setSelectedAnime}
                          isSaved={isSaved(anime.id)}
                          onToggleSave={handleToggleSave}
                        />
                      ))}
                    </div>

                    {catalogHasNext && (
                      <div className="mt-10 flex justify-center">
                        <button
                          type="button"
                          onClick={() => void fetchCatalog(selectedGenre, selectedSort, catalogPage + 1, true)}
                          disabled={catalogLoading}
                          className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-zinc-100 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 rounded-md transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {catalogLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                          <span>{catalogLoading ? 'Loading...' : 'Load more'}</span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </section>

              {/* Top Rated */}
              {homeData && homeData.topRated.length > 0 && (
                <section className="py-10 md:py-12 border-t border-zinc-800/70">
                  <div className="mb-6">
                    <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-zinc-50">
                      All-Time Favorites
                    </h2>
                    <p className="mt-1 text-sm text-zinc-400">
                      Highest-rated anime series and films across the catalog.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-7">
                    {homeData.topRated.slice(0, 6).map((anime) => (
                      <AnimeCard
                        key={`top-${anime.id}`}
                        anime={anime}
                        onSelect={setSelectedAnime}
                        isSaved={isSaved(anime.id)}
                        onToggleSave={handleToggleSave}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Weekly Schedule */}
              <ScheduleSection
                entries={scheduleEntries}
                onSelectAnime={setSelectedAnime}
              />
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-zinc-800/80 bg-[#070709]">
        <div className="mx-auto max-w-[1440px] px-5 md:px-10 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-semibold text-zinc-200">KuroReel</span>
            <span>Automated anime discovery &amp; official watch directory.</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate('airing')}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Airing
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('schedule')}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Schedule
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('studio')}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              AI Studio
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('watchlist')}
              className="hover:text-zinc-200 transition-colors cursor-pointer"
            >
              Watchlist
            </button>
          </div>
        </div>
      </footer>

      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={setSelectedAnime}
        initialTrending={homeData?.trending ?? []}
      />

      <WatchModal
        anime={selectedAnime}
        onClose={() => setSelectedAnime(null)}
        onSelectAnime={setSelectedAnime}
        isSaved={selectedAnime ? isSaved(selectedAnime.id) : false}
        onToggleSave={handleToggleSave}
        progress={selectedAnime ? progressMap[String(selectedAnime.id)] : undefined}
        onMarkEpisode={handleMarkEpisode}
      />
    </div>
  );
}

export interface StreamingLink {
  site: string;
  url: string;
  type: 'STREAMING' | 'INFO' | 'SOCIAL' | string;
  isFreeFriendly: boolean;
}

export interface AnimeTrailer {
  id: string;
  site: string;
  embedUrl: string | null;
  thumbnail: string | null;
}

export interface AnimeCharacter {
  id: number;
  name: string;
  role: string;
  image: string | null;
  voiceActor: string | null;
}

export interface NextAiringEpisode {
  airingAt: number; // unix seconds
  timeUntilAiring: number;
  episode: number;
}

export interface AnimeSummary {
  id: number;
  malId: number | null;
  title: string;
  nativeTitle: string | null;
  romajiTitle: string | null;
  description: string;
  coverImage: string;
  bannerImage: string | null;
  accentColor: string | null;
  format: string; // TV, MOVIE, OVA, ONA, SPECIAL
  status: string; // RELEASING, FINISHED, NOT_YET_RELEASED
  season: string | null;
  seasonYear: number | null;
  episodes: number | null;
  duration: number | null;
  averageScore: number | null; // 0-100
  popularity: number;
  genres: string[];
  studios: string[];
  nextAiringEpisode: NextAiringEpisode | null;
  latestEpisode: number | null;
  trailer: AnimeTrailer | null;
  isFallbackArt?: boolean;
}

export interface AnimeDetail extends AnimeSummary {
  streamingLinks: StreamingLink[];
  characters: AnimeCharacter[];
  recommendations: AnimeSummary[];
  source: string | null;
  countryOfOrigin: string | null;
  startDate: string | null;
}

export interface ScheduleEntry {
  id: number;
  episode: number;
  airingAt: number; // unix seconds
  timeUntilAiring: number;
  media: AnimeSummary;
}

export interface HomeFeedResponse {
  heroSlides: AnimeSummary[];
  trending: AnimeSummary[];
  airingNow: AnimeSummary[];
  recentlyReleased: AnimeSummary[];
  topRated: AnimeSummary[];
  upcoming: AnimeSummary[];
  lastSyncedAt: string;
  nextSyncAt: string;
  source: 'anilist' | 'jikan' | 'curated';
  autoRefreshMinutes: number;
  totalCatalogCount: number;
}

export interface CatalogResponse {
  items: AnimeSummary[];
  page: number;
  hasNextPage: boolean;
  total: number;
  source: 'anilist' | 'jikan' | 'curated';
  lastSyncedAt: string;
}

export interface ScheduleResponse {
  entries: ScheduleEntry[];
  lastSyncedAt: string;
  source: 'anilist' | 'jikan' | 'curated';
}

export interface WatchProgressEntry {
  anime: AnimeSummary;
  episode: number;
  watchedEpisodes: number[];
  updatedAt: string;
}

export type AiItemStatus = 'pending' | 'published' | 'dismissed';

export interface AiPublishItem {
  id: string;
  animeId: number;
  animeTitle: string;
  episode: number;
  coverImage: string;
  bannerImage: string | null;
  format: string;
  seasonYear: number | null;
  averageScore: number | null;
  genres: string[];
  studios: string[];
  episodeTitle: string;
  editorialSynopsis: string;
  watchNote: string;
  moodLabel: string;
  contentNote: string;
  highlightTags: string[];
  recommendedNextAction: string;
  videoUrl: string | null;
  sourceName: string;
  status: AiItemStatus;
  origin: 'auto-scan' | 'manual-ai';
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  animeSnapshot: AnimeSummary;
}

export interface AiScanRun {
  id: string;
  startedAt: string;
  finishedAt: string;
  trigger: 'scheduled' | 'manual';
  scannedCount: number;
  queuedCount: number;
  publishedCount: number;
  status: 'success' | 'partial' | 'error';
  message: string;
}

export interface AiSettings {
  autoScanEnabled: boolean;
  autoPublishEnabled: boolean;
  scanIntervalMinutes: number;
  maxItemsPerRun: number;
}

export interface AiStateResponse {
  settings: AiSettings;
  items: AiPublishItem[];
  runs: AiScanRun[];
  nextRunAt: string | null;
  isRunning: boolean;
}


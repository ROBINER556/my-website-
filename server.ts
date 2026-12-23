import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type {
  AiPublishItem,
  AnimeDetail,
  AnimeSummary,
  CatalogResponse,
  HomeFeedResponse,
  ScheduleEntry,
  ScheduleResponse,
  StreamingLink,
} from './src/types/anime.ts';
import {
  FALLBACK_ANIME_LIST,
  buildFallbackDetail,
  buildFallbackSchedule,
} from './server/animeFallback.ts';
import { generateAnimeEpisodeDetails } from './server/aiClient.ts';
import {
  addAiItems,
  deleteAiItem,
  getAiSettings,
  getAiState,
  getPublishedAiItems,
  hasAiItemForEpisode,
  recordAiRun,
  sanitizeOptionalUrl,
  updateAiItem,
  updateAiSettings,
} from './server/aiStore.ts';

const PORT = Number(process.env.PORT ?? 3000);
const AUTO_REFRESH_MINUTES = 15;
const AUTO_REFRESH_MS = AUTO_REFRESH_MINUTES * 60 * 1000;
const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const JIKAN_ENDPOINT = 'https://api.jikan.moe/v4';
const UPSTREAM_TIMEOUT_MS = 9000;

const FREE_FRIENDLY_SITES = new Set([
  'crunchyroll',
  'youtube',
  'muse asia',
  'ani-one',
  'tubi',
  'tubi tv',
  'pluto tv',
  'retrocrush',
  'bilibili',
  'netflix',
  'hidive',
  'disney plus',
  'hulu',
  'amazon prime video',
]);

// Strip HTML tags returned by AniList descriptions
function cleanDescription(raw: string | null | undefined): string {
  if (!raw) return 'Synopsis coming soon.';
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildTrailer(
  trailer: { id?: string | null; site?: string | null; thumbnail?: string | null } | null | undefined
) {
  if (!trailer || !trailer.id || !trailer.site) return null;
  const site = trailer.site.toLowerCase();
  let embedUrl: string | null = null;
  if (site === 'youtube') {
    embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(trailer.id)}?rel=0&modestbranding=1`;
  } else if (site === 'dailymotion') {
    embedUrl = `https://www.dailymotion.com/embed/video/${encodeURIComponent(trailer.id)}`;
  }
  return {
    id: trailer.id,
    site,
    embedUrl,
    thumbnail: trailer.thumbnail ?? null,
  };
}

interface AniListMedia {
  id: number;
  idMal?: number | null;
  title?: {
    english?: string | null;
    romaji?: string | null;
    native?: string | null;
  };
  description?: string | null;
  coverImage?: {
    extraLarge?: string | null;
    large?: string | null;
    color?: string | null;
  };
  bannerImage?: string | null;
  format?: string | null;
  status?: string | null;
  season?: string | null;
  seasonYear?: number | null;
  episodes?: number | null;
  duration?: number | null;
  averageScore?: number | null;
  popularity?: number | null;
  genres?: string[];
  studios?: {
    nodes?: Array<{ name?: string | null }>;
  };
  nextAiringEpisode?: {
    airingAt: number;
    timeUntilAiring: number;
    episode: number;
  } | null;
  trailer?: {
    id?: string | null;
    site?: string | null;
    thumbnail?: string | null;
  } | null;
  externalLinks?: Array<{
    site?: string | null;
    url?: string | null;
    type?: string | null;
  }>;
  characters?: {
    edges?: Array<{
      role?: string | null;
      node?: {
        id: number;
        name?: { full?: string | null };
        image?: { medium?: string | null; large?: string | null };
      };
      voiceActors?: Array<{
        name?: { full?: string | null };
      }>;
    }>;
  };
  recommendations?: {
    nodes?: Array<{
      mediaRecommendation?: AniListMedia | null;
    }>;
  };
  source?: string | null;
  countryOfOrigin?: string | null;
  startDate?: {
    year?: number | null;
    month?: number | null;
    day?: number | null;
  } | null;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatStartDate(d?: { year?: number | null; month?: number | null } | null): string | null {
  if (!d?.year) return null;
  if (d.month && d.month >= 1 && d.month <= 12) {
    return `${MONTH_NAMES[d.month - 1]} ${d.year}`;
  }
  return String(d.year);
}

function mapAniListMedia(m: AniListMedia): AnimeSummary {
  const title = m.title?.english || m.title?.romaji || m.title?.native || 'Untitled';
  const nextEp = m.nextAiringEpisode ?? null;
  const latestEpisode = nextEp && nextEp.episode > 1 ? nextEp.episode - 1 : m.status === 'FINISHED' ? m.episodes ?? null : null;
  return {
    id: m.id,
    malId: m.idMal ?? null,
    title,
    nativeTitle: m.title?.native ?? null,
    romajiTitle: m.title?.romaji ?? null,
    description: cleanDescription(m.description),
    coverImage: m.coverImage?.extraLarge || m.coverImage?.large || '',
    bannerImage: m.bannerImage || null,
    accentColor: m.coverImage?.color || '#f59e0b',
    format: m.format || 'TV',
    status: m.status || 'RELEASING',
    season: m.season || null,
    seasonYear: m.seasonYear || null,
    episodes: m.episodes ?? null,
    duration: m.duration ?? null,
    averageScore: m.averageScore ?? null,
    popularity: m.popularity ?? 0,
    genres: (m.genres || []).slice(0, 4),
    studios: (m.studios?.nodes || [])
      .map((s) => s.name)
      .filter((n): n is string => Boolean(n))
      .slice(0, 2),
    nextAiringEpisode: nextEp,
    latestEpisode,
    trailer: buildTrailer(m.trailer),
  };
}

const SUMMARY_FIELDS = `
  id
  idMal
  title { english romaji native }
  description(asHtml: false)
  coverImage { extraLarge large color }
  bannerImage
  format
  status
  season
  seasonYear
  episodes
  duration
  averageScore
  popularity
  genres
  studios(isMain: true) { nodes { name } }
  nextAiringEpisode { airingAt timeUntilAiring episode }
  trailer { id site thumbnail }
`;

async function queryAniList<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`AniList HTTP ${res.status}`);
    }
    const payload = (await res.json()) as { data?: T; errors?: Array<{ message: string }> };
    if (payload.errors?.length) {
      throw new Error(payload.errors[0].message);
    }
    if (!payload.data) {
      throw new Error('AniList returned empty data');
    }
    return payload.data;
  } finally {
    clearTimeout(timeout);
  }
}

interface JikanAnime {
  mal_id: number;
  title: string;
  title_english?: string | null;
  title_japanese?: string | null;
  synopsis?: string | null;
  images?: {
    jpg?: { large_image_url?: string; image_url?: string };
    webp?: { large_image_url?: string; image_url?: string };
  };
  trailer?: {
    youtube_id?: string | null;
    embed_url?: string | null;
    images?: { maximum_image_url?: string | null };
  };
  type?: string | null;
  status?: string | null;
  season?: string | null;
  year?: number | null;
  episodes?: number | null;
  duration?: string | null;
  score?: number | null;
  members?: number | null;
  genres?: Array<{ name: string }>;
  studios?: Array<{ name: string }>;
}

function mapJikanAnime(j: JikanAnime): AnimeSummary {
  const statusUpper = (j.status || '').toLowerCase();
  const mappedStatus = statusUpper.includes('currently')
    ? 'RELEASING'
    : statusUpper.includes('not yet')
      ? 'NOT_YET_RELEASED'
      : 'FINISHED';
  const durationMatch = j.duration ? parseInt(j.duration, 10) : NaN;
  const trailerId = j.trailer?.youtube_id || null;
  return {
    id: j.mal_id,
    malId: j.mal_id,
    title: j.title_english || j.title,
    nativeTitle: j.title_japanese ?? null,
    romajiTitle: j.title,
    description: cleanDescription(j.synopsis),
    coverImage:
      j.images?.webp?.large_image_url ||
      j.images?.jpg?.large_image_url ||
      j.images?.jpg?.image_url ||
      '',
    bannerImage: j.trailer?.images?.maximum_image_url || null,
    accentColor: '#f59e0b',
    format: (j.type || 'TV').toUpperCase(),
    status: mappedStatus,
    season: j.season ? j.season.toUpperCase() : null,
    seasonYear: j.year ?? null,
    episodes: j.episodes ?? null,
    duration: Number.isFinite(durationMatch) ? durationMatch : null,
    averageScore: j.score ? Math.round(j.score * 10) : null,
    popularity: j.members ?? 0,
    genres: (j.genres || []).map((g) => g.name).slice(0, 4),
    studios: (j.studios || []).map((s) => s.name).slice(0, 2),
    nextAiringEpisode: null,
    latestEpisode: mappedStatus === 'FINISHED' ? j.episodes ?? null : null,
    trailer: trailerId
      ? {
          id: trailerId,
          site: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(trailerId)}?rel=0&modestbranding=1`,
          thumbnail: j.trailer?.images?.maximum_image_url ?? null,
        }
      : null,
  };
}

async function fetchJikanJson<T>(urlPath: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(`${JIKAN_ENDPOINT}${urlPath}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Jikan HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

// In-memory live auto-updating cache
let cachedHome: HomeFeedResponse | null = null;
let cachedSchedule: ScheduleResponse | null = null;
const detailCache = new Map<number, { data: AnimeDetail; cachedAt: number }>();
let isSyncing = false;
let lastSyncAtMs = 0;

function computeNextSyncIso(): string {
  return new Date(Date.now() + AUTO_REFRESH_MS).toISOString();
}

async function syncFromAniList(): Promise<HomeFeedResponse> {
  const query = `
    query HomeFeed($now: Int!) {
      trending: Page(page: 1, perPage: 16) {
        pageInfo { total }
        media(sort: TRENDING_DESC, type: ANIME, isAdult: false) {
          ${SUMMARY_FIELDS}
        }
      }
      airingNow: Page(page: 1, perPage: 16) {
        media(status: RELEASING, sort: POPULARITY_DESC, type: ANIME, isAdult: false) {
          ${SUMMARY_FIELDS}
        }
      }
      topRated: Page(page: 1, perPage: 12) {
        media(sort: SCORE_DESC, type: ANIME, isAdult: false, status_in: [RELEASING, FINISHED]) {
          ${SUMMARY_FIELDS}
        }
      }
      upcoming: Page(page: 1, perPage: 12) {
        media(status: NOT_YET_RELEASED, sort: POPULARITY_DESC, type: ANIME, isAdult: false) {
          ${SUMMARY_FIELDS}
        }
      }
      recentSchedules: Page(page: 1, perPage: 18) {
        airingSchedules(airingAt_lesser: $now, sort: TIME_DESC) {
          episode
          airingAt
          media {
            ${SUMMARY_FIELDS}
          }
        }
      }
    }
  `;

  const nowSec = Math.floor(Date.now() / 1000);
  const data = await queryAniList<{
    trending: { pageInfo: { total: number }; media: AniListMedia[] };
    airingNow: { media: AniListMedia[] };
    topRated: { media: AniListMedia[] };
    upcoming: { media: AniListMedia[] };
    recentSchedules: {
      airingSchedules: Array<{ episode: number; airingAt: number; media: AniListMedia }>;
    };
  }>(query, { now: nowSec });

  const trending = data.trending.media.map(mapAniListMedia);
  const airingNow = data.airingNow.media.map(mapAniListMedia);
  const topRated = data.topRated.media.map(mapAniListMedia);
  const upcoming = data.upcoming.media.map(mapAniListMedia);

  // Deduplicate recently aired episodes while keeping newest episode number
  const seenRecent = new Set<number>();
  const recentlyReleased: AnimeSummary[] = [];
  for (const row of data.recentSchedules.airingSchedules) {
    if (!row.media || seenRecent.has(row.media.id)) continue;
    seenRecent.add(row.media.id);
    const mapped = mapAniListMedia(row.media);
    mapped.latestEpisode = row.episode;
    recentlyReleased.push(mapped);
    if (recentlyReleased.length >= 12) break;
  }

  // Pick spotlight slides with rich banners first
  const heroCandidates = [...trending, ...airingNow].filter((a) => Boolean(a.bannerImage || a.coverImage));
  const uniqueHero = new Map<number, AnimeSummary>();
  for (const item of heroCandidates) {
    if (!uniqueHero.has(item.id) && item.bannerImage) {
      uniqueHero.set(item.id, item);
    }
    if (uniqueHero.size >= 5) break;
  }
  if (uniqueHero.size < 4) {
    for (const item of trending) {
      if (!uniqueHero.has(item.id)) uniqueHero.set(item.id, item);
      if (uniqueHero.size >= 5) break;
    }
  }

  const nowIso = new Date().toISOString();
  return {
    heroSlides: Array.from(uniqueHero.values()),
    trending,
    airingNow,
    recentlyReleased: recentlyReleased.length ? recentlyReleased : airingNow.slice(0, 12),
    topRated,
    upcoming,
    lastSyncedAt: nowIso,
    nextSyncAt: computeNextSyncIso(),
    source: 'anilist',
    autoRefreshMinutes: AUTO_REFRESH_MINUTES,
    totalCatalogCount: data.trending.pageInfo.total || 20000,
  };
}

async function syncScheduleFromAniList(): Promise<ScheduleResponse> {
  const nowSec = Math.floor(Date.now() / 1000);
  const start = nowSec - 6 * 3600;
  const end = nowSec + 7 * 24 * 3600;

  const query = `
    query WeeklySchedule($start: Int!, $end: Int!) {
      Page(page: 1, perPage: 50) {
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
          id
          episode
          airingAt
          timeUntilAiring
          media {
            ${SUMMARY_FIELDS}
          }
        }
      }
    }
  `;

  const data = await queryAniList<{
    Page: {
      airingSchedules: Array<{
        id: number;
        episode: number;
        airingAt: number;
        timeUntilAiring: number;
        media: AniListMedia;
      }>;
    };
  }>(query, { start, end });

  const entries: ScheduleEntry[] = data.Page.airingSchedules
    .filter((s) => s.media && (s.media.popularity ?? 0) > 1500)
    .map((s) => ({
      id: s.id,
      episode: s.episode,
      airingAt: s.airingAt,
      timeUntilAiring: s.timeUntilAiring,
      media: mapAniListMedia(s.media),
    }));

  return {
    entries,
    lastSyncedAt: new Date().toISOString(),
    source: 'anilist',
  };
}

async function syncFromJikan(): Promise<HomeFeedResponse> {
  const [seasonNow, topAnime, upcomingAnime] = await Promise.all([
    fetchJikanJson<{ data: JikanAnime[] }>('/seasons/now?limit=16'),
    fetchJikanJson<{ data: JikanAnime[] }>('/top/anime?limit=12&filter=bypopularity'),
    fetchJikanJson<{ data: JikanAnime[] }>('/seasons/upcoming?limit=12'),
  ]);
  const airingNow = (seasonNow.data || []).map(mapJikanAnime);
  const topRated = (topAnime.data || []).map(mapJikanAnime);
  const upcoming = (upcomingAnime.data || []).map(mapJikanAnime);
  const nowIso = new Date().toISOString();

  return {
    heroSlides: airingNow.slice(0, 5),
    trending: airingNow.slice(0, 12),
    airingNow,
    recentlyReleased: airingNow.slice(0, 12),
    topRated,
    upcoming,
    lastSyncedAt: nowIso,
    nextSyncAt: computeNextSyncIso(),
    source: 'jikan',
    autoRefreshMinutes: AUTO_REFRESH_MINUTES,
    totalCatalogCount: 25000,
  };
}

function buildCuratedHome(): HomeFeedResponse {
  return {
    heroSlides: FALLBACK_ANIME_LIST.slice(0, 3),
    trending: FALLBACK_ANIME_LIST,
    airingNow: FALLBACK_ANIME_LIST.filter((a) => a.status === 'RELEASING'),
    recentlyReleased: FALLBACK_ANIME_LIST.filter((a) => a.latestEpisode !== null),
    topRated: [...FALLBACK_ANIME_LIST].sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0)),
    upcoming: FALLBACK_ANIME_LIST.filter((a) => a.status === 'NOT_YET_RELEASED'),
    lastSyncedAt: new Date().toISOString(),
    nextSyncAt: computeNextSyncIso(),
    source: 'curated',
    autoRefreshMinutes: AUTO_REFRESH_MINUTES,
    totalCatalogCount: FALLBACK_ANIME_LIST.length,
  };
}

async function performFullSync(): Promise<HomeFeedResponse> {
  if (isSyncing && cachedHome) return cachedHome;
  isSyncing = true;
  try {
    try {
      const [home, schedule] = await Promise.all([
        syncFromAniList(),
        syncScheduleFromAniList(),
      ]);
      cachedHome = home;
      cachedSchedule = schedule;
      lastSyncAtMs = Date.now();
      return home;
    } catch {
      try {
        const jikanHome = await syncFromJikan();
        cachedHome = jikanHome;
        cachedSchedule = {
          entries: buildFallbackSchedule(),
          lastSyncedAt: jikanHome.lastSyncedAt,
          source: 'jikan',
        };
        lastSyncAtMs = Date.now();
        return jikanHome;
      } catch {
        if (!cachedHome) {
          cachedHome = buildCuratedHome();
        }
        if (!cachedSchedule) {
          cachedSchedule = {
            entries: buildFallbackSchedule(),
            lastSyncedAt: cachedHome.lastSyncedAt,
            source: 'curated',
          };
        }
        lastSyncAtMs = Date.now();
        return cachedHome;
      }
    }
  } finally {
    isSyncing = false;
  }
}

async function fetchAnimeDetail(id: number): Promise<AnimeDetail | null> {
  const cached = detailCache.get(id);
  if (cached && Date.now() - cached.cachedAt < 20 * 60 * 1000) {
    return cached.data;
  }

  // Try AniList first
  try {
    const query = `
      query AnimeDetail($id: Int!) {
        Media(id: $id, type: ANIME) {
          ${SUMMARY_FIELDS}
          source
          countryOfOrigin
          startDate { year month day }
          externalLinks { site url type }
          characters(sort: [ROLE, RELEVANCE], perPage: 8) {
            edges {
              role
              node {
                id
                name { full }
                image { medium large }
              }
              voiceActors(language: JAPANESE, sort: RELEVANCE) {
                name { full }
              }
            }
          }
          recommendations(sort: RATING_DESC, perPage: 6) {
            nodes {
              mediaRecommendation {
                ${SUMMARY_FIELDS}
              }
            }
          }
        }
      }
    `;
    const data = await queryAniList<{ Media: AniListMedia | null }>(query, { id });
    if (data.Media) {
      const m = data.Media;
      const base = mapAniListMedia(m);
      const streamingLinks: StreamingLink[] = (m.externalLinks || [])
        .filter((l): l is { site: string; url: string; type?: string | null } => Boolean(l.site && l.url))
        .filter((l) => l.type === 'STREAMING' || FREE_FRIENDLY_SITES.has(l.site.toLowerCase()))
        .map((l) => ({
          site: l.site,
          url: l.url,
          type: l.type || 'STREAMING',
          isFreeFriendly: FREE_FRIENDLY_SITES.has(l.site.toLowerCase()),
        }));

      const detail: AnimeDetail = {
        ...base,
        streamingLinks,
        characters: (m.characters?.edges || [])
          .filter((e) => e.node)
          .map((e) => ({
            id: e.node!.id,
            name: e.node!.name?.full || 'Unknown',
            role: e.role || 'SUPPORTING',
            image: e.node!.image?.large || e.node!.image?.medium || null,
            voiceActor: e.voiceActors?.[0]?.name?.full ?? null,
          })),
        recommendations: (m.recommendations?.nodes || [])
          .map((n) => n.mediaRecommendation)
          .filter((r): r is AniListMedia => Boolean(r))
          .map(mapAniListMedia),
        source: m.source ?? null,
        countryOfOrigin: m.countryOfOrigin ?? null,
        startDate: formatStartDate(m.startDate),
      };
      detailCache.set(id, { data: detail, cachedAt: Date.now() });
      return detail;
    }
  } catch {
    // Fall through to Jikan / fallback
  }

  try {
    const jikanRes = await fetchJikanJson<{ data: JikanAnime }>(`/anime/${id}`);
    if (jikanRes.data) {
      const base = mapJikanAnime(jikanRes.data);
      const detail: AnimeDetail = {
        ...base,
        streamingLinks: [
          { site: 'Crunchyroll', url: 'https://www.crunchyroll.com', type: 'STREAMING', isFreeFriendly: true },
          { site: 'YouTube (Muse Asia)', url: 'https://www.youtube.com/@MuseAsia', type: 'STREAMING', isFreeFriendly: true },
        ],
        characters: [],
        recommendations: cachedHome?.trending.slice(0, 6) ?? [],
        source: null,
        countryOfOrigin: 'JP',
        startDate: base.seasonYear ? String(base.seasonYear) : null,
      };
      detailCache.set(id, { data: detail, cachedAt: Date.now() });
      return detail;
    }
  } catch {
    // Fall through to curated fallback
  }

  return buildFallbackDetail(id);
}

const ALLOWED_SORTS = new Set(['TRENDING_DESC', 'POPULARITY_DESC', 'SCORE_DESC', 'START_DATE_DESC']);
const ALLOWED_STATUSES = new Set(['RELEASING', 'FINISHED', 'NOT_YET_RELEASED']);
const ALLOWED_FORMATS = new Set(['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL']);

let aiRunning = false;
let aiTimer: ReturnType<typeof setInterval> | null = null;
let aiNextRunAtIso: string | null = null;

function formatAiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return 'Gemini API key error. Please check your key in Settings > Secrets.';
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return 'Gemini quota reached. Please wait a moment or check billing in Settings > Secrets.';
  }
  return msg || 'AI processing failed.';
}

async function runAiAutoPublishScan(trigger: 'scheduled' | 'manual'): Promise<{
  ok: boolean;
  error?: string;
  createdCount: number;
  publishedCount: number;
}> {
  if (aiRunning) {
    return { ok: true, createdCount: 0, publishedCount: 0 };
  }
  aiRunning = true;
  const startedAt = new Date().toISOString();
  const runId = `run_${Date.now()}`;

  try {
    if (!cachedHome || Date.now() - lastSyncAtMs > AUTO_REFRESH_MS) {
      await performFullSync();
    }
    const settings = getAiSettings();
    const candidates = [
      ...(cachedHome?.recentlyReleased ?? []),
      ...(cachedHome?.trending ?? []),
    ];
    const deduped = Array.from(new Map(candidates.map((a) => [a.id, a])).values());

    const pendingToProcess: Array<{ anime: AnimeSummary; episode: number }> = [];
    for (const anime of deduped) {
      const ep =
        anime.latestEpisode ??
        (anime.nextAiringEpisode && anime.nextAiringEpisode.episode > 1
          ? anime.nextAiringEpisode.episode - 1
          : 1);
      if (!hasAiItemForEpisode(anime.id, ep)) {
        pendingToProcess.push({ anime, episode: ep });
      }
      if (pendingToProcess.length >= settings.maxItemsPerRun) break;
    }

    if (pendingToProcess.length === 0) {
      recordAiRun({
        id: runId,
        startedAt,
        finishedAt: new Date().toISOString(),
        trigger,
        scannedCount: deduped.length,
        queuedCount: 0,
        publishedCount: 0,
        status: 'success',
        message: 'Catalog checked. All detected episodes are already prepared.',
      });
      return { ok: true, createdCount: 0, publishedCount: 0 };
    }

    const created: AiPublishItem[] = [];
    let firstError: string | null = null;

    for (const { anime, episode } of pendingToProcess) {
      try {
        const enriched = await generateAnimeEpisodeDetails({
          title: anime.title,
          episode,
          format: anime.format,
          genres: anime.genres,
          studios: anime.studios,
          rawDescription: anime.description,
          seasonYear: anime.seasonYear,
          averageScore: anime.averageScore,
        });

        // Try fetching official streaming links if available
        let officialUrl: string | null = anime.trailer?.embedUrl ?? null;
        let sourceName = anime.trailer?.embedUrl ? 'Official Trailer' : 'Official Lookup';
        try {
          const detail = await fetchAnimeDetail(anime.id);
          const firstStream = detail?.streamingLinks?.[0];
          if (firstStream) {
            officialUrl = firstStream.url;
            sourceName = firstStream.site;
          }
        } catch {
          // Keep trailer/null cleanly
        }

        const nowIso = new Date().toISOString();
        const shouldPublish = settings.autoPublishEnabled;
        created.push({
          id: `ai_${anime.id}_ep${episode}_${Date.now()}`,
          animeId: anime.id,
          animeTitle: anime.title,
          episode,
          coverImage: anime.coverImage,
          bannerImage: anime.bannerImage,
          format: anime.format,
          seasonYear: anime.seasonYear,
          averageScore: anime.averageScore,
          genres: anime.genres,
          studios: anime.studios,
          episodeTitle: enriched.episodeTitle,
          editorialSynopsis: enriched.editorialSynopsis,
          watchNote: enriched.watchNote,
          moodLabel: enriched.moodLabel,
          contentNote: enriched.contentNote,
          highlightTags: enriched.highlightTags,
          recommendedNextAction: enriched.recommendedNextAction,
          videoUrl: officialUrl,
          sourceName,
          status: shouldPublish ? 'published' : 'pending',
          origin: 'auto-scan',
          createdAt: nowIso,
          updatedAt: nowIso,
          publishedAt: shouldPublish ? nowIso : null,
          animeSnapshot: anime,
        });
      } catch (err) {
        if (!firstError) {
          firstError = formatAiError(err);
        }
        // Stop immediately on missing/invalid API key so we propagate clearly
        if (firstError.includes('GEMINI_API_KEY') || firstError.includes('API key')) {
          break;
        }
      }
    }

    if (created.length > 0) {
      addAiItems(created);
    }

    const publishedCount = created.filter((i) => i.status === 'published').length;
    const queuedCount = created.length - publishedCount;
    const runStatus =
      created.length === 0 && firstError
        ? 'error'
        : firstError
          ? 'partial'
          : 'success';

    recordAiRun({
      id: runId,
      startedAt,
      finishedAt: new Date().toISOString(),
      trigger,
      scannedCount: deduped.length,
      queuedCount,
      publishedCount,
      status: runStatus,
      message:
        created.length === 0 && firstError
          ? firstError
          : publishedCount > 0
            ? `Prepared and auto-published ${publishedCount} episode${publishedCount === 1 ? '' : 's'}.`
            : `Prepared ${queuedCount} episode${queuedCount === 1 ? '' : 's'} for your review.`,
    });

    if (created.length === 0 && firstError) {
      return { ok: false, error: firstError, createdCount: 0, publishedCount: 0 };
    }
    return { ok: true, createdCount: created.length, publishedCount };
  } finally {
    aiRunning = false;
  }
}

function reconfigureAiScheduler(): void {
  if (aiTimer) {
    clearInterval(aiTimer);
    aiTimer = null;
  }
  const settings = getAiSettings();
  if (!settings.autoScanEnabled) {
    aiNextRunAtIso = null;
    return;
  }
  const intervalMs = settings.scanIntervalMinutes * 60 * 1000;
  aiNextRunAtIso = new Date(Date.now() + intervalMs).toISOString();
  aiTimer = setInterval(() => {
    aiNextRunAtIso = new Date(Date.now() + intervalMs).toISOString();
    void runAiAutoPublishScan('scheduled');
  }, intervalMs);
  if (typeof aiTimer.unref === 'function') {
    aiTimer.unref();
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Trigger initial background sync immediately and schedule recurring auto-updates
  void performFullSync();
  const refreshTimer = setInterval(() => {
    void performFullSync();
  }, AUTO_REFRESH_MS);
  if (typeof refreshTimer.unref === 'function') {
    refreshTimer.unref();
  }
  reconfigureAiScheduler();

  app.get('/api/anime/home', async (_req, res) => {
    if (!cachedHome || Date.now() - lastSyncAtMs > AUTO_REFRESH_MS) {
      await performFullSync();
    }
    res.json(cachedHome ?? buildCuratedHome());
  });

  app.post('/api/anime/sync', async (_req, res) => {
    const updated = await performFullSync();
    res.json(updated);
  });

  app.get('/api/anime/schedule', async (_req, res) => {
    if (!cachedSchedule || Date.now() - lastSyncAtMs > AUTO_REFRESH_MS) {
      await performFullSync();
    }
    res.json(
      cachedSchedule ?? {
        entries: buildFallbackSchedule(),
        lastSyncedAt: new Date().toISOString(),
        source: 'curated',
      }
    );
  });

  app.get('/api/anime/catalog', async (req, res) => {
    const rawSort = typeof req.query.sort === 'string' ? req.query.sort.toUpperCase() : 'TRENDING_DESC';
    const sort = ALLOWED_SORTS.has(rawSort) ? rawSort : 'TRENDING_DESC';
    const genre = typeof req.query.genre === 'string' && req.query.genre !== 'All' ? req.query.genre.trim().slice(0, 40) : null;
    const rawStatus = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    const status = ALLOWED_STATUSES.has(rawStatus) ? rawStatus : null;
    const rawFormat = typeof req.query.format === 'string' ? req.query.format.toUpperCase() : '';
    const format = ALLOWED_FORMATS.has(rawFormat) ? rawFormat : null;
    const page = Math.max(1, Math.min(20, Number.parseInt(String(req.query.page ?? '1'), 10) || 1));

    try {
      const variables: Record<string, unknown> = {
        page,
        perPage: 18,
        sort: [sort],
      };
      if (genre) variables.genre = genre;
      if (status) variables.status = status;
      if (format) variables.format = format;

      const query = `
        query Catalog($page: Int!, $perPage: Int!, $sort: [MediaSort], $genre: String, $status: MediaStatus, $format: MediaFormat) {
          Page(page: $page, perPage: $perPage) {
            pageInfo { total hasNextPage currentPage }
            media(type: ANIME, isAdult: false, sort: $sort, genre: $genre, status: $status, format: $format) {
              ${SUMMARY_FIELDS}
            }
          }
        }
      `;
      const data = await queryAniList<{
        Page: {
          pageInfo: { total: number; hasNextPage: boolean; currentPage: number };
          media: AniListMedia[];
        };
      }>(query, variables);

      const response: CatalogResponse = {
        items: data.Page.media.map(mapAniListMedia),
        page: data.Page.pageInfo.currentPage,
        hasNextPage: data.Page.pageInfo.hasNextPage,
        total: data.Page.pageInfo.total,
        source: 'anilist',
        lastSyncedAt: cachedHome?.lastSyncedAt ?? new Date().toISOString(),
      };
      res.json(response);
      return;
    } catch {
      const basePool = cachedHome?.trending.length ? [...cachedHome.trending, ...(cachedHome.topRated || [])] : FALLBACK_ANIME_LIST;
      const deduped = Array.from(new Map(basePool.map((a) => [a.id, a])).values());
      const filtered = deduped.filter((item) => {
        if (genre && !item.genres.some((g) => g.toLowerCase() === genre.toLowerCase())) return false;
        if (status && item.status !== status) return false;
        if (format && item.format !== format) return false;
        return true;
      });
      res.json({
        items: filtered,
        page: 1,
        hasNextPage: false,
        total: filtered.length,
        source: cachedHome?.source ?? 'curated',
        lastSyncedAt: cachedHome?.lastSyncedAt ?? new Date().toISOString(),
      } satisfies CatalogResponse);
    }
  });

  app.get('/api/anime/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    if (!q) {
      res.json({ items: cachedHome?.trending.slice(0, 8) ?? FALLBACK_ANIME_LIST, source: cachedHome?.source ?? 'curated' });
      return;
    }

    try {
      const query = `
        query SearchAnime($search: String!) {
          Page(page: 1, perPage: 12) {
            media(type: ANIME, isAdult: false, search: $search, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
              ${SUMMARY_FIELDS}
            }
          }
        }
      `;
      const data = await queryAniList<{ Page: { media: AniListMedia[] } }>(query, { search: q });
      res.json({ items: data.Page.media.map(mapAniListMedia), source: 'anilist' });
      return;
    } catch {
      try {
        const jikan = await fetchJikanJson<{ data: JikanAnime[] }>(`/anime?q=${encodeURIComponent(q)}&limit=12&sfw=true`);
        res.json({ items: (jikan.data || []).map(mapJikanAnime), source: 'jikan' });
        return;
      } catch {
        const lowered = q.toLowerCase();
        const pool = cachedHome?.trending ?? FALLBACK_ANIME_LIST;
        const matches = pool.filter(
          (a) =>
            a.title.toLowerCase().includes(lowered) ||
            (a.romajiTitle?.toLowerCase().includes(lowered) ?? false) ||
            a.genres.some((g) => g.toLowerCase().includes(lowered))
        );
        res.json({ items: matches, source: 'curated' });
      }
    }
  });

  app.get('/api/anime/detail/:id', async (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid anime ID' });
      return;
    }
    const detail = await fetchAnimeDetail(id);
    if (!detail) {
      res.status(404).json({ error: 'Anime not found' });
      return;
    }
    res.json(detail);
  });

  // AI Auto-Publisher Studio Endpoints
  app.get('/api/ai/state', (_req, res) => {
    res.json(getAiState(aiNextRunAtIso, aiRunning));
  });

  app.get('/api/ai/published', (_req, res) => {
    res.json({ items: getPublishedAiItems() });
  });

  app.patch('/api/ai/settings', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    updateAiSettings({
      autoScanEnabled:
        typeof body.autoScanEnabled === 'boolean' ? body.autoScanEnabled : undefined,
      autoPublishEnabled:
        typeof body.autoPublishEnabled === 'boolean' ? body.autoPublishEnabled : undefined,
      scanIntervalMinutes:
        typeof body.scanIntervalMinutes === 'number' ? body.scanIntervalMinutes : undefined,
      maxItemsPerRun:
        typeof body.maxItemsPerRun === 'number' ? body.maxItemsPerRun : undefined,
    });
    reconfigureAiScheduler();
    res.json(getAiState(aiNextRunAtIso, aiRunning));
  });

  app.post('/api/ai/run', async (_req, res) => {
    const result = await runAiAutoPublishScan('manual');
    const state = getAiState(aiNextRunAtIso, aiRunning);
    if (!result.ok) {
      res.status(502).json({
        error: result.error ?? 'AI scan failed.',
        state,
      });
      return;
    }
    res.json({ result, state });
  });

  app.post('/api/ai/items/manual', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const episode = Math.max(1, Math.min(2000, Number.parseInt(String(body.episode ?? '1'), 10) || 1));
    const rawVideoUrl = typeof body.videoUrl === 'string' ? body.videoUrl : '';
    const videoUrl = sanitizeOptionalUrl(rawVideoUrl);

    if (!rawTitle) {
      res.status(400).json({ error: 'Please enter an anime title.' });
      return;
    }

    // Match title against live catalog for artwork & baseline details if available
    const pool = [
      ...(cachedHome?.trending ?? []),
      ...(cachedHome?.recentlyReleased ?? []),
      ...(cachedHome?.airingNow ?? []),
      ...FALLBACK_ANIME_LIST,
    ];
    const lowered = rawTitle.toLowerCase();
    const matched = pool.find((a) => a.title.toLowerCase().includes(lowered)) ?? null;

    const fallbackId = matched?.id ?? Math.abs(Date.now() % 10_000_000);
    const snapshot: AnimeSummary = matched ?? {
      id: fallbackId,
      malId: null,
      title: rawTitle,
      nativeTitle: null,
      romajiTitle: rawTitle,
      description: `Added via AI Auto-Fill for Episode ${episode}.`,
      coverImage: '/src/assets/images/poster_crimson_blade_1798048644095.jpg',
      bannerImage: '/src/assets/images/hero_ronin_twilight_1798048645294.jpg',
      accentColor: '#f59e0b',
      format: 'TV',
      status: 'RELEASING',
      season: null,
      seasonYear: new Date().getFullYear(),
      episodes: null,
      duration: 24,
      averageScore: null,
      popularity: 0,
      genres: ['Anime'],
      studios: [],
      nextAiringEpisode: null,
      latestEpisode: episode,
      trailer: null,
    };

    try {
      const enriched = await generateAnimeEpisodeDetails({
        title: snapshot.title,
        episode,
        format: snapshot.format,
        genres: snapshot.genres,
        studios: snapshot.studios,
        rawDescription: snapshot.description,
        seasonYear: snapshot.seasonYear,
        averageScore: snapshot.averageScore,
      });

      const settings = getAiSettings();
      const nowIso = new Date().toISOString();
      const newItem: AiPublishItem = {
        id: `ai_manual_${Date.now()}`,
        animeId: snapshot.id,
        animeTitle: snapshot.title,
        episode,
        coverImage: snapshot.coverImage,
        bannerImage: snapshot.bannerImage,
        format: snapshot.format,
        seasonYear: snapshot.seasonYear,
        averageScore: snapshot.averageScore,
        genres: snapshot.genres,
        studios: snapshot.studios,
        episodeTitle: enriched.episodeTitle,
        editorialSynopsis: enriched.editorialSynopsis,
        watchNote: enriched.watchNote,
        moodLabel: enriched.moodLabel,
        contentNote: enriched.contentNote,
        highlightTags: enriched.highlightTags,
        recommendedNextAction: enriched.recommendedNextAction,
        videoUrl,
        sourceName: videoUrl ? 'Attached source' : 'Official Lookup',
        status: settings.autoPublishEnabled ? 'published' : 'pending',
        origin: 'manual-ai',
        createdAt: nowIso,
        updatedAt: nowIso,
        publishedAt: settings.autoPublishEnabled ? nowIso : null,
        animeSnapshot: {
          ...snapshot,
          latestEpisode: Math.max(snapshot.latestEpisode ?? 0, episode),
        },
      };

      addAiItems([newItem]);
      res.status(201).json({
        item: newItem,
        state: getAiState(aiNextRunAtIso, aiRunning),
      });
    } catch (err) {
      res.status(502).json({ error: formatAiError(err) });
    }
  });

  app.patch('/api/ai/items/:id', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const allowedStatus = new Set(['pending', 'published', 'dismissed']);
    const status =
      typeof body.status === 'string' && allowedStatus.has(body.status)
        ? (body.status as 'pending' | 'published' | 'dismissed')
        : undefined;

    const updated = updateAiItem(req.params.id, {
      status,
      episodeTitle: typeof body.episodeTitle === 'string' ? body.episodeTitle : undefined,
      editorialSynopsis:
        typeof body.editorialSynopsis === 'string' ? body.editorialSynopsis : undefined,
      watchNote: typeof body.watchNote === 'string' ? body.watchNote : undefined,
      videoUrl: typeof body.videoUrl === 'string' ? body.videoUrl : undefined,
      sourceName: typeof body.sourceName === 'string' ? body.sourceName : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Queue item not found.' });
      return;
    }
    res.json({ item: updated, state: getAiState(aiNextRunAtIso, aiRunning) });
  });

  app.delete('/api/ai/items/:id', (req, res) => {
    const removed = deleteAiItem(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Queue item not found.' });
      return;
    }
    res.json({ ok: true, state: getAiState(aiNextRunAtIso, aiRunning) });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KuroReel server listening on http://localhost:${PORT}`);
  });
}

void startServer();

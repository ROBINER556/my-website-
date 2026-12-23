const LOCAL_FALLBACK_POSTERS = [
  '/src/assets/images/poster_crimson_blade_1798048644095.jpg',
  '/src/assets/images/poster_starlight_library_1798048645852.jpg',
  '/src/assets/images/poster_midnight_alley_1798048645108.jpg',
];

const LOCAL_FALLBACK_BANNERS = [
  '/src/assets/images/hero_ronin_twilight_1798048645294.jpg',
  '/src/assets/images/hero_orbital_drift_1798048643514.jpg',
];

export function getFallbackPoster(id: number): string {
  return LOCAL_FALLBACK_POSTERS[Math.abs(id) % LOCAL_FALLBACK_POSTERS.length];
}

export function getFallbackBanner(id: number): string {
  return LOCAL_FALLBACK_BANNERS[Math.abs(id) % LOCAL_FALLBACK_BANNERS.length];
}

export function formatRelativeSync(isoString: string | null | undefined, nowMs = Date.now()): string {
  if (!isoString) return 'Syncing';
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(isoString).getTime()) / 1000));
  if (diffSec < 45) return 'Updated just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Updated ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `Updated ${hrs}h ago`;
}

export function formatCountdown(airingAtUnix: number, nowSec = Math.floor(Date.now() / 1000)): string {
  const diff = airingAtUnix - nowSec;
  if (diff <= 0) return 'Aired';
  const days = Math.floor(diff / 86400);
  const hrs = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  if (days > 0) return `${days}d ${hrs}h`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export function formatNextRefresh(nextSyncIso: string | null | undefined, nowMs = Date.now()): string {
  if (!nextSyncIso) return '15m';
  const diffSec = Math.max(0, Math.floor((new Date(nextSyncIso).getTime() - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  if (mins >= 1) return `${mins}m`;
  return `${Math.max(1, diffSec)}s`;
}

export function formatStatusLabel(status: string): string {
  switch (status) {
    case 'RELEASING':
      return 'Airing';
    case 'NOT_YET_RELEASED':
      return 'Upcoming';
    case 'FINISHED':
      return 'Completed';
    default:
      return status;
  }
}

export function formatLocalTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatSourceLabel(source: 'anilist' | 'jikan' | 'curated'): string {
  switch (source) {
    case 'anilist':
      return 'Live feed';
    case 'jikan':
      return 'Mirror feed';
    default:
      return 'Featured catalog';
  }
}

export function getEpisodeCount(anime: {
  latestEpisode: number | null;
  episodes: number | null;
  nextAiringEpisode: { episode: number } | null;
  status: string;
}): number {
  if (anime.latestEpisode && anime.latestEpisode > 0) return anime.latestEpisode;
  if (anime.nextAiringEpisode && anime.nextAiringEpisode.episode > 1) {
    return anime.nextAiringEpisode.episode - 1;
  }
  if (anime.episodes && anime.episodes > 0 && anime.status === 'FINISHED') {
    return anime.episodes;
  }
  if (anime.episodes && anime.episodes > 0) return Math.min(anime.episodes, 12);
  return 1;
}

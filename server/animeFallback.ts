import type {
  AnimeDetail,
  AnimeSummary,
  ScheduleEntry,
} from '../src/types/anime.ts';

const ART = {
  heroRonin: '/src/assets/images/hero_ronin_twilight_1798048645294.jpg',
  heroOrbital: '/src/assets/images/hero_orbital_drift_1798048643514.jpg',
  posterBlade: '/src/assets/images/poster_crimson_blade_1798048644095.jpg',
  posterLibrary: '/src/assets/images/poster_starlight_library_1798048645852.jpg',
  posterAlley: '/src/assets/images/poster_midnight_alley_1798048645108.jpg',
};

function futureUnix(hoursFromNow: number): number {
  return Math.floor(Date.now() / 1000) + Math.round(hoursFromNow * 3600);
}

export const FALLBACK_ANIME_LIST: AnimeSummary[] = [
  {
    id: 900001,
    malId: 52991,
    title: 'Vespera of the Lantern Ridge',
    nativeTitle: '灯尾のヴェスペラ',
    romajiTitle: 'Tomoshibi no Vespera',
    description:
      'Along a rain-swept mountain pass where spirits cross once each autumn, a wandering swordsman guards the fragile pact between hidden shrine villages and the waking capital.',
    coverImage: ART.posterBlade,
    bannerImage: ART.heroRonin,
    accentColor: '#f59e0b',
    format: 'TV',
    status: 'RELEASING',
    season: 'FALL',
    seasonYear: 2026,
    episodes: 24,
    duration: 24,
    averageScore: 91,
    popularity: 184200,
    genres: ['Action', 'Adventure', 'Fantasy'],
    studios: ['Kurohane Studio'],
    nextAiringEpisode: {
      airingAt: futureUnix(9),
      timeUntilAiring: 9 * 3600,
      episode: 13,
    },
    latestEpisode: 12,
    trailer: {
      id: 'YE7VzlLtp-4',
      site: 'youtube',
      embedUrl: 'https://www.youtube.com/embed/YE7VzlLtp-4?rel=0',
      thumbnail: ART.heroRonin,
    },
    isFallbackArt: true,
  },
  {
    id: 900002,
    malId: 5114,
    title: 'Orbital Horizon: Ring Nine',
    nativeTitle: '軌道地平リングナイン',
    romajiTitle: 'Kidou Chihei Ring Nine',
    description:
      'When an emergency beacon flares inside an abandoned solar ring suspended above Earth, a young flight navigator uncovers a century-old diary rewriting human spaceflight.',
    coverImage: ART.heroOrbital,
    bannerImage: ART.heroOrbital,
    accentColor: '#38bdf8',
    format: 'TV',
    status: 'RELEASING',
    season: 'FALL',
    seasonYear: 2026,
    episodes: 12,
    duration: 25,
    averageScore: 88,
    popularity: 149500,
    genres: ['Sci-Fi', 'Drama', 'Adventure'],
    studios: ['Aoba Animation'],
    nextAiringEpisode: {
      airingAt: futureUnix(26),
      timeUntilAiring: 26 * 3600,
      episode: 8,
    },
    latestEpisode: 7,
    trailer: {
      id: 'aqz-KE-bpKQ',
      site: 'youtube',
      embedUrl: 'https://www.youtube.com/embed/aqz-KE-bpKQ?rel=0',
      thumbnail: ART.heroOrbital,
    },
    isFallbackArt: true,
  },
  {
    id: 900003,
    malId: 52034,
    title: 'The Astrolabe Archive',
    nativeTitle: '星図図書館の記録者',
    romajiTitle: 'Seizu Toshokan no Kirokusha',
    description:
      'A quiet apprentice archivist tends an observatory tower above the cloud sea, restoring lost star charts that hold memories erased from the kingdoms below.',
    coverImage: ART.posterLibrary,
    bannerImage: ART.heroRonin,
    accentColor: '#eab308',
    format: 'TV',
    status: 'RELEASING',
    season: 'FALL',
    seasonYear: 2026,
    episodes: 16,
    duration: 24,
    averageScore: 89,
    popularity: 132000,
    genres: ['Fantasy', 'Mystery', 'Slice of Life'],
    studios: ['Shiori Works'],
    nextAiringEpisode: {
      airingAt: futureUnix(42),
      timeUntilAiring: 42 * 3600,
      episode: 10,
    },
    latestEpisode: 9,
    trailer: null,
    isFallbackArt: true,
  },
  {
    id: 900004,
    malId: 38524,
    title: 'Shinjuku Rain Ledger',
    nativeTitle: '新宿雨夜の事件簿',
    romajiTitle: 'Shinjuku Amayo no Jikenbo',
    description:
      'After last train departs, a sleepless private investigator follows clues traded inside late-night ramen counters across rain-slicked Tokyo backstreets.',
    coverImage: ART.posterAlley,
    bannerImage: ART.posterAlley,
    accentColor: '#f97316',
    format: 'TV',
    status: 'RELEASING',
    season: 'FALL',
    seasonYear: 2026,
    episodes: 12,
    duration: 23,
    averageScore: 86,
    popularity: 118400,
    genres: ['Mystery', 'Drama', 'Action'],
    studios: ['Minato Pictures'],
    nextAiringEpisode: {
      airingAt: futureUnix(65),
      timeUntilAiring: 65 * 3600,
      episode: 5,
    },
    latestEpisode: 4,
    trailer: null,
    isFallbackArt: true,
  },
  {
    id: 900005,
    malId: 16498,
    title: 'Ashfall Crimson',
    nativeTitle: '灰降る紅刃',
    romajiTitle: 'Haifuru Kurenaiha',
    description:
      'Forged from fallen meteor iron, seven heirloom blades awaken across warring provinces as a lone courier races to seal the final furnace before winter arrives.',
    coverImage: ART.posterBlade,
    bannerImage: ART.heroRonin,
    accentColor: '#ef4444',
    format: 'MOVIE',
    status: 'FINISHED',
    season: 'SUMMER',
    seasonYear: 2026,
    episodes: 1,
    duration: 118,
    averageScore: 90,
    popularity: 205000,
    genres: ['Action', 'Fantasy'],
    studios: ['Kurohane Studio'],
    nextAiringEpisode: null,
    latestEpisode: 1,
    trailer: null,
    isFallbackArt: true,
  },
  {
    id: 900006,
    malId: 40748,
    title: 'Midnight Lantern Club',
    nativeTitle: '真夜中灯籠部',
    romajiTitle: 'Mayonaka Tourou-bu',
    description:
      'Three night-school students rebuild an abandoned rooftop projector and begin screening forgotten independent animations for the neighborhood below.',
    coverImage: ART.posterAlley,
    bannerImage: ART.heroOrbital,
    accentColor: '#f59e0b',
    format: 'TV',
    status: 'NOT_YET_RELEASED',
    season: 'WINTER',
    seasonYear: 2027,
    episodes: 12,
    duration: 24,
    averageScore: null,
    popularity: 76000,
    genres: ['Slice of Life', 'Drama', 'Romance'],
    studios: ['Shiori Works'],
    nextAiringEpisode: {
      airingAt: futureUnix(120),
      timeUntilAiring: 120 * 3600,
      episode: 1,
    },
    latestEpisode: null,
    trailer: null,
    isFallbackArt: true,
  },
];

export function buildFallbackDetail(id: number): AnimeDetail | null {
  const found = FALLBACK_ANIME_LIST.find((item) => item.id === id) ?? FALLBACK_ANIME_LIST[0];
  if (!found) return null;
  return {
    ...found,
    streamingLinks: [
      { site: 'Crunchyroll', url: 'https://www.crunchyroll.com', type: 'STREAMING', isFreeFriendly: true },
      { site: 'YouTube (Muse Asia)', url: 'https://www.youtube.com/@MuseAsia', type: 'STREAMING', isFreeFriendly: true },
      { site: 'Tubi TV', url: 'https://tubitv.com', type: 'STREAMING', isFreeFriendly: true },
    ],
    characters: [
      { id: 1, name: 'Renji Takahashi', role: 'MAIN', image: ART.posterBlade, voiceActor: 'Kaito Ishikawa' },
      { id: 2, name: 'Sora Mizuki', role: 'MAIN', image: ART.posterLibrary, voiceActor: 'Atsumi Tanezaki' },
      { id: 3, name: 'Kenzo Mori', role: 'SUPPORTING', image: ART.posterAlley, voiceActor: 'Kenjiro Tsuda' },
    ],
    recommendations: FALLBACK_ANIME_LIST.filter((a) => a.id !== found.id).slice(0, 4),
    source: 'ORIGINAL',
    countryOfOrigin: 'JP',
    startDate: 'Oct 2026',
  };
}

export function buildFallbackSchedule(): ScheduleEntry[] {
  return FALLBACK_ANIME_LIST.filter((a) => a.nextAiringEpisode !== null).map((media, idx) => {
    const airingAt = futureUnix(6 + idx * 28);
    return {
      id: 8000 + idx,
      episode: media.nextAiringEpisode?.episode ?? 1,
      airingAt,
      timeUntilAiring: airingAt - Math.floor(Date.now() / 1000),
      media,
    };
  });
}

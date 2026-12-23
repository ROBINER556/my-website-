import fs from 'node:fs';
import path from 'node:path';
import type {
  AiPublishItem,
  AiScanRun,
  AiSettings,
  AiStateResponse,
} from '../src/types/anime.ts';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DATA_FILE = path.join(DATA_DIR, 'ai-autopublish.json');

interface PersistedAiState {
  settings: AiSettings;
  items: AiPublishItem[];
  runs: AiScanRun[];
}

const DEFAULT_STATE: PersistedAiState = {
  settings: {
    autoScanEnabled: true,
    autoPublishEnabled: false,
    scanIntervalMinutes: 60,
    maxItemsPerRun: 3,
  },
  items: [],
  runs: [],
};

let memoryState: PersistedAiState | null = null;

function ensureLoaded(): PersistedAiState {
  if (memoryState) return memoryState;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedAiState>;
      memoryState = {
        settings: {
          ...DEFAULT_STATE.settings,
          ...(parsed.settings ?? {}),
        },
        items: Array.isArray(parsed.items) ? parsed.items : [],
        runs: Array.isArray(parsed.runs) ? parsed.runs : [],
      };
      return memoryState;
    }
  } catch {
    // Fall back to fresh state if file is unreadable
  }
  memoryState = {
    settings: { ...DEFAULT_STATE.settings },
    items: [],
    runs: [],
  };
  return memoryState;
}

function persist(state: PersistedAiState): void {
  memoryState = state;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Keep memory state alive even if disk write fails
  }
}

export function getAiState(nextRunAt: string | null, running: boolean): AiStateResponse {
  const state = ensureLoaded();
  return {
    settings: state.settings,
    items: [...state.items].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ),
    runs: [...state.runs].slice(0, 20),
    nextRunAt,
    isRunning: running,
  };
}

export function getAiSettings(): AiSettings {
  return ensureLoaded().settings;
}

export function updateAiSettings(patch: Partial<AiSettings>): AiSettings {
  const state = ensureLoaded();
  const allowedIntervals = new Set([15, 30, 60, 180, 360]);
  const nextInterval =
    typeof patch.scanIntervalMinutes === 'number' && allowedIntervals.has(patch.scanIntervalMinutes)
      ? patch.scanIntervalMinutes
      : state.settings.scanIntervalMinutes;
  const nextMax =
    typeof patch.maxItemsPerRun === 'number'
      ? Math.max(1, Math.min(6, Math.round(patch.maxItemsPerRun)))
      : state.settings.maxItemsPerRun;

  const updated: AiSettings = {
    autoScanEnabled:
      typeof patch.autoScanEnabled === 'boolean'
        ? patch.autoScanEnabled
        : state.settings.autoScanEnabled,
    autoPublishEnabled:
      typeof patch.autoPublishEnabled === 'boolean'
        ? patch.autoPublishEnabled
        : state.settings.autoPublishEnabled,
    scanIntervalMinutes: nextInterval,
    maxItemsPerRun: nextMax,
  };

  persist({ ...state, settings: updated });
  return updated;
}

export function hasAiItemForEpisode(animeId: number, episode: number): boolean {
  const state = ensureLoaded();
  return state.items.some((item) => item.animeId === animeId && item.episode === episode);
}

export function addAiItems(newItems: AiPublishItem[]): AiPublishItem[] {
  if (newItems.length === 0) return [];
  const state = ensureLoaded();
  const merged = [...newItems, ...state.items].slice(0, 120);
  persist({ ...state, items: merged });
  return newItems;
}

export function updateAiItem(
  id: string,
  patch: Partial<
    Pick<
      AiPublishItem,
      'status' | 'episodeTitle' | 'editorialSynopsis' | 'watchNote' | 'videoUrl' | 'sourceName'
    >
  >
): AiPublishItem | null {
  const state = ensureLoaded();
  const idx = state.items.findIndex((i) => i.id === id);
  if (idx === -1) return null;

  const current = state.items[idx];
  const nextStatus = patch.status ?? current.status;
  const updatedItem: AiPublishItem = {
    ...current,
    status: nextStatus,
    episodeTitle:
      typeof patch.episodeTitle === 'string' && patch.episodeTitle.trim()
        ? patch.episodeTitle.trim().slice(0, 120)
        : current.episodeTitle,
    editorialSynopsis:
      typeof patch.editorialSynopsis === 'string' && patch.editorialSynopsis.trim()
        ? patch.editorialSynopsis.trim().slice(0, 600)
        : current.editorialSynopsis,
    watchNote:
      typeof patch.watchNote === 'string'
        ? patch.watchNote.trim().slice(0, 260)
        : current.watchNote,
    videoUrl:
      typeof patch.videoUrl === 'string'
        ? sanitizeOptionalUrl(patch.videoUrl)
        : current.videoUrl,
    sourceName:
      typeof patch.sourceName === 'string'
        ? patch.sourceName.trim().slice(0, 60)
        : current.sourceName,
    publishedAt:
      nextStatus === 'published'
        ? current.publishedAt ?? new Date().toISOString()
        : nextStatus === 'pending'
          ? null
          : current.publishedAt,
    updatedAt: new Date().toISOString(),
  };

  const nextItems = [...state.items];
  nextItems[idx] = updatedItem;
  persist({ ...state, items: nextItems });
  return updatedItem;
}

export function deleteAiItem(id: string): boolean {
  const state = ensureLoaded();
  const nextItems = state.items.filter((i) => i.id !== id);
  if (nextItems.length === state.items.length) return false;
  persist({ ...state, items: nextItems });
  return true;
}

export function recordAiRun(run: AiScanRun): void {
  const state = ensureLoaded();
  persist({
    ...state,
    runs: [run, ...state.runs].slice(0, 30),
  });
}

export function getPublishedAiItems(): AiPublishItem[] {
  const state = ensureLoaded();
  return state.items
    .filter((item) => item.status === 'published')
    .sort(
      (a, b) =>
        new Date(b.publishedAt ?? b.createdAt).getTime() -
        new Date(a.publishedAt ?? a.createdAt).getTime()
    );
}

export function sanitizeOptionalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

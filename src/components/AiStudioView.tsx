import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { AiPublishItem, AiStateResponse, AnimeSummary } from '../types/anime';
import { formatRelativeSync, getFallbackPoster } from '../utils/format';

interface AiStudioViewProps {
  onBackHome: () => void;
  onOpenAnime: (anime: AnimeSummary) => void;
  onStateChange: (state: AiStateResponse) => void;
}

type StudioTab = 'pending' | 'published' | 'dismissed' | 'history';

const INTERVAL_OPTIONS = [
  { value: 15, label: 'Every 15 min' },
  { value: 30, label: 'Every 30 min' },
  { value: 60, label: 'Every 1 hour' },
  { value: 180, label: 'Every 3 hours' },
  { value: 360, label: 'Every 6 hours' },
];

export function AiStudioView({ onBackHome, onOpenAnime, onStateChange }: AiStudioViewProps) {
  const [state, setState] = useState<AiStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningScan, setRunningScan] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [tab, setTab] = useState<StudioTab>('pending');

  // Manual AI auto-fill form
  const [manualTitle, setManualTitle] = useState('');
  const [manualEp, setManualEp] = useState('1');
  const [manualUrl, setManualUrl] = useState('');
  const [addingManual, setAddingManual] = useState(false);

  const syncLocalState = useCallback(
    (next: AiStateResponse) => {
      setState(next);
      onStateChange(next);
    },
    [onStateChange]
  );

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/ai/state');
      if (!res.ok) throw new Error('Unable to load AI Studio state');
      const data = (await res.json()) as AiStateResponse;
      syncLocalState(data);
    } catch {
      setErrorBanner('Could not connect to the AI Auto-Publisher service.');
    } finally {
      setLoading(false);
    }
  }, [syncLocalState]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleRunScan = async () => {
    setRunningScan(true);
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await fetch('/api/ai/run', { method: 'POST' });
      const data = (await res.json()) as {
        error?: string;
        result?: { createdCount: number; publishedCount: number };
        state?: AiStateResponse;
      };
      if (data.state) syncLocalState(data.state);
      if (!res.ok) {
        setErrorBanner(data.error ?? 'AI scan failed.');
        return;
      }
      const created = data.result?.createdCount ?? 0;
      const pub = data.result?.publishedCount ?? 0;
      if (created === 0) {
        setNoticeBanner('Scan finished. All newly aired episodes are already queued or published.');
      } else if (pub > 0) {
        setNoticeBanner(`AI prepared and auto-published ${pub} episode${pub === 1 ? '' : 's'}.`);
        setTab('published');
      } else {
        setNoticeBanner(`AI prepared ${created} episode${created === 1 ? '' : 's'} ready for your check.`);
        setTab('pending');
      }
    } catch {
      setErrorBanner('Network error while running AI scan.');
    } finally {
      setRunningScan(false);
    }
  };

  const handlePatchSettings = async (patch: Record<string, unknown>) => {
    setSavingSettings(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/ai/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Settings update failed');
      const data = (await res.json()) as AiStateResponse;
      syncLocalState(data);
    } catch {
      setErrorBanner('Could not save automation settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) {
      setErrorBanner('Enter an anime title so AI can fetch and write its details.');
      return;
    }
    setAddingManual(true);
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await fetch('/api/ai/items/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: manualTitle.trim(),
          episode: Number.parseInt(manualEp, 10) || 1,
          videoUrl: manualUrl.trim(),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        item?: AiPublishItem;
        state?: AiStateResponse;
      };
      if (!res.ok) {
        setErrorBanner(data.error ?? 'AI could not prepare this episode.');
        return;
      }
      if (data.state) syncLocalState(data.state);
      setManualTitle('');
      setManualEp('1');
      setManualUrl('');
      if (data.item?.status === 'published') {
        setTab('published');
        setNoticeBanner(`Auto-filled and published "${data.item.animeTitle}" Ep ${data.item.episode}.`);
      } else {
        setTab('pending');
        setNoticeBanner(`AI generated details for "${data.item?.animeTitle}" Ep ${data.item?.episode}. Ready to review.`);
      }
    } catch {
      setErrorBanner('Could not reach the server to auto-fill this episode.');
    } finally {
      setAddingManual(false);
    }
  };

  const handleUpdateItem = async (
    id: string,
    patch: Partial<
      Pick<AiPublishItem, 'status' | 'episodeTitle' | 'editorialSynopsis' | 'watchNote' | 'videoUrl' | 'sourceName'>
    >
  ) => {
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/ai/items/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { error?: string; state?: AiStateResponse };
      if (!res.ok) {
        setErrorBanner(data.error ?? 'Could not update item.');
        return;
      }
      if (data.state) syncLocalState(data.state);
    } catch {
      setErrorBanner('Network error while updating episode.');
    }
  };

  const handleDeleteItem = async (id: string) => {
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/ai/items/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { error?: string; state?: AiStateResponse };
      if (!res.ok) {
        setErrorBanner(data.error ?? 'Could not delete item.');
        return;
      }
      if (data.state) syncLocalState(data.state);
    } catch {
      setErrorBanner('Network error while deleting episode.');
    }
  };

  const pendingItems = useMemo(
    () => (state?.items ?? []).filter((i) => i.status === 'pending'),
    [state]
  );
  const publishedItems = useMemo(
    () => (state?.items ?? []).filter((i) => i.status === 'published'),
    [state]
  );
  const dismissedItems = useMemo(
    () => (state?.items ?? []).filter((i) => i.status === 'dismissed'),
    [state]
  );

  const visibleItems =
    tab === 'pending' ? pendingItems : tab === 'published' ? publishedItems : dismissedItems;

  return (
    <section className="mx-auto max-w-[1440px] px-5 md:px-10 pt-24 pb-20">
      {/* Header row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-zinc-800/80">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-zinc-50 headline-balance">
            AI Auto-Publisher Studio
          </h1>
          <p className="mt-2 text-sm text-zinc-400 max-w-2xl">
            Automatically detects newly aired anime, writes complete spoiler-free episode details with AI, and queues or publishes updates so you only need to review and approve.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBackHome}
            className="px-4 py-2.5 text-sm font-medium text-zinc-300 hover:text-zinc-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            Back to site
          </button>
          <button
            type="button"
            onClick={() => void handleRunScan()}
            disabled={runningScan || loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {runningScan ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>{runningScan ? 'Scanning...' : 'Run AI scan now'}</span>
          </button>
        </div>
      </div>

      {/* Metrics row */}
      {state && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-6 border-b border-zinc-800/80">
          <div>
            <p className="text-xs text-zinc-400">Needs review</p>
            <p className="mt-1 font-display text-2xl font-bold text-amber-400 tabular-nums">
              {pendingItems.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Published live</p>
            <p className="mt-1 font-display text-2xl font-bold text-zinc-100 tabular-nums">
              {publishedItems.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Last AI scan</p>
            <p className="mt-1 text-base font-semibold text-zinc-100 tabular-nums">
              {state.runs[0] ? formatRelativeSync(state.runs[0].finishedAt) : 'Not run yet'}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400">Automation mode</p>
            <p className="mt-1 text-base font-semibold text-zinc-100">
              {!state.settings.autoScanEnabled
                ? 'Manual only'
                : state.settings.autoPublishEnabled
                  ? 'Auto-publish live'
                  : 'Review before publish'}
            </p>
          </div>
        </div>
      )}

      {/* Alerts */}
      {errorBanner && (
        <div className="mt-6 px-4 py-3 rounded-lg bg-zinc-900 border border-amber-500/50 text-sm text-amber-200 flex items-center justify-between gap-4">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {noticeBanner && (
        <div className="mt-6 px-4 py-3 rounded-lg bg-zinc-900/90 border border-zinc-700 text-sm text-zinc-100 flex items-center justify-between gap-4">
          <span>{noticeBanner}</span>
          <button
            type="button"
            onClick={() => setNoticeBanner(null)}
            className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Automation Controls & Manual AI Auto-Fill */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-zinc-900/45 border border-zinc-800/80">
          <h2 className="font-display text-lg font-semibold text-zinc-100">
            Automation Schedule
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Choose whether AI stages new episodes for your check or publishes them automatically.
          </p>

          {state && (
            <div className="mt-5 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-zinc-100">Auto-scan new anime</p>
                  <p className="text-xs text-zinc-400">Periodically checks the live airing feed</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.settings.autoScanEnabled}
                  disabled={savingSettings}
                  onClick={() =>
                    void handlePatchSettings({ autoScanEnabled: !state.settings.autoScanEnabled })
                  }
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer shrink-0 ${
                    state.settings.autoScanEnabled
                      ? 'bg-amber-400 text-zinc-950'
                      : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {state.settings.autoScanEnabled ? 'Enabled' : 'Paused'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 border-t border-zinc-800/70">
                <div>
                  <p className="text-sm font-medium text-zinc-100">Auto-publish episodes</p>
                  <p className="text-xs text-zinc-400">
                    When off, new AI episodes wait in Needs review
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.settings.autoPublishEnabled}
                  disabled={savingSettings}
                  onClick={() =>
                    void handlePatchSettings({
                      autoPublishEnabled: !state.settings.autoPublishEnabled,
                    })
                  }
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer shrink-0 ${
                    state.settings.autoPublishEnabled
                      ? 'bg-amber-400 text-zinc-950'
                      : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {state.settings.autoPublishEnabled ? 'Direct live' : 'Hold for review'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 border-t border-zinc-800/70">
                <label htmlFor="ai-interval" className="text-sm font-medium text-zinc-100">
                  Scan frequency
                </label>
                <select
                  id="ai-interval"
                  value={state.settings.scanIntervalMinutes}
                  disabled={savingSettings}
                  onChange={(e) =>
                    void handlePatchSettings({
                      scanIntervalMinutes: Number.parseInt(e.target.value, 10),
                    })
                  }
                  className="bg-zinc-950 border border-zinc-800 text-zinc-100 text-xs font-medium rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer"
                >
                  {INTERVAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Manual AI Auto-Fill */}
        <form
          onSubmit={handleManualAdd}
          className="p-5 rounded-xl bg-zinc-900/45 border border-zinc-800/80 flex flex-col"
        >
          <h2 className="font-display text-lg font-semibold text-zinc-100">
            Quick Episode Auto-Fill
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Enter an anime title and optional official stream or video URL. AI writes the full episode details automatically.
          </p>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-[1fr_92px] gap-3">
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Anime title (e.g., Solo Leveling)"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <input
              type="number"
              min={1}
              max={2000}
              value={manualEp}
              onChange={(e) => setManualEp(e.target.value)}
              placeholder="Ep"
              aria-label="Episode number"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2.5 text-sm font-mono tabular-nums text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <input
            type="url"
            value={manualUrl}
            onChange={(e) => setManualUrl(e.target.value)}
            placeholder="Optional official stream or video link (https://...)"
            className="mt-3 w-full bg-zinc-950 border border-zinc-800 rounded-md px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={addingManual}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              {addingManual ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{addingManual ? 'Generating...' : 'Auto-fill & add'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Tabs */}
      <div className="mt-10 flex items-center gap-6 border-b border-zinc-800/80 overflow-x-auto hide-scrollbar">
        {[
          { id: 'pending' as StudioTab, label: `Needs review (${pendingItems.length})` },
          { id: 'published' as StudioTab, label: `Published live (${publishedItems.length})` },
          { id: 'dismissed' as StudioTab, label: `Dismissed (${dismissedItems.length})` },
          { id: 'history' as StudioTab, label: `Scan history (${state?.runs.length ?? 0})` },
        ].map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                active
                  ? 'border-amber-400 text-zinc-50'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
          </div>
        ) : tab === 'history' ? (
          (state?.runs.length ?? 0) === 0 ? (
            <p className="py-12 text-center text-sm text-zinc-400">
              No AI scans recorded yet. Click &ldquo;Run AI scan now&rdquo; to scan the latest anime releases.
            </p>
          ) : (
            <div className="divide-y divide-zinc-800/80 border-y border-zinc-800/80">
              {state?.runs.map((run) => (
                <div
                  key={run.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-zinc-100">{run.message}</p>
                    <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                      {run.trigger === 'scheduled' ? 'Scheduled' : 'Manual'} · Scanned {run.scannedCount} · Queued {run.queuedCount} · Published {run.publishedCount}
                    </p>
                  </div>
                  <div className="text-xs text-zinc-400 tabular-nums shrink-0">
                    <span className={run.status === 'error' ? 'text-amber-300 font-medium' : 'text-zinc-300'}>
                      {run.status === 'error' ? 'Error' : run.status === 'partial' ? 'Partial' : 'Completed'}
                    </span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{formatRelativeSync(run.finishedAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : visibleItems.length === 0 ? (
          <div className="py-16 text-center border border-zinc-800/80 rounded-xl bg-zinc-900/25">
            <p className="text-base font-medium text-zinc-200">
              {tab === 'pending'
                ? 'Nothing waiting for review'
                : tab === 'published'
                  ? 'No AI-published episodes yet'
                  : 'No dismissed items'}
            </p>
            <p className="mt-2 text-sm text-zinc-400 max-w-md mx-auto">
              {tab === 'pending'
                ? 'Run an AI scan to automatically pull newly released episodes with freshly generated details.'
                : 'Approve any staged episode from Needs review to publish it directly on the home screen.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleItems.map((item) => (
              <AiReviewCard
                key={item.id}
                item={item}
                onUpdate={handleUpdateItem}
                onDelete={handleDeleteItem}
                onOpenAnime={onOpenAnime}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function AiReviewCard({
  item,
  onUpdate,
  onDelete,
  onOpenAnime,
}: {
  item: AiPublishItem;
  onUpdate: (
    id: string,
    patch: Partial<
      Pick<AiPublishItem, 'status' | 'episodeTitle' | 'editorialSynopsis' | 'watchNote' | 'videoUrl' | 'sourceName'>
    >
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onOpenAnime: (anime: AnimeSummary) => void;
}) {
  const [imgSrc, setImgSrc] = useState(item.coverImage || getFallbackPoster(item.animeId));
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(item.episodeTitle);
  const [synopsisDraft, setSynopsisDraft] = useState(item.editorialSynopsis);
  const [urlDraft, setUrlDraft] = useState(item.videoUrl ?? '');
  const [busy, setBusy] = useState(false);

  const handleSaveEdit = async () => {
    setBusy(true);
    await onUpdate(item.id, {
      episodeTitle: titleDraft,
      editorialSynopsis: synopsisDraft,
      videoUrl: urlDraft,
    });
    setBusy(false);
    setEditing(false);
  };

  const handleStatus = async (status: AiPublishItem['status']) => {
    setBusy(true);
    await onUpdate(item.id, { status });
    setBusy(false);
  };

  return (
    <article className="p-4 md:p-5 rounded-xl bg-zinc-900/45 border border-zinc-800/80 flex flex-col md:flex-row gap-5">
      <button
        type="button"
        onClick={() => onOpenAnime(item.animeSnapshot)}
        className="w-24 md:w-28 aspect-[3/4] rounded-lg overflow-hidden bg-zinc-950 shrink-0 cursor-pointer self-start"
      >
        <img
          src={imgSrc}
          alt={item.animeTitle}
          referrerPolicy="no-referrer"
          onError={() => setImgSrc(getFallbackPoster(item.animeId))}
          className="w-full h-full object-cover"
        />
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400 tabular-nums">
          <span className="text-amber-400 font-medium">Episode {item.episode}</span>
          <span aria-hidden="true">·</span>
          <span>{item.format}</span>
          <span aria-hidden="true">·</span>
          <span>{item.moodLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{item.contentNote}</span>
          <span aria-hidden="true">·</span>
          <span>{item.origin === 'manual-ai' ? 'Manual AI fill' : 'Auto-detected'}</span>
        </div>

        <h3 className="mt-1.5 font-display text-xl font-bold text-zinc-50 leading-snug">
          {item.animeTitle}
        </h3>

        {editing ? (
          <div className="mt-3 space-y-2.5">
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder="Episode headline"
              className="w-full bg-zinc-950 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <textarea
              rows={3}
              value={synopsisDraft}
              onChange={(e) => setSynopsisDraft(e.target.value)}
              placeholder="Episode synopsis"
              className="w-full bg-zinc-950 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="Attached video or official stream URL (https://...)"
              className="w-full bg-zinc-950 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveEdit()}
                className="px-4 py-1.5 text-xs font-semibold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-md cursor-pointer"
              >
                Save changes
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm font-medium text-zinc-200">{item.episodeTitle}</p>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300 max-w-3xl">
              {item.editorialSynopsis}
            </p>
            <p className="mt-2 text-xs text-zinc-400">
              {item.watchNote}
              {item.highlightTags.length > 0 ? ` · ${item.highlightTags.join(' · ')}` : ''}
            </p>
          </>
        )}

        <div className="mt-4 pt-3 border-t border-zinc-800/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {item.status !== 'published' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStatus('published')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve &amp; publish</span>
              </button>
            )}

            {item.status === 'published' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStatus('pending')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Move to review</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit details</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAnime(item.animeSnapshot)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>

            {item.videoUrl && (
              <a
                href={item.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-300 hover:text-amber-200 rounded-md transition-colors whitespace-nowrap"
              >
                <span>{item.sourceName || 'Source'}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <div className="flex items-center gap-2">
            {item.status === 'pending' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStatus('dismissed')}
                className="text-xs text-zinc-400 hover:text-zinc-200 px-2 py-1.5 cursor-pointer"
              >
                Dismiss
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void onDelete(item.id)}
              aria-label={`Delete ${item.animeTitle} episode ${item.episode}`}
              className="w-8 h-8 rounded-md text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import type { AnimeSummary } from '../types/anime';
import { formatStatusLabel, getFallbackPoster } from '../utils/format';

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
  onSelect: (anime: AnimeSummary) => void;
  initialTrending: AnimeSummary[];
}

export function SearchOverlay({ open, onClose, onSelect, initialTrending }: SearchOverlayProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AnimeSummary[]>(initialTrending);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setResults(initialTrending.slice(0, 10));
    setError(null);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, initialTrending]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(initialTrending.slice(0, 10));
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/anime/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Search failed');
        const data = (await res.json()) as { items?: AnimeSummary[] };
        setResults(data.items ?? []);
      } catch (err) {
        if ((err as { name?: string }).name !== 'AbortError') {
          setError('Could not reach the anime catalog. Please try again.');
        }
      } finally {
        setLoading(false);
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, initialTrending]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 backdrop-blur-sm px-4 pt-16 md:pt-24 pb-8"
      role="dialog"
      aria-modal="true"
      aria-label="Search anime"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-[#101014] border border-zinc-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b border-zinc-800">
          <Search className="w-5 h-5 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anime titles, genres, or Japanese names..."
            className="flex-1 bg-transparent text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          {loading && <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />}
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs text-zinc-400 hover:text-zinc-100 px-2 py-1 rounded cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="w-8 h-8 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <p className="text-xs font-medium text-zinc-400 mb-3">
            {query.trim() ? `Results for "${query.trim()}"` : 'Popular right now'}
          </p>

          {error && <p className="text-sm text-amber-300 py-4">{error}</p>}

          {!error && !loading && results.length === 0 && (
            <p className="text-sm text-zinc-400 py-8 text-center">
              No matching anime found. Try a different title or genre.
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {results.map((item) => (
              <SearchResultRow
                key={item.id}
                anime={item}
                onSelect={() => {
                  onSelect(item);
                  onClose();
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SearchResultRow({ anime, onSelect }: { anime: AnimeSummary; onSelect: () => void }) {
  const [src, setSrc] = useState(anime.coverImage || getFallbackPoster(anime.id));
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex items-center gap-3.5 p-2 rounded-lg text-left hover:bg-zinc-800/80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 min-w-0"
    >
      <img
        src={src}
        alt={anime.title}
        referrerPolicy="no-referrer"
        onError={() => setSrc(getFallbackPoster(anime.id))}
        className="w-12 h-16 rounded-md object-cover bg-zinc-900 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-zinc-100 truncate">{anime.title}</p>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
          <span>{anime.format}</span>
          {anime.seasonYear ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{anime.seasonYear}</span>
            </>
          ) : null}
          <span aria-hidden="true">·</span>
          <span>{formatStatusLabel(anime.status)}</span>
          {anime.averageScore ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">{anime.averageScore}%</span>
            </>
          ) : null}
        </div>
      </div>
    </button>
  );
}

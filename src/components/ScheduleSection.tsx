import { useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import type { AnimeSummary, ScheduleEntry } from '../types/anime';
import { formatCountdown, formatLocalTime, getFallbackPoster } from '../utils/format';

interface ScheduleSectionProps {
  entries: ScheduleEntry[];
  onSelectAnime: (anime: AnimeSummary) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function ScheduleSection({ entries, onSelectAnime }: ScheduleSectionProps) {
  const todayIdx = new Date().getDay();
  const [selectedDay, setSelectedDay] = useState(todayIdx);

  const grouped = useMemo(() => {
    const map = new Map<number, ScheduleEntry[]>();
    for (let d = 0; d < 7; d++) map.set(d, []);
    for (const entry of entries) {
      const day = new Date(entry.airingAt * 1000).getDay();
      const bucket = map.get(day);
      if (bucket) bucket.push(entry);
    }
    return map;
  }, [entries]);

  const orderedDays = useMemo(() => {
    const list: number[] = [];
    for (let i = 0; i < 7; i++) {
      list.push((todayIdx + i) % 7);
    }
    return list;
  }, [todayIdx]);

  const visibleEntries = grouped.get(selectedDay) ?? [];

  return (
    <section id="schedule-section" className="py-12 md:py-16 border-t border-zinc-800/70">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-zinc-50">
            Weekly Airing Schedule
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">
            Release times are automatically adjusted to your local clock and updated each sync cycle.
          </p>
        </div>

        <div
          className="flex items-center gap-1 p-1 bg-zinc-900 rounded-lg overflow-x-auto hide-scrollbar shrink-0"
          role="tablist"
          aria-label="Filter schedule by weekday"
        >
          {orderedDays.map((dayIdx) => {
            const isSelected = dayIdx === selectedDay;
            const count = grouped.get(dayIdx)?.length ?? 0;
            return (
              <button
                key={dayIdx}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedDay(dayIdx)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  isSelected
                    ? 'bg-amber-400 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {dayIdx === todayIdx ? 'Today' : WEEKDAYS[dayIdx]}
                {count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="py-12 text-center border border-zinc-800/80 rounded-lg bg-zinc-900/30">
          <p className="text-sm text-zinc-400">
            No scheduled broadcasts listed for {WEEKDAYS[selectedDay]} in this sync window.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-zinc-800/80 border-y border-zinc-800/80">
          {visibleEntries.map((entry) => (
            <ScheduleRow key={`${entry.id}-${entry.episode}`} entry={entry} onSelect={onSelectAnime} />
          ))}
        </div>
      )}
    </section>
  );
}

function ScheduleRow({
  entry,
  onSelect,
}: {
  entry: ScheduleEntry;
  onSelect: (anime: AnimeSummary) => void;
}) {
  const [src, setSrc] = useState(entry.media.coverImage || getFallbackPoster(entry.media.id));
  const countdown = formatCountdown(entry.airingAt);

  return (
    <button
      type="button"
      onClick={() => onSelect(entry.media)}
      className="w-full py-3.5 px-2 flex items-center justify-between gap-4 hover:bg-zinc-900/60 transition-colors text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
    >
      <div className="flex items-center gap-4 min-w-0">
        <span className="w-16 text-sm font-mono tabular-nums text-zinc-300 shrink-0">
          {formatLocalTime(entry.airingAt)}
        </span>
        <img
          src={src}
          alt={entry.media.title}
          referrerPolicy="no-referrer"
          onError={() => setSrc(getFallbackPoster(entry.media.id))}
          className="w-10 h-14 rounded object-cover bg-zinc-900 shrink-0"
        />
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-zinc-100 truncate">
            {entry.media.title}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
            Episode {entry.episode} · {entry.media.genres[0] || entry.media.format}
          </p>
        </div>
      </div>

      <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-amber-300 shrink-0 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5" />
        {countdown}
      </span>
    </button>
  );
}

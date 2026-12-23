import { useEffect, useState } from 'react';
import { Menu, Search, X } from 'lucide-react';

export type NavSection = 'home' | 'airing' | 'schedule' | 'studio' | 'watchlist';

interface HeaderProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenSearch: () => void;
  watchlistCount: number;
  aiPendingCount?: number;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'airing', label: 'Airing' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'studio', label: 'AI Studio' },
  { id: 'watchlist', label: 'Watchlist' },
];

export function Header({
  activeSection,
  onNavigate,
  onOpenSearch,
  watchlistCount,
  aiPendingCount = 0,
}: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSelect = (section: NavSection) => {
    onNavigate(section);
    setMobileOpen(false);
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-colors duration-200 ${
        scrolled || mobileOpen
          ? 'bg-[#09090b]/92 backdrop-blur-md border-b border-zinc-800/80'
          : 'bg-gradient-to-b from-[#09090b]/85 via-[#09090b]/40 to-transparent'
      }`}
    >
      <div className="mx-auto max-w-[1440px] h-16 px-5 md:px-10 flex items-center justify-between gap-8">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="font-display text-xl font-bold tracking-tight text-zinc-50 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm"
        >
          KuroReel
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            const displayLabel =
              item.id === 'watchlist' && watchlistCount > 0
                ? `${item.label} (${watchlistCount})`
                : item.id === 'studio' && aiPendingCount > 0
                  ? `${item.label} (${aiPendingCount})`
                  : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm ${
                  isActive ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {displayLabel}
                <span
                  className={`absolute inset-x-0 -bottom-0.5 h-[2px] bg-amber-400 transition-transform duration-200 origin-left ${
                    isActive ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 min-h-[38px]"
            aria-label="Search anime catalog"
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-zinc-200 hover:text-white rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          className="md:hidden px-5 pb-4 pt-1 flex flex-col gap-1 border-t border-zinc-800/80 bg-[#09090b]"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            const displayLabel =
              item.id === 'watchlist' && watchlistCount > 0
                ? `${item.label} (${watchlistCount})`
                : item.id === 'studio' && aiPendingCount > 0
                  ? `${item.label} (${aiPendingCount})`
                  : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`text-left py-2.5 px-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  isActive ? 'text-amber-400 bg-zinc-900' : 'text-zinc-300 hover:bg-zinc-900/60'
                }`}
              >
                {displayLabel}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}

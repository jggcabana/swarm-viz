import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { MotionPage, ThemingPage, AccessibilityPage, RelayPage } from './pages/OtherPages';
import { LandingPage } from './pages/LandingPage';
import { FleetPage } from './pages/FleetPage';
import { MachinePage } from './pages/MachinePage';
import { AgentPage } from './pages/AgentPage';
import { BuildPage } from './pages/BuildPage';
import { Button, REPO_URL } from './ui';

export const PAGES = ['overview', 'fleet', 'machine', 'agent', 'motion', 'theming', 'accessibility', 'relay', 'build'] as const;
type PageId = (typeof PAGES)[number];

/** Browser tab title per page. */
const TITLES: Record<PageId, string> = {
  overview: 'SwarmViz: calm, animated views of AI agent fleets',
  fleet: 'Fleet · SwarmViz',
  machine: 'Machine · SwarmViz',
  agent: 'Agent · SwarmViz',
  motion: 'Motion · SwarmViz',
  theming: 'Theming · SwarmViz',
  accessibility: 'Accessibility · SwarmViz',
  relay: 'Relay adapter · SwarmViz',
  build: 'Build your own · SwarmViz',
};

type Theme = 'dark' | 'light';
const THEME_KEY = 'svz-showcase-theme';

/** The visitor's last choice, else their system preference, else dark. */
function initialTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Storage can be unavailable (privacy modes); fall through.
  }
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/** The one site-wide disclosure: always visible in the sticky header. */
export const DISCLOSURE = 'Every fleet on this site is a demo: synthetic data or replayed recordings. Nothing here is live.';

const fromHash = (): PageId => {
  const h = window.location.hash.slice(1);
  return (PAGES as readonly string[]).includes(h) ? (h as PageId) : 'overview';
};

export function App() {
  const [page, setPage] = useState<PageId>(fromHash);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const main = useRef<HTMLElement>(null);
  const navigated = useRef(false);

  useEffect(() => {
    const on = () => {
      navigated.current = true;
      setPage(fromHash());
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // A page change starts at the top of the new page and moves focus to its title, so keyboard and
  // screen-reader users hear where they are. The first load leaves focus where the browser put it.
  useEffect(() => {
    document.title = TITLES[page];
    if (!navigated.current) return;
    window.scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [page]);
  useEffect(() => {
    const el = document.documentElement;
    el.classList.add('svz');
    el.classList.remove('svz-dark', 'svz-light');
    el.classList.add(`svz-${theme}`);
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Not persisted; the choice still holds for this visit.
    }
  }, [theme]);

  const pages: Record<PageId, ReactElement> = {
    overview: <LandingPage />,
    fleet: <FleetPage />,
    machine: <MachinePage />,
    agent: <AgentPage />,
    motion: <MotionPage />,
    theming: <ThemingPage theme={theme} />,
    accessibility: <AccessibilityPage />,
    relay: <RelayPage />,
    build: <BuildPage />,
  };

  return (
    <div className="min-h-screen bg-[var(--svz-ground)] text-[var(--svz-ink)]">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          main.current?.querySelector<HTMLElement>('h1')?.focus();
        }}
        className="mono sr-only z-30 focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:bg-[var(--svz-ground-2)] focus:px-2 focus:py-1 focus:text-[12px]"
      >
        Skip to content
      </a>
      <header className="z-20 border-b border-[var(--svz-edge)] bg-[var(--svz-ground)] md:sticky md:top-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <a href="#overview" className="mono text-[13px] font-semibold text-[var(--svz-ink)] no-underline">
            SwarmViz
          </a>
          <div className="ml-auto flex items-center gap-2 md:order-last">
            <a href={REPO_URL} className="mono inline-flex min-h-8 items-center px-1 text-[12px] text-[var(--svz-ink)] underline underline-offset-4">
              GitHub
            </a>
            <Button
              className="min-h-8"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </Button>
          </div>
          <nav aria-label="Pages" className="svz-nav-scroll mono -mx-1 flex w-full gap-1 overflow-x-auto text-[12px] md:w-auto md:flex-wrap">
            {PAGES.map((p) => (
              <a
                key={p}
                href={`#${p}`}
                aria-current={p === page ? 'page' : undefined}
                className={`inline-flex min-h-8 shrink-0 items-center px-1 underline-offset-4 ${p === page ? 'text-[var(--svz-ink)] underline' : 'text-[var(--svz-ink-2)] hover:text-[var(--svz-ink)]'}`}
              >
                {p}
              </a>
            ))}
          </nav>
        </div>
        <p className="mono border-t border-[var(--svz-edge)] px-4 py-1 text-[12px] text-[var(--svz-ink-2)]">
          <span data-testid="demo-disclosure" className="sr-only sm:not-sr-only">
            {DISCLOSURE}
          </span>
          <span aria-hidden="true" className="sm:hidden">
            Every fleet here is a demo. Nothing is live.
          </span>
        </p>
      </header>
      <main id="main" ref={main}>
        {pages[page]}
      </main>
    </div>
  );
}

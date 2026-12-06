import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { MotionPage, ThemingPage, AccessibilityPage, RelayPage } from './pages/OtherPages';
import { LandingPage } from './pages/LandingPage';
import { FleetPage } from './pages/FleetPage';
import { MachinePage } from './pages/MachinePage';
import { AgentPage } from './pages/AgentPage';
import { BuildPage } from './pages/BuildPage';
import { Button } from './ui';

export const PAGES = ['overview', 'fleet', 'machine', 'agent', 'motion', 'theming', 'accessibility', 'relay', 'build'] as const;
type PageId = (typeof PAGES)[number];

/** The one site-wide disclosure: always visible in the sticky header. */
export const DISCLOSURE = 'Every fleet on this site is a demo: synthetic data or replayed recordings. Nothing here is live.';

const fromHash = (): PageId => {
  const h = window.location.hash.slice(1);
  return (PAGES as readonly string[]).includes(h) ? (h as PageId) : 'overview';
};

export function App() {
  const [page, setPage] = useState<PageId>(fromHash);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    const on = () => setPage(fromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    const el = document.documentElement;
    el.classList.add('svz');
    el.classList.remove('svz-dark', 'svz-light');
    el.classList.add(`svz-${theme}`);
  }, [theme]);

  const pages: Record<PageId, ReactElement> = {
    overview: <LandingPage />,
    fleet: <FleetPage theme={theme} onTheme={setTheme} />,
    machine: <MachinePage />,
    agent: <AgentPage />,
    motion: <MotionPage theme={theme} onTheme={setTheme} />,
    theming: <ThemingPage theme={theme} />,
    accessibility: <AccessibilityPage />,
    relay: <RelayPage />,
    build: <BuildPage />,
  };

  return (
    <div className="min-h-screen bg-[var(--svz-ground)] text-[var(--svz-ink)]">
      <header className="sticky top-0 z-20 border-b border-[var(--svz-edge)] bg-[var(--svz-ground)]">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2">
        <strong className="mono text-[13px]">SwarmViz</strong>
        <nav aria-label="Pages" className="mono flex flex-wrap gap-3 text-[12px]">
          {PAGES.map((p) => (
            <a key={p} href={`#${p}`} aria-current={p === page ? 'page' : undefined} className={p === page ? 'underline' : 'text-[var(--svz-ink-2)]'}>
              {p}
            </a>
          ))}
        </nav>
        <Button className="ml-auto" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>Theme: {theme}</Button>
      </div>
      <p data-testid="demo-disclosure" className="mono border-t border-[var(--svz-edge)] px-4 py-1 text-[11px] text-[var(--svz-ink-2)]">
        {DISCLOSURE}
      </p>
      </header>
      <main>{pages[page]}</main>
    </div>
  );
}

import { act, StrictMode } from 'react';
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { App, PAGES } from './App';
import { AgentPage } from './pages/AgentPage';
import { BuildPage } from './pages/BuildPage';
import { FleetPage } from './pages/FleetPage';
import { MachinePage } from './pages/MachinePage';
import { AccessibilityPage, MotionPage, RelayPage, ThemingPage } from './pages/OtherPages';
import { LandingPage } from './pages/LandingPage';
import { AGENT_STATUSES, MACHINE_STATES } from './data/synthetic';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let unmount: (() => void) | undefined;
afterEach(() => {
  act(() => unmount?.());
  unmount = undefined;
  document.body.innerHTML = '';
});

function mount(el: ReactElement): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(<StrictMode>{el}</StrictMode>));
  unmount = () => root.unmount();
  return host;
}

const noop = () => undefined;
const cases: [string, () => ReactElement][] = [
  ['overview', () => <LandingPage />],
  ['fleet', () => <FleetPage theme="dark" onTheme={noop} />],
  ['machine', () => <MachinePage />],
  ['agent', () => <AgentPage />],
  ['motion', () => <MotionPage theme="dark" onTheme={noop} />],
  ['theming', () => <ThemingPage theme="dark" />],
  ['accessibility', () => <AccessibilityPage />],
  ['relay', () => <RelayPage />],
  ['build', () => <BuildPage />],
];

describe('showcase pages', () => {
  it.each(cases)('mounts %s with an honest label on every stage', (_name, make) => {
    const host = mount(make());
    expect(host.querySelector('h1')).not.toBeNull();
    for (const label of host.querySelectorAll('[data-testid="stage-label"]')) {
      expect(label.textContent).toMatch(/^demo( · recorded run)?$/);
    }
    expect(host.textContent).not.toMatch(/SAMPLE DATA/);
  });

  it('shows the site-wide demo disclosure', () => {
    const host = mount(<App />);
    expect(host.querySelector('[data-testid="demo-disclosure"]')?.textContent).toBe(
      'Every fleet on this site is a demo: synthetic data or replayed recordings. Nothing here is live.',
    );
  });

  it('landing page has the hero stage and three build-upon blocks', () => {
    const host = mount(<LandingPage />);
    expect(host.querySelector('[data-testid="hero"] [data-testid="stage-label"]')?.textContent).toBe('demo');
    expect(host.querySelectorAll('[data-testid="build-block"]')).toHaveLength(3);
    expect(host.querySelector('a[href="#build"]')).not.toBeNull();
  });

  it('covers every page in the nav', () => {
    expect(PAGES).toHaveLength(cases.length);
    const host = mount(<App />);
    expect(host.querySelectorAll('nav a')).toHaveLength(PAGES.length);
  });

  it('machine and agent pages show each state with its text, in both themes', () => {
    const m = mount(<MachinePage />);
    for (const s of MACHINE_STATES) expect(m.textContent).toContain(s);
    expect(m.querySelectorAll('.svz-dark').length).toBeGreaterThan(0);
    expect(m.querySelectorAll('.svz-light').length).toBeGreaterThan(0);
    act(() => unmount?.());
    const a = mount(<AgentPage />);
    for (const s of AGENT_STATUSES) expect(a.textContent).toContain(s);
  });

  it('relay page labels the recording and shows the replay clock', () => {
    const host = mount(<RelayPage />);
    expect(host.querySelector('[data-testid="stage-label"]')?.textContent).toBe('demo · recorded run');
    expect(host.querySelector('[data-testid="replay-clock"]')?.textContent).toMatch(/replay clock/);
  });
});

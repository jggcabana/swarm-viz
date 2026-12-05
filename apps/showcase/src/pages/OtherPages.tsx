import { useEffect, useRef, useState } from 'react';
import { Code, Page } from '../ui';
import { Stage } from '../Stage';
import { ReplayStage } from '../ReplayStage';
import { Playground } from './FleetPage';
import { AGENT_TEXT, MACHINE_TEXT, TOKEN_GROUPS } from '../data/states';
import { HERO, NOW } from '../data/synthetic';

const HERO_OPTIONS = { now: () => NOW, motion: 'auto' as const };

export function OverviewPage({ go }: { go: (page: string) => void }) {
  return (
    <Page title="SwarmViz" lead="Animated visualizations of machines and agents working together, modeled on the SwarmRelay fleet. Calm by default; every state is also text.">
      <Stage label="synthetic" data={HERO} options={HERO_OPTIONS} height={380} caption="Three synthetic machines. Nothing here is a real run; recorded runs are labelled 'Recorded Relay run' on the Relay adapter page." />
      <ul className="mono grid gap-2 text-[12px] text-[var(--svz-ink-2)] sm:grid-cols-2">
        {['fleet', 'machine', 'agent', 'motion', 'theming', 'accessibility', 'relay'].map((p) => (
          <li key={p}>
            <a href={`#${p}`} onClick={() => go(p)} className="underline text-[var(--svz-ink)]">{p}</a>
          </li>
        ))}
      </ul>
      <Code>{`import '@swarmviz/core/tokens.css';
import '@swarmviz/core/styles.css';
import { SwarmFleet } from '@swarmviz/react';`}</Code>
    </Page>
  );
}

const MOTION_ROWS: readonly (readonly string[])[] = [
  ['message', '~2960 ms: the sender walks to the hub, across and to the target, drops the token, walks home'],
  ['message-ack', '1120 ms: check, hold, fade, next pending token slides in'],
  ['heartbeat', '600 ms: one ring on the box top, never queued'],
  ['lease / complete / fail', '1100 ms chip arrival; done and crack states crossfade in'],
  ['busy loop', '2400 ms: body and eyes move 1.4 px; the only loop'],
  ['reduced / off', 'reduced: one 160 ms crossfade per event; off: render once, no crossfade'],
];

export function MotionPage(props: { theme: 'dark' | 'light'; onTheme: (t: 'dark' | 'light') => void }) {
  return (
    <Page title="Motion" lead="Nothing moves without an event. Pick a motion mode and push events at the synthetic stage; SPEC §12 timings are listed below.">
      <Playground {...props} compact />
      <table className="mono w-full text-[11px] text-[var(--svz-ink-2)]">
        <tbody>{MOTION_ROWS.map(([a, b]) => <tr key={a}><th className="text-left pr-4 align-top text-[var(--svz-ink)]">{a}</th><td>{b}</td></tr>)}</tbody>
      </table>
    </Page>
  );
}

export function ThemingPage({ theme }: { theme: 'dark' | 'light' }) {
  return (
    <Page title="Theming" lead="Every value is a --svz-* custom property in tokens.css. Put the svz class and svz-dark or svz-light on a host or an ancestor; the React wrapper adds svz itself.">
      <Code>{`import '@swarmviz/core/tokens.css';\n<html class="svz svz-${theme}">`}</Code>
      <div className="grid gap-4 md:grid-cols-2">
        {(['dark', 'light'] as const).map((t) => (
          <div key={t} className={`svz svz-${t} border border-[var(--svz-edge-2)] bg-[var(--svz-ground)] p-3 rounded-[2px]`}>
            <h2 className="mono mb-2 text-[12px] text-[var(--svz-ink)]">svz-{t}</h2>
            {Object.entries(TOKEN_GROUPS).map(([g, names]) => (
              <div key={g} className="mb-2">
                <div className="mono text-[10px] text-[var(--svz-ink-2)]">{g}</div>
                <div className="grid grid-cols-3 gap-1">
                  {names.map((n) => (
                    <div key={n} className="mono flex items-center gap-1 text-[10px] text-[var(--svz-ink)]">
                      <span className="inline-block h-3 w-3 border border-[var(--svz-edge-2)]" style={{ background: `var(--svz-${n})` }} />
                      {n}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Page>
  );
}

export function AccessibilityPage() {
  const root = useRef<HTMLDivElement>(null);
  const [name, setName] = useState('');
  useEffect(() => {
    const read = () => setName(root.current?.querySelector('[aria-label]')?.getAttribute('aria-label') ?? '');
    read();
    const id = setTimeout(read, 500);
    return () => clearTimeout(id);
  }, []);
  return (
    <Page title="Accessibility" lead="SPEC §14. The stage is a named group (agents and machines are focusable); there is no live region. Every state is legible without colour, and prefers-reduced-motion is honoured through motion: 'auto'.">
      <div ref={root}>
        <Stage label="synthetic" data={HERO} options={HERO_OPTIONS} height={300} />
      </div>
      <p className="mono text-[11px] text-[var(--svz-ink-2)]" data-testid="describe">Accessible name of the stage: {name || '(reading)'}</p>
      <table className="mono w-full text-[11px] text-[var(--svz-ink-2)]">
        <tbody>
          {Object.entries({ ...MACHINE_TEXT, ...AGENT_TEXT }).map(([k, v]) => (
            <tr key={k}><th className="text-left pr-4 align-top text-[var(--svz-ink)]">{k}</th><td>{v}</td></tr>
          ))}
        </tbody>
      </table>
    </Page>
  );
}

export function RelayPage() {
  return (
    <Page title="Relay adapter" lead="@swarmviz/relay maps the SwarmRelay v0.1 event contract onto SwarmViz events. This stage is fed only by a recorded run replayed through createRelayAdapter, with the replay clock passed as options.now.">
      <ReplayStage />
      <Code>{`const adapter = createRelayAdapter({ onDiagnostic });
for (const envelope of stream) viz.push(...adapter.ingest(envelope));
// <SwarmFleet options={{ now: () => replayClockMs }} />`}</Code>
    </Page>
  );
}

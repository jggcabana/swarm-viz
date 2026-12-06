import { Code } from '../ui';
import { HeroFleet } from '../splash/HeroFleet';

/**
 * Build-upon copy uses the current exports. After SVZ-016 merges, update blocks (a) and (c):
 * `<SwarmFleet>` becomes `<SwarmViz>` and the `#build` strip mounts through `defineVizElement`.
 */
const DROP_IN = `import '@swarmviz/core/tokens.css';
import '@swarmviz/core/styles.css';
import { SwarmFleet } from '@swarmviz/react';

<SwarmFleet data={fleetData} options={{ motion: 'auto' }} />

// or, with no framework:  <svz-fleet motion="auto"></svz-fleet>`;

const FEED = `const viz = useRef<VizHandle>(null);
<SwarmFleet ref={viz} data={fleetData} />

// your events, as they happen; the Fleet plays each one as motion
viz.current?.push({ type: 'lease', at: new Date().toISOString(), agentId: 'a1', task });`;

const BLOCKS = [
  {
    title: 'Drop it in',
    text: 'Import the tokens and styles once, then render the Fleet from plain data. The same component is available as the custom element svz-fleet.',
    code: DROP_IN,
    link: null,
  },
  {
    title: 'Feed it your own events',
    text: 'The Fleet draws only the state and events you give it. Push a lease, a message or a status change and it plays the matching motion.',
    code: FEED,
    link: null,
  },
  {
    title: 'Build your own scene',
    text: 'Fleet is built from the public drawing layers: model, display lists, glyphs, layout and the runtime. The Machine strip is a second scene written the same way.',
    code: `import { createViz, machine, project } from '@swarmviz/core';\n// createViz(host, () => myScene, options)`,
    link: { href: '#build', label: 'See the Machine strip and its source' },
  },
] as const;

export function LandingPage() {
  return (
    <div>
      <section className="mx-auto max-w-6xl px-4 pt-6">
        <h1 className="text-2xl font-medium text-[var(--svz-ink)]">SwarmViz</h1>
        <p className="mt-2 max-w-3xl text-sm text-[var(--svz-ink-2)]">
          Animated visualizations of machines and agents working together, modeled on the SwarmRelay fleet. Calm by default; every state is also text.
        </p>
      </section>
      <section className="mt-4 px-4" aria-label="Fleet demo">
        <HeroFleet />
      </section>
      <section className="mx-auto max-w-6xl px-4 py-8" aria-labelledby="build-upon">
        <h2 id="build-upon" className="text-lg font-medium text-[var(--svz-ink)]">Build on it</h2>
        <p className="mt-1 max-w-3xl text-sm text-[var(--svz-ink-2)]">SwarmViz is a library. Three steps from a page to your own scene.</p>
        <div className="mt-4 grid gap-6 md:grid-cols-3">
          {BLOCKS.map((b) => (
            <div key={b.title} className="min-w-0 space-y-2" data-testid="build-block">
              <h3 className="text-sm font-medium text-[var(--svz-ink)]">{b.title}</h3>
              <p className="text-[12px] text-[var(--svz-ink-2)]">{b.text}</p>
              <Code>{b.code}</Code>
              {b.link ? (
                <a href={b.link.href} className="mono text-[12px] underline text-[var(--svz-ink)]">
                  {b.link.label}
                </a>
              ) : null}
            </div>
          ))}
        </div>
        <ul className="mono mt-8 flex flex-wrap gap-4 text-[12px]">
          {['fleet', 'machine', 'agent', 'motion', 'theming', 'accessibility', 'relay', 'build'].map((p) => (
            <li key={p}>
              <a href={`#${p}`} className="underline text-[var(--svz-ink)]">{p}</a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

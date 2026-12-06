import { Code, REPO_URL } from '../ui';
import { HeroFleet } from '../splash/HeroFleet';

/**
 * Build-upon copy, on the SVZ-016 APIs (ADR 0006): Fleet stays the drop-in default (`<SwarmFleet>`,
 * `<svz-fleet>`); your own scene mounts through the generic `<SwarmViz>` or `defineVizElement`.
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
    text: 'Import the tokens and styles once, then render the Fleet from plain data. With no framework, use the custom element svz-fleet instead.',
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
    text: 'Write a VizScene from the public drawing layers and bring your own model. The generic wrappers mount it; Fleet is built the same way. The Machine strip is a second scene.',
    code: `import { fleetModel } from '@swarmviz/core';
import { SwarmViz } from '@swarmviz/react';

<SwarmViz scene={createMyScene} model={fleetModel} data={fleetData} />

// or, with no framework:
// defineVizElement('my-scene', createMyScene, fleetModel);`,
    link: { href: '#build', label: 'See the Machine strip and its source' },
  },
] as const;

export function LandingPage() {
  return (
    <div>
      <section className="mx-auto max-w-6xl px-4 pt-8 md:pt-12">
        <h1 tabIndex={-1} className="max-w-[22ch] text-3xl font-medium leading-tight tracking-tight text-[var(--svz-ink)] outline-none text-balance md:text-5xl">
          See what your AI agent fleet is doing.
        </h1>
        <p className="mt-4 max-w-[62ch] text-base text-[var(--svz-ink-2)] md:text-lg">
          SwarmViz is a TypeScript component library that draws a fleet of AI coding agents as a calm, animated map: the machines, the
          agents on them, the tasks they hold and the messages between them. Nothing moves unless an event says so, and every state is
          also text.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a
            href={REPO_URL}
            className="mono inline-flex min-h-10 items-center rounded-[2px] border border-[var(--svz-ink)] bg-[var(--svz-ink)] px-4 text-[13px] text-[var(--svz-ground)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--svz-ink)]"
          >
            View on GitHub
          </a>
          <a
            href="#relay"
            className="mono inline-flex min-h-10 items-center rounded-[2px] border border-[var(--svz-edge-2)] px-4 text-[13px] text-[var(--svz-ink)] hover:bg-[var(--svz-ground-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--svz-ink)]"
          >
            Watch a recorded run
          </a>
          <span className="mono text-[12px] text-[var(--svz-ink-2)]">MIT · not yet on npm</span>
        </div>
      </section>
      <section className="mt-8 px-4" aria-label="Fleet demo">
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
      </section>
      <footer className="border-t border-[var(--svz-edge)]">
        <div className="mono mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-[12px] text-[var(--svz-ink-2)]">
          <a href={REPO_URL} className="inline-flex min-h-8 items-center text-[var(--svz-ink)] underline underline-offset-4">
            github.com/jggcabana/swarm-viz
          </a>
          <span>MIT licence</span>
          <span>
            Built by{' '}
            <a href="https://github.com/jggcabana" className="text-[var(--svz-ink)] underline underline-offset-4">
              Juan Gabriel Cabaña
            </a>
          </span>
          <span>
            Drawn from{' '}
            <a href="https://github.com/jggcabana/swarm-relay" className="text-[var(--svz-ink)] underline underline-offset-4">
              SwarmRelay
            </a>
            , an agent task dispatcher
          </span>
        </div>
      </footer>
    </div>
  );
}

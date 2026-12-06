import { useState } from 'react';
import { highlight } from 'sugar-high';
import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

export const REPO_URL = 'https://github.com/jggcabana/swarm-viz';

const box = 'border border-[var(--svz-edge-2)] bg-[var(--svz-ground-2)] text-[var(--svz-ink)] rounded-[2px]';

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { className = '', ...rest } = props;
  return (
    <button
      type="button"
      {...rest}
      className={`${box} mono px-2 py-1 text-[12px] hover:bg-[var(--svz-edge)] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--svz-ink)] ${className}`}
    />
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const { className = '', ...rest } = props;
  return <select {...rest} className={`${box} mono px-1 py-1 text-[12px] ${className}`} />;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mono flex items-center gap-2 text-[12px] text-[var(--svz-ink-2)]">
      <span className="min-w-24">{label}</span>
      {children}
    </label>
  );
}

export function Page({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-6xl px-4 py-6">
      <h1 tabIndex={-1} className="text-2xl font-medium text-[var(--svz-ink)] outline-none">
        {title}
      </h1>
      <p className="mt-2 max-w-[70ch] text-sm text-[var(--svz-ink-2)]">{lead}</p>
      <div className="mt-6 space-y-6">{children}</div>
    </article>
  );
}

/**
 * A code sample, highlighted by sugar-high (which escapes its input) and coloured by `.svz-code` tokens,
 * with a copy button. The button says what happened, and falls back quietly where the clipboard is denied.
 */
export function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = () => {
    const done = (s: 'copied' | 'failed') => {
      setCopied(s);
      setTimeout(() => setCopied('idle'), 1600);
    };
    if (!navigator.clipboard) return done('failed');
    navigator.clipboard.writeText(children).then(() => done('copied'), () => done('failed'));
  };
  return (
    <div className="group relative">
      <pre className={`${box} svz-code mono overflow-x-auto p-3 text-[12px] [@media(hover:none)]:pt-10`}>
        <code dangerouslySetInnerHTML={{ __html: highlight(children, { lang: 'typescript' }) }} />
      </pre>
      <button
        type="button"
        onClick={copy}
        className="mono absolute right-1.5 top-1.5 rounded-[2px] opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 border border-[var(--svz-edge-2)] bg-[var(--svz-ground)] px-1.5 py-0.5 text-[11px] text-[var(--svz-ink-2)] hover:text-[var(--svz-ink)] focus-visible:outline-2 focus-visible:outline-[var(--svz-ink)]"
      >
        <span aria-live="polite">{copied === 'copied' ? 'Copied' : copied === 'failed' ? 'Copy failed' : 'Copy'}</span>
      </button>
    </div>
  );
}

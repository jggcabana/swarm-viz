import { highlight } from 'sugar-high';
import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

const box = 'border border-[var(--svz-edge-2)] bg-[var(--svz-ground-2)] text-[var(--svz-ink)] rounded-[2px]';

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { className = '', ...rest } = props;
  return (
    <button
      type="button"
      {...rest}
      className={`${box} mono px-2 py-1 text-[11px] hover:bg-[var(--svz-edge)] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--svz-ink)] ${className}`}
    />
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const { className = '', ...rest } = props;
  return <select {...rest} className={`${box} mono px-1 py-1 text-[11px] ${className}`} />;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mono flex items-center gap-2 text-[11px] text-[var(--svz-ink-2)]">
      <span className="min-w-24">{label}</span>
      {children}
    </label>
  );
}

export function Page({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="text-2xl font-medium text-[var(--svz-ink)]">{title}</h1>
      <p className="mt-2 max-w-3xl text-sm text-[var(--svz-ink-2)]">{lead}</p>
      <div className="mt-6 space-y-6">{children}</div>
    </article>
  );
}

/** A code sample, highlighted by sugar-high (which escapes its input) and coloured by `.svz-code` tokens. */
export const Code = ({ children }: { children: string }) => (
  <pre className={`${box} svz-code mono overflow-x-auto p-3 text-[11px]`}>
    <code dangerouslySetInnerHTML={{ __html: highlight(children, { lang: 'typescript' }) }} />
  </pre>
);

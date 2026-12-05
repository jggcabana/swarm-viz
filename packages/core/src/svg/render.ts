/**
 * DisplayList -> live SVG with keyed diffing (ADR 0005). New nodes are parsed from `toSvgMarkup`
 * (display/serialize.ts), so the DOM equals the serializer's output by construction. Groups with a
 * `key` are reused across updates (attributes patched, children reconciled); a keyed group whose
 * markup is unchanged is skipped. Unkeyed items are replaced. Attributes the serializer does not
 * emit (tabindex, aria-*) are left alone so a scene can decorate reused groups.
 */
import { toSvgMarkup } from '../display/serialize.js';
import type { DisplayItem, DisplayList } from '../display/types.js';

const NS = 'http://www.w3.org/2000/svg';
/** The only attributes the serializer writes on a group. */
const GROUP_ATTRS = ['data-key', 'class', 'opacity', 'transform'] as const;

const markupOf = new WeakMap<Element, string>();
let scratch: SVGSVGElement | undefined;

function parse(markup: string): Element {
  scratch ??= document.createElementNS(NS, 'svg');
  scratch.innerHTML = markup;
  const el = scratch.firstElementChild as Element;
  el.remove();
  scratch.textContent = '';
  return el;
}

function patchAttrs(el: Element, item: DisplayItem & { kind: 'group' }): void {
  const shell = parse(toSvgMarkup([{ ...item, items: [] }]));
  for (const name of GROUP_ATTRS) {
    const v = shell.getAttribute(name);
    if (v === null) el.removeAttribute(name);
    else if (el.getAttribute(name) !== v) el.setAttribute(name, v);
  }
}

/** Make `parent`'s element children draw `list`, reusing keyed groups. */
export function patch(parent: Element, list: DisplayList): void {
  const keyed = new Map<string, Element>();
  for (const c of Array.from(parent.children)) {
    const k = c.getAttribute('data-key');
    if (k !== null && !keyed.has(k)) keyed.set(k, c);
  }
  const next: Element[] = [];
  for (const item of list) {
    const markup = toSvgMarkup([item]);
    const old = item.kind === 'group' && item.key !== undefined ? keyed.get(item.key) : undefined;
    if (old && item.kind === 'group') {
      keyed.delete(item.key as string);
      if (markupOf.get(old) !== markup) {
        patchAttrs(old, item);
        patch(old, item.items);
        markupOf.set(old, markup);
      }
      next.push(old);
    } else {
      const el = parse(markup);
      markupOf.set(el, markup);
      next.push(el);
    }
  }
  const keep = new Set(next);
  for (const c of Array.from(parent.children)) if (!keep.has(c)) c.remove();
  let ref: ChildNode | null = parent.firstChild;
  for (const el of next) {
    if (el === ref) ref = ref.nextSibling;
    else parent.insertBefore(el, ref);
  }
}

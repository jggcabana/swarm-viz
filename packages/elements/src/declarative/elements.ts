/**
 * Base class that lets the module be imported without a DOM (Node, SSR): there it is an inert class and
 * the elements cannot be registered; in a browser it is HTMLElement.
 */
export const ElementBase = ((globalThis as { HTMLElement?: unknown }).HTMLElement ?? class {}) as typeof HTMLElement;

/**
 * `<svz-machine>` and `<svz-agent>` are inert data carriers: they render nothing and are read by the
 * parent `<svz-fleet>` (see read.ts). They are hidden so their layout never leaks into the page.
 */
class SvzDataElement extends ElementBase {
  connectedCallback(): void {
    this.hidden = true;
  }
}

export class SvzMachineElement extends SvzDataElement {}
export class SvzAgentElement extends SvzDataElement {}

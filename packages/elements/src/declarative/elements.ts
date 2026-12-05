/**
 * `<svz-machine>` and `<svz-agent>` are inert data carriers: they render nothing and are read by the
 * parent `<svz-fleet>` (see read.ts). They are hidden so their layout never leaks into the page.
 */
class SvzDataElement extends HTMLElement {
  connectedCallback(): void {
    this.hidden = true;
  }
}

export class SvzMachineElement extends SvzDataElement {}
export class SvzAgentElement extends SvzDataElement {}

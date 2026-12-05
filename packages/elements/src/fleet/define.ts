import { SvzAgentElement, SvzMachineElement } from '../declarative/elements.js';
import { SvzFleetElement } from './fleet-element.js';

/** Register `<svz-fleet>`, `<svz-machine>` and `<svz-agent>`. Idempotent; call it from the app, not at import. */
export function defineSwarmVizElements(registry: CustomElementRegistry = customElements): void {
  if (!registry.get('svz-fleet')) registry.define('svz-fleet', SvzFleetElement);
  if (!registry.get('svz-machine')) registry.define('svz-machine', SvzMachineElement);
  if (!registry.get('svz-agent')) registry.define('svz-agent', SvzAgentElement);
}

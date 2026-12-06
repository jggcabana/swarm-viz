/**
 * The public Fleet surface (ADR 0006): what a scene builder or a host needs, listed explicitly.
 * Layout, motion planning and the lower-level glyph helpers stay internal.
 */
export type { FleetOptions, MarkSet } from './types.js';
export { project, unprojectGround, makeProject } from './iso.js';
export type { GroundPoint, IsoOrigin, ScreenPoint } from './iso.js';
export { FORMS, MAX_SCALE, NAME_BELOW, PADDING, STATE_BELOW, layoutFleet } from './layout.js';
export type { FleetLayout, LayoutView, MachineLayout } from './layout.js';
export {
  agentGlyph,
  box,
  hub,
  hubLabel,
  machine,
  machineGlyph,
  machineLabel,
  road,
  taskChip,
  token,
} from './glyphs/index.js';
export type {
  AgentGlyphOptions,
  AgentMark,
  BoxOptions,
  HubGlyph,
  LabelState,
  MachineGlyph,
  MachineOptions,
  MachineVisualState,
  Project,
  RoadOptions,
} from './glyphs/index.js';
export type { PlanMotion } from './motion/types.js';
export { createFleetScene } from './scene/scene.js';
export type { FleetSceneDeps } from './scene/scene.js';
export { fleetModel } from './scene/model.js';
export { ageText, visualState } from './scene/status.js';
export { statusWord } from './scene/describe.js';

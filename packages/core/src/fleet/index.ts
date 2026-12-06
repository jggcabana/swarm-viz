/**
 * The public Fleet surface (ADR 0006): what a scene builder or a host needs, listed explicitly.
 * Layout, motion planning and the lower-level glyph helpers stay internal.
 */
export type { FleetOptions, MarkSet } from './types.js';
export { project, unprojectGround, makeProject } from './iso.js';
export type { GroundPoint, IsoOrigin, ScreenPoint } from './iso.js';
export { FORMS, MAX_SCALE, NAME_BELOW, PADDING, STATE_BELOW, layoutFleet } from './layout.js';
export type {
  AgentPlacement,
  DrawEntry,
  FleetLayout,
  HubLabelSide,
  HubLayout,
  LabelEntry,
  LayoutView,
  MachineLayout,
  PendingToken,
  PlusPlacement,
  RoadLayout,
} from './layout.js';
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
export type { GroundPt, Pt } from './glyphs/world/shared.js';
import type { VizSceneFactory } from '../runtime/types.js';
import { createFleetScene as createScene } from './scene/scene.js';
import type { FleetOptions } from './types.js';

/** The Fleet scene factory. Motion planning stays private (ADR 0006); the scene takes no public dependencies. */
export const createFleetScene = (): VizSceneFactory<FleetOptions> => createScene();
export { fleetModel } from './scene/model.js';
export { ageText, visualState } from './scene/status.js';
export { statusWord } from './scene/describe.js';

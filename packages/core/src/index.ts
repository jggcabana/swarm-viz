// The curated public surface of @swarmviz/core (ADR 0006). Every name is listed; the API report
// (api/core.api.md) is the review surface for any addition.
export { COMMANDER_ID, normalize, toFleetData, parseTime, formatTime, reduce } from './model/index.js';
export { isStale, staleMachineIds, controllerOf, pendingFor, subAgentOverflow } from './model/index.js';
export type {
  AgentData,
  AgentPatch,
  AgentState,
  AgentStatus,
  Diagnostic,
  DiagnosticCode,
  EntityId,
  EntityRef,
  FleetData,
  FleetEvent,
  FleetEventType,
  FleetState,
  Iso8601,
  KnownProvider,
  MachineData,
  MachineForm,
  MachinePatch,
  MachineRole,
  MachineState,
  MachineStatus,
  MessageData,
  MessageKind,
  MessageState,
  Millis,
  NormalizeOptions,
  OnDiagnostic,
  ReduceOptions,
  SubAgentOverflow,
  TaskRef,
  TaskStatus,
  UsageWindow,
} from './model/index.js';

export { toSvgDocument, toSvgMarkup } from './display/index.js';
export type { DisplayItem, DisplayList, Paint, PaintToken, TextFont, Transform } from './display/index.js';

export { createViz } from './runtime/index.js';
export type {
  EffectiveMotion,
  MotionMode,
  MotionTokens,
  SceneContext,
  SceneOptions,
  VizDeps,
  VizHandle,
  VizModel,
  VizOptions,
  VizScene,
  VizSceneFactory,
} from './runtime/index.js';

export { patch, createSvgSurface } from './svg/index.js';
export type { SurfaceContext, SvgSurface, SvgSurfaceOptions } from './svg/index.js';

export {
  FORMS,
  MAX_SCALE,
  NAME_BELOW,
  PADDING,
  STATE_BELOW,
  ageText,
  agentGlyph,
  box,
  createFleetScene,
  fleetModel,
  hub,
  hubLabel,
  layoutFleet,
  machine,
  machineGlyph,
  machineLabel,
  makeProject,
  project,
  road,
  statusWord,
  taskChip,
  token,
  unprojectGround,
  visualState,
} from './fleet/index.js';
export type {
  AgentGlyphOptions,
  AgentMark,
  BoxOptions,
  FleetLayout,
  FleetOptions,
  FleetSceneDeps,
  GroundPoint,
  HubGlyph,
  IsoOrigin,
  LabelState,
  LayoutView,
  MachineGlyph,
  MachineLayout,
  MachineOptions,
  MachineVisualState,
  MarkSet,
  PlanMotion,
  Project,
  RoadOptions,
  ScreenPoint,
} from './fleet/index.js';

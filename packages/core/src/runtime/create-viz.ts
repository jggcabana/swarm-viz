/**
 * createViz (ADR 0006): the public entry. The domain comes in through `deps.model`; when it is absent the
 * Fleet model is used, so Fleet code is unchanged. The engine itself (engine.ts) knows no domain.
 */
import { parseMotionTokens } from '../fleet/motion/tokens.js';
import { fleetModel } from '../fleet/scene/model.js';
import type { EntityRef, FleetData, FleetEvent, FleetState } from '../model/types.js';
import { createVizEngine } from './engine.js';
import type { MotionTokens, VizHandle, VizModel, VizOptions, VizSceneFactory } from './types.js';

/** Injectable seams. */
export interface VizDeps<D = FleetData, S = FleetState, E = FleetEvent> {
  /** Read --svz-dur-* / --svz-ease-* from the host's computed style, with fallbacks. Never reads colour. Default: the host's computed style. */
  readMotionTokens?(host: HTMLElement): MotionTokens;
  /** The domain. Default: the Fleet model. Required for any other data type. */
  model?: VizModel<D, S, E>;
}

const readComputedTokens = (host: HTMLElement): MotionTokens => {
  const cs = getComputedStyle(host);
  return parseMotionTokens((name) => cs.getPropertyValue(name));
};

export function createViz<O extends object = object>(
  host: HTMLElement,
  sceneFactory: VizSceneFactory<O>,
  options: VizOptions & O,
  deps?: VizDeps,
): VizHandle<O>;
export function createViz<O extends object, D, S, E, R = EntityRef>(
  host: HTMLElement,
  sceneFactory: VizSceneFactory<O, S, E, R>,
  options: VizOptions<R> & O,
  deps: VizDeps<D, S, E> & { model: VizModel<D, S, E> },
): VizHandle<O, D, E, R, S>;
export function createViz(
  host: HTMLElement,
  sceneFactory: VizSceneFactory<object, unknown, unknown, unknown>,
  options: VizOptions<unknown>,
  deps: VizDeps<unknown, unknown, unknown> = {},
): VizHandle<object, unknown, unknown, unknown, unknown> {
  return createVizEngine(
    host,
    sceneFactory,
    options,
    (deps.model ?? fleetModel) as VizModel<unknown, unknown, unknown>,
    deps.readMotionTokens ?? readComputedTokens,
  );
}

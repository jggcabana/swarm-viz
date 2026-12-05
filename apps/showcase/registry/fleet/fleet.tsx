import { SwarmFleet } from '@swarmviz/react';
import type { SwarmFleetProps } from '@swarmviz/react';
import type { FleetData } from '@swarmviz/core';

// Import the theme once in your app: '@swarmviz/core/tokens.css' and '@swarmviz/core/styles.css'.
// Pass data from your own source; this component never invents activity.
export interface FleetProps extends Omit<SwarmFleetProps, 'data'> {
  data: FleetData;
  /** Stage height in px. Default 420. */
  height?: number;
}

export function Fleet({ data, height = 420, style, ...rest }: FleetProps) {
  return <SwarmFleet data={data} style={{ height, ...style }} {...rest} />;
}

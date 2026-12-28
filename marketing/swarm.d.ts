export const TALL: number;

export interface SwarmShape {
  c: Float32Array;
  tag: Float32Array;
}

export interface Swarm {
  env: {
    quiet: [number, number, number, number][];
    solo?: { voice: number; level: number };
  };
  pose: { x: number; y: number; scale: number; yaw: number; pitch: number; back: number[] };
  pointer: { x: number; y: number; on: number };
  frame(ms: number): void;
  strike(force: number, reach: number): void;
  prepare(name: "logo"): SwarmShape;
}

export function createSwarm(
  canvas: HTMLCanvasElement,
  options?: { calm?: { matches: boolean }; count?: number },
): Swarm | null;

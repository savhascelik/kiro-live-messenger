/** One twin's place on the tilted orbit. `depth` is -1 (far side) to 1 (near side). */
export interface OrbitPoint {
  x: number;
  y: number;
  scale: number;
  depth: number;
}

export const ORBIT = { cx: 60, cy: 46, rx: 34, ry: 11, periodMs: 1300 };

/**
 * Positions of the two Kiro twins at time `t`: they share one ellipse (a circle seen at a
 * steep angle) half a turn apart, so they always face each other across the centre.
 * The near twin is bigger and is drawn last.
 */
export function orbitFrame(t: number, o = ORBIT): [OrbitPoint, OrbitPoint] {
  const point = (phase: number): OrbitPoint => {
    const a = (t / o.periodMs) * Math.PI * 2 + phase;
    const depth = Math.sin(a);
    return { x: o.cx + o.rx * Math.cos(a), y: o.cy + o.ry * depth, scale: 0.72 + 0.28 * ((depth + 1) / 2), depth };
  };
  return [point(0), point(Math.PI)];
}

/** Draw order: far twin first. Returns the indexes into the frame. */
export function drawOrder(frame: [OrbitPoint, OrbitPoint]): [0 | 1, 0 | 1] {
  return frame[0].depth <= frame[1].depth ? [0, 1] : [1, 0];
}

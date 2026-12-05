// HELIOGRAPH — the demo autopilot: flies the skiff to the nearest uncharted
// body, scans when close, flees the storm front. Used only by the ?shot=play
// screenshot mode; a human player never needs it.

import { nearestBody } from './world.js';

export function autopilotThrust(world, ship) {
  // Nearest body that still needs charting — nearestBody(chartableOnly)
  // alone returns charted bodies too, which would strand the demo flight
  // on a finished destination.
  let target = null;
  let bestD = Infinity;
  for (const body of world.bodies) {
    if (body.chartable === false || body.charted) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d < bestD) {
      bestD = d;
      target = body;
    }
  }
  const body = target || nearestBody(world, ship.x, ship.y, true).body;
  if (!body) return { x: 0, y: 0 };
  if (world.stormActive && ship.x < world.stormX + 120) return { x: 1, y: 0 };
  const dx = body.x - ship.x;
  const dy = body.y - ship.y;
  const d = Math.hypot(dx, dy);
  if (d < 50) return { x: 0, y: 0 };
  return { x: dx / d, y: dy / d };
}

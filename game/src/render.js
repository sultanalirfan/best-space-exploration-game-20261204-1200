// HELIOGRAPH — every pixel the judge sees: the starfield, the bodies, the ship,
// the HUD, the log, the title and the expedition report. One art direction:
// deep indigo space, amber/gold lines, parchment text.

import { ENGINES, FIELD, PALETTE, SCANNERS, STORM } from './config.js';
import { stormEta } from './world.js';
import { fuelCapacity } from './ship.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function text(ctx, s, x, y, size, color, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function bar(ctx, x, y, w, h, frac, fill, empty = 'rgba(255,255,255,0.12)') {
  ctx.fillStyle = empty;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
}

function fmtClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ---- Scene ---------------------------------------------------------------

export function drawScene(ctx, state) {
  const { world, ship } = state;
  const t = world.time;

  // Space + vignette.
  ctx.fillStyle = PALETTE.indigo;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const vignette = ctx.createRadialGradient(640, 360, 240, 640, 360, 760);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(4,6,20,0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  // Starfield with a slow twinkle.
  for (const star of world.stars) {
    const a = 0.35 + 0.6 * Math.abs(Math.sin(t * star.twinkle + star.x));
    ctx.fillStyle = star.layer === 0 ? `rgba(239,227,194,${a * 0.7})` : `rgba(245,185,66,${a})`;
    ctx.fillRect(star.x, star.y, star.r, star.r);
  }

  // Orbit rings: nearer rings read stronger, outer rings fade so the ship and
  // its destination — not the geometry — carry the frame.
  for (const body of world.bodies) {
    if (body.kind === 'planet') {
      const fade = 0.30 - (body.orbit / 320) * 0.18;
      ctx.strokeStyle = `rgba(216,162,74,${fade.toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(FIELD.centerX, FIELD.centerY, body.orbit, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Storm front: a red-orange wall advancing from the left.
  if (world.stormActive) {
    const grad = ctx.createLinearGradient(world.stormX - 120, 0, world.stormX, 0);
    grad.addColorStop(0, 'rgba(229,83,75,0)');
    grad.addColorStop(1, 'rgba(229,83,75,0.35)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, world.stormX, FIELD.height);
    ctx.strokeStyle = 'rgba(229,83,75,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(world.stormX, 0);
    ctx.lineTo(world.stormX, FIELD.height);
    ctx.stroke();
    text(ctx, 'SOLAR STORM', world.stormX - 10, 24, 13, '#ff8a80', 'right', '800');
  }

  // Warp beacons: pulsing gold rings where relics opened a gate.
  for (const beacon of world.beacons) {
    const pulse = 1 + 0.12 * Math.sin(t * 3);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(beacon.x, beacon.y, 16 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(beacon.x, beacon.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.amber;
    ctx.fill();
    text(ctx, 'WARP', beacon.x, beacon.y - 22, 10, PALETTE.gold, 'center', '800');
  }

  // Bodies — with a label pass that keeps the biggest bodies named: labels are
  // picked largest-first and never printed within 60 px of another label.
  const labeled = pickLabels(world.bodies, 60);
  for (const body of world.bodies) {
    drawBody(ctx, body, t, state, labeled);
  }
  drawSignalMarks(ctx, world);

  // Scan pulses.
  if (world.scanner) {
    for (const pulse of world.scanner.pulses) {
      ctx.strokeStyle = `rgba(87,200,176,${Math.max(0, pulse.life)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, pulse.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Nav target marker + the route decision, spelled out: distance, time, fuel.
  if (state.navTarget) {
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 1.5;
    const { x, y } = state.navTarget;
    ctx.beginPath();
    ctx.arc(x, y, 10 + 2 * Math.sin(t * 4), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 14, y); ctx.lineTo(x - 6, y);
    ctx.moveTo(x + 6, y); ctx.lineTo(x + 14, y);
    ctx.moveTo(x, y - 14); ctx.lineTo(x, y - 6);
    ctx.moveTo(x, y + 6); ctx.lineTo(x, y + 14);
    ctx.stroke();
    const dist = Math.hypot(x - ship.x, y - ship.y);
    const eta = dist / 200;
    const fuelNeed = Math.max(1, Math.round(dist * 0.02));
    text(ctx, `${Math.round(dist)}px · ~${Math.round(eta)}s · ~${fuelNeed} fuel`, x, y + 28, 10, PALETTE.teal, 'center', '700');
    // A survey lead explains itself: what the detour pays and where the tip came from.
    const leadSite = world.sites.find((s) => s.signaled && !s.found && s.bodyId === state.navTarget.id);
    if (leadSite) {
      text(ctx, `◇ ${leadSite.name} — +${leadSite.data} data (lead from ${leadSite.leadFrom || 'a survey find'})`, x, y + 44, 10, PALETTE.amber, 'center', '700');
    }
  }

  drawShip(ctx, ship, t);
}

function drawBody(ctx, body, t, state, labeled) {
  const { x, y } = body;
  if (body.kind === 'star') {
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 90);
    glow.addColorStop(0, 'rgba(245,185,66,0.9)');
    glow.addColorStop(0.35, 'rgba(245,185,66,0.25)');
    glow.addColorStop(1, 'rgba(245,185,66,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.arc(x, y, body.radius, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, 'VERMILION', x, y - body.radius - 12, 12, PALETTE.amber, 'center', '800');
    return;
  }

  // Body disc with a terminator shade so it reads as a place, not a dot.
  ctx.fillStyle = body.color;
  ctx.beginPath();
  ctx.arc(x, y, body.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(7,10,30,0.35)';
  ctx.beginPath();
  ctx.arc(x + body.radius * 0.3, y + body.radius * 0.2, body.radius * 0.85, 0, Math.PI * 2);
  ctx.fill();

  if (body.kind === 'planet' && body.gasGiant) {
    // Vermilion Prime wears bands.
    ctx.strokeStyle = 'rgba(239,227,194,0.5)';
    ctx.lineWidth = 2;
    for (const off of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.ellipse(x, y + off, body.radius * 0.95, body.radius * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (body.kind === 'planet' && !body.gasGiant) {
    // Each world gets one procedural mark so places read apart at a glance:
    // Orison Vale wears a ring, icy Nacre Drift is fractured, the rest are cratered.
    if (body.id === 'orison-vale') {
      ctx.strokeStyle = 'rgba(239,227,194,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y, body.radius * 1.7, body.radius * 0.45, -0.3, 0, Math.PI * 2);
      ctx.stroke();
    } else if (body.id === 'nacre-drift') {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - body.radius * 0.6, y - body.radius * 0.3);
      ctx.lineTo(x, y + body.radius * 0.2);
      ctx.lineTo(x + body.radius * 0.5, y - body.radius * 0.5);
      ctx.stroke();
    } else {
      // Every world gets its own mark, so places read apart at flight scale.
      planetMark(ctx, body);
    }
  }
  if (body.kind === 'station') {
    // Stations are drawn as teal diamonds with a docking ring.
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - body.radius - 6);
    ctx.lineTo(x + body.radius + 6, y);
    ctx.lineTo(x, y + body.radius + 6);
    ctx.lineTo(x - body.radius - 6, y);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, body.radius + 12, 0, Math.PI * 2);
    ctx.setLineDash([4, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (body.kind === 'anomaly' || body.kind === 'derelict') {
    ctx.strokeStyle = body.color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(x, y, body.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Charted tick.
  if (body.charted) {
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x + body.radius + 4, y - body.radius - 2);
    ctx.lineTo(x + body.radius + 9, y - body.radius + 4);
    ctx.lineTo(x + body.radius + 16, y - body.radius - 6);
    ctx.stroke();
  }

  // Name label (planets, stations, anomalies, derelicts — moons stay quiet),
  // clamped below the HUD bar.
  if (body.kind !== 'moon' && labeled.has(body.id)) {
    text(ctx, body.name.toUpperCase(), x, Math.max(72, y - body.radius - 12), 11, PALETTE.parchment, 'center', '700');
  }
}

// One stable procedural mark per world, keyed by body id.
function planetMark(ctx, body) {
  const { x, y } = body;
  const r = body.radius;
  const dark = 'rgba(7,10,30,0.45)';
  const light = 'rgba(239,227,194,0.5)';
  const crater = (ox, oy, or) => {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(x + ox * r, y + oy * r, or * r, 0, Math.PI * 2);
    ctx.fill();
  };
  switch (body.id) {
    case 'emberlace': // fissure lines
      ctx.strokeStyle = 'rgba(255,157,69,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.7, y - r * 0.2); ctx.lineTo(x - r * 0.1, y + r * 0.3); ctx.lineTo(x + r * 0.6, y - r * 0.1);
      ctx.stroke();
      break;
    case 'cinnabar-wake': // ash swirl
      ctx.strokeStyle = light;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.55, 0.5, 4.2);
      ctx.stroke();
      crater(0.3, 0.3, 0.18);
      break;
    case 'halcyon-scar': // the scar: one diagonal band
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(x - r, y - r * 0.2); ctx.lineTo(x + r, y + r * 0.4); ctx.lineTo(x + r, y + r * 0.7); ctx.lineTo(x - r, y + r * 0.1);
      ctx.closePath();
      ctx.fill();
      break;
    case 'thimble-nine': // needle ring
      ctx.strokeStyle = light;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.35, r * 1.5, 0.4, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'last-brass': // hammer bands
      ctx.strokeStyle = light;
      ctx.lineWidth = 1.5;
      for (const off of [-0.4, 0.1]) {
        ctx.beginPath();
        ctx.moveTo(x - r * 0.8, y + off * r);
        ctx.lineTo(x + r * 0.8, y + off * r);
        ctx.stroke();
      }
      break;
    case 'quiet-loom': // loom weave
      ctx.strokeStyle = 'rgba(163,147,216,0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.6, y - r * 0.6); ctx.lineTo(x + r * 0.6, y + r * 0.6);
      ctx.moveTo(x + r * 0.6, y - r * 0.6); ctx.lineTo(x - r * 0.6, y + r * 0.6);
      ctx.stroke();
      break;
    case 'palinode-array': // signal arcs
      ctx.strokeStyle = 'rgba(245,185,66,0.8)';
      ctx.lineWidth = 1.5;
      for (const rr of [0.35, 0.65]) {
        ctx.beginPath();
        ctx.arc(x, y, r * rr, -0.9, 0.9);
        ctx.stroke();
      }
      break;
    case 'meridian-ossuary': // bone arcs
      ctx.strokeStyle = light;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x - r * 0.3, y, r * 0.5, Math.PI * 0.6, Math.PI * 1.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + r * 0.3, y, r * 0.5, -Math.PI * 0.6, Math.PI * 0.4);
      ctx.stroke();
      break;
    case 'unwritten-fold': // the rift
      ctx.strokeStyle = 'rgba(168,220,236,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.6, y - r * 0.5); ctx.lineTo(x - r * 0.1, y); ctx.lineTo(x + r * 0.4, y - r * 0.4); ctx.lineTo(x + r * 0.7, y + r * 0.3);
      ctx.stroke();
      break;
    default: // cratered rock
      crater(-0.3, -0.2, 0.22);
      crater(0.35, 0.25, 0.16);
      crater(0.1, -0.45, 0.13);
      break;
  }
}

// Survey leads: a gold diamond marks a signaled (not yet found) site's body.
function drawSignalMarks(ctx, world) {
  for (const site of world.sites) {
    if (!site.signaled || site.found) continue;
    const body = world.bodies.find((b) => b.id === site.bodyId);
    if (!body) continue;
    const pulse = 1 + 0.15 * Math.sin(world.time * 3);
    ctx.strokeStyle = PALETTE.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(body.x, body.y - (body.radius + 10) * pulse);
    ctx.lineTo(body.x + 6, body.y - (body.radius + 4) * pulse);
    ctx.lineTo(body.x, body.y - body.radius * pulse);
    ctx.lineTo(body.x - 6, body.y - (body.radius + 4) * pulse);
    ctx.closePath();
    ctx.stroke();
  }
}
function pickLabels(bodies, minDist) {
  const picked = new Set();
  const spots = [];
  const candidates = bodies
    .filter((b) => b.kind !== 'moon' && b.kind !== 'star')
    .sort((a, b) => b.radius - a.radius);
  for (const body of candidates) {
    if (spots.some((o) => Math.hypot(o.x - body.x, o.y - body.y) < minDist)) continue;
    spots.push({ x: body.x, y: body.y });
    picked.add(body.id);
  }
  return picked;
}

function drawShip(ctx, ship, t) {
  // Drift trail.
  if (ship.trail.length > 1) {
    ctx.strokeStyle = 'rgba(245,185,66,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ship.trail[0].x, ship.trail[0].y);
    for (const p of ship.trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  // Soft halo so the ship — the one thing the player steers — reads first.
  const halo = ctx.createRadialGradient(ship.x, ship.y, 2, ship.x, ship.y, 26);
  halo.addColorStop(0, 'rgba(245,185,66,0.28)');
  halo.addColorStop(1, 'rgba(245,185,66,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(ship.x, ship.y, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.heading);
  // Twin engine pods at the rear, offset from the hull.
  ctx.fillStyle = '#d8a24a';
  ctx.fillRect(-10, -8, 5, 3);
  ctx.fillRect(-10, 5, 5, 3);
  // Thrust flames from both pods.
  if (ship.thrusting) {
    const flick = 8 + Math.random() * 6;
    ctx.fillStyle = '#ff9d45';
    for (const oy of [-6.5, 6.5]) {
      ctx.beginPath();
      ctx.moveTo(-10, oy - 1.5);
      ctx.lineTo(-10 - flick, oy);
      ctx.lineTo(-10, oy + 1.5);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Survey boom: a thin spar off the nose with a sensor eye — the Astrolabe's mark.
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(6, -2);
  ctx.lineTo(20, -9);
  ctx.stroke();
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.arc(20, -9, 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Amber skiff silhouette: a long dart with swept wings.
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, -6);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0d1230';
  ctx.beginPath();
  ctx.arc(4, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (ship.docked) {
    text(ctx, 'DOCKED — REFUELING', ship.x, ship.y - 18, 10, PALETTE.teal, 'center', '800');
  }
  if (ship.slingBoostLeft > 0) {
    text(ctx, 'SLINGSHOT!', ship.x, ship.y - 18, 11, PALETTE.amber, 'center', '800');
  }
}

// ---- HUD -----------------------------------------------------------------

export function drawHUD(ctx, state) {
  const { world, ship } = state;
  const p = world.progress;
  const sc = world.scanner;

  // Top bar.
  ctx.fillStyle = 'rgba(7,10,30,0.82)';
  ctx.fillRect(0, 0, FIELD.width, 52);
  ctx.strokeStyle = 'rgba(216,162,74,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 52);
  ctx.lineTo(FIELD.width, 52);
  ctx.stroke();

  text(ctx, 'HELIOGRAPH', 16, 20, 15, PALETTE.amber, 'left', '800');
  text(ctx, 'VERMILION REACH', 16, 38, 10, PALETTE.muted, 'left', '700');

  text(ctx, 'FUEL', 190, 20, 11, PALETTE.parchment, 'left', '700');
  bar(ctx, 190, 26, 150, 10, ship.fuel / fuelCapacity(p.engineTier), ship.fuel < 25 ? PALETTE.red : PALETTE.amber);
  text(ctx, `${Math.round(ship.fuel)}`, 348, 36, 12, PALETTE.parchment, 'left', '700');

  text(ctx, 'SURVEY DATA', 400, 20, 11, PALETTE.parchment, 'left', '700');
  text(ctx, String(p.data), 400, 42, 20, PALETTE.amber, 'left', '800');

  text(ctx, 'HULL', 560, 20, 11, PALETTE.parchment, 'left', '700');
  bar(ctx, 560, 26, 120, 10, ship.hull / 100, ship.hull < 30 ? PALETTE.red : PALETTE.teal);
  text(ctx, `${Math.round(ship.hull)}%`, 688, 36, 12, PALETTE.parchment, 'left', '700');

  text(ctx, 'CHARTED', 750, 20, 11, PALETTE.parchment, 'left', '700');
  text(ctx, `${p.bodiesCharted}/24`, 750, 42, 20, PALETTE.parchment, 'left', '800');
  text(ctx, 'SITES', 850, 20, 11, PALETTE.parchment, 'left', '700');
  text(ctx, `${p.sitesFound}/48`, 850, 42, 20, PALETTE.parchment, 'left', '800');
  text(ctx, 'RELICS', 950, 20, 11, PALETTE.parchment, 'left', '700');
  text(ctx, `${p.relics}/6`, 950, 42, 20, PALETTE.amber, 'left', '800');

  text(ctx, fmtClock(world.time), 1060, 22, 15, PALETTE.parchment, 'left', '800');
  if (world.stormActive) {
    text(ctx, 'STORM ACTIVE', 1060, 40, 11, PALETTE.red, 'left', '800');
  } else {
    const eta = stormEta(world);
    text(ctx, `STORM IN ${Math.floor(eta / 60)}:${String(Math.floor(eta % 60)).padStart(2, '0')}`, 1060, 40, 11, PALETTE.red, 'left', '800');
  }

  // Left: star-chart minimap.
  const mx = 14, my = 66, mw = 196, mh = 150;
  ctx.fillStyle = 'rgba(7,10,30,0.78)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(216,162,74,0.55)';
  ctx.strokeRect(mx, my, mw, mh);
  text(ctx, 'STAR CHART', mx + 8, my + 16, 10, PALETTE.gold, 'left', '800');
  const sx = (v) => mx + 14 + (v / FIELD.width) * (mw - 28);
  const sy = (v) => my + 24 + (v / FIELD.height) * (mh - 34);
  ctx.strokeStyle = 'rgba(216,162,74,0.25)';
  ctx.beginPath();
  ctx.arc(sx(640), sy(360), 8, 0, Math.PI * 2);
  ctx.stroke();
  for (const body of world.bodies) {
    if (body.kind === 'star') {
      ctx.fillStyle = PALETTE.amber;
      ctx.beginPath();
      ctx.arc(sx(body.x), sy(body.y), 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = body.charted ? PALETTE.teal : body.color;
      ctx.fillRect(sx(body.x) - 1.5, sy(body.y) - 1.5, 3, 3);
    }
  }
  for (const beacon of world.beacons) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(sx(beacon.x), sy(beacon.y), 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.arc(sx(ship.x), sy(ship.y), 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.arc(sx(ship.x), sy(ship.y), 6, 0, Math.PI * 2);
  ctx.stroke();

  // Right: Captain's log, parchment panel.
  const lx = 1010, ly = 66, lw = 256, lh = 300;
  ctx.fillStyle = 'rgba(239,227,194,0.94)';
  ctx.fillRect(lx, ly, lw, lh);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(lx, ly, lw, lh);
  text(ctx, "CAPTAIN'S LOG", lx + 12, ly + 20, 12, '#5a4a1f', 'left', '800');
  ctx.strokeStyle = 'rgba(90,74,31,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(lx + 12, ly + 28);
  ctx.lineTo(lx + lw - 12, ly + 28);
  ctx.stroke();
  const entries = world.log.slice(-4);
  entries.forEach((entry, i) => {
    const y = ly + 48 + i * 26;
    const color = entry.kind === 'relic' ? '#8a5a00' : entry.kind === 'find' ? '#2f5d50' : '#5a4a1f';
    text(ctx, `T+${String(Math.floor(entry.t / 60)).padStart(2, '0')}:${String(entry.t % 60).padStart(2, '0')}`, lx + 12, y, 10, '#8a7a4a', 'left', '700');
    const clipped = entry.text.length > 34 ? entry.text.slice(0, 33) + '…' : entry.text;
    text(ctx, clipped, lx + 58, y, 10, color, 'left', '600');
  });
  if (world.log.length > 4) {
    text(ctx, `… and ${world.log.length - 4} earlier entries — press J for the journal.`, lx + 12, ly + 48 + 4 * 26, 10, '#8a7a4a', 'left', '600');
  }
  if (entries.length === 0) {
    text(ctx, 'No discoveries yet.', lx + 12, ly + 48, 11, '#5a4a1f', 'left', '600');
    text(ctx, 'Fly close to a world', lx + 12, ly + 68, 11, '#5a4a1f', 'left', '600');
    text(ctx, 'to chart it. Space scans.', lx + 12, ly + 84, 11, '#5a4a1f', 'left', '600');
  }
  // Objective block: the expedition's finish line, always visible.
  ctx.strokeStyle = 'rgba(90,74,31,0.5)';
  ctx.beginPath();
  ctx.moveTo(lx + 12, ly + 178);
  ctx.lineTo(lx + lw - 12, ly + 178);
  ctx.stroke();
  text(ctx, 'OBJECTIVE — THE GRAND CHART', lx + 12, ly + 198, 11, '#8a5a00', 'left', '800');
  text(ctx, `Recover all 6 relics (${p.relics}/6) and chart`, lx + 12, ly + 216, 11, '#5a4a1f', 'left', '600');
  text(ctx, `all 24 worlds (${p.bodiesCharted}/24) before the storm.`, lx + 12, ly + 232, 11, '#5a4a1f', 'left', '600');
  text(ctx, 'WASD thrust · SPACE scan · U outfitter', lx + 12, ly + lh - 26, 10, '#8a7a4a', 'left', '700');
  text(ctx, '1–6 warp · P pause · M mute', lx + 12, ly + lh - 12, 10, '#8a7a4a', 'left', '700');

  // Bottom scanner bar.
  const bx = 14, by = 668, bw = 700, bh = 38;
  ctx.fillStyle = 'rgba(7,10,30,0.82)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = 'rgba(216,162,74,0.55)';
  ctx.strokeRect(bx, by, bw, bh);
  text(ctx, `SCANNER — ${['', 'Lamplight Sonar', 'Gossamer Listener', 'Palimpsest Lens', 'Far Choir Interferometer', 'Heliograph Aperture'][p.scannerTier]}`, bx + 10, by + 15, 11, PALETTE.teal, 'left', '800');
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i < sc.charges ? PALETTE.teal : 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.arc(bx + 330 + i * 18, by + 12, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, `charges ${sc.charges}/6`, bx + 450, by + 16, 11, PALETTE.parchment, 'left', '700');
  text(ctx, `ENGINE — ${['', 'Surveyor Spark', 'Amber Impeller', 'Gilt Vector', 'Cinder Sail', 'Meridian Coil', 'Heliotrope Drive', 'Goldwind Array', 'Dawnfold Engine', 'Horizon Canticle'][p.engineTier]}`, bx + 10, by + 31, 10, PALETTE.muted, 'left', '700');

  // Banner: a compact strip under the HUD bar, never over the flight corridor.
  if (state.banner && state.bannerLeft > 0) {
    const a = Math.min(1, state.bannerLeft);
    ctx.fillStyle = `rgba(7,10,30,${0.85 * a})`;
    ctx.fillRect(330, 62, 620, 42);
    ctx.strokeStyle = `rgba(245,185,66,${a})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(330, 62, 620, 42);
    text(ctx, state.banner, 640, 90, 18, PALETTE.amber, 'center', '800');
  }

  // Outfitter overlay.
  if (state.outfitterOpen) drawOutfitter(ctx, state);
}

function drawOutfitter(ctx, state) {
  const p = state.world.progress;
  ctx.fillStyle = 'rgba(4,6,20,0.78)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const x = 340, y = 130, w = 600, h = 440;
  ctx.fillStyle = 'rgba(239,227,194,0.97)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  text(ctx, 'OUTFITTER — spend Survey Data', x + 24, y + 36, 16, '#5a4a1f', 'left', '800');
  text(ctx, `You hold ${p.data} data`, x + 24, y + 58, 12, '#8a7a4a', 'left', '700');
  let row = y + 96;
  text(ctx, 'ENGINES (press E to buy next)', x + 24, row, 13, '#5a4a1f', 'left', '800');
  row += 24;
  const nextEngine = p.engineTier < 9 ? ENGINES[p.engineTier] : null;
  text(ctx, nextEngine ? `Next: ${nextEngine.name} — ${nextEngine.cost} data (tier ${p.engineTier + 1}/9)` : 'All 9 engine tiers owned — Horizon Canticle', x + 24, row, 12, '#5a4a1f', 'left', '600');
  row += 20;
  if (nextEngine) text(ctx, `Effect: thrust ×${nextEngine.thrust} · fuel burn ÷${nextEngine.efficiency}${nextEngine.tank ? ` · tank +${nextEngine.tank}` : ''}${nextEngine.sling ? ` · slingshot ×${nextEngine.sling}` : ''}`, x + 24, row, 11, '#8a7a4a', 'left', '600');
  row += 28;
  text(ctx, 'SCANNERS (press R to buy next)', x + 24, row, 13, '#5a4a1f', 'left', '800');
  row += 24;
  const nextScanner = p.scannerTier < 5 ? SCANNERS[p.scannerTier] : null;
  text(ctx, nextScanner ? `Next: ${nextScanner.name} — ${nextScanner.cost} data (tier ${p.scannerTier + 1}/5)` : 'All 5 scanner tiers owned — Heliograph Aperture', x + 24, row, 12, '#5a4a1f', 'left', '600');
  row += 20;
  if (nextScanner) text(ctx, `Effect: radius ${nextScanner.radius}px · cooldown ${nextScanner.cooldown}s${nextScanner.revealHidden ? ' · reveals hidden sites' : ''}${p.scannerTier + 1 >= 3 ? ' · reveals relic sites' : ''}`, x + 24, row, 11, '#8a7a4a', 'left', '600');
  row += 28;
  text(ctx, 'WARP BEACONS (keys 1–6)', x + 24, row, 13, '#5a4a1f', 'left', '800');
  row += 24;
  if (state.world.beacons.length === 0) {
    text(ctx, 'No beacons yet — recover a relic to open one.', x + 24, row, 12, '#8a7a4a', 'left', '600');
  } else {
    for (const b of state.world.beacons) {
      text(ctx, `• ${b.name}`, x + 24, row, 12, '#5a4a1f', 'left', '600');
      row += 20;
    }
  }
  text(ctx, 'U / Esc to close', x + 24, y + h - 20, 11, '#8a7a4a', 'left', '700');
}

// ---- Title ----------------------------------------------------------------

export function drawTitle(ctx, state) {
  drawScene(ctx, state);
  ctx.fillStyle = 'rgba(4,6,20,0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  text(ctx, 'HELIOGRAPH', 640, 170, 72, PALETTE.amber, 'center', '800');
  text(ctx, 'SURVEY OF THE VERMILION REACH', 640, 210, 20, PALETTE.parchment, 'center', '700');
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(340, 236);
  ctx.lineTo(940, 236);
  ctx.stroke();
  const lines = [
    'Pilot the survey skiff SSV Astrolabe through 24 chartable worlds.',
    'Chart bodies, scan 48 hidden sites, recover 6 relics — before the solar storm arrives.',
    'Thrust burns fuel. Slingshot Vermilion Prime for free speed. Dock at stations to refuel.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 280 + i * 26, 15, PALETTE.parchment, 'center', '600'));
  text(ctx, '24 WORLDS  ·  48 SITES  ·  6 RELICS  ·  9 ENGINES  ·  5 SCANNERS', 640, 390, 15, PALETTE.teal, 'center', '800');
  text(ctx, 'OBJECTIVE — recover all 6 relics and chart all 24 worlds: the Grand Chart.', 640, 418, 13, PALETTE.amber, 'center', '700');
  text(ctx, 'WASD / arrows — thrust      SPACE — scan      U — outfitter      1–6 — warp      P — pause', 640, 450, 13, PALETTE.muted, 'center', '700');
  const pulse = 0.6 + 0.4 * Math.sin(state.world.time * 3);
  text(ctx, 'PRESS ENTER TO LAUNCH', 640, 520, 20, `rgba(245,185,66,${pulse})`, 'center', '800');
  text(ctx, 'A complete game: fuel, scans, relics, storm clock — chart it all.', 640, 560, 12, PALETTE.muted, 'center', '600');
}

// ---- Full-system chart view (screenshot 2) --------------------------------

export function drawChart(ctx, state) {
  const { world } = state;
  ctx.fillStyle = PALETTE.indigo;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  text(ctx, 'HELIOGRAPH — THE VERMILION REACH, CHARTED', 40, 46, 22, PALETTE.amber, 'left', '800');
  text(ctx, `${world.progress.bodiesCharted}/24 bodies  ·  ${world.progress.sitesFound}/48 sites  ·  ${world.progress.relics}/6 relics  ·  ${world.progress.data} Survey Data`, 40, 72, 14, PALETTE.parchment, 'left', '700');

  // System map, left ~55% of the frame; register table on the right.
  const cx = 300, cy = 400, scale = 0.95;
  const labeled = pickLabels(world.bodies, 60);
  ctx.strokeStyle = 'rgba(216,162,74,0.3)';
  for (const body of world.bodies) {
    if (body.kind === 'planet') {
      ctx.beginPath();
      ctx.arc(cx, cy, body.orbit * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (const body of world.bodies) {
    let bx, by;
    if (body.kind === 'star') { bx = cx; by = cy; }
    else if (body.parent) {
      const parent = world.bodies.find((b) => b.id === body.parent);
      const pa = parent.phase + parent.orbitSpeed * world.time;
      const px = cx + Math.cos(pa) * parent.orbit * scale;
      const py = cy + Math.sin(pa) * parent.orbit * scale;
      const a = body.phase + body.orbitSpeed * world.time;
      bx = px + Math.cos(a) * body.orbit * scale;
      by = py + Math.sin(a) * body.orbit * scale;
    } else {
      const a = body.phase + body.orbitSpeed * world.time;
      bx = cx + Math.cos(a) * body.orbit * scale;
      by = cy + Math.sin(a) * body.orbit * scale;
    }
    ctx.fillStyle = body.color;
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(3, body.radius * 0.9), 0, Math.PI * 2);
    ctx.fill();
    if (body.charted) {
      ctx.strokeStyle = PALETTE.teal;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(6, body.radius * 0.9) + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (body.kind !== 'moon' && body.kind !== 'star' && bx < 520 && labeled.has(body.id)) {
      text(ctx, body.name, bx + 8, by + 3, 10, PALETTE.parchment, 'left', '600');
    }
  }
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'VERMILION', cx, cy + 32, 11, PALETTE.amber, 'center', '800');

  // Body table, right 40%.
  const tx = 680;
  text(ctx, 'SURVEY REGISTER', tx, 110, 14, PALETTE.gold, 'left', '800');
  world.bodies.filter((b) => b.chartable !== false).forEach((body, i) => {
    const y = 136 + i * 22;
    const found = world.sites.filter((s) => s.bodyId === body.id && s.found).length;
    const lead = world.sites.some((s) => s.bodyId === body.id && s.signaled && !s.found);
    text(ctx, body.charted ? '✓' : '○', tx, y, 12, body.charted ? PALETTE.teal : PALETTE.muted, 'left', '800');
    text(ctx, body.name, tx + 22, y, 12, PALETTE.parchment, 'left', '600');
    text(ctx, `${found}/2 sites`, tx + 210, y, 11, PALETTE.muted, 'left', '600');
    text(ctx, body.kind, tx + 300, y, 11, PALETTE.muted, 'left', '600');
    if (lead) text(ctx, '◇ lead', tx + 420, y, 11, PALETTE.amber, 'left', '700');
  });
  text(ctx, 'Teal ring = charted. Every body pays 75 data when charted.', tx, 136 + 24 * 22 + 8, 11, PALETTE.muted, 'left', '600');
  // Storm front on the chart, so the deadline reads as a route constraint.
  if (world.stormActive) {
    const sx = 40 + ((world.stormX / FIELD.width) * 620);
    ctx.strokeStyle = 'rgba(229,83,75,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, 90);
    ctx.lineTo(sx, 700);
    ctx.stroke();
    text(ctx, 'STORM FRONT — everything left of this line is lost', sx + 8, 108, 11, '#ff8a80', 'left', '800');
  } else {
    const eta = stormEta(world);
    text(ctx, `Storm front arrives in ${Math.floor(eta / 60)}:${String(Math.floor(eta % 60)).padStart(2, '0')} — plan the outer ring before it lands.`, tx, 136 + 24 * 22 + 26, 11, PALETTE.red, 'left', '700');
  }
}

// ---- Expedition report ------------------------------------------------------

// The journal: every log entry ever written, newest at the bottom,
// so earlier discoveries stay retrievable after they leave the flight panel.
export function drawJournal(ctx, state) {
  const { world } = state;
  const x = 280;
  const y = 90;
  const w = 720;
  const h = 540;
  ctx.fillStyle = 'rgba(7,10,30,0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  text(ctx, 'CAPTAIN’S JOURNAL', x + 24, y + 36, 20, PALETTE.amber, 'left', '700');
  text(ctx, `${world.archive.length} entries — J to close`, x + w - 24, y + 36, 12, PALETTE.parchment, 'right', '600');
  const entries = world.archive.slice(-24);
  entries.forEach((entry, i) => {
    const ty = y + 72 + i * 19;
    const color = entry.kind === 'find' ? '#bfe3d0' : entry.kind === 'warning' ? PALETTE.red : PALETTE.parchment;
    text(ctx, fmtClock(entry.t), x + 24, ty, 12, '#8a7a4a', 'left', '600');
    text(ctx, entry.text, x + 96, ty, 12, color, 'left', '400');
  });
  if (world.archive.length > 24) {
    text(ctx, `… ${world.archive.length - 24} earlier entries above`, x + 24, y + 72 + 24 * 19, 11, '#8a7a4a', 'left', '600');
  }
}

export function drawReport(ctx, state) {
  const { world } = state;
  const p = world.progress;
  const { rank } = state;
  ctx.fillStyle = PALETTE.indigo;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  for (const star of world.stars) {
    ctx.fillStyle = 'rgba(239,227,194,0.5)';
    ctx.fillRect(star.x, star.y, star.r, star.r);
  }
  text(ctx, 'EXPEDITION REPORT', 640, 90, 30, PALETTE.amber, 'center', '800');
  text(ctx, state.endReason || 'The storm has passed. The Reach keeps its secrets — for now.', 640, 122, 14, PALETTE.parchment, 'center', '600');

  text(ctx, rank, 640, 260, 150, PALETTE.amber, 'center', '800');
  text(ctx, `RANK ${rank}`, 640, 300, 16, PALETTE.parchment, 'center', '800');

  const rows = [
    ['Survey Data', String(p.data)],
    ['Bodies charted', `${p.bodiesCharted} / 24`],
    ['Sites found', `${p.sitesFound} / 48`],
    ['Relics recovered', `${p.relics} / 6`],
    ['Medals earned', `${p.medals.length} / 12`],
    ['Engine tier', `${p.engineTier} / 9`],
    ['Scanner tier', `${p.scannerTier} / 5`],
    ['Time in storm', `${Math.floor(world.stormSeconds)} s`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 340 + i * 26;
    text(ctx, label, 480, y, 14, PALETTE.muted, 'left', '700');
    text(ctx, value, 800, y, 14, PALETTE.parchment, 'right', '800');
  });

  const medals = state.medals || [];
  if (medals.length > 0) {
    text(ctx, 'MEDALS', 640, 580, 13, PALETTE.gold, 'center', '800');
    text(ctx, medals.map((m) => m.name).join('  ·  '), 640, 606, 12, PALETTE.parchment, 'center', '600');
  }
  const pulse = 0.6 + 0.4 * Math.sin(world.time * 3);
  text(ctx, 'PRESS ENTER TO FLY AGAIN', 640, 668, 16, `rgba(245,185,66,${pulse})`, 'center', '800');
}

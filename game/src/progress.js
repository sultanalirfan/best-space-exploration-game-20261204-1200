// HELIOGRAPH — progression: Survey Data, engine/scanner outfitter, relics,
// medals and the expedition rank. Pure logic: no DOM, no canvas.

import { ENGINES, RANKS, SCANNERS } from './config.js';

export const MEDALS = [
  { id: 'first-light', name: 'First Light', text: 'Chart your first body', check: (p) => p.bodiesCharted >= 1 },
  { id: 'surveyor', name: 'Surveyor', text: 'Chart 6 bodies', check: (p) => p.bodiesCharted >= 6 },
  { id: 'cartographer', name: 'Cartographer', text: 'Chart 12 bodies', check: (p) => p.bodiesCharted >= 12 },
  { id: 'grand-chart', name: 'Grand Chart', text: 'Chart all 24 bodies', check: (p) => p.bodiesCharted >= 24 },
  { id: 'spotter', name: 'Spotter', text: 'Find 10 sites', check: (p) => p.sitesFound >= 10 },
  { id: 'delver', name: 'Delver', text: 'Find 24 sites', check: (p) => p.sitesFound >= 24 },
  { id: 'completist', name: 'Completist', text: 'Find all 48 sites', check: (p) => p.sitesFound >= 48 },
  { id: 'relic-hunter', name: 'Relic Hunter', text: 'Recover 1 relic', check: (p) => p.relics >= 1 },
  { id: 'relic-keeper', name: 'Relic Keeper', text: 'Recover 3 relics', check: (p) => p.relics >= 3 },
  { id: 'relic-master', name: 'Relic Master', text: 'Recover all 6 relics', check: (p) => p.relics >= 6 },
  { id: 'storm-rider', name: 'Storm Rider', text: 'Survive 20 s inside the storm', check: (p) => p.stormSeconds >= 20 },
  { id: 'slingshot-ace', name: 'Slingshot Ace', text: 'Ride 3 gravity slingshots', check: (p) => p.slingshots >= 3 },
];

export function createProgress() {
  return {
    data: 0, // Survey Data — the resource figure
    engineTier: 1,
    scannerTier: 1,
    relics: 0,
    bodiesCharted: 0,
    sitesFound: 0,
    slingshots: 0,
    stormSeconds: 0,
    medals: [], // medal ids earned, in order
    spent: 0,
  };
}

export function awardData(progress, amount) {
  progress.data += amount;
  return progress.data;
}

// Recompute counts from the world and award any newly earned medals.
// Returns the medals earned by this call.
export function updateMedals(progress, world) {
  progress.bodiesCharted = world.bodies.filter((b) => b.charted).length;
  progress.sitesFound = world.sites.filter((s) => s.found).length;
  progress.relics = world.relics.filter((r) => r.found).length;
  progress.stormSeconds = Math.floor(world.stormSeconds);
  const fresh = [];
  for (const medal of MEDALS) {
    if (!progress.medals.includes(medal.id) && medal.check(progress)) {
      progress.medals.push(medal.id);
      fresh.push(medal);
    }
  }
  return fresh;
}

// Buy the next engine tier with Survey Data. Returns {ok, tier} or {ok:false}.
export function buyEngine(progress, tier) {
  const next = ENGINES.find((e) => e.tier === tier);
  if (!next || tier !== progress.engineTier + 1) return { ok: false, reason: 'not next tier' };
  if (progress.data < next.cost) return { ok: false, reason: 'not enough data' };
  progress.data -= next.cost;
  progress.spent += next.cost;
  progress.engineTier = tier;
  return { ok: true, tier, name: next.name };
}

export function buyScanner(progress, tier) {
  const next = SCANNERS.find((s) => s.tier === tier);
  if (!next || tier !== progress.scannerTier + 1) return { ok: false, reason: 'not next tier' };
  if (progress.data < next.cost) return { ok: false, reason: 'not enough data' };
  progress.data -= next.cost;
  progress.spent += next.cost;
  progress.scannerTier = tier;
  return { ok: true, tier, name: next.name };
}

// A relic was recovered (called from the scan flow); keeps the count honest.
export function collectRelic(progress, relicId) {
  if (!progress.relicIds) progress.relicIds = [];
  if (progress.relicIds.includes(relicId)) return false;
  progress.relicIds.push(relicId);
  progress.relics = progress.relicIds.length;
  return true;
}

export function rankFor(data) {
  for (const row of RANKS) {
    if (data >= row.minData) return row.rank;
  }
  return 'C';
}

// The Grand Chart predicate: one shared definition of mission completion.
// Six relics AND 24 charted worlds — neither alone finishes the expedition.
export function grandChartComplete(progress, world) {
  const bodies = world ? world.bodies.filter((b) => b.charted).length : progress.bodiesCharted;
  const relics = world ? world.relics.filter((r) => r.found).length : progress.relics;
  return relics >= 6 && bodies >= 24;
}

export function totals(progress) {
  return {
    data: progress.data,
    bodiesCharted: progress.bodiesCharted,
    sitesFound: progress.sitesFound,
    relics: progress.relics,
    medals: progress.medals.length,
    engineTier: progress.engineTier,
    scannerTier: progress.scannerTier,
    rank: rankFor(progress.data),
  };
}

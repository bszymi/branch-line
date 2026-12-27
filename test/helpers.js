import { TICK } from '../js/sim/game.js';
import { N, tx, tz, stepTile, stepPiece, stepLen } from '../js/sim/map/grid.js';
import { lengthOf } from '../js/sim/trains/size.js';
import assert from 'node:assert/strict';

// Best platform site near a tile, checked against a condition on what it would serve.
export function siteNear(g, tile, length, ok, lanes = 1) {
  let best = null;
  for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) {
    const x = tx(tile) + dx, z = tz(tile) + dz;
    if (x < 1 || z < 1 || x > N - 2 || z > N - 2) continue;
    for (const axis of [0, 1]) {
      const p = g.planStation(z * N + x, axis, length, lanes);
      if (p.error || p.joins || (lanes > 1 && p.joined < 2)) continue;
      const area = new Set();
      for (const t of p.tiles) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (tx(t) + i >= 0 && tx(t) + i < N && tz(t) + j >= 0 && tz(t) + j < N) area.add((tz(t) + j) * N + tx(t) + i);
      if (!ok(g.linksFor(area))) continue;
      const d = Math.hypot(dx, dz);
      if (!best || d < best.d) best = { d, tile: z * N + x, axis };
    }
  }
  return best;
}
export function coalLine(g, length = 3) {
  const mine = g.world.industries[0], power = g.world.industries[1];
  const a = siteNear(g, mine.tile, length, l => l.supply.coal), b = siteNear(g, power.tile, length, l => l.accepts.coal);
  if (!a || !b) return null;
  const A = g.buildStation(a.tile, a.axis, length).station, B = g.buildStation(b.tile, b.axis, length).station;
  return { A, B, a, b, line: g.buildTrack(a.tile, b.tile) };
}
export function run(g, days, check) {
  for (let i = 0; i < days / TICK; i++) { g.tick(); check?.(g); g.events.length = 0; }
}
// Every piece under a train belongs to that train, and no two trains foul each other.
export function checkSafe(g) {
  for (const tr of g.trains) {
    let pos = 0;
    for (const s of tr.route) {
      const end = pos + stepLen(s);
      if (end > tr.s - lengthOf(tr) + 1e-3) assert.equal(g.reserved[stepTile(s) * 6 + stepPiece(s)], tr.id, `train ${tr.id} is on track it does not hold`);
      pos = end;
    }
    assert.ok(tr.s <= pos + 1e-6);
  }
}

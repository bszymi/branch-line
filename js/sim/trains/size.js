// Length, load and power of a train.
import { UNDER, layerOf, stepLen } from '../map/grid.js';
import { CARGO, ENGINES, WAGONS, trainLength, wagonCarries, RAILS, BRIDGES, TUNNELS } from '../data/index.js';

export const lengthOf = tr => trainLength(tr.wagons);
export const capacityOf = tr => tr.wagons * wagonCarries(tr.cargo, tr.gen);
export const routeLength = route => route.reduce((n, s) => n + stepLen(s), 0);

// Fastest a company's trains may go on a tile.
export function lineLimit(g, t, owner) {
  const built = g.span[t];
  if (!built) return RAILS[g.companies[owner].level.rail].limit;
  return Math.min(RAILS[g.companies[owner].level.rail].limit, (layerOf(t) === UNDER ? TUNNELS : BRIDGES)[built - 1].limit);
}

// ---- Weight against power ----
// How hard a train is to move for the engine it has: 1 is easy, 3 is a struggle.
export function strain({ loco, cargo, wagons, gen }, level, loaded = true) {
  const weight = 1 + wagons * (0.07 + (loaded ? CARGO[cargo].weight * WAGONS[gen].carry : 0));
  return weight / (ENGINES[loco].pull * level.power);
}
// Fastest the engine can haul that load, climbing so many levels in each tile.
// Top speed decides it on the level; on a hill it is power against weight.
export const haulSpeed = (loco, load, climb = 0) => 1 / ((1 + Math.max(0, load - 2) * 0.2) / ENGINES[loco].speed + Math.max(0, climb) * load * 0.8);

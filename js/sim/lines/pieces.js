// Small questions about track that all the planners ask.
import { opp, PIECES, LEN, CONFLICTS, stepIn, stepPiece, turn } from '../map/grid.js';
import { FREE, edgeHeight, isWet, highest } from '../map/land.js';
import { COST, BRIDGES } from '../data/index.js';

export const tidy = (g, n) => Math.round(n * g.co.level.build / 10) * 10; // savings from research come off here
export const top = (g, t) => highest(g.world.h, t);

// Can track arriving in tile t through edge d carry on from what is already there?
export function joins(g, t, d, inner) {
  const n = g.next(t, d);
  if (n < 0) return false;
  const from = opp(d);
  return PIECES.some(([a, b], p) => {
    if (!g.mine(n, p) || (a !== from && b !== from)) return false;
    return turn(a === from ? b : a, from, inner) >= 0;
  });
}

// Does a line of yours come in through edge d and stop in this tile? Better to run on from its
// end than to branch off just before it, which can leave side lanes with too sharp a turn.
export function looseEnd(g, t, d) {
  return PIECES.some(([a, b], p) => {
    if (!g.mine(t, p) || (a !== d && b !== d)) return false;
    const end = a === d ? b : a;
    return !joins(g, t, end, d);
  });
}

export const points = (g, t) => PIECES.filter((_, p) => g.mine(t, p)).length > 1; // a tile with points already

// Other companies' track may only be crossed squarely, never joined.
export function crossable(g, t, p) {
  for (let q = 0; q < 6; q++) {
    if (!(g.track[t] >> q & 1) || g.mine(t, q)) continue;
    if (p > 1 || q > 1 || p === q) return false;
  }
  return true;
}

export function pieceCost(g, t, p, bridge) {
  if (g.mine(t, p)) return 0;
  const [a, b] = PIECES[p], h = g.world.h;
  return COST.track * LEN[p]
    + COST.slope * Math.abs(edgeHeight(h, t, a) - edgeHeight(h, t, b))
    + (isWet(h, t) && !g.span[t] ? BRIDGES[bridge].cost * g.co.level.bridgeCost : 0)
    + (g.world.trees[t] ? COST.trees : 0);
}
export const busy = (g, list) => list.some(([t, p]) => CONFLICTS[p].some(q => g.reserved[t * 6 + q] >= 0));

// 1 or 2, for a train making this step. See Game.signal.
export const wayOf = s => (PIECES[stepPiece(s)][0] === stepIn(s) ? 1 : 2);
export const clearFor = (g, t) => t >= 0 && g.world.occ[t] === FREE && !g.shade[t] && g.stationAt[t] < 0 && !isWet(g.world.h, t);
export const ownPieces = (g, t) => PIECES.map((_, p) => p).filter(p => g.mine(t, p));
export const levelAt = (g, t, axis) => { const [a, b] = PIECES[axis].map(d => edgeHeight(g.world.h, t, d)); return a === b ? a : null; };

// Where platforms can stand, and the points that join them up.
import { tidy, crossable, pieceCost, busy } from './pieces.js';
import { opp, NS, EW, PIECES, pieceOf, neighbour } from '../map/grid.js';
import { FREE, edgeHeight, isWet } from '../map/land.js';
import { COST } from '../data/index.js';

// Points that bring every lane of a station together at one end, in a single row of tiles.
function throat(g, ends, out, side, middle) {
  const row = ends.map(t => neighbour(t, out)), back = opp(out), list = [];
  if (row.some(t => t < 0)) return null;
  row.forEach((t, i) => {
    const toward = i > middle ? opp(side) : side; // the way to the middle lane
    if (i === middle) {
      list.push([t, pieceOf(back, out)]);
      if (middle < row.length - 1) list.push([t, pieceOf(side, out)]);
      if (middle > 0) list.push([t, pieceOf(opp(side), out)]);
    } else {
      list.push([t, pieceOf(back, toward)]);
      if (i !== 0 && i !== row.length - 1) list.push([t, pieceOf(side, opp(side))]);
    }
  });
  const fits = ([t, p]) => t >= 0 && (g.mine(t, p) || (g.world.occ[t] === FREE && !g.shade[t] && g.stationAt[t] < 0 && !isWet(g.world.h, t) && crossable(g, t, p)));
  // A straight tile after the points, or a bend there would be too sharp for the side lanes.
  const lead = [neighbour(row[middle], out), pieceOf(back, out)];
  return list.every(fits) && fits(lead) && !busy(g, list) ? [...list, lead] : null;
}

// Platforms side by side, centred on tile t. axis is NS or EW.
export function planStation(g, t, axis, length, lanes = 1, join = true) {
  if (lanes === 1 && g.track[t] === 1 << NS) axis = NS;
  if (lanes === 1 && g.track[t] === 1 << EW) axis = EW;
  const [back, ahead] = PIECES[axis], side = axis === NS ? 1 : 2, h = g.world.h, middle = (lanes - 1) >> 1;
  const plan = { tiles: [], axis, lanes, cost: 0, fresh: [], joined: 0 };
  const fail = error => ({ ...plan, error }), most = g.co.level.station;
  const walk = (from, d, n) => { for (; n > 0 && from >= 0; n--) from = neighbour(from, d); return from; };
  const rows = [];
  for (let i = 0; i < lanes; i++) {
    let s = i < middle ? walk(t, opp(side), middle - i) : walk(t, side, i - middle);
    if (s >= 0) s = walk(s, back, (length - 1) >> 1);
    const row = [];
    for (let k = 0; k < length && s >= 0; k++) { row.push(s); s = neighbour(s, ahead); }
    rows.push(row);
    plan.tiles.push(...row);
  }
  if (length > most.length || lanes > most.lanes) return fail('Your institute has to develop bigger stations first');
  if (rows.some(r => r.length < length)) return fail('Too close to the edge of the map');
  for (const row of rows) {
    let level = null; // lanes may stand at different heights, each must be level
    for (const u of row) {
      if (g.stationAt[u] >= 0) return fail('There is already a platform here');
      if (g.world.occ[u] !== FREE || g.shade[u] || (g.track[u] & ~(1 << axis)) || (g.track[u] && !g.mine(u, axis))) return fail('Something is in the way here');
      if (isWet(h, u)) return fail('Stations need dry land');
      for (const d of [back, ahead]) {
        const e = edgeHeight(h, u, d);
        level ??= e;
        if (e !== level) return fail('The ground must be level along the platform');
      }
      if (g.reserved[u * 6 + axis] >= 0) return fail('A train is using this track');
      plan.cost += COST.platform + pieceCost(g, u, axis, 0);
      if (!g.mine(u, axis)) plan.fresh.push([u, axis]);
    }
  }
  if (lanes > 1 && join) for (const [out, pick] of [[back, 0], [ahead, length - 1]]) {
    const list = throat(g, rows.map(r => r[pick]), out, side, middle);
    if (!list) continue;
    plan.joined++;
    for (const [u, p] of list) if (!g.mine(u, p)) { plan.fresh.push([u, p]); plan.cost += pieceCost(g, u, p, 0); }
  }
  plan.cost = tidy(g, plan.cost);
  // Touching one of your existing stations extends it.
  for (const u of plan.tiles) for (let d = 0; d < 4; d++) {
    const n = neighbour(u, d), st = n >= 0 && g.stationAt[n] >= 0 && g.station(g.stationAt[n]);
    if (st && st.owner === g.co.id) plan.joins ??= st.id;
  }
  if (plan.cost > g.cash) plan.error = 'Not enough money';
  return plan;
}

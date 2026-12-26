// Planning and pricing of track, stations, bridges and tunnels.
// Nothing here changes the game; Game applies the plans.
import { N, NN, UNDER, OVER, NS, EW, PIECES, LEN, CONFLICTS, opp, tx, tz, neighbour, groundOf, step, stepTile, stepIn, stepOut, stepPiece, stepBack, pieceOf, turn, Heap } from './grid.js';
import { FREE, ROAD, corners, edgeHeight, isWet } from './world.js';
import { COST, BRIDGES, TUNNELS, SIGNAL_GAP } from './data.js';

const tidy = (g, n) => Math.round(n * g.co.level.build / 10) * 10; // savings from research come off here
const highest = (g, t) => Math.max(...corners(g.world.h, t));

// Can track arriving in tile t through edge d carry on from what is already there?
function joins(g, t, d, inner) {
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
function looseEnd(g, t, d) {
  return PIECES.some(([a, b], p) => {
    if (!g.mine(t, p) || (a !== d && b !== d)) return false;
    const end = a === d ? b : a;
    return !joins(g, t, end, d);
  });
}

const points = (g, t) => PIECES.filter((_, p) => g.mine(t, p)).length > 1; // a tile with points already

// Other companies' track may only be crossed squarely, never joined.
function crossable(g, t, p) {
  for (let q = 0; q < 6; q++) {
    if (!(g.track[t] >> q & 1) || g.mine(t, q)) continue;
    if (p > 1 || q > 1 || p === q) return false;
  }
  return true;
}

function pieceCost(g, t, p, bridge) {
  if (g.mine(t, p)) return 0;
  const [a, b] = PIECES[p], h = g.world.h;
  return COST.track * LEN[p]
    + COST.slope * Math.abs(edgeHeight(h, t, a) - edgeHeight(h, t, b))
    + (isWet(h, t) && !g.span[t] ? BRIDGES[bridge].cost * g.co.level.bridgeCost : 0)
    + (g.world.trees[t] ? COST.trees : 0);
}
const busy = (g, list) => list.some(([t, p]) => CONFLICTS[p].some(q => g.reserved[t * 6 + q] >= 0));

// Cheapest sensible line between two tiles, found with A*.
// shut: ground tiles this line must keep off. beside: tiles it should run next to. ban: pieces it may not use.
export function planTrack(g, from, to, bridge = 0, shut, beside, ban) {
  from = g.resolve(from); to = g.resolve(to);
  const free = t => t >= NN || (g.world.occ[t] === FREE && !g.shade[t] && !shut?.has(t));
  if (!free(from) || !free(to)) return { error: free(from) ? 'Something is in the way here' : 'Something is in the way where the line starts', blocked: !free(from), fresh: [] };
  const h = g.world.h, gx = tx(to), gz = tz(to);
  const guess = t => {
    const a = Math.abs(tx(t) - gx), b = Math.abs(tz(t) - gz), m = Math.min(a, b);
    return (Math.abs(a - b) + m * 2 * Math.SQRT1_2) * 0.9;
  };
  const enter = (t, a, b) => { // effort of laying one piece, or -1
    const p = pieceOf(a, b);
    if (shut?.has(t) || ban?.(t, p)) return -1;
    if (g.mine(t, p)) return LEN[p] * 0.6 + (g.signal[t * 6 + p] ? 8 : 0); // joining a one-way line by accident strands trains
    if (t >= NN || !free(t) || g.stationAt[t] >= 0 || !crossable(g, t, p)) return -1;
    let c = LEN[p] + Math.abs(edgeHeight(h, t, a) - edgeHeight(h, t, b)) * 1.6;
    if (isWet(h, t)) c += 3;
    if (g.world.trees[t]) c += 0.15;
    if (beside && !beside.has(t)) c += 0.4;
    if (g.track[t]) c += points(g, t) || looseEnd(g, t, a) || looseEnd(g, t, b) ? 6 : 1.2;
    return c;
  };

  const best = new Map(), prev = new Map(), open = new Heap();
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
    if (a === b) continue;
    let c = enter(from, a, b);
    if (c < 0) continue;
    if (joins(g, from, a, b)) c -= 1.5; // carry on from the end of an existing line
    c += 2;
    const s = step(from, a, b);
    best.set(s, c); open.push(c + guess(from), s);
  }
  let goal = -1;
  const closed = new Set();
  while (open.size) {
    const s = open.pop();
    if (closed.has(s)) continue;
    closed.add(s);
    const t = stepTile(s), a = stepIn(s), b = stepOut(s);
    if (t === to) { goal = s; break; }
    const n = g.next(t, b);
    if (n < 0) continue;
    for (let c = 0; c < 4; c++) {
      const k = turn(a, b, c);
      if (k < 0) continue;
      const e = enter(n, opp(b), c);
      if (e < 0) continue;
      let cost = best.get(s) + e + k * 0.35;
      if (n === to) cost += joins(g, n, c, opp(b)) ? 0 : 1.5;
      const m = step(n, opp(b), c);
      if (cost < (best.get(m) ?? Infinity)) { best.set(m, cost); prev.set(m, s); open.push(cost + guess(n), m); }
    }
  }
  if (goal < 0) return { error: 'No way through', fresh: [] };

  const steps = [];
  for (let s = goal; s !== undefined; s = prev.get(s)) steps.unshift(s);
  let cost = 0, run = 0, longest = 0;
  const fresh = [];
  for (const s of steps) {
    const t = stepTile(s), p = stepPiece(s), isNew = !g.mine(t, p);
    run = isNew && isWet(h, t) ? run + 1 : 0;
    longest = Math.max(longest, run);
    if (!isNew) continue;
    fresh.push([t, p]);
    cost += pieceCost(g, t, p, bridge);
  }
  const plan = { steps, fresh, cost: tidy(g, cost), wet: longest, bridge };
  if (!fresh.length) plan.error = 'Track is already here';
  else if (busy(g, fresh)) plan.error = 'A train is using this track';
  else if (longest > BRIDGES[bridge].span) plan.error = `A ${BRIDGES[bridge].name.toLowerCase()} can cross ${BRIDGES[bridge].span} tiles of water, not ${longest}`;
  else if (plan.cost > g.cash) plan.error = 'Not enough money';
  return plan;
}

// 1 or 2, for a train making this step. See Game.signal.
export const wayOf = s => (PIECES[stepPiece(s)][0] === stepIn(s) ? 1 : 2);

// Signals along a run of steps, facing the way it is travelled: one at the end, then every few tiles back.
function row(steps, ok) {
  const out = [];
  let since = SIGNAL_GAP;
  for (const s of [...steps].reverse()) {
    since++;
    if (since < SIGNAL_GAP || !ok(stepTile(s))) continue;
    out.push([stepTile(s), stepPiece(s), wayOf(s)]);
    since = 0;
  }
  return out;
}

// Several tracks side by side. With join they fan out from one line and come together again.
// With signals, neighbouring tracks run in opposite directions.
export function planTracks(g, from, to, bridge = 0, { lanes = 1, join = true, signals = true } = {}) {
  const first = planTrack(g, from, to, bridge);
  first.signals = [];
  if (lanes < 2 || first.error && first.error !== 'Not enough money') return first;
  const runs = [first.steps], fresh = [...first.fresh], temp = [], money = [first.cost];
  const isNew = s => first.fresh.some(([t, p]) => t === stepTile(s) && p === stepPiece(s));
  const a = first.steps.findIndex(isNew), z = first.steps.findLastIndex(isNew);
  const lay = list => { for (const [t, p] of list) { g.track[t] |= 1 << p; g.own[t * 6 + p] = g.co.id + 1; temp.push([t, p]); } };
  let error = null;
  // On track that was already there, such as the points outside a station, follow the first line exactly.
  // Branching off any sooner would leave some platforms without a way onto the second track.
  const old = new Set(Array.from({ length: NN }, (_, t) => t).filter(t => PIECES.some((_, p) => g.mine(t, p))));
  const ban = (t, p) => old.has(t) && !first.steps.some(s => stepTile(s) === t && stepPiece(s) === p);
  if (join && z - a < 8) error = 'Too short to spread into several tracks';
  // Lay each one for a moment, so the next is planned around it, then take them all up again.
  lay(first.fresh);
  const shut = new Set(first.steps.filter((_, i) => !join || (i > a + 1 && i < z - 1)).map(stepTile));
  const dx = Math.sign(tx(to) - tx(from)), dz = Math.sign(tz(to) - tz(from)), steep = Math.abs(tz(to) - tz(from)) > Math.abs(tx(to) - tx(from));
  const side = dx && dz ? [-dx, dz] : steep ? [1, 0] : [0, 1]; // across the general direction
  const shift = (t, n) => { const x = tx(t) + side[0] * n, z = tz(t) + side[1] * n; return x < 0 || z < 0 || x >= N || z >= N ? -1 : z * N + x; };
  let sign = 0;
  for (let k = 1; k < lanes && !error; k++) {
    const beside = new Set();
    for (const s of runs.at(-1)) for (let d = 0; d < 4; d++) beside.add(neighbour(stepTile(s), d));
    let next = null;
    if (join) next = planTrack(g, from, to, bridge, shut, beside, ban);
    else for (const way of sign ? [sign] : [1, -1]) {
      const u = shift(from, way * k), v = shift(to, way * k);
      if (u < 0 || v < 0) continue;
      const p = planTrack(g, u, v, bridge, shut, beside);
      if (p.steps && (!p.error || p.error === 'Not enough money') && (!next || p.cost < next.cost)) { next = p; sign = way; }
    }
    if (!next?.steps || !next.fresh.length || (next.error && next.error !== 'Not enough money')) { error = `No room for ${lanes} tracks here`; break; }
    lay(next.fresh);
    fresh.push(...next.fresh); money.push(next.cost); runs.push(next.steps);
    const mine = next.steps.filter(s => next.fresh.some(([t, p]) => t === stepTile(s) && p === stepPiece(s)));
    mine.forEach((s, i) => { if (!join || (i > 1 && i < mine.length - 2)) shut.add(stepTile(s)); });
  }
  const posts = [];
  if (!error && signals && g.co.level.signals) {
    const uses = new Map();
    for (const r of runs) for (const t of new Set(r.map(stepTile))) uses.set(t, (uses.get(t) ?? 0) + 1);
    const ok = t => t < NN && uses.get(t) === 1 && !g.signalSpot(t).error && !isWet(g.world.h, t);
    runs.forEach((r, i) => posts.push(...row(i % 2 ? r.map(stepBack).reverse() : r, ok)));
  }
  for (const [t, p] of temp) { g.track[t] &= ~(1 << p); g.own[t * 6 + p] = 0; }
  const cost = money.reduce((n, c) => n + c, 0) + posts.length * COST.signal;
  return { steps: first.steps, runs, fresh, signals: posts, cost, bridge, lanes, ...(error ? { error } : cost > g.cash ? { error: 'Not enough money' } : {}) };
}

// Signals along your own line from one tile to another, for trains going that way.
export function planSignals(g, from, to) {
  if (!g.co.level.signals) return { error: 'Your institute has to develop signals first', signals: [], tiles: [], cost: 0 };
  const line = planTrack(g, from, to, 0, undefined, undefined, (t, p) => !g.mine(t, p));
  if (!line.steps) return { error: 'Drag along a line you have already built', signals: [], tiles: [], cost: 0 };
  const signals = row(line.steps, t => t < NN && !g.signalSpot(t).error && !isWet(g.world.h, t));
  const cost = signals.length * COST.signal, plan = { signals, tiles: line.steps.map(s => stepTile(s) % NN), cost };
  if (!signals.length) plan.error = 'No clear track for a signal here';
  else if (cost > g.cash) plan.error = 'Not enough money';
  return plan;
}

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

function straight(a, b) { // tiles from a to b along the longer direction
  const dx = tx(b) - tx(a), dz = tz(b) - tz(a), axis = Math.abs(dx) > Math.abs(dz) ? EW : NS;
  const d = axis === EW ? (dx >= 0 ? 1 : 3) : (dz >= 0 ? 2 : 0), n = Math.max(Math.abs(dx), Math.abs(dz)) + 1;
  const tiles = [a];
  while (tiles.length < n) tiles.push(neighbour(tiles.at(-1), d));
  return { tiles, axis, d };
}
const structure = (kind, layer, type, tiles, axis, d, heights) => ({ kind, type, axis, d, heights, ground: tiles, tiles: tiles.map(t => t + layer * NN), fresh: tiles.map(t => [t + layer * NN, axis]) });

// A straight bridge. It climbs as needed to clear track, roads and rising ground.
export function planBridge(g, a, b, type) {
  const { tiles, axis, d } = straight(groundOf(a), groundOf(b)), h = g.world.h, n = tiles.length, B = BRIDGES[type];
  const start = edgeHeight(h, tiles[0], opp(d)), end = edgeHeight(h, tiles[n - 1], d);
  const least = new Array(n + 1).fill(1);
  least[0] = start; least[n] = end;
  let error = null, gap = false;
  tiles.forEach((t, i) => {
    if (g.track[t + OVER * NN]) error ??= 'Another bridge is in the way';
    const occ = g.world.occ[t];
    if (occ !== FREE && occ !== ROAD) error ??= 'Bridges cannot pass over buildings';
    const need = highest(g, t) + (g.track[t] ? 2 : occ === ROAD ? 1 : 0);
    if (i > 0) least[i] = Math.max(least[i], need);
    if (i < n - 1) least[i + 1] = Math.max(least[i + 1], need);
    if (g.track[t] && (i === 0 || i === n - 1)) error ??= 'Leave room for the ends of the bridge';
  });
  const top = Math.max(...least);
  const heights = least.map((_, i) => Math.min(top, start + i, end + n - i));
  const plan = { ...structure('bridge', OVER, type, tiles, axis, d, heights), bridge: type };
  tiles.forEach((t, i) => { if (isWet(h, t) || Math.min(heights[i], heights[i + 1]) - highest(g, t) >= 0.5) gap = true; });
  plan.cost = tidy(g, tiles.reduce((c, t, i) => c + COST.track + B.cost * g.co.level.bridgeCost * (1 + 0.15 * Math.max(0, (heights[i] + heights[i + 1]) / 2 - highest(g, t) - 1)) + (g.world.trees[t] ? COST.trees : 0), 0));
  if (n < 2) error = 'Drag to the far side';
  else if (heights.some((v, i) => v < least[i])) error ??= 'Make it longer, so it has room to climb';
  else if (!gap) error ??= 'There is nothing to cross here';
  if (n > B.span) error ??= `A ${B.name.toLowerCase()} can be ${B.span} tiles long, not ${n}`;
  if (plan.cost > g.cash) error ??= 'Not enough money';
  if (error) plan.error = error;
  return plan;
}

// Point at a hillside: the tunnel runs straight in and comes out where the ground falls again.
export function planTunnel(g, t, type, prefer) {
  t = groundOf(t);
  if (type < 0) return { error: 'Your institute has to learn tunnelling first', cost: 0, fresh: [], tiles: [], ground: [t] };
  const h = g.world.h, T = TUNNELS[type];
  const ways = [0, 1, 2, 3].filter(d => edgeHeight(h, t, d) - edgeHeight(h, t, opp(d)) >= 0.5 && !isWet(h, t));
  if (prefer !== undefined) ways.sort((a, b) => (b === prefer) - (a === prefer));
  let fallback = null;
  for (const d of ways) {
    const start = edgeHeight(h, t, opp(d)), tiles = [t];
    let end = null;
    for (let u = neighbour(t, d); u >= 0 && tiles.length < 64; u = neighbour(u, d)) {
      tiles.push(u);
      if (edgeHeight(h, u, d) <= start) { end = edgeHeight(h, u, d); break; }
    }
    const n = tiles.length, last = tiles[n - 1], axis = d & 1 ? EW : NS;
    const plan = { ...structure('tunnel', UNDER, type, tiles, axis, d, []), cost: tidy(g, n * (T.cost * g.co.level.tunnelCost + COST.track)) };
    if (end === null || isWet(h, last)) { plan.error = 'The hill does not come down on the other side'; plan.fresh = []; plan.tiles = []; plan.ground = [t]; plan.cost = 0; }
    else {
      plan.heights = Array.from({ length: n + 1 }, (_, i) => start + (end - start) * i / n);
      if (tiles.some(u => g.track[u + UNDER * NN])) plan.error = 'Another tunnel is in the way';
      else if ([t, last].some(u => g.world.occ[u] !== FREE || g.track[u] || g.shade[u])) plan.error = 'Something is in the way at the entrance';
      else if (n > T.span) plan.error = `A ${T.name.toLowerCase()} can be ${T.span} tiles long, not ${n}`;
      else if (plan.cost > g.cash) plan.error = 'Not enough money';
      else return plan;
    }
    if (!fallback || (fallback.cost === 0 && plan.cost)) fallback = plan;
  }
  return fallback ?? { error: 'Point at the foot of a hill', cost: 0, fresh: [], tiles: [], ground: [t] };
}

// Platform tiles in line with t.
export function platformAt(g, t) {
  const id = g.stationAt[t];
  if (!(id >= 0)) return [];
  const axis = g.track[t] & 1 ? NS : EW, tiles = [t];
  for (const [d, add] of [[PIECES[axis][0], 'unshift'], [PIECES[axis][1], 'push']])
    for (let n = neighbour(t, d); n >= 0 && g.stationAt[n] === id && g.track[n] >> axis & 1; n = neighbour(n, d)) tiles[add](n);
  return tiles;
}
export const platformsOf = (g, station) => {
  const seen = new Set(), out = [];
  for (const t of station.tiles) {
    if (seen.has(t)) continue;
    const p = platformAt(g, t);
    p.forEach(u => seen.add(u));
    out.push(p);
  }
  return out;
};

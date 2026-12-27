// Finding the way for new track, for one line or several side by side, and for signals along it.
import { tidy, joins, looseEnd, points, crossable, pieceCost, busy, wayOf } from './pieces.js';
import { planBridge, planUnder } from './plan-structures.js';
import { N, NN, groundOf, opp, PIECES, LEN, pieceOf, tx, tz, neighbour, step, stepTile, stepIn, stepOut, stepPiece, stepBack, turn, Search } from '../map/grid.js';
import { FREE, edgeHeight, isWet } from '../map/land.js';
import { SIGNAL_GAP, COST, BRIDGES } from '../data/index.js';

// Cheapest sensible line between two tiles, found with A*.
// shut: ground tiles this line must keep off. beside: tiles it should run next to. ban: pieces it may not use.
// cross: what to do at other lines. level: cross them squarely. over or under: build a bridge or a tunnel there.
export function planTrack(g, from, to, bridge = 0, shut, beside, ban, cross = 'level') {
  from = g.resolve(from); to = g.resolve(to);
  const free = t => t >= NN || (g.world.occ[t] === FREE && !g.shade[t] && !shut?.has(t));
  if (!free(from) || !free(to)) return { error: free(from) ? 'Something is in the way here' : 'Something is in the way where the line starts', blocked: !free(from), fresh: [] };
  const h = g.world.h, gx = tx(to), gz = tz(to);
  // How sure to be of the direct way. A long line looks less far aside, or it would take too long to plan.
  const eager = Math.max(Math.abs(tx(from) - gx), Math.abs(tz(from) - gz)) > 40 ? 1.08 : 0.9;
  const guess = t => {
    const a = Math.abs(tx(t) - gx), b = Math.abs(tz(t) - gz), m = Math.min(a, b);
    return (Math.abs(a - b) + m * 2 * Math.SQRT1_2) * eager;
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
    if (cross !== 'level' && p < 2 && PIECES.some((_, q) => q < 2 && q !== p && g.track[t] >> q & 1)) return -1;
    if (g.track[t]) c += points(g, t) || looseEnd(g, t, a) || looseEnd(g, t, b) ? 6 : 1.2;
    return c;
  };

  const seek = Search.take(), { cost: best, from: prev, open } = seek;
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
    if (a === b) continue;
    let c = enter(from, a, b);
    if (c < 0) continue;
    if (joins(g, from, a, b)) c -= 1.5; // carry on from the end of an existing line
    c += 2;
    const s = step(from, a, b);
    seek.set(s, c, -1); open.push(c + guess(from), s);
  }
  // Leaps over or under other lines. Landing steps are numbered in the layer of the bridge or tunnel.
  const leaps = new Map(), kind = cross === 'over' ? bridge : g.best('tunnel');
  const landings = (n, d) => { // every short bridge or tunnel that starts in tile n, heads for d and clears a line
    const out = [], tiles = [];
    for (let u = n, line = -1; u >= 0 && tiles.length < 12; u = neighbour(u, d)) {
      if (shut?.has(u) || (tiles.length && u === to)) break;
      tiles.push(u);
      if (g.track[u]) line = tiles.length - 1;
      if (line === 0) break; // it must start on clear ground
      if (line < 0 ? tiles.length > 5 : false) break; // no line near enough
      if (line < 0 || g.track[u] || tiles.length < 3) continue;
      if (tiles.length - line > 6) break; // well clear of it by now
      const p = cross === 'over' ? planBridge(g, n, u, kind) : planUnder(g, n, u, kind);
      if (!p.error || p.error === 'Not enough money') out.push(p);
      if (out.length > 1) break;
    }
    return out;
  };
  let goal = -1;
  while (open.size) {
    const s = open.pop();
    if (!seek.close(s)) continue;
    const t = stepTile(s), a = stepIn(s), b = stepOut(s);
    if (t === to) { goal = s; break; }
    const n = leaps.has(s) ? g.resolve(neighbour(groundOf(t), b)) : g.next(t, b);
    if (n < 0) continue;
    if (cross !== 'level' && kind >= 0 && n < NN && turn(a, b, b) >= 0) for (const p of landings(n, b)) {
      const m = step(p.tiles.at(-1), opp(b), b), cost = best[s] + p.tiles.length * 1.3 + 3 + turn(a, b, b) * 0.35;
      if (seek.better(m, cost)) { seek.set(m, cost, s); leaps.set(m, p); open.push(cost + guess(p.tiles.at(-1)), m); }
    }
    for (let c = 0; c < 4; c++) {
      const k = turn(a, b, c);
      if (k < 0) continue;
      const e = enter(n, opp(b), c);
      if (e < 0) continue;
      let cost = best[s] + e + k * 0.35;
      if (n === to) cost += joins(g, n, c, opp(b)) ? 0 : 1.5;
      const m = step(n, opp(b), c);
      if (seek.better(m, cost)) { seek.set(m, cost, s); open.push(cost + guess(n), m); }
    }
  }
  if (goal < 0) { seek.release(); return { error: cross === 'over' ? 'No room for a bridge this way' : cross === 'under' ? 'No room for a tunnel this way' : 'No way through', fresh: [] }; }

  const steps = [], structures = [];
  for (let s = goal; s !== -1; s = prev[s]) {
    const leap = leaps.get(s);
    if (!leap) { steps.unshift(s); continue; }
    steps.unshift(...leap.tiles.map(t => step(t, stepIn(s), stepOut(s))));
    structures.unshift(leap);
  }
  seek.release();
  let cost = 0, run = 0, longest = 0;
  const fresh = [], raised = new Set(structures.flatMap(p => p.tiles));
  for (const s of steps) {
    const t = stepTile(s), p = stepPiece(s), isNew = !g.mine(t, p) && !raised.has(t);
    run = isNew && isWet(h, t) ? run + 1 : 0;
    longest = Math.max(longest, run);
    if (!isNew) continue;
    fresh.push([t, p]);
    cost += pieceCost(g, t, p, bridge);
  }
  const plan = { steps, fresh, structures, cost: tidy(g, cost) + structures.reduce((n, p) => n + p.cost, 0), wet: longest, bridge };
  if (!fresh.length) plan.error = 'Track is already here';
  else if (busy(g, fresh)) plan.error = 'A train is using this track';
  else if (longest > BRIDGES[bridge].span) plan.error = `A ${BRIDGES[bridge].name.toLowerCase()} can cross ${BRIDGES[bridge].span} tiles of water, not ${longest}`;
  else if (plan.cost > g.cash) plan.error = 'Not enough money';
  return plan;
}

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
export function planTracks(g, from, to, bridge = 0, { lanes = 1, join = true, signals = true, cross = 'level' } = {}) {
  const first = planTrack(g, from, to, bridge, undefined, undefined, undefined, cross);
  first.signals = [];
  if (lanes < 2 || first.error && first.error !== 'Not enough money') return first;
  const runs = [first.steps], fresh = [...first.fresh], temp = [], money = [first.cost], structures = [...first.structures], was = g.structures;
  const isNew = s => first.fresh.some(([t, p]) => t === stepTile(s) && p === stepPiece(s));
  const a = first.steps.findIndex(isNew), z = first.steps.findLastIndex(isNew);
  const lay = list => { for (const [t, p] of list) { g.track[t] |= 1 << p; g.own[t * 6 + p] = g.co.id + 1; temp.push([t, p]); laid.add(t * 6 + p); } };
  let error = null;
  // On track that was already there, such as the points outside a station, follow the first line exactly.
  // Branching off any sooner would leave some platforms without a way onto the second track.
  const laid = new Set(), old = t => PIECES.some((_, p) => g.mine(t, p) && !laid.has(t * 6 + p));
  const ban = (t, p) => old(t) && !first.steps.some(s => stepTile(s) === t && stepPiece(s) === p);
  if (join && z - a < 8) error = 'Too short to spread into several tracks';
  // Lay each one for a moment, so the next is planned around it, then take them all up again.
  const raise = list => { // bridges and tunnels too, so that the next track sees them
    if (!list.length) return;
    g.structures = [...g.structures, ...list.map(p => ({ ...p, owner: g.co.id }))];
    for (const p of list) lay(p.fresh);
    g.shapeStructures();
  };
  lay(first.fresh); raise(first.structures);
  const shut = new Set(first.steps.filter((_, i) => !join || (i > a + 1 && i < z - 1)).map(stepTile));
  const dx = Math.sign(tx(to) - tx(from)), dz = Math.sign(tz(to) - tz(from)), steep = Math.abs(tz(to) - tz(from)) > Math.abs(tx(to) - tx(from));
  const side = dx && dz ? [-dx, dz] : steep ? [1, 0] : [0, 1]; // across the general direction
  const shift = (t, n) => { const x = tx(t) + side[0] * n, z = tz(t) + side[1] * n; return x < 0 || z < 0 || x >= N || z >= N ? -1 : z * N + x; };
  let sign = 0;
  for (let k = 1; k < lanes && !error; k++) {
    const beside = new Set();
    for (const s of runs.at(-1)) for (let d = 0; d < 4; d++) beside.add(neighbour(stepTile(s), d));
    let next = null;
    if (join) next = planTrack(g, from, to, bridge, shut, beside, ban, cross);
    else for (const way of sign ? [sign] : [1, -1]) {
      const u = shift(from, way * k), v = shift(to, way * k);
      if (u < 0 || v < 0) continue;
      const p = planTrack(g, u, v, bridge, shut, beside, undefined, cross);
      if (p.steps && (!p.error || p.error === 'Not enough money') && (!next || p.cost < next.cost)) { next = p; sign = way; }
    }
    if (!next?.steps || !next.fresh.length || (next.error && next.error !== 'Not enough money')) { error = `No room for ${lanes} tracks here`; break; }
    lay(next.fresh); raise(next.structures); structures.push(...next.structures);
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
  if (g.structures !== was) { g.structures = was; g.shapeStructures(); }
  const cost = money.reduce((n, c) => n + c, 0) + posts.length * COST.signal;
  return { steps: first.steps, runs, fresh, structures, signals: posts, cost, bridge, lanes, ...(error ? { error } : cost > g.cash ? { error: 'Not enough money' } : {}) };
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

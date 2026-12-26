// Planning and pricing of track, stations, bridges and tunnels.
// Nothing here changes the game; Game applies the plans.
import { N, NN, UNDER, OVER, NS, EW, PIECES, LEN, CONFLICTS, opp, tx, tz, neighbour, groundOf, step, stepTile, stepIn, stepOut, stepPiece, stepBack, pieceOf, turn, Heap } from './grid.js';
import { FREE, ROAD, corner, corners, edgeHeight, isWet } from './world.js';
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
// cross: what to do at other lines. level: cross them squarely. over or under: build a bridge or a tunnel there.
export function planTrack(g, from, to, bridge = 0, shut, beside, ban, cross = 'level') {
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
    if (cross !== 'level' && p < 2 && PIECES.some((_, q) => q < 2 && q !== p && g.track[t] >> q & 1)) return -1;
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
  // Leaps over or under other lines. Landing steps are numbered in the layer of the bridge or tunnel.
  const leaps = new Map(), layer = cross === 'over' ? OVER : UNDER, kind = cross === 'over' ? bridge : g.best('tunnel');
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
  const closed = new Set();
  while (open.size) {
    const s = open.pop();
    if (closed.has(s)) continue;
    closed.add(s);
    const t = stepTile(s), a = stepIn(s), b = stepOut(s);
    if (t === to) { goal = s; break; }
    const n = leaps.has(s) ? g.resolve(neighbour(groundOf(t), b)) : g.next(t, b);
    if (n < 0) continue;
    if (cross !== 'level' && kind >= 0 && n < NN && turn(a, b, b) >= 0) for (const p of landings(n, b)) {
      const m = step(p.tiles.at(-1), opp(b), b), cost = best.get(s) + p.tiles.length * 1.3 + 3 + turn(a, b, b) * 0.35;
      if (cost < (best.get(m) ?? Infinity)) { best.set(m, cost); prev.set(m, s); leaps.set(m, p); open.push(cost + guess(p.tiles.at(-1)), m); }
    }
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
  if (goal < 0) return { error: cross === 'over' ? 'No room for a bridge this way' : cross === 'under' ? 'No room for a tunnel this way' : 'No way through', fresh: [] };

  const steps = [], structures = [];
  for (let s = goal; s !== undefined; s = prev.get(s)) {
    const leap = leaps.get(s);
    if (!leap) { steps.unshift(s); continue; }
    steps.unshift(...leap.tiles.map(t => step(t, stepIn(s), stepOut(s))));
    structures.unshift(leap);
  }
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
export function planTracks(g, from, to, bridge = 0, { lanes = 1, join = true, signals = true, cross = 'level' } = {}) {
  const first = planTrack(g, from, to, bridge, undefined, undefined, undefined, cross);
  first.signals = [];
  if (lanes < 2 || first.error && first.error !== 'Not enough money') return first;
  const runs = [first.steps], fresh = [...first.fresh], temp = [], money = [first.cost], structures = [...first.structures], was = g.structures;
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

// ---- Making a station bigger ----
// Platforms of one length lying side by side, in order across the station.
function groups(g, st) {
  const lanes = platformsOf(g, st), left = new Set(lanes), out = [];
  for (const first of lanes) {
    if (!left.has(first)) continue;
    const axis = g.track[first[0]] & 1 ? NS : EW, side = axis === NS ? 1 : 2, rows = [first];
    left.delete(first);
    const beside = (row, d) => [...left].find(r => r.length === row.length && r[0] === neighbour(row[0], d));
    for (let r; (r = beside(rows[0], opp(side)));) { rows.unshift(r); left.delete(r); }
    for (let r; (r = beside(rows.at(-1), side));) { rows.push(r); left.delete(r); }
    out.push({ axis, side, rows });
  }
  return out.sort((a, b) => b.rows.length * b.rows[0].length - a.rows.length * a.rows[0].length);
}
const LONG = 'Your institute has to develop bigger stations first', NO_ROOM = 'There is no room beside it';
const clearFor = (g, t) => t >= 0 && g.world.occ[t] === FREE && !g.shade[t] && g.stationAt[t] < 0 && !isWet(g.world.h, t);
const ownPieces = (g, t) => PIECES.map((_, p) => p).filter(p => g.mine(t, p));
const levelAt = (g, t, axis) => { const [a, b] = PIECES[axis].map(d => edgeHeight(g.world.h, t, d)); return a === b ? a : null; };

// The points that let trains from the ends of these rows reach the track beyond one of them, the exit.
// Returns pieces, or a reason why not. gone: pieces that will have been taken up first.
function fan(g, ends, exit, out, side, gone = []) {
  const back = opp(out), taken = new Set(gone.map(([t, p]) => t * 6 + p)), list = [];
  const ways = (t, from) => ownPieces(g, t).filter(p => !taken.has(t * 6 + p) && PIECES[p].includes(from)).map(p => PIECES[p].find(d => d !== from));
  const middle = ends[exit], on = ways(middle, back);
  if (!on.length) { // nothing there yet: a straight piece, and another so that the bend is not too sharp
    on.push(out);
    list.push([middle, pieceOf(back, out)], [neighbour(middle, out), pieceOf(back, out)]);
  }
  for (const [d, reach] of [[opp(side), exit], [side, ends.length - 1 - exit]]) {
    const past = on.length === 1 && on[0] === d; // the line turns this way, right past the other platforms
    for (const w of on) if (reach && w !== d) list.push([middle, pieceOf(d, w)]);
    for (let k = 1; k <= reach; k++) {
      const t = ends[exit + (d === side ? k : -k)];
      if (past) for (const w of ways(t, opp(d))) { if (w !== back) list.push([t, pieceOf(back, w)]); }
      else { list.push([t, pieceOf(back, opp(d))]); if (k < reach) list.push([t, pieceOf(d, opp(d))]); }
    }
  }
  return list.every(([t, p]) => clearFor(g, t) && (g.mine(t, p) || crossable(g, t, p))) ? list : NO_ROOM;
}
// Everywhere a train can run on to after leaving a platform by this end. Points laid too tightly would trap it.
function spread(g, t, out) {
  const seen = new Set(), front = [step(t, opp(out), out)], tiles = new Set();
  while (front.length) {
    const s = front.pop(), u = g.next(stepTile(s), stepOut(s)), from = opp(stepOut(s));
    if (u < 0) continue;
    for (const p of ownPieces(g, u)) {
      if (!PIECES[p].includes(from)) continue;
      const to = PIECES[p].find(d => d !== from), q = step(u, from, to);
      if (turn(stepIn(s), stepOut(s), to) >= 0 && !seen.has(q)) { seen.add(q); tiles.add(u); front.push(q); }
    }
  }
  return tiles;
}
const reachOf = (g, row, [back, ahead]) => new Set([...spread(g, row[0], back), ...spread(g, row.at(-1), ahead)]);

// Ground can be reshaped where nothing stands on it but trees and your own quiet track.
export function movable(g, i, own = true) {
  const x = i % (N + 1), z = Math.floor(i / (N + 1));
  for (const [u, v] of [[x - 1, z - 1], [x, z - 1], [x - 1, z], [x, z]]) {
    if (u < 0 || v < 0 || u >= N || v >= N) continue;
    const t = v * N + u;
    if (g.world.occ[t] !== FREE || g.shade[t] || g.stationAt[t] >= 0 || g.track[t + NN * UNDER] || g.track[t + NN * OVER] || g.inUse(t)) return false;
    if (PIECES.some((_, p) => g.track[t] >> p & 1 && !(own && g.mine(t, p)))) return false;
  }
  return true;
}
// Bring these tiles to one height, easing the slopes around them. Returns [corner, new height] for each change, or null.
function levelling(g, tiles, to) {
  const { h } = g.world, now = new Map(), C = N + 1, fixed = new Set();
  for (const t of tiles) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) fixed.add(corner(tx(t) + a, tz(t) + b));
  const queue = [...fixed];
  for (const i of queue) now.set(i, to);
  for (let i; (i = queue.pop()) !== undefined;) {
    const v = now.get(i), x = i % C, z = Math.floor(i / C);
    for (const [u, w] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) {
      if (u < 0 || w < 0 || u > N || w > N) continue;
      const k = corner(u, w), was = now.get(k) ?? h[k], fit = Math.max(v - 1, Math.min(v + 1, was));
      if (fit === was) continue;
      if (fixed.has(k) || now.size > 60) return null;
      now.set(k, fit); queue.push(k);
    }
  }
  const out = [...now].filter(([i, v]) => h[i] !== v);
  // The platform shares corners with the new tiles, but those are already at the right height.
  return out.every(([i, v]) => h[i] > 0 && v > 0 && movable(g, i)) ? out : null;
}

// Every way to make a station wider (one more track) or longer (one more tile), the possible ones first.
export function planExtend(g, st, kind) {
  const plans = [], most = g.co.level.station;
  for (const { axis, side, rows } of groups(g, st)) {
    const [back, ahead] = PIECES[axis], straightOn = pieceOf(back, ahead), length = rows[0].length;
    const tipsAt = d => rows.map(r => neighbour(d === ahead ? r.at(-1) : r[0], d));
    const before = rows.map(r => reachOf(g, r, PIECES[axis]));
    for (const way of kind === 'wider' ? [side, opp(side)] : [ahead, back]) {
      const plan = { kind, axis, tiles: [], fresh: [], gone: [], earth: [], cost: 0, joined: 0 };
      plans.push(plan);
      if (kind === 'wider' ? rows.length >= most.lanes : length >= most.length) { plan.error = LONG; continue; }
      const extra = [], after = rows.map(r => [...r]);
      if (kind === 'wider') {
        const near = way === side ? rows.length - 1 : 0, next = rows[near], row = next.map(t => neighbour(t, way));
        plan.tiles = row.filter(t => t >= 0);
        if (row.some(t => !clearFor(g, t) || g.track[t] & ~(1 << axis) || (g.track[t] && !g.mine(t, axis)))) { plan.error = NO_ROOM; continue; }
        const height = levelAt(g, row[0], axis);
        if (height === null || row.some(t => levelAt(g, t, axis) !== height)) {
          plan.earth = levelling(g, row, levelAt(g, next[0], axis));
          if (!plan.earth) { plan.error = 'The slope beside it is too steep to level'; plan.earth = []; continue; }
        }
        const isolated = !before[near].size;
        for (const out of [ahead, back]) {
          const a = tipsAt(out)[near], b = neighbour(out === ahead ? row.at(-1) : row[0], out);
          const used = a >= 0 && ownPieces(g, a).some(q => PIECES[q].includes(opp(out)));
          if (a < 0 || b < 0 || !(used || (isolated && !extra.length))) continue; // points at a dead end would be wasted
          const list = way === side ? fan(g, [a, b], 0, out, side) : fan(g, [b, a], 1, out, side);
          if (typeof list !== 'string') extra.push(...list);
        }
        if (!extra.length) { plan.error = 'There is no room to join another track to the line'; continue; }
        after.push(row);
        before.push(before[near]);
      } else {
        const tips = tipsAt(way);
        plan.tiles = tips.filter(t => t >= 0);
        if (tips.some(t => t < 0 || g.world.occ[t] !== FREE || g.shade[t] || g.stationAt[t] >= 0 || isWet(g.world.h, t))) { plan.error = 'There is no room at this end'; continue; }
        const heights = rows.map(r => levelAt(g, r[0], axis));
        if (tips.some((t, i) => levelAt(g, t, axis) !== heights[i])) {
          plan.earth = heights.every(v => v === heights[0]) ? levelling(g, tips, heights[0]) : null;
          if (!plan.earth) { plan.error = 'The slope at this end is too steep to level'; plan.earth = []; continue; }
        }
        // The points move out by a tile, so whatever is there now has to go first.
        if (tips.some(t => PIECES.some((_, q) => g.track[t] >> q & 1 && !g.mine(t, q)))) { plan.error = 'Another company’s track is in the way'; continue; }
        const exits = tips.flatMap((t, i) => (g.mine(t, straightOn) ? [i] : []));
        plan.gone = tips.flatMap(t => ownPieces(g, t).filter(q => q !== straightOn).map(q => [t, q]));
        if (exits.length === 1 && tips.length > 1) {
          const list = fan(g, tips.map(t => neighbour(t, way)), exits[0], way, side);
          if (typeof list === 'string') { plan.error = 'There is no room to move the points'; continue; }
          extra.push(...list);
        }
        after.forEach((r, i) => (way === ahead ? r.push(tips[i]) : r.unshift(tips[i])));
      }
      const pieces = [...plan.tiles.map(t => [t, axis]), ...extra], dropped = new Set(plan.gone.map(([t, q]) => t * 6 + q));
      plan.fresh = pieces.filter(([t, q], i) => (!g.mine(t, q) || dropped.has(t * 6 + q)) && pieces.findIndex(([u, r]) => u === t && r === q) === i);
      const cost = plan.fresh.reduce((n, [t, q]) => n + pieceCost(g, t, q, 0), 0);
      // Lay it for a moment to see that every platform still reaches all it did, and a new one the same.
      const lift = (list, on) => { for (const [t, q] of list) { g.track[t] = on ? g.track[t] | 1 << q : g.track[t] & ~(1 << q); g.own[t * 6 + q] = on ? g.co.id + 1 : 0; } };
      lift(plan.gone, false); lift(plan.fresh, true);
      const changed = new Set(pieces.map(([t]) => t)), missed = after.map((r, i) => {
        const now = reachOf(g, r, PIECES[axis]), was = [...before[i]].filter(t => !changed.has(t));
        const lost = was.filter(t => !now.has(t)).length;
        return was.length ? lost / was.length : 0;
      });
      lift(plan.fresh, false); lift(plan.gone, true);
      if (kind === 'wider') before.pop();
      // A new platform may join at one end only. The old ones must lose nothing.
      const last = kind === 'wider' ? missed.pop() : 0;
      if (last > 0.75 || missed.some(m => m > 0)) { plan.error = kind === 'wider' ? 'The line bends too sharply to join another track' : 'The line turns away too soon at this end'; continue; }
      plan.joined = 1 - last;
      plan.cost = tidy(g, cost + plan.tiles.length * COST.platform + plan.earth.reduce((n, [i, v]) => n + Math.abs(v - g.world.h[i]) * COST.earth, 0));
      plan.wait = [...plan.tiles, ...plan.fresh.map(f => f[0]), ...plan.gone.map(f => f[0])].some(t => g.inUse(t));
      if (plan.cost > g.cash) plan.error = 'Not enough money';
    }
  }
  const rank = p => (!p.error ? 0 : p.error === 'Not enough money' ? 1 : 2);
  return plans.sort((a, b) => rank(a) - rank(b) || b.joined - a.joined || a.cost - b.cost);
}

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
    const need = highest(g, t) + (g.track[t] || g.mouth[t + UNDER * NN] ? 2 : occ === ROAD ? 1 : 0);
    if (i > 0) least[i] = Math.max(least[i], need);
    if (i < n - 1) least[i + 1] = Math.max(least[i + 1], need);
    if ((g.track[t] || g.shade[t]) && (i === 0 || i === n - 1)) error ??= 'Leave room for the ends of the bridge';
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

// A tunnel dug straight down and up again, to pass under lines, buildings or water on level ground.
export function planUnder(g, a, b, type) {
  const { tiles, axis, d } = straight(groundOf(a), groundOf(b)), h = g.world.h, n = tiles.length;
  if (type < 0) return { error: 'Your institute has to learn tunnelling first', cost: 0, fresh: [], tiles: [], ground: tiles };
  const T = TUNNELS[type], start = edgeHeight(h, tiles[0], opp(d)), end = edgeHeight(h, tiles[n - 1], d);
  const lowest = tiles.map(t => Math.min(...corners(h, t)));
  const most = Array.from({ length: n + 1 }, (_, i) => (i === 0 ? start : i === n ? end : Math.min(i > 1 ? lowest[i - 1] : 9, i < n - 1 ? lowest[i] : 9) - 1)); // a level of earth above it
  const floor = Math.min(...most), heights = most.map((_, i) => Math.max(floor, start - i, end - n + i));
  const plan = { ...structure('tunnel', UNDER, type, tiles, axis, d, heights), cost: tidy(g, n * (T.cost * g.co.level.tunnelCost + COST.track)) };
  const mouths = [tiles[0], tiles[n - 1]];
  if (n < 3) plan.error = 'Drag at least three tiles';
  else if (mouths.some(t => g.world.occ[t] !== FREE || g.track[t] || g.shade[t])) plan.error = 'Something is in the way at the entrance';
  else if (mouths.some(t => isWet(h, t))) plan.error = 'The entrances need dry land';
  else if (tiles.some(t => g.track[t + UNDER * NN])) plan.error = 'Another tunnel is in the way';
  else if (heights.some((v, i) => v > most[i])) plan.error = 'Make it longer, so it has room to go down';
  else if (n > T.span) plan.error = `A ${T.name.toLowerCase()} can be ${T.span} tiles long, not ${n}`;
  else if (plan.cost > g.cash) plan.error = 'Not enough money';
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

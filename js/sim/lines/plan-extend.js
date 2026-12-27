// Making a station wider or longer.
import { tidy, crossable, pieceCost, clearFor, ownPieces, levelAt } from './pieces.js';
import { platformsOf } from './platforms.js';
import { N, NN, UNDER, OVER, opp, NS, EW, PIECES, pieceOf, tx, tz, neighbour, step, stepTile, stepIn, stepOut, turn } from '../map/grid.js';
import { FREE, corner, isWet } from '../map/land.js';
import { COST } from '../data/index.js';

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

// Finding a way through the network, and holding the track along it.
// Safety rule: a train moves only onto track that is reserved for it, and gives it back as its tail passes.
// Trains can never collide.
import { wayOf } from '../lines/pieces.js';
import { platformAt, platformsOf } from '../lines/platforms.js';
import { NN, opp, EW, PIECES, pieceOf, CONFLICTS, step, stepTile, stepIn, stepOut, stepPiece, stepLen, stepBack, turn, Heap, NS } from '../map/grid.js';
import { lengthOf } from './size.js';
import { trainLength } from '../data/index.js';

export const foul = (g, t, p, id) => CONFLICTS[p].some(q => { const r = g.reserved[t * 6 + q]; return r >= 0 && r !== id; });

// Is there a signal for trains making this step, and may they pass at all? Signals are one-way.
const facing = (g, s) => { const t = stepTile(s); return t < NN && g.signal[t * 6 + stepPiece(s)] === wayOf(s); };
const against = (g, s) => { const t = stepTile(s), v = t < NN ? g.signal[t * 6 + stepPiece(s)] : 0; return v > 0 && v !== wayOf(s); };

// The first signal where the whole train can wait clear of points, crossings and platforms, or -1.
// Stopping any sooner could shut in the very train it is waiting for.
function refuge(g, tr, steps, onward) {
  let clear = onward ? Infinity : 0;
  return steps.findIndex(s => {
    const t = stepTile(s), m = g.track[t];
    clear = m & (m - 1) || (t < NN && g.stationAt[t] >= 0) ? 0 : clear + stepLen(s);
    return facing(g, s) && clear >= lengthOf(tr) - 0.3;
  });
}

// Dijkstra over directed track pieces. Returns { steps, reverse, stop } or null; stop is the index of
// the first signal it can wait at, or -1. With avoid, everything up to that signal must be clear, and
// busy track beyond it only counts as a delay. onward keeps the train from turning round.
export function findPath(g, tr, dest, avoid, onward) {
  const need = Math.ceil(lengthOf(tr) - 1e-6);
  const best = new Map(), prev = new Map(), open = new Heap(), closed = new Set(); // keys are step * 2 + past a signal
  const head = tr.route[tr.route.length - 1] * 2, tail = stepBack(tr.route[0]) * 2;
  for (const [s, c] of onward ? [[head, 0]] : [[head, 0], [tail, 0.5]]) if (!best.has(s)) { best.set(s, c); open.push(c, s); }
  while (open.size) {
    const key = open.pop();
    if (closed.has(key)) continue;
    closed.add(key);
    const s = key >> 1, t = stepTile(s), a = stepIn(s), b = stepOut(s), n = g.next(t, b), start = key === head || key === tail;
    if (g.stationAt[t] === dest && !start) {
      const p = platformAt(g, t), end = p[0] === t || p[p.length - 1] === t;
      if (end && !p.includes(n) && p.length >= need) {
        const steps = [];
        let u = key;
        for (; prev.has(u); u = prev.get(u)) steps.unshift(u >> 1);
        const stop = refuge(g, tr, steps, onward);
        const upTo = stop < 0 ? steps : steps.slice(0, stop + 1);
        if (avoid && upTo.some(q => foul(g, stepTile(q), stepPiece(q), tr.id))) return null;
        return { steps, reverse: u !== head, stop };
      }
    }
    if (n < 0) continue;
    const i = opp(b), past = key & 1 || (!start && facing(g, s)) ? 1 : 0;
    for (let c = 0; c < 4; c++) {
      if (c === i) continue;
      const p = pieceOf(i, c);
      if (g.own[n * 6 + p] !== tr.owner + 1) continue;
      const k = turn(a, b, c), m = step(n, i, c), busy = avoid && foul(g, n, p, tr.id);
      if (k < 0 || against(g, m) || (busy && !past)) continue;
      const cost = best.get(key) + stepLen(m) + k * 0.2 + (busy ? 4 : 0) + (g.stationAt[n] >= 0 && g.stationAt[n] !== dest ? 1 : 0), to = m * 2 + past;
      if (cost < (best.get(to) ?? Infinity)) { best.set(to, cost); prev.set(to, key); open.push(cost, to); }
    }
  }
  return null;
}

// The free platform a new train can be set down on, as a route, or an error.
export function spawnRoute(g, station, wagons) {
  const need = Math.ceil(trainLength(wagons) - 1e-6);
  const fits = platformsOf(g, station).filter(p => p.length >= need);
  if (!fits.length) return { error: `${station.name} has no platform long enough` };
  const free = fits.find(p => p.every(t => !foul(g, t, g.track[t] & 1 ? NS : EW, -1)));
  if (!free) return { error: `Every platform at ${station.name} is occupied` };
  const [a, b] = PIECES[g.track[free[0]] & 1 ? NS : EW];
  return { route: free.map(t => step(t, a, b)) };
}

export function reserve(g, tr, steps) {
  for (const s of steps) g.reserved[stepTile(s) * 6 + stepPiece(s)] = tr.id;
}
export function releaseAll(g, tr) {
  for (const s of tr.route) { const i = stepTile(s) * 6 + stepPiece(s); if (g.reserved[i] === tr.id) g.reserved[i] = -1; }
}

export function dropTail(g, tr) {
  const len = lengthOf(tr);
  while (tr.route.length > 1 && stepLen(tr.route[0]) < tr.s - len + 1e-6) {
    const s = tr.route.shift(), t = stepTile(s), p = stepPiece(s);
    tr.s -= stepLen(s);
    if (!tr.route.some(q => stepTile(q) === t && stepPiece(q) === p)) g.reserved[t * 6 + p] = -1;
  }
}

// Train movement and dispatching.
// Safety rule: a train leaves a station only once the whole line to its next platform is
// reserved for it, and it gives the track back as its tail passes. Trains can never collide.
import { NN, UNDER, NS, EW, PIECES, CONFLICTS, opp, layerOf, step, stepTile, stepIn, stepOut, stepPiece, stepLen, stepBack, turn, pieceOf, Heap } from './grid.js';
import { platformAt, platformsOf, wayOf } from './track.js';
import { CARGO, ENGINES, WAGONS, RAILS, BRIDGES, TUNNELS, MAX_WAIT_DAYS, LOAD_RATE, trainLength, wagonCarries } from './data.js';

export const lengthOf = tr => trainLength(tr.wagons);
export const capacityOf = tr => tr.wagons * wagonCarries(tr.cargo, tr.gen);
export const routeLength = route => route.reduce((n, s) => n + stepLen(s), 0);

const foul = (g, t, p, id) => CONFLICTS[p].some(q => { const r = g.reserved[t * 6 + q]; return r >= 0 && r !== id; });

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
  for (let i = 0; i < g.reserved.length; i++) if (g.reserved[i] === tr.id) g.reserved[i] = -1;
}

function dropTail(g, tr) {
  const len = lengthOf(tr);
  while (tr.route.length > 1 && stepLen(tr.route[0]) < tr.s - len + 1e-6) {
    const s = tr.route.shift(), t = stepTile(s), p = stepPiece(s);
    tr.s -= stepLen(s);
    if (!tr.route.some(q => stepTile(q) === t && stepPiece(q) === p)) g.reserved[t * 6 + p] = -1;
  }
}

// The first train holding track that these steps need.
function blocker(g, tr, steps) {
  for (const s of steps) for (const q of CONFLICTS[stepPiece(s)]) {
    const r = g.reserved[stepTile(s) * 6 + q];
    if (r >= 0 && r !== tr.id) return g.train(r);
  }
}
// True when the trains being waited for lead back to this one, so none can ever move.
function standoff(g, tr) {
  const seen = new Set();
  for (let t = g.train(tr.waitFor); t && !seen.has(t.id); t = g.train(t.waitFor)) {
    if (t === tr) return true;
    seen.add(t.id);
  }
  return false;
}

const ahead = path => (path.stop >= 0 ? path.steps.slice(0, path.stop + 1) : path.steps); // as far as the next signal

// A train that has waited much longer and wants some of this track goes first, unless it is held up
// by something that cannot move until this train does.
const GIVE_WAY = 12; // days
function heldBy(g, o, tr) {
  if (o.claim.some(s => CONFLICTS[stepPiece(s)].some(q => g.reserved[stepTile(s) * 6 + q] === tr.id))) return true;
  const seen = new Set();
  for (let t = g.train(o.waitFor); t && !seen.has(t.id); t = g.train(t.waitFor)) { if (t === tr) return true; seen.add(t.id); }
  return false;
}
function giveWay(g, tr, steps) {
  const mine = new Set(steps.map(stepTile)), from = tr.waitFrom ?? g.day;
  return g.trains.filter(o => o !== tr && o.claim && from - o.waitFrom > GIVE_WAY && o.claim.some(s => mine.has(stepTile(s))) && !heldBy(g, o, tr))
    .sort((a, b) => a.waitFrom - b.waitFrom)[0];
}

// Set off for the next stop, or carry on from a signal. Returns false when the way is not clear.
function proceed(g, tr) {
  const onward = tr.state === 'running', dest = onward ? tr.dest : tr.orders[tr.next], name = g.station(dest).name;
  let path = findPath(g, tr, dest, true, onward);
  const first = path && giveWay(g, tr, ahead(path));
  if (first) path = null;
  if (!path) {
    if (onward && tr.v > 0.05) return false; // still rolling up to the signal
    const wish = findPath(g, tr, dest, false, onward), other = first || (wish && blocker(g, tr, ahead(wish)));
    tr.waitFrom ??= g.day;
    tr.claim = wish && !first ? ahead(wish) : null;
    tr.stuck = !wish;
    tr.waitFor = other?.id ?? null;
    const was = tr.jammed;
    tr.jammed = standoff(g, tr);
    tr.status = !wish ? `No route to ${name}` : tr.jammed ? `Train ${other.number} and this train block each other` : onward ? `Waiting at a signal on the way to ${name}` : other ? `Waiting for Train ${other.number} to clear the line to ${name}` : `Waiting for a clear line to ${name}`;
    if (tr.jammed && !was && !tr.owner) g.emit('news', { text: `Train ${tr.number} and Train ${other.number} are blocking each other`, bad: true });
    return false;
  }
  if (path.reverse) {
    tr.s = routeLength(tr.route) - tr.s + lengthOf(tr);
    tr.route = tr.route.map(stepBack).reverse();
    g.emit('reversed', { train: tr });
  }
  const steps = ahead(path);
  tr.dest = dest;
  tr.partial = path.stop >= 0;
  tr.route = tr.route.concat(steps);
  reserve(g, tr, steps);
  tr.state = 'running';
  tr.stuck = tr.jammed = false;
  tr.waitFor = tr.waitFrom = tr.claim = null;
  tr.status = `Heading for ${name}`;
  if (!onward) g.emit('departed', { train: tr });
  return true;
}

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

function heightAt(g, tr, d) {
  for (const s of tr.route) {
    const l = stepLen(s), t = stepTile(s);
    if (d <= l) { const a = g.height(t, stepIn(s)); return a + (g.height(t, stepOut(s)) - a) * Math.max(0, d) / l; }
    d -= l;
  }
  const s = tr.route.at(-1);
  return g.height(stepTile(s), stepOut(s));
}
function under(tr) { // the tile beneath the front of the train
  let d = tr.s;
  for (const s of tr.route) {
    const l = stepLen(s);
    if (d <= l) return stepTile(s);
    d -= l;
  }
  return stepTile(tr.route.at(-1));
}

export function updateTrain(g, tr, dt, days) {
  if (tr.state === 'yard') return;
  if (tr.halt > 0) { // broken down: it stands there, in everyone's way, until it is mended
    tr.halt -= days;
    tr.v = 0;
    if (tr.halt <= 0) { tr.halt = 0; tr.status = `Heading for ${g.station(tr.dest)?.name}`; }
    return;
  }
  if (tr.state === 'running') {
    // Ask for the next stretch in good time, so that a train need not brake at a clear signal.
    if (tr.partial && (tr.retry -= dt) <= 0 && routeLength(tr.route) - tr.s < tr.v * tr.v / 1.6 + 1) { if (!proceed(g, tr)) tr.retry = 0.5; }
    const total = routeLength(tr.route), left = total - tr.s, len = lengthOf(tr), level = g.companies[tr.owner].level;
    const load = strain(tr, level, !!tr.load);
    // The slope under the whole train counts, so a long train feels a hill gradually and can take a run at it.
    const climb = Math.max(0, (heightAt(g, tr, tr.s) - heightAt(g, tr, tr.s - len)) / len);
    const brake = Math.min(lineLimit(g, under(tr), tr.owner), WAGONS[tr.gen].limit, Math.sqrt(1.6 * Math.max(0, left)) + 0.06);
    const able = haulSpeed(tr.loco, load, climb);
    tr.labouring = climb > 0.1 && able < ENGINES[tr.loco].speed * 0.45;
    if (tr.v > brake) tr.v = Math.max(brake, tr.v - dt * 2);
    else if (tr.v > able) tr.v = Math.max(able, tr.v - dt * 0.35);
    else tr.v = Math.min(brake, able, tr.v + dt * 0.9 / load);
    tr.s = Math.min(total, tr.s + tr.v * dt);
    dropTail(g, tr);
    if (tr.s >= routeLength(tr.route) - 0.005) { if (tr.partial) { tr.s = routeLength(tr.route); tr.v = 0; } else arrive(g, tr); }
    return;
  }
  tr.dwell += days;
  if (tr.state === 'loading') {
    if (tr.load && tr.load.from !== tr.at && !tr.unloaded && tr.dwell > 0.8) g.deliver(tr);
    if (tr.dwell > 1 && g.serviceStop(tr)) return;
    if (tr.dwell > 1) load(g, tr, days);
    if (tr.state === 'loading') return;
  }
  tr.retry -= dt;
  if (tr.retry <= 0) { if (g.serviceStop(tr)) return; tr.retry = 0.5; proceed(g, tr); }
}

function arrive(g, tr) {
  tr.s = routeLength(tr.route);
  tr.v = 0;
  tr.at = tr.dest;
  tr.next = (tr.orders.indexOf(tr.at) + 1) % tr.orders.length; // the route may have changed on the way
  tr.state = 'loading';
  tr.unloaded = false;
  tr.dwell = 0;
  tr.status = `Loading at ${g.station(tr.at).name}`;
  g.emit('arrived', { train: tr });
}

function load(g, tr, days) {
  const st = g.station(tr.at), cap = capacityOf(tr), pile = st.cargo[tr.cargo];
  const makes = g.supply(st)[tr.cargo] > 0;
  if (makes && pile) {
    pile.lastPickup = g.day;
    // Cargo still aboard from elsewhere stays aboard; only like-for-like is topped up.
    if (!tr.load || tr.load.from === tr.at) {
      const have = tr.load?.n ?? 0, n = Math.min(cap - have, pile.waiting, LOAD_RATE * g.companies[tr.owner].level.load * days);
      if (n > 0) {
        pile.waiting -= n;
        tr.load = { n: have + n, from: tr.at, day: g.day };
      }
    }
  }
  const full = (tr.load?.n ?? 0) >= cap - 0.01;
  const empty = !makes || !pile || pile.waiting < 0.5;
  const patient = tr.fullLoad && makes && tr.dwell < MAX_WAIT_DAYS;
  tr.status = patient && !full ? `Waiting for a full load at ${st.name}` : `Loading at ${st.name}`;
  if (tr.dwell > 2.5 && (full || (empty && !patient))) {
    if (tr.load?.from === tr.at) tr.load.day = g.day;
    tr.state = 'waiting';
    tr.retry = 0;
  }
}

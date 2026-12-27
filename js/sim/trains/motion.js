// Moving, arriving and loading.
import { stepTile, stepIn, stepOut, stepLen } from '../map/grid.js';
import { lengthOf, capacityOf, routeLength, lineLimit, strain, haulSpeed } from './size.js';
import { MAX_WAIT_DAYS, LOAD_RATE, ENGINES, WAGONS } from '../data/index.js';
import { proceed } from './dispatch.js';
import { dropTail } from './path.js';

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

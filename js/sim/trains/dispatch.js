// Who may go next: waiting, giving way and setting off.
import { CONFLICTS, stepTile, stepPiece, stepBack } from '../map/grid.js';
import { findPath, reserve } from './path.js';
import { lengthOf, routeLength } from './size.js';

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
export function proceed(g, tr) {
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

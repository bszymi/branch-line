import test from 'node:test';
import assert from 'node:assert/strict';
import { Game as Real } from '../js/sim/game.js';
import { ENGINES, TECH, workDone, workNeeded } from '../js/sim/data.js';
import { strain, haulSpeed } from '../js/sim/trains.js';
import { N, opp, turn, neighbour, stepTile, stepIn, stepOut, CONFLICTS, rng, NN, tx, tz } from '../js/sim/grid.js';
import { corners, isWet, HOUSE } from '../js/sim/world.js';
import { coalLine, siteNear, run, checkSafe } from './helpers.js';

import { platformsOf } from '../js/sim/track.js';

class Game extends Real { constructor(seed, o = { year: 1950, rivals: 0 }) { super(seed, o); } }
const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);
const shape = g => [g.world.h, g.track, g.own, g.signal, g.stationAt].map(a => Buffer.from(a.buffer.slice(0)).toString('base64')).join();
// Widen or lengthen, letting trains clear the points first.
function grow(g, id, kind) {
  let r;
  for (let i = 0; i < 400; i++) { r = g.extendStation(id, kind); if (!r.wait) return r; run(g, 0.5, checkSafe); }
  return r;
}

test('a working station can be made wider and longer, and undo puts it back', () => {
  const count = { maps: 0, wider: 0, longer: 0 }, why = {};
  for (const s of SEEDS) {
    const g = new Game(s);
    g.cash = 1e7;
    const l = coalLine(g, 4);
    if (!l || l.line.error) continue;
    count.maps++;
    const buy = () => g.buyTrain({ loco: 'allrounder', cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] });
    buy().train.fullLoad = false;
    run(g, 20, checkSafe);
    for (const kind of ['wider', 'longer']) for (const st of [l.A, l.B]) {
      const before = shape(g), size = platformsOf(g, st).map(p => p.length), cash = g.cash, r = grow(g, st.id, kind);
      if (r.error) { why[`${kind}: ${r.error}`] = (why[`${kind}: ${r.error}`] ?? 0) + 1; assert.equal(shape(g), before); continue; }
      count[kind]++;
      const now = platformsOf(g, st).map(p => p.length);
      if (kind === 'wider') assert.equal(now.length, size.length + 1); else assert.deepEqual(now, size.map(n => n + 1));
      assert.ok(cash - g.cash > 1000);
      if (!g.trains.some(t => t.at === st.id && t.state !== 'running')) { assert.ok(!g.undo().error); assert.equal(shape(g), before, `undo ${kind} on map ${s}`); assert.ok(!g.extendStation(st.id, kind).error); }
    }
    // Trains use the new platforms, and coal keeps moving.
    if (platformsOf(g, l.A).length > 1 && platformsOf(g, l.B).length > 1) assert.ok(!buy().error);
    const coal = g.carried.coal;
    run(g, 200, checkSafe);
    assert.ok(g.carried.coal > coal + 80, `map ${s}: ${g.trains.map(t => t.status).join(' | ')}`);
  }
  console.log(count, why);
  assert.ok(count.wider > count.maps * 1.4 && count.longer > count.maps, JSON.stringify(count));
});

test('every platform of a station that grew several times can be reached', () => {
  let built = 0;
  for (const s of SEEDS.slice(0, 12)) {
    const g = new Game(s);
    g.cash = 1e7;
    const l = coalLine(g, 4);
    if (!l || l.line.error) continue;
    for (const kind of ['wider', 'wider', 'longer', 'wider']) g.extendStation(l.A.id, kind);
    const lanes = platformsOf(g, l.A).length;
    if (lanes < 3) continue;
    built++;
    const trains = Array.from({ length: lanes }, () => g.buyTrain({ loco: 'allrounder', cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] }).train);
    trains.forEach(t => { t.fullLoad = false; });
    assert.equal(new Set(trains.map(t => stepTile(t.route[0]))).size, lanes);
    const been = new Set();
    run(g, 700, x => { checkSafe(x); for (const t of x.trains) if (t.at === l.B.id) been.add(t.id); });
    assert.equal(been.size, lanes, `map ${s}: ${trains.map(t => t.status).join(' | ')}`);
  }
  console.log(`${built} stations of three platforms or more`);
  assert.ok(built >= 6);
});

test('levelled ground keeps gentle slopes and leaves water, houses and rivals alone', () => {
  let moved = 0;
  for (const s of SEEDS) {
    const g = new Game(s);
    g.cash = 1e7;
    const l = coalLine(g, 4);
    if (!l || l.line.error) continue;
    const was = g.world.h.slice(), wet = Array.from(g.world.occ, (_, t) => isWet(g.world.h, t));
    for (const kind of ['wider', 'longer', 'wider']) for (const st of [l.A, l.B]) g.extendStation(st.id, kind);
    const { h, occ } = g.world, C = 65;
    if (h.some((v, i) => v !== was[i])) moved++;
    for (let i = 0; i < h.length; i++) { if (i % C < 64) assert.ok(Math.abs(h[i] - h[i + 1]) <= 1); if (i + C < h.length) assert.ok(Math.abs(h[i] - h[i + C]) <= 1); }
    for (let t = 0; t < NN; t++) { assert.equal(isWet(h, t), wet[t]); if (occ[t]) assert.deepEqual(corners(h, t), corners(was, t)); }
    for (const st of [l.A, l.B]) for (const p of platformsOf(g, st)) assert.equal(new Set(p.flatMap(t => corners(h, t).slice(0, 0).concat([0, 1, 2, 3].filter(d => (d & 1) === (g.track[t] & 1 ? 0 : 1)).map(d => g.height(t, d))))).size, 1);
    const saved = Real.load(JSON.parse(JSON.stringify(g.save())));
    assert.deepEqual([...saved.world.h], [...h]);
  }
  console.log(`ground moved on ${moved} maps`);
  assert.ok(moved > 5);
});

test('stations grow only as far as your institute allows', () => {
  const g = new Game(1, { year: 1830, rivals: 0 }), l = coalLine(g);
  g.cash = 1e6;
  for (let i = 0; i < 5; i++) for (const kind of ['wider', 'longer']) g.extendStation(l.A.id, kind);
  const p = platformsOf(g, l.A);
  assert.ok(p.length <= 2 && p[0].length <= 4, `${p.length} by ${p[0].length}`);
  assert.match(['wider', 'longer'].map(k => g.planExtend(l.A.id, k)[0].error).join(), /bigger stations first/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Game as Real } from '../js/sim/game.js';
import { ENGINES, TECH, workDone, workNeeded } from '../js/sim/data.js';
import { strain, haulSpeed } from '../js/sim/trains.js';
import { N, opp, turn, neighbour, stepTile, stepIn, stepOut, CONFLICTS, rng, NN, tx, tz } from '../js/sim/grid.js';
import { corners, isWet, HOUSE } from '../js/sim/world.js';
import { coalLine, siteNear, run, checkSafe } from './helpers.js';

class Game extends Real { constructor(seed, o = { year: 1950, rivals: 0 }) { super(seed, o); } }
const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);

// ---- Signals and side by side tracks ----
function twoLines(lanes, opts, only) { // two stations a long way apart on one map, joined by several tracks
  for (const s of only ? [only] : SEEDS) {
    const g = new Game(s);
    g.cash = 1e7;
    const l = g.world.industries, A = l[0], B = l[1];
    const a = siteNear(g, A.tile, 3, x => x.supply.coal, opts.platforms), b = siteNear(g, B.tile, 3, x => x.accepts.coal, opts.platforms);
    if (!a || !b) continue;
    const pa = g.buildStation(a.tile, a.axis, 3, opts.platforms), pb = !pa.error && g.buildStation(b.tile, b.axis, 3, opts.platforms);
    if (!pb || pb.error || !pa.joined || !pb.joined) continue;
    const line = g.buildTrack(a.tile, b.tile, 3, { lanes, ...opts });
    if (!line.error) return { g, A: pa.station, B: pb.station, line };
  }
}

test('four trains keep moving on two tracks, on every map', () => {
  let maps = 0;
  for (const s of SEEDS) {
    const l = twoLines(2, { platforms: 2 }, s);
    if (!l) continue;
    const { g, A, B } = l;
    for (const o of [[A, B], [B, A], [A, B], [B, A]]) g.buyTrain({ loco: 'allrounder', cargo: 'coal', wagons: 4, orders: o.map(x => x.id) }).train.fullLoad = false;
    run(g, 200);
    const before = g.carried.coal;
    run(g, 60, checkSafe);
    assert.ok(g.carried.coal > before + 60, `map ${s} came to a stop: ${g.trains.map(t => t.status).join(' | ')}`);
    maps++;
  }
  assert.ok(maps >= 18, `${maps}`);
});

test('two tracks laid in one go run one way each, and many trains share them', () => {
  const { g, A, B, line } = twoLines(2, { platforms: 2 });
  assert.equal(line.runs.length, 2);
  assert.ok(line.signals.length >= 2);
  const trains = [A, B, A, B].map((s, i) => g.buyTrain({ loco: 'allrounder', cargo: 'coal', wagons: 4, orders: i % 2 ? [B.id, A.id] : [A.id, B.id] }));
  for (const t of trains) assert.ok(!t.error, t.error);
  for (const { train } of trains) train.fullLoad = false;
  let together = 0;
  const visits = new Map(trains.map(t => [t.train.id, new Set()]));
  run(g, 300, x => {
    checkSafe(x);
    if (x.trains.filter(t => t.v > 0.2).length > 2) together++;
    for (const t of x.trains) if (t.at) visits.get(t.id).add(t.at);
  });
  for (const v of visits.values()) assert.equal(v.size, 2, g.trains.map(t => t.status).join(' | '));
  assert.ok(together > 100, `three trains moved at once for ${together} ticks`);
  const saved = Real.load(JSON.parse(JSON.stringify(g.save())));
  assert.deepEqual([...saved.signal], [...g.signal]);
});

test('side by side tracks can also be laid without joining them', () => {
  let done = 0;
  for (const s of SEEDS.slice(0, 12)) {
    const g = new Game(s);
    g.cash = 1e7;
    const free = [];
    for (let t = 0; t < NN; t++) if (g.world.occ[t] === 0 && !isWet(g.world.h, t)) free.push(t);
    const from = free[(s * 977) % free.length], to = free[(s * 3571) % free.length];
    const before = JSON.stringify(g.save()), p = g.buildTrack(from, to, 3, { lanes: 3, join: false });
    if (p.error) { assert.equal(JSON.stringify(g.save()), before, 'a failed plan leaves nothing behind'); continue; }
    const tiles = p.runs.map(r => new Set(r.map(stepTile)));
    for (const t of tiles[0]) assert.ok(!tiles[1].has(t) && !tiles[2].has(t));
    done++;
    assert.ok(!g.undo().error);
    assert.equal(JSON.stringify({ ...g.save() }), before);
  }
  assert.ok(done >= 4, `${done}`);
});

test('a signal is one-way, turns round and comes off again', () => {
  const g = new Game(1), l = coalLine(g), mid = stepTile(l.line.steps[l.line.steps.length >> 1]);
  const { train } = g.buyTrain({ loco: 'allrounder', cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] });
  assert.match(g.buildSignals(l.A.tiles[0]).error, /Platforms/);
  const ways = [0, 1, 2].map(() => g.buildSignals(mid).way);
  assert.deepEqual(ways, [1, 2, 0]);
  const row = g.buildSignals(l.b.tile, l.a.tile); // against the loaded train
  assert.ok(!row.error, row.error);
  run(g, 60, checkSafe);
  assert.ok(train.stuck, train.status);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Game as Real } from '../js/sim/game.js';
import { ENGINES, TECH, workDone, workNeeded } from '../js/sim/data.js';
import { strain, haulSpeed } from '../js/sim/trains.js';
import { N, PIECES, opp, turn, neighbour, stepTile, stepIn, stepOut, CONFLICTS, rng, NN, tx, tz } from '../js/sim/grid.js';
import { corners, isWet, HOUSE } from '../js/sim/world.js';
import { coalLine, siteNear, run, checkSafe } from './helpers.js';

class Game extends Real { constructor(seed, o = { year: 1950, rivals: 1 }) { super(seed, o); for (const c of this.companies) c.cash = 1e8; } }
const SEEDS = Array.from({ length: 15 }, (_, i) => i + 1);
const shape = g => [g.track, g.own, g.span, g.rise, g.mouth, g.shade].map(a => Buffer.from(a.buffer.slice(0)).toString('base64')).join();
// A line across the middle of the map, for the rival or for yourself.
function wall(g, co) {
  for (let z = 12; z < 52; z++) {
    const go = () => g.buildTrack(z * N + 6, z * N + 57, g.best('bridge'));
    const plan = g.as(co, () => g.planTrack(z * N + 6, z * N + 57, g.best('bridge')));
    if (!plan.error && plan.fresh.length > 45) return g.as(co, go).fresh;
  }
}

test('track goes over or under other lines by itself, on every map', () => {
  const tally = {};
  let round = 0;
  for (const year of [1830, 1950]) for (const cross of ['over', 'under']) {
    if (year === 1830 && cross === 'under') continue;
    let tried = 0, done = 0;
    for (const s of SEEDS) {
      const g = new Game(s, { year, rivals: 1 }), line = wall(g, g.companies[1]);
      if (!line) continue;
      for (const [t, p] of line.filter((_, i) => i % 4 === 0)) {
        if (p !== 1) continue;
        const a = t - 9 * N, b = t + 9 * N;
        if (a < 0 || b >= NN || [a, b].some(u => g.world.occ[u] || isWet(g.world.h, u) || g.track[u])) continue;
        tried++;
        const plan = g.planTrack(a, b, g.best('bridge'), { cross });
        if (plan.error) continue;
        done++;
        if (!plan.structures.length) { round++; assert.ok(plan.steps.some(q => tx(stepTile(q)) < 7 || tx(stepTile(q)) > 56), 'only round the end of the line'); }
        // It never touches the rival's rails on their own level.
        for (const [u, q] of plan.fresh) assert.ok(!g.track[u] || g.mine(u, q) || !PIECES.some((_, r) => g.track[u] >> r & 1 && !g.mine(u, r)), 'a level crossing');
      }
    }
    tally[`${year} ${cross}`] = `${done} of ${tried}`;
    assert.ok(done > tried * 0.85, `${year} ${cross}: ${done} of ${tried}`);
  }
  console.log(tally, `${round} went round the end`);
});

test('trains use the new crossings, saved games keep them, and undo takes it all away', () => {
  let ran = 0, pairs = 0;
  for (const s of SEEDS) for (const [cross, own, lanes] of [['over', 1, 1], ['under', 1, 1], ['over', 0, 1], ['under', 0, 2], ['over', 1, 2]]) {
    const g = new Game(s, { year: 1950, rivals: 1 });
    const line = wall(g, g.companies[own]);
    if (!line) continue;
    const mid = line.filter(([, p]) => p === 1).map(([t]) => t).find(t => {
      const spots = [t - 12 * N, t + 12 * N];
      return spots.every(u => u > 0 && u < NN && !g.planStation(u, 0, 4).error) && !g.planTrack(spots[0], spots[1], 0, { cross, lanes }).error;
    });
    if (!mid) continue;
    const A = g.buildStation(mid - 12 * N, 0, 4).station, B = g.buildStation(mid + 12 * N, 0, 4).station, before = shape(g), cash = g.cash;
    const plan = g.planTrack(mid - 12 * N, mid + 12 * N, g.best('bridge'), { cross, lanes });
    assert.equal(shape(g), before, 'planning leaves no trace');
    if (plan.error) continue;
    const r = g.buildTrack(mid - 12 * N, mid + 12 * N, g.best('bridge'), { cross, lanes });
    assert.ok(!r.error, r.error);
    if (!r.structures.length) continue;
    pairs += r.structures.length > 1 && lanes > 1;
    assert.ok(Math.abs(cash - g.cash - plan.cost) < 1);
    assert.ok(!g.undo().error); assert.equal(shape(g), before, 'undo'); assert.ok(Math.abs(g.cash - cash) < 1);
    g.buildTrack(mid - 12 * N, mid + 12 * N, g.best('bridge'), { cross, lanes });
    const { train, error } = g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 4, orders: [A.id, B.id] });
    assert.ok(!error, `map ${s} ${cross}: ${error}`);
    train.fullLoad = false;
    const load = Real.load(JSON.parse(JSON.stringify(g.save())));
    const been = new Set();
    run(load, 90, x => { checkSafe(x); been.add(x.trains[0].at); });
    assert.ok(been.has(A.id) && been.has(B.id), `map ${s} ${cross}: ${load.trains[0].status}`);
    ran++;
  }
  console.log(`${ran} crossings with trains, ${pairs} with two tracks`);
  assert.ok(ran >= 15 && pairs >= 4, `${ran}, ${pairs}`);
});

test('a tunnel can be dug under a line on level ground, but not from its own doorstep', () => {
  const g = new Game(3), line = wall(g, g.companies[1]);
  const t = line.filter(([, p]) => p === 1).map(([u]) => u).find(u => !g.planUnder(u - N, u + N, 1).error);
  assert.ok(t > 0);
  const p = g.planUnder(t - N, t + N, 1);
  assert.equal(p.tiles.length, 3); assert.ok(Math.min(...p.heights) < g.height(t, 1));
  assert.match(g.planUnder(t, t + 3 * N, 1).error, /entrance/);
  assert.ok(!g.buildUnder(t - N, t + N, 1).error);
  assert.match(g.planUnder(t - N, t + N, 1).error, /entrance|Another/);
});

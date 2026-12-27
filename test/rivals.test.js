import test from 'node:test';
import assert from 'node:assert/strict';
import { Game as Real } from '../js/sim/game.js';
import { NN, tx, tz, stepTile } from '../js/sim/map/grid.js';
import { coalLine, run, checkSafe } from './helpers.js';
import { isWet } from '../js/sim/map/land.js';

const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);

// ---- Rivals ----
test('rivals build paying railways without touching yours', () => {
  let working = 0;
  const report = [];
  for (const s of SEEDS.slice(0, 6)) {
    const g = new Real(s, { year: 1830, rivals: 3 });
    const l = coalLine(g), mine = l && !l.line.error ? l.line.fresh : [];
    run(g, 365 * 6, s < 3 ? checkSafe : undefined);
    for (const [t, p] of mine) assert.equal(g.own[t * 6 + p], 1);
    for (const co of g.companies.slice(1)) {
      if (g.trainsOf(co).length && co.books.some(b => b.income > 5000)) working++;
      report.push(`${s} ${co.name}: ${g.trainsOf(co).length} trains, tech ${co.tech.length}, cash ${Math.round(co.cash)}, loan ${co.loan}, income ${co.books.map(b => b.income)}`);
    }
  }
  console.log(report.join('\n'));
  assert.ok(working >= 13, `${working} of 18 rivals were in business`);
});

test('you may cross a rival line squarely, but not join it or clear it', () => {
  const g = new Real(2, { year: 1950, rivals: 1 });
  let t = 0;
  for (; t < NN; t++) if (tx(t) > 4 && tx(t) < 58 && tz(t) > 4 && tz(t) < 58 && [-3, -2, -1, 0, 1, 2, 3].every(i => g.world.occ[t + i] === 0 && g.world.occ[t + i * 64] === 0 && !isWet(g.world.h, t + i) && !isWet(g.world.h, t + i * 64))) break;
  g.as(g.companies[1], () => assert.ok(!g.buildTrack(t - 3 * 64, t + 3 * 64).error));
  assert.match(g.bulldoze(t).error, /belongs to/);
  const p = g.buildTrack(t - 3, t + 3);
  assert.ok(!p.error, p.error);
  assert.ok(g.track[t] === 3 || p.steps.every(s => stepTile(s) !== t));
  assert.ok(p.fresh.every(([u, q]) => g.own[u * 6 + q] === 1));
  assert.ok(!g.bulldoze(p.fresh[0][0]).error);
});


test('any company £100,000 in the red goes bankrupt and loses everything, and nobody else does', () => {
  for (const who of [0, 1]) for (const cash of [-99000, -100500]) {
    const g = new Real(3, { year: 1950, rivals: 1 });
    for (const c of g.companies) c.cash = 1e6;
    const lines = [], build = co => g.as(co, () => {
      const l = coalLine(g);
      if (!l || l.line.error) return null;
      const span = Array.from({ length: NN }, (_, t) => t).find(t => tx(t) > 6 && tx(t) < 50 && !g.planUnder(t, t + 3, 1).error);
      g.buildUnder(span, span + 3, 1); g.foundInstitute();
      const r = g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 2, orders: [l.A.id, l.B.id] });
      assert.ok(!r.error, r.error);
      return l;
    });
    lines.push(build(g.companies[1 - who]), build(g.companies[who]));
    assert.ok(lines[0]);
    run(g, 3, checkSafe);
    const co = g.companies[who], other = g.companies[1 - who], count = c => [...g.own].filter(o => o === c.id + 1).length;
    const theirs = [count(other), g.trainsOf(other).length, g.stationsOf(other).length], knew = co.tech.length, had = count(co);
    assert.ok(had > 3);
    co.cash = cash; other.cash = 1e6;
    g.events.length = 0;
    g.newDay();
    assert.deepEqual([count(other), g.trainsOf(other).length, g.stationsOf(other).length], theirs);
    if (cash > -100000) { assert.equal(count(co), had); continue; }
    assert.equal(count(co), 0); assert.equal(g.trainsOf(co).length, 0); assert.equal(g.stationsOf(co).length, 0);
    assert.ok(!g.structures.some(s => s.owner === co.id)); assert.equal(co.institute, null); assert.equal(co.loan, 0);
    assert.ok(co.cash > 1e5); assert.ok(co.tech.length >= knew);
    assert.equal(g.events.some(e => e.type === 'bankrupt'), who === 0);
    if (!who) assert.match(g.undo().error, /Nothing to undo/);
    const again = Real.load(JSON.parse(JSON.stringify(g.save())));
    run(again, 400, checkSafe); // life goes on, over the new year too
    assert.ok(again.trainsOf(again.companies[1 - who]).length);
  }
});

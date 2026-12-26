import test from 'node:test';
import assert from 'node:assert/strict';
import { Game as Real } from '../js/sim/game.js';
import { NN, tx, tz, stepTile } from '../js/sim/grid.js';
import { isWet } from '../js/sim/world.js';
import { coalLine, run, checkSafe } from './helpers.js';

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


import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../js/sim/game.js';
import { generate } from '../js/sim/map/generate.js';
import { N, C, NN, tx, tz } from '../js/sim/map/grid.js';
import { isWet, isFlat, HOUSE, WORKS } from '../js/sim/map/land.js';
import { MAP_CHOICES, WATERS, TERRAIN, mapSettings } from '../js/sim/data/index.js';
import { coalLine, run, checkSafe } from './helpers.js';

const steep = h => { for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) { const i = z * C + x; if ((x < N && Math.abs(h[i] - h[i + 1]) > 1) || (z < N && Math.abs(h[i] - h[i + C]) > 1)) return true; } return false; };
function sound(w, about) {
  assert.equal(w.h.length, C * C, about); assert.equal(w.occ.length, NN, about);
  assert.ok(!steep(w.h), `${about}: a cliff`);
  assert.ok(w.towns.length >= 2, `${about}: ${w.towns.length} towns`);
  assert.deepEqual(w.industries.slice(0, 2).map(i => i.type), ['mine', 'power'], about);
  assert.equal(new Set(w.towns.map(t => t.name)).size, w.towns.length, `${about}: two towns share a name`);
  for (const i of w.industries) for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) { const t = (i.z + z) * N + i.x + x; assert.equal(w.occ[t], WORKS); assert.ok(isFlat(w.h, t) && !isWet(w.h, t), `${about}: ${i.name} on a slope or in water`); }
  for (let t = 0; t < NN; t++) if (w.occ[t] === HOUSE) assert.ok(w.house[t] >= 1 && w.house[t] <= 3 && !isWet(w.h, t), about);
}

test('every choice makes a sound map, at every size', () => {
  for (const size of [64, 128, 192, 256]) for (const [key, , options] of MAP_CHOICES) for (const v of Object.keys(options)) {
    if (size > 128 && key !== 'terrain') continue;
    sound(generate(size + key.length, { size, [key]: v }), `${size} ${key} ${v}`);
  }
  for (const size of [64, 256]) sound(generate(3, { size, terrain: 'alpine', water: 'islands', towns: 'many', industry: 'many', woods: 'many' }), `${size} everything at once`);
});

test('the choices do what they say', () => {
  const made = o => [1, 2, 3].map(s => generate(s * 17, { size: 128, ...o })), mean = (l, f) => l.reduce((n, w) => n + f(w), 0) / l.length;
  const wet = w => w.h.reduce((n, v) => n + (v === 0), 0) / w.h.length, high = w => w.h.reduce((n, v) => n + v, 0) / w.h.length, wood = w => w.trees.reduce((n, v) => n + (v > 1), 0);
  const rises = (key, values, f) => { const l = values.map(v => mean(made({ [key]: v }), f)); l.forEach((v, i) => i && assert.ok(v > l[i - 1], `${key}: ${values[i]} (${v}) is not above ${values[i - 1]} (${l[i - 1]})`)); };
  rises('water', Object.keys(WATERS), wet);
  rises('terrain', Object.keys(TERRAIN), high);
  rises('towns', ['few', 'normal', 'many'], w => w.towns.length);
  rises('industry', ['few', 'normal', 'many'], w => w.industries.length);
  rises('woods', ['few', 'normal', 'many'], wood);
  assert.ok(mean(made({ size: 192 }), w => w.towns.length) > mean(made({}), w => w.towns.length));
});

test('the same number and choices always give the same map, and nonsense falls back to normal', () => {
  const o = { size: 128, terrain: 'alpine' };
  assert.deepEqual(generate(5, o), generate(5, o));
  assert.deepEqual(mapSettings({ size: 9999, terrain: '__proto__', water: 'constructor', towns: 7 }), mapSettings());
});

test('trains run safely on large and mountainous maps, whatever other map was looked at in between', () => {
  for (const map of [{ size: 128, terrain: 'alpine' }, { size: 256, water: 'lakes' }]) {
    let done = false;
    for (let s = 1; s < 8 && !done; s++) {
      const g = new Game(s, { year: 1950, rivals: 2, map }); g.co.cash = 1e7;
      const l = coalLine(g);
      if (!l || l.line.error) continue;
      assert.ok(!g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 3, orders: [l.A.id, l.B.id] }).error);
      generate(1, { size: 64 }); // as the map screen does
      run(g, 300, checkSafe);
      assert.equal(N, map.size);
      assert.ok(g.carried.coal > 0, `nothing carried on ${JSON.stringify(map)}`);
      done = true;
    }
    assert.ok(done);
  }
});

test('rivals find work on a large map', () => {
  const g = new Game(5, { year: 1950, rivals: 5, map: { size: 128 } });
  run(g, 365 * 3);
  assert.ok(g.companies.slice(1).filter(c => g.trainsOf(c).length).length >= 4);
  for (const s of g.stations) for (const t of s.tiles) assert.ok(tx(t) < N && tz(t) < N);
});

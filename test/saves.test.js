import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../js/sim/game.js';
import { pack, unpack } from '../js/sim/save.js';
import { coalLine, run } from './helpers.js';

const played = (map, days = 200) => {
  const g = new Game(4, { year: 1950, rivals: 3, map }); g.co.cash = 1e6;
  const l = coalLine(g);
  if (l && !l.line.error) g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 3, orders: [l.A.id, l.B.id] });
  run(g, days);
  return g;
};
const through = g => JSON.parse(JSON.stringify(g.save()));

test('bytes pack into text and back', () => {
  for (const list of [[], [0], [0, 0, 0, 3, 3, 1], Array.from({ length: 5000 }, (_, i) => (i * 7919) % 17)]) assert.deepEqual([...unpack(pack(Uint8Array.from(list)), list.length)], list);
  assert.throws(() => unpack('A9', 4)); assert.throws(() => unpack('A3', 4));
});

test('a saved game carries on exactly as if it had never been put away', () => {
  for (const map of [undefined, { size: 128, terrain: 'hilly' }]) {
    const g = played(map), h = Game.load(through(g));
    assert.deepEqual(through(h), through(g));
    run(g, 60); run(h, 60);
    assert.deepEqual(through(h), through(g));
  }
});

test('even a huge map fits in the browser’s storage many times over', () => {
  const size = JSON.stringify(played({ size: 256, towns: 'many' }, 30).save()).length;
  assert.ok(size < 700000, `${size} characters`);
});

test('damaged or doctored saves are refused, not half loaded', () => {
  const good = through(played());
  assert.ok(Game.load(structuredClone(good)));
  const spoil = [
    d => { d.companies[0].color = 'red" onload="alert(1)'; },
    d => { d.companies[0].name = 'x'.repeat(5000); },
    d => { d.trains[0].loco = '__proto__'; },
    d => { d.trains[0].cargo = 'constructor'; },
    d => { d.trains[0].id = '1"><img src=x onerror=alert(1)>'; },
    d => { d.trains[0].orders = [999999]; },
    d => { d.trains[0].route = [1e9]; },
    d => { d.stations[0].tiles = [-5]; },
    d => { d.stations[1].id = d.stations[0].id; },
    d => { d.world.size = 5000; },
    d => { d.world.h = 'A99999999999'; },
    d => { d.world.occ = d.world.occ.slice(0, 40); },
    d => { d.world.industries[0].type = 'toString'; },
    d => { d.rails = [1e12, 3]; },
    d => { d.day = 1e300; },
    d => { d.companies[0].cash = 'lots'; },
    d => { d.companies[0].tech = ['nonsense']; },
    d => { delete d.companies; },
    d => { d.structures = [{ id: 1e6, kind: 'bridge', type: 99, d: 0, axis: 0, owner: 0, tiles: [], heights: [] }]; },
  ];
  for (const f of spoil) { const d = structuredClone(good); f(d); assert.throws(() => Game.load(d), Error, f.toString()); }
  for (const junk of [null, undefined, 7, 'x', [], {}, { version: 99 }]) assert.equal(Game.load(junk), null);
  assert.equal({}.loco, undefined);
});

test('a save that escaped its text is only ever shown as text', async () => {
  globalThis.document = { getElementById: () => null };
  const { esc } = await import('../js/ui/format.js');
  delete globalThis.document;
  assert.equal(esc('<img src=x onerror="a">\'&'), '&#60;img src=x onerror=&#34;a&#34;&#62;&#39;&#38;');
});

test('saves from the time when every map was 64 tiles wide still open', () => {
  const g = played(), now = through(g), old = { ...now, version: 2, rails: [], world: { ...now.world, h: [...g.world.h], occ: [...g.world.occ], house: [...g.world.house], trees: [...g.world.trees] } };
  delete old.world.size; delete old.world.settings;
  g.track.forEach((m, t) => { for (let p = 0; p < 6; p++) if (m >> p & 1) old.rails.push(t, p, g.own[t * 6 + p]); });
  assert.deepEqual(through(Game.load(old)), now);
});

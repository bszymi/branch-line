import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layout, CARD } from '../js/ui/tree.js';
import { TECH, ERAS } from '../js/sim/data/index.js';

test('the tree has a place for everything, with clear lines from left to right', () => {
  const { cards, lines, eras, width, height } = layout(), all = Object.entries(cards);
  assert.equal(all.length, Object.keys(TECH).length);
  for (const [i, a] of all) for (const [j, b] of all) if (i < j) assert.ok(Math.abs(a.x - b.x) >= CARD.w || Math.abs(a.y - b.y) >= CARD.h, `${i} covers ${j}`);
  for (const t of Object.values(TECH)) for (const n of t.needs) assert.ok(cards[n].x < cards[t.id].x, `${n} should stand before ${t.id}`);
  for (const l of lines) for (let k = 1; k < l.points.length; k++) {
    const [[x0, y0], [x1, y1]] = [l.points[k - 1], l.points[k]];
    for (const [id, c] of all) {
      const over = Math.max(x0, x1) > c.x + 1 && Math.min(x0, x1) < c.x + CARD.w - 1 && Math.max(y0, y1) > c.y + 1 && Math.min(y0, y1) < c.y + CARD.h - 1;
      assert.ok(!over, `the line from ${l.from} to ${l.to} runs behind ${id}`);
    }
  }
  assert.equal(eras.length, ERAS.length);
  console.log(`${width} x ${height}, ${lines.length} lines, columns ${eras.map(e => e.to - e.from + 1)}`);
});

test('every technology has a picture', () => {
  const source = readFileSync(new URL('../js/view/pictures.js', import.meta.url), 'utf8');
  const has = id => /^(engine|tunnel):/.test(id) || source.includes(`\n  ${id.includes(':') ? `'${id}'` : id}(s`);
  assert.deepEqual(Object.keys(TECH).filter(id => !has(id)), []);
});

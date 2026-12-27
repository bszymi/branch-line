import test from 'node:test';
import assert from 'node:assert/strict';
import { edgePush, leftBy } from '../js/app/edges.js';

test('the map is pushed only near the edges, harder the closer the mouse is', () => {
  const at = (x, y) => edgePush(x, y, 1400, 900, 56);
  assert.deepEqual([at(700, 450).x + 0, at(700, 450).y + 0], [0, 0]);
  assert.ok(at(0, 450).x === -1 && at(1399, 450).x === 1 && at(700, 899).y === 1 && at(700, 56).y === -1);
  assert.ok(at(700, 20).y === -1, 'over the bar at the top');
  assert.ok(at(30, 450).x < 0 && at(30, 450).x > at(5, 450).x);
  assert.ok(at(3, 895).x < 0 && at(3, 895).y > 0, 'corners go both ways');
  const phone = edgePush(187, 400, 375, 800, 56);
  assert.deepEqual([phone.x + 0, phone.y + 0], [0, 0]);
});

test('a mouse that slips out of the game keeps pushing the way it left', () => {
  const out = (x, y) => { const p = leftBy(x, y, 1300, 760); return edgePush(p.x, p.y, 1300, 760, 56); };
  assert.equal(out(1390, 400).x, 1); assert.equal(out(-20, 400).x, -1);
  assert.equal(out(600, -40).y, -1); assert.equal(out(600, 800).y, 1);
  assert.equal(out(1290, 400).x, 1); assert.equal(out(600, 750).y, 1); // reported from just inside
  assert.ok(out(1390, 800).x === 1 && out(1390, 800).y === 1);
});

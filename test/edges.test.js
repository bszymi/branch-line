import test from 'node:test';
import assert from 'node:assert/strict';
import { edgePush } from '../js/edges.js';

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

// Bridges and tunnels.
import { tidy, top } from './pieces.js';
import { NN, UNDER, OVER, groundOf, opp, NS, EW, tx, tz, neighbour } from '../map/grid.js';
import { FREE, ROAD, edgeHeight, isWet, lowest } from '../map/land.js';
import { COST, BRIDGES, TUNNELS } from '../data/index.js';

function straight(a, b) { // tiles from a to b along the longer direction
  const dx = tx(b) - tx(a), dz = tz(b) - tz(a), axis = Math.abs(dx) > Math.abs(dz) ? EW : NS;
  const d = axis === EW ? (dx >= 0 ? 1 : 3) : (dz >= 0 ? 2 : 0), n = Math.max(Math.abs(dx), Math.abs(dz)) + 1;
  const tiles = [a];
  while (tiles.length < n) tiles.push(neighbour(tiles.at(-1), d));
  return { tiles, axis, d };
}
const structure = (kind, layer, type, tiles, axis, d, heights) => ({ kind, type, axis, d, heights, ground: tiles, tiles: tiles.map(t => t + layer * NN), fresh: tiles.map(t => [t + layer * NN, axis]) });

// A straight bridge. It climbs as needed to clear track, roads and rising ground.
export function planBridge(g, a, b, type) {
  const { tiles, axis, d } = straight(groundOf(a), groundOf(b)), h = g.world.h, n = tiles.length, B = BRIDGES[type];
  const start = edgeHeight(h, tiles[0], opp(d)), end = edgeHeight(h, tiles[n - 1], d);
  const least = new Array(n + 1).fill(1);
  least[0] = start; least[n] = end;
  let error = null, gap = false;
  tiles.forEach((t, i) => {
    if (g.track[t + OVER * NN]) error ??= 'Another bridge is in the way';
    const occ = g.world.occ[t];
    if (occ !== FREE && occ !== ROAD) error ??= 'Bridges cannot pass over buildings';
    const need = top(g, t) + (g.track[t] || g.mouth[t + UNDER * NN] ? 2 : occ === ROAD ? 1 : 0);
    if (i > 0) least[i] = Math.max(least[i], need);
    if (i < n - 1) least[i + 1] = Math.max(least[i + 1], need);
    if ((g.track[t] || g.shade[t]) && (i === 0 || i === n - 1)) error ??= 'Leave room for the ends of the bridge';
  });
  const crest = Math.max(...least);
  const heights = least.map((_, i) => Math.min(crest, start + i, end + n - i));
  const plan = { ...structure('bridge', OVER, type, tiles, axis, d, heights), bridge: type };
  tiles.forEach((t, i) => { if (isWet(h, t) || Math.min(heights[i], heights[i + 1]) - top(g, t) >= 0.5) gap = true; });
  plan.cost = tidy(g, tiles.reduce((c, t, i) => c + COST.track + B.cost * g.co.level.bridgeCost * (1 + 0.15 * Math.max(0, (heights[i] + heights[i + 1]) / 2 - top(g, t) - 1)) + (g.world.trees[t] ? COST.trees : 0), 0));
  if (n < 2) error = 'Drag to the far side';
  else if (heights.some((v, i) => v < least[i])) error ??= 'Make it longer, so it has room to climb';
  else if (!gap) error ??= 'There is nothing to cross here';
  if (n > B.span) error ??= `A ${B.name.toLowerCase()} can be ${B.span} tiles long, not ${n}`;
  if (plan.cost > g.cash) error ??= 'Not enough money';
  if (error) plan.error = error;
  return plan;
}

// A tunnel dug straight down and up again, to pass under lines, buildings or water on level ground.
export function planUnder(g, a, b, type) {
  const { tiles, axis, d } = straight(groundOf(a), groundOf(b)), h = g.world.h, n = tiles.length;
  if (type < 0) return { error: 'Your institute has to learn tunnelling first', cost: 0, fresh: [], tiles: [], ground: tiles };
  const T = TUNNELS[type], start = edgeHeight(h, tiles[0], opp(d)), end = edgeHeight(h, tiles[n - 1], d);
  const floorAt = tiles.map(t => lowest(h, t));
  const most = Array.from({ length: n + 1 }, (_, i) => (i === 0 ? start : i === n ? end : Math.min(i > 1 ? floorAt[i - 1] : 99, i < n - 1 ? floorAt[i] : 99) - 1)); // a level of earth above it
  const floor = Math.min(...most), heights = most.map((_, i) => Math.max(floor, start - i, end - n + i));
  const plan = { ...structure('tunnel', UNDER, type, tiles, axis, d, heights), cost: tidy(g, n * (T.cost * g.co.level.tunnelCost + COST.track)) };
  const mouths = [tiles[0], tiles[n - 1]];
  if (n < 3) plan.error = 'Drag at least three tiles';
  else if (mouths.some(t => g.world.occ[t] !== FREE || g.track[t] || g.shade[t])) plan.error = 'Something is in the way at the entrance';
  else if (mouths.some(t => isWet(h, t))) plan.error = 'The entrances need dry land';
  else if (tiles.some(t => g.track[t + UNDER * NN])) plan.error = 'Another tunnel is in the way';
  else if (heights.some((v, i) => v > most[i])) plan.error = 'Make it longer, so it has room to go down';
  else if (n > T.span) plan.error = `A ${T.name.toLowerCase()} can be ${T.span} tiles long, not ${n}`;
  else if (plan.cost > g.cash) plan.error = 'Not enough money';
  return plan;
}

// Point at a hillside: the tunnel runs straight in and comes out where the ground falls again.
export function planTunnel(g, t, type, prefer) {
  t = groundOf(t);
  if (type < 0) return { error: 'Your institute has to learn tunnelling first', cost: 0, fresh: [], tiles: [], ground: [t] };
  const h = g.world.h, T = TUNNELS[type];
  const ways = [0, 1, 2, 3].filter(d => edgeHeight(h, t, d) - edgeHeight(h, t, opp(d)) >= 0.5 && !isWet(h, t));
  if (prefer !== undefined) ways.sort((a, b) => (b === prefer) - (a === prefer));
  let fallback = null;
  for (const d of ways) {
    const start = edgeHeight(h, t, opp(d)), tiles = [t];
    let end = null;
    for (let u = neighbour(t, d); u >= 0 && tiles.length < 64; u = neighbour(u, d)) {
      tiles.push(u);
      if (edgeHeight(h, u, d) <= start) { end = edgeHeight(h, u, d); break; }
    }
    const n = tiles.length, last = tiles[n - 1], axis = d & 1 ? EW : NS;
    const plan = { ...structure('tunnel', UNDER, type, tiles, axis, d, []), cost: tidy(g, n * (T.cost * g.co.level.tunnelCost + COST.track)) };
    if (end === null || isWet(h, last)) { plan.error = 'The hill does not come down on the other side'; plan.fresh = []; plan.tiles = []; plan.ground = [t]; plan.cost = 0; }
    else {
      plan.heights = Array.from({ length: n + 1 }, (_, i) => start + (end - start) * i / n);
      if (tiles.some(u => g.track[u + UNDER * NN])) plan.error = 'Another tunnel is in the way';
      else if ([t, last].some(u => g.world.occ[u] !== FREE || g.track[u] || g.shade[u])) plan.error = 'Something is in the way at the entrance';
      else if (n > T.span) plan.error = `A ${T.name.toLowerCase()} can be ${T.span} tiles long, not ${n}`;
      else if (plan.cost > g.cash) plan.error = 'Not enough money';
      else return plan;
    }
    if (!fallback || (fallback.cost === 0 && plan.cost)) fallback = plan;
  }
  return fallback ?? { error: 'Point at the foot of a hill', cost: 0, fresh: [], tiles: [], ground: [t] };
}

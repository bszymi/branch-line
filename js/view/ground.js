// The shape of the ground in world units. Trains, buildings and the camera all ask here.
import { N, C } from '../sim/map/grid.js';
import { wildHeight } from '../sim/map/generate.js';

export const LH = 0.32; // world height of one level
export const WATER = 0.6 * LH;
export const OUT = 48; // tiles of country drawn beyond each edge of the map
const yOf = v => (v < 1 ? -0.12 + (LH + 0.12) * v : v * LH);
const ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

// Each tile is a fan of four triangles about its centre.
export function groundAt(h, x, z) {
  const i = Math.min(N - 1, Math.max(0, Math.floor(x))), j = Math.min(N - 1, Math.max(0, Math.floor(z))), k = j * C + i;
  const a = yOf(h[k]), b = yOf(h[k + 1]), c = yOf(h[k + C + 1]), d = yOf(h[k + C]), m = (a + b + c + d) / 4, u = x - i - 0.5, v = z - j - 0.5;
  let p, q, far, side;
  if (Math.abs(u) > Math.abs(v)) { side = v; far = Math.abs(u); if (u > 0) { p = b; q = c; } else { p = a; q = d; } }
  else { side = u; far = Math.abs(v); if (v > 0) { p = d; q = c; } else { p = a; q = b; } }
  return m + ((p + q) / 2 - m) * far * 2 + (q - p) * side;
}
// Height at a corner of the grid, on the map or in the country around it.
export function cornerY(world, x, z) {
  const i = Math.min(N, Math.max(0, x)), j = Math.min(N, Math.max(0, z)), edge = world.h[j * C + i];
  if (i === x && j === z) return yOf(edge);
  const t = ease(Math.max(Math.abs(x - i), Math.abs(z - j)) / 8);
  return yOf(edge + (wildHeight(x, z, world.seed, world.settings) - edge) * t);
}
export function heightAt(world, x, z) {
  if (x >= 0 && z >= 0 && x <= N && z <= N) return groundAt(world.h, x, z);
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
  return (cornerY(world, i, j) * (1 - u) + cornerY(world, i + 1, j) * u) * (1 - v) + (cornerY(world, i, j + 1) * (1 - u) + cornerY(world, i + 1, j + 1) * u) * v;
}
// Where a ray from the eye meets the map: a tile number, or -1. It walks along until it is below the ground.
export function tileUnder(world, ray) {
  const { origin: o, direction: d } = ray, top = 5.6;
  if (d.y >= -1e-4) return -1;
  let s = Math.max(0, (top - o.y) / d.y), low = s;
  const end = (-0.4 - o.y) / d.y, inside = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
  const above = t => { const x = o.x + d.x * t, z = o.z + d.z * t; return !inside(x, z) || o.y + d.y * t > Math.max(WATER, groundAt(world.h, x, z)); };
  const stride = Math.min(0.25, 0.12 / -d.y);
  while (s < end && above(s)) { low = s; s += stride; }
  if (s >= end) { s = end; if (above(s)) return -1; }
  for (let k = 0; k < 8; k++) { const m = (low + s) / 2; above(m) ? low = m : s = m; }
  const x = o.x + d.x * s, z = o.z + d.z * s;
  return inside(x, z) ? Math.floor(z) * N + Math.floor(x) : -1;
}
// The four triangles of a tile, lifted a little, for coloured overlays.
export function drape(soup, h, t, hex, lift = 0.03) {
  const x = t % N, z = Math.floor(t / N) % N, y = (u, v) => Math.max(WATER, groundAt(h, x + u, z + v)) + lift;
  const p = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => [x + u, y(u, v), z + v]), m = [x + 0.5, y(0.5, 0.5), z + 0.5];
  for (let i = 0; i < 4; i++) soup.tri(p[(i + 1) % 4], p[i], m, hex);
}

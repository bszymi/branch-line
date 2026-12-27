// Smooth random hills, the same for the same seed.
import { hash } from './grid.js';

export function noise(x, z, seed) {
  const x0 = Math.floor(x), z0 = Math.floor(z), f = x - x0, g = z - z0;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const a = hash(x0, z0, seed), b = hash(x0 + 1, z0, seed), c = hash(x0, z0 + 1, seed), d = hash(x0 + 1, z0 + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, z, seed) =>
  noise(x, z, seed) * 0.55 + noise(x * 2.1, z * 2.1, seed + 1) * 0.3 + noise(x * 4.3, z * 4.3, seed + 2) * 0.15;

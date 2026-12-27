// A flat picture of a map, for the small map and for choosing a new one. Works for any world, not only the one in play.
import { WORKS, ROAD, HOUSE, LAB } from '../sim/map/land.js';
import { hash } from '../sim/map/grid.js';

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const SEA = ['#6fb3b8', '#3f8ea1', '#2f7690'].map(rgb), LOW = rgb('#9dbb5e'), HIGH = rgb('#a89468'), PEAK = rgb('#f4f6f8'), WOOD = rgb('#4f7a3a'), FIELD = ['#d9c26a', '#c3cc72', '#b5a075', '#aac465'].map(rgb), STREET = rgb('#d8cfc0');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// px: dots to a tile.
export function paintLand(world, canvas, px) {
  const n = world.size, c = n + 1, { h, occ, trees, seed } = world, size = n * px;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(size, size), top = Math.max(7, ...h);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + 0.5) / px, v = (y + 0.5) / px, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * c + i, t = j * n + i;
    const a = h[k], b = h[k + 1], d = h[k + c], e = h[k + c + 1], y0 = (a * (1 - f) + b * f) * (1 - g) + (d * (1 - f) + e * f) * g;
    let col;
    if (y0 < 0.6) { let land = 0; for (const o of [-3 * c, 3 * c, -3, 3]) if (h[k + o] > 0) land++; col = SEA[land > 1 ? 0 : land ? 1 : 2]; }
    else {
      col = mix(LOW, HIGH, Math.min(1, Math.max(0, (y0 - 1.5) / (top - 1))));
      if (y0 > 10.5) col = PEAK;
      else if (trees[t] > 1) col = mix(WOOD, col, 0.12);
      else if (y0 < 4 && a === b && b === d && d === e && hash(Math.floor((i + (Math.floor(j / 4) & 1) * 2) / 5), Math.floor(j / 4), seed) < 0.4) col = FIELD[Math.floor(hash(Math.floor(i / 5), Math.floor(j / 4), seed + 3) * 4)];
      if (occ[t] === ROAD || occ[t] === HOUSE || occ[t] === LAB) col = STREET;
      if (occ[t] === WORKS) col = [176, 160, 136];
      const slope = ((b + e) - (a + d)) * 0.5 + ((d + e) - (a + b)) * 0.5; // light from the north-west
      col = mix(col, slope > 0 ? [20, 30, 40] : [255, 255, 235], Math.min(0.32, Math.abs(slope) * 0.14));
    }
    const o = (y * size + x) * 4;
    img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return ctx;
}
// Towns as white rings, sized by how big they are, and industries as crimson squares.
export function paintPlaces(ctx, world, scale, big = 1) {
  const n = world.size;
  ctx.lineWidth = 1.6 * big;
  for (const i of world.industries) { const s = 5.5 * big; ctx.fillStyle = '#8c1d33'; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.rect((i.x + 1.5) * scale - s / 2, (i.z + 1.5) * scale - s / 2, s, s); ctx.fill(); ctx.stroke(); }
  for (const t of world.towns) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2a1318'; ctx.beginPath(); ctx.arc((t.tile % n + 0.5) * scale, (Math.floor(t.tile / n) + 0.5) * scale, (t.reach ? 5.4 : 3.6) * big, 0, 7); ctx.fill(); ctx.stroke(); }
}

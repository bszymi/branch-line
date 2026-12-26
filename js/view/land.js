// Terrain, water, and the wooden baseboard the whole layout stands on.
import * as THREE from 'three';
import { N, tx, tz, hash } from '../sim/grid.js';
import { corners, corner, isWet, isFlat, fbm, ROAD } from '../sim/world.js';
import { Soup, solid } from './kit.js';

export const LH = 0.32; // world height of one level
export const WATER = 0.6 * LH;
const yOf = v => (v === 0 ? -0.12 : v * LH);

export function groundAt(h, x, z) {
  const i = Math.min(N - 1, Math.max(0, Math.floor(x))), j = Math.min(N - 1, Math.max(0, Math.floor(z)));
  const c = corners(h, j * N + i).map(yOf), m = (c[0] + c[1] + c[2] + c[3]) / 4;
  const u = x - i - 0.5, v = z - j - 0.5;
  // Each tile is a fan of four triangles about its centre.
  const [p, q, d, s] = Math.abs(u) > Math.abs(v)
    ? (u > 0 ? [c[1], c[2], u, v] : [c[0], c[3], -u, v])
    : (v > 0 ? [c[3], c[2], v, u] : [c[0], c[1], -v, u]);
  return m + ((p + q) / 2 - m) * d * 2 + (q - p) * s;
}

// The four triangles of a tile, lifted a little, for overlays.
export function drape(soup, h, t, hex, lift = 0.03, inset = 0) {
  const x = tx(t), z = tz(t), a = inset, b = 1 - inset;
  const p = [[a, a], [b, a], [b, b], [a, b]].map(([u, v]) => [x + u, Math.max(WATER, groundAt(h, x + u, z + v)) + lift, z + v]);
  const m = [x + 0.5, Math.max(WATER, groundAt(h, x + 0.5, z + 0.5)) + lift, z + 0.5];
  for (let i = 0; i < 4; i++) soup.tri(p[(i + 1) % 4], p[i], m, hex);
}

const GRASS = ['#86ad4b', '#7ca548', '#90b554', '#749c45'];
const FIELD = ['#d9bd5b', '#b9c25a', '#a3b850', '#c79f56', '#94b556'];

function tileColour(w, t) {
  const x = tx(t), z = tz(t), c = corners(w.h, t), hi = Math.max(...c);
  if (isWet(w.h, t)) return hi === 0 ? '#5f8a80' : '#e2cd93';
  if (w.occ[t] === 3) return '#a89a80';
  if (w.occ[t] === ROAD || w.occ[t] === 1) return '#9db56a';
  const fx = Math.floor(x / 4), fz = Math.floor(z / 3);
  if (isFlat(w.h, t) && hi < 4 && hash(fx, fz, w.seed) < 0.3) return FIELD[Math.floor(hash(fx, fz, w.seed + 5) * FIELD.length)];
  if (hi >= 6) return hash(x, z, 4) < 0.5 ? '#a29a72' : '#978f6d';
  if (hi >= 5) return '#93a55a';
  return GRASS[Math.floor(fbm(x / 5, z / 5, w.seed + 200) * 3.99)];
}

export function buildLand(world) {
  const group = new THREE.Group(), { h } = world;
  const top = new Soup();
  for (let t = 0; t < N * N; t++) {
    const x = tx(t), z = tz(t), c = corners(h, t).map(yOf), m = (c[0] + c[1] + c[2] + c[3]) / 4;
    const p = [[x, c[0], z], [x + 1, c[1], z], [x + 1, c[2], z + 1], [x, c[3], z + 1]], mid = [x + 0.5, m, z + 0.5];
    const hex = tileColour(world, t);
    for (let i = 0; i < 4; i++) top.tri(p[(i + 1) % 4], p[i], mid, hex);
  }
  // A touch of light and dark from tile to tile stops large areas looking flat.
  for (let i = 0; i < top.c.length; i += 9) {
    const tile = Math.floor(i / 36), k = 0.94 + hash(tx(tile), tz(tile), 3) * 0.1 + (i % 36 === 0 ? 0.015 : 0);
    for (let j = 0; j < 9; j++) top.c[i + j] *= k;
  }
  const land = solid(top);
  land.castShadow = true;
  group.add(land);

  const base = -1.1, side = new Soup();
  const wall = (x0, z0, x1, z1) => {
    const y0 = yOf(h[corner(x0, z0)]), y1 = yOf(h[corner(x1, z1)]);
    const mid0 = Math.min(y0, -0.05) * 0.5 - 0.3, mid1 = Math.min(y1, -0.05) * 0.5 - 0.3;
    side.quad([x0, y0, z0], [x0, mid0, z0], [x1, mid1, z1], [x1, y1, z1], '#a5794e');
    side.quad([x0, mid0, z0], [x0, base, z0], [x1, base, z1], [x1, mid1, z1], '#7e5a3c');
  };
  for (let i = 0; i < N; i++) { wall(i, N, i + 1, N); wall(i + 1, 0, i, 0); wall(0, i, 0, i + 1); wall(N, i + 1, N, i); }
  const frame = 0.9;
  side.box(N / 2, base - 0.7, N / 2, N + frame * 2, 0.75, N + frame * 2, '#5b2f24');
  side.box(N / 2, base + 0.04, N / 2, N + frame, 0.06, N + frame, '#8a4a35');
  group.add(solid(side));

  const water = new THREE.Mesh(
    new THREE.BoxGeometry(N - 0.02, WATER + 0.5, N - 0.02),
    new THREE.MeshStandardMaterial({ color: '#3f9fb0', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.8 }),
  );
  water.position.set(N / 2, (WATER - 0.5) / 2, N / 2);
  water.receiveShadow = true;
  group.add(water);

  const table = new THREE.Mesh(new THREE.CircleGeometry(400, 48), new THREE.ShadowMaterial({ opacity: 0.2 }));
  table.rotation.x = -Math.PI / 2;
  table.position.set(N / 2, base - 0.71, N / 2);
  table.receiveShadow = true;
  group.add(table);
  return { group, land, water };
}

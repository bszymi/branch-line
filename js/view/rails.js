// Track, bridge and tunnel geometry. Trains ask the same curve where they are, so they always sit on the rails.
import * as THREE from '../../vendor/three/three.module.js';
import { NN, NS, EW, PIECES, DX, DZ, opp, tx, tz, layerOf, stepTile, stepIn, stepOut } from '../sim/map/grid.js';
import { BRIDGES, TUNNELS } from '../sim/data/index.js';
import { Soup } from './kit.js';
import { LH, groundAt } from './ground.js';
import { portal } from './models/railway.js';
import { isWet } from '../sim/map/land.js';

const LIFT = 0.02;
export const RAIL_TOP = 0.1;

export class Shape {
  // extra: [tile, piece] not yet built, for previews.
  constructor(game, extra = []) {
    this.g = game;
    this.mask = game.track;
    if (extra.length) { this.mask = game.track.slice(); for (const [t, p] of extra) this.mask[t] |= 1 << p; }
    this.cache = new Map();
  }
  // Direction of the rails where they cross edge d of tile t, pointing out of the tile.
  // One shared direction per crossing makes curves and points meet smoothly.
  heading(t, d) {
    const key = t * 4 + d;
    let r = this.cache.get(key);
    if (r) return r;
    const n = this.g.next(t, d);
    let x = 0, z = 0, count = 0, straight = false, rigid = t >= NN || n >= NN;
    const look = (tile, edge, sign) => {
      if (tile < 0) return;
      for (let p = 0; p < 6; p++) {
        if (!(this.mask[tile] >> p & 1)) continue;
        const [a, b] = PIECES[p];
        if (a !== edge && b !== edge) continue;
        const o = a === edge ? b : a, vx = DX[edge] - DX[o], vz = DZ[edge] - DZ[o], l = Math.hypot(vx, vz);
        x += sign * vx / l; z += sign * vz / l; count++;
        if (p === NS || p === EW) { straight = true; if (this.g.stationAt[tile] >= 0) rigid = true; }
      }
    };
    look(t, d, 1); look(n, opp(d), -1);
    const l = Math.hypot(x, z);
    r = rigid || (straight && count > 2) || l < 0.1 ? { x: DX[d], z: DZ[d] } : { x: x / l, z: z / l };
    this.cache.set(key, r);
    return r;
  }
  // Point and forward direction at fraction f along the piece from edge a to edge b.
  at(t, a, b, f, out = {}, rise) {
    const cx = tx(t) + 0.5, cz = tz(t) + 0.5;
    const x0 = cx + DX[a] / 2, z0 = cz + DZ[a] / 2, x1 = cx + DX[b] / 2, z1 = cz + DZ[b] / 2;
    const A = this.heading(t, a), B = this.heading(t, b), L = Math.hypot(x1 - x0, z1 - z0);
    const ax = -A.x * L, az = -A.z * L, bx = B.x * L, bz = B.z * L;
    const f2 = f * f, f3 = f2 * f;
    const h0 = 2 * f3 - 3 * f2 + 1, h1 = f3 - 2 * f2 + f, h2 = 3 * f2 - 2 * f3, h3 = f3 - f2;
    out.x = h0 * x0 + h1 * ax + h2 * x1 + h3 * bx;
    out.z = h0 * z0 + h1 * az + h2 * z1 + h3 * bz;
    const d0 = 6 * f2 - 6 * f, d1 = 3 * f2 - 4 * f + 1, d3 = 3 * f2 - 2 * f;
    const dx = d0 * (x0 - x1) + d1 * ax + d3 * bx, dz = d0 * (z0 - z1) + d1 * az + d3 * bz, dl = Math.hypot(dx, dz) || 1;
    out.rx = -dz / dl; out.rz = dx / dl; // unit vector to the right
    const ya = rise ? rise[0] : this.g.height(t, a), yb = rise ? rise[1] : this.g.height(t, b);
    out.y = ((1 - f) * ya + f * yb) * LH + LIFT;
    out.tile = t;
    return out;
  }
  onStep(s, f, out) { return this.at(stepTile(s), stepIn(s), stepOut(s), f, out); }
}

const BALLAST = [[-0.36, -0.16], [-0.34, -0.018], [-0.18, 0.035], [0.18, 0.035], [0.34, -0.018], [0.36, -0.16]];
const slab = (w, top, bottom) => [[-w, bottom], [-w, top], [w, top], [w, bottom], [-w, bottom]];
const kerb = (x, w, top, bottom) => [[x - w, bottom], [x - w, top], [x + w, top], [x + w, bottom], [x - w, bottom]];
const rail = o => [[o - 0.013, 0.06], [o - 0.013, RAIL_TOP], [o + 0.013, RAIL_TOP], [o + 0.013, 0.06]];
const yawOf = m => Math.atan2(-m.rz, m.rx);

// Deck and supports of each kind of bridge, for one tile.
function bridge(s, look, frames, mid, ground, tint) {
  const c = hex => tint ?? hex, yaw = yawOf(mid), foot = Math.min(ground, 0) - 0.15, tall = mid.y - 0.1 - foot;
  const off = (f, o, h) => [f.x + f.rx * o, f.y + h, f.z + f.rz * o];
  const strut = (a, b, w, hex) => { // a square bar between two points
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    const g = new THREE.BoxGeometry(w, l, w).applyQuaternion(q);
    s.add(g, c(hex), ...A.add(B).multiplyScalar(0.5).toArray());
  };
  if (look === 'timber') {
    s.sweep(frames, slab(0.22, 0.035, -0.02), c('#7a5a3c'));
    for (const o of [-0.21, 0.21]) s.sweep(frames, kerb(o, 0.012, 0.12, 0.09), c('#8d6b48'));
    for (const f of [frames[0], mid]) {
      const y = foot - f.y;
      for (const e of [-1, 1]) { strut(off(f, e * 0.14, -0.02), off(f, e * 0.24, y), 0.035, '#6b4d32'); strut(off(f, e * 0.21, 0.02), off(f, e * 0.21, 0.12), 0.018, '#8d6b48'); }
      if (tall > 0.3) { strut(off(f, -0.17, -0.08), off(f, 0.21, y * 0.75), 0.02, '#8d6b48'); strut(off(f, 0.17, -0.08), off(f, -0.21, y * 0.75), 0.02, '#8d6b48'); }
      strut(off(f, -0.23, -0.04), off(f, 0.23, -0.04), 0.03, '#6b4d32');
    }
  } else if (look === 'brick') {
    s.sweep(frames, slab(0.25, 0.035, -0.16), c('#a4533f'));
    for (const o of [-0.25, 0.25]) s.sweep(frames, kerb(o, 0.022, 0.12, -0.03), c('#b8604a'));
    for (const o of [-0.255, 0.255]) s.sweep(frames, kerb(o, 0.028, 0.14, 0.12), c('#d8cbb2'));
    const f = frames[0];
    s.box(f.x, foot, f.z, 0.5, f.y - 0.12 - foot, 0.24, c('#96493a'), yawOf(f)).box(f.x, f.y - 0.2, f.z, 0.54, 0.05, 0.34, c('#d8cbb2'), yawOf(f));
    for (const g of [frames[1], frames.at(-2)]) s.box(g.x, g.y - 0.24, g.z, 0.5, 0.1, 0.16, c('#96493a'), yawOf(g)); // springing of the arch
  } else if (look === 'iron') {
    s.sweep(frames, slab(0.2, 0.035, -0.03), c('#55606b'));
    for (const o of [-0.23, 0.23]) { s.sweep(frames, kerb(o, 0.012, 0.13, -0.08), c('#3f5a52')); s.sweep(frames, kerb(o, 0.026, 0.145, 0.13), c('#4d6d63')); s.sweep(frames, kerb(o, 0.026, -0.08, -0.095), c('#4d6d63')); }
    for (const e of [-1, 1]) { const [x, , z] = off(mid, e * 0.16, 0); s.cyl(x, foot, z, 0.04, 0.034, tall + 0.03, c('#4d6d63'), 8); }
    strut(off(mid, -0.18, -0.09), off(mid, 0.18, -0.09), 0.04, '#3f5a52');
  } else if (look === 'steel') {
    s.sweep(frames, slab(0.24, 0.035, -0.06), c('#5d6f7d'));
    for (const e of [-1, 1]) {
      const o = e * 0.235;
      s.sweep(frames, kerb(o, 0.016, 0.52, 0.485), c('#6d8494'));
      s.sweep(frames, kerb(o, 0.016, 0.07, 0.03), c('#6d8494'));
      const a = frames[0], b = frames.at(-1);
      strut(off(a, o, 0.03), off(a, o, 0.5), 0.026, '#5d7382');
      strut(off(a, o, 0.05), off(mid, o, 0.49), 0.02, '#6d8494');
      strut(off(mid, o, 0.49), off(b, o, 0.05), 0.02, '#6d8494');
      strut(off(mid, o, 0.05), off(mid, o, 0.49), 0.016, '#6d8494');
    }
    strut(off(frames[0], -0.235, 0.5), off(frames[0], 0.235, 0.5), 0.022, '#5d7382');
    if ((tx(mid.tile) + tz(mid.tile)) % 2) s.box(mid.x, foot, mid.z, 0.46, tall + 0.04, 0.16, c('#b3aa9a'), yaw);
  } else {
    s.sweep(frames, [[-0.13, -0.13], [-0.27, -0.02], [-0.27, 0.035], [0.27, 0.035], [0.27, -0.02], [0.13, -0.13], [-0.13, -0.13]], c('#d3d1c9'));
    for (const o of [-0.26, 0.26]) s.sweep(frames, kerb(o, 0.012, 0.1, 0.03), c('#e6e4dc'));
    if ((tx(mid.tile) + tz(mid.tile)) % 2) s.cyl(mid.x, foot, mid.z, 0.09, 0.075, tall, c('#c4c2b9'), 14);
  }
}

// pieces: [tile, piece]. styles and rises override what is built, for previews.
export function trackSoup(shape, pieces, { tint, wired = () => false, look, rises } = {}) {
  const s = new Soup().polish(0.03), { g } = shape, h = g.world.h;
  pieces.forEach(([t, p], n) => {
    const layer = layerOf(t);
    if (layer === 1 && !tint) return; // out of sight; only the mouths are drawn
    const [a, b] = PIECES[p], k = p < 2 ? 4 : 6, frames = [], rise = rises?.[n];
    for (let i = 0; i <= k; i++) frames.push(shape.at(t, a, b, i / k, {}, rise));
    const mid = shape.at(t, a, b, 0.5, {}, rise);
    if (layer === 2 || (!layer && isWet(h, t))) bridge(s, look ?? BRIDGES[Math.max(0, g.span[t] - 1)].look, frames, mid, groundAt(h, mid.x, mid.z), tint);
    else s.sweep(frames, BALLAST, tint ?? '#9a8f7c');
    s.polish(0.4); for (const o of [-0.085, 0.085]) s.sweep(frames, rail(o), tint ?? '#8d9299'); s.polish(0.03);
    const ties = p < 2 ? 7 : 5;
    for (let i = 0; i < ties; i++) {
      const m = shape.at(t, a, b, (i + 0.5) / ties, {}, rise);
      s.box(m.x, m.y + 0.02, m.z, 0.27, 0.04, 0.05, tint ?? '#5a3d2b', yawOf(m));
    }
    if (!tint && wired(t, p)) {
      s.sweep(frames, kerb(0, 0.005, 0.572, 0.562), '#3a3d45');
      if (p < 2 && (tx(t) + tz(t)) % 2 === 0 && !(g.stationAt[t] >= 0)) {
        const x = mid.x + mid.rx * 0.27, z = mid.z + mid.rz * 0.27;
        s.box(x, mid.y - 0.2, z, 0.022, 0.86, 0.022, '#7d8790').box(mid.x + mid.rx * 0.13, mid.y + 0.6, mid.z + mid.rz * 0.13, 0.3, 0.014, 0.014, '#7d8790', yawOf(mid));
      }
    }
  });
  return s;
}
export function portals(s, structure, here = () => true) { // here(tile): whether to draw the end on that tile
  const m = new THREE.Matrix4(), look = TUNNELS[structure.type].look, last = structure.tiles.length - 1;
  const h = structure.heights;
  for (const [t, d, y, dips] of [[structure.tiles[0], structure.d, h[0], h[1] < h[0]], [structure.tiles[last], opp(structure.d), h[last + 1], h[last] < h[last + 1]]]) {
    if (!here(t)) continue;
    m.makeRotationY(Math.atan2(DX[d], DZ[d])).setPosition(tx(t) + 0.5 - DX[d] / 2, y * LH, tz(t) + 0.5 - DZ[d] / 2);
    portal(s, m, look, dips);
  }
}

// Woods, lone trees, hedges, and the trees in the country beyond the map.
import * as THREE from '../../../vendor/three/three.module.js';
import { N, hash, tz } from '../../sim/map/grid.js';
import { FREE, WORKS, isWet, highest } from '../../sim/map/land.js';
import { Chunks } from '../chunks.js';
import { many } from '../kit.js';
import { leafy, evergreen } from '../materials.js';
import { TREES } from '../models/trees.js';
import { groundAt, heightAt, OUT } from '../ground.js';
import { farmed } from './land.js';

const PAINT = { oak: leafy, birch: leafy, bush: leafy, fir: evergreen, pine: evergreen };
const TINTS = ['#ffffff', '#f3ffe0', '#e6f2d2', '#fff6d8', '#dcebd0'];
// Which kind grows where: firs keep to the hills and to their own woods.
const kindAt = (x, z, high, k) => {
  const grove = hash(Math.floor(x / 6), Math.floor(z / 6), 8), dice = hash(Math.floor(x * 9), Math.floor(z * 9), k);
  if (high > 5) return dice < 0.7 ? 'fir' : 'pine';
  return grove < 0.3 ? (dice < 0.8 ? 'fir' : 'birch') : grove < 0.45 ? (dice < 0.6 ? 'pine' : 'oak') : grove < 0.6 ? (dice < 0.55 ? 'birch' : 'oak') : dice < 0.86 ? 'oak' : 'birch';
};

export class Plants {
  constructor(game, land) {
    this.group = new THREE.Group(); this.map = new THREE.Group(); this.group.add(this.map);
    this.pairs = []; // near and far versions of the same trees
    const w = game.world, h = w.h;
    this.chunks = new Chunks(this.map, {
      size: N > 96 ? 32 : 16, rim: 1, stamp: t => w.trees[t] * 8 + (w.occ[t] === FREE ? 0 : w.occ[t] === WORKS ? 1 : 2) + (game.track[t] || game.shade[t] ? 4 : 0) + h[t + tz(t)] * 64,
      build: (x0, z0, x1, z1) => {
        const spots = { oak: [], birch: [], fir: [], pine: [], bush: [] };
        const put = (x, z, kind, size) => spots[kind].push([x, groundAt(h, x, z) - 0.02, z, hash(x * 97 | 0, z * 97 | 0, 3) * 6.3, size, TINTS[Math.floor(hash(x * 31 | 0, z * 31 | 0, 4) * 5)]]);
        const open = (x, z) => { if (x < 0 || z < 0 || x >= N || z >= N) return false; const t = z * N + x; return w.occ[t] === FREE && !w.trees[t] && !game.track[t] && !game.shade[t] && !isWet(h, t) && highest(h, t) < 5; };
        for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
          const t = z * N + x, n = w.trees[t];
          for (let i = 0; i < n + (n > 1 ? 1 : 0); i++) { const u = x + 0.12 + hash(t, i, 1) * 0.76, v = z + 0.12 + hash(t, i, 2) * 0.76; put(u, v, kindAt(u, v, highest(h, t), i), 0.95 + hash(t, i, 5) * 0.75); }
          if (!open(x, z) || !farmed(x, z, w.seed)) continue;
          // Hedges stand where one field meets the next: every fourth row, and every fifth tile along it.
          const row = Math.floor(z / 4), along = (x + (row & 1) * 2) % 5 === 0;
          if (z % 4 === 0) for (let i = 0; i < 4; i++) if (hash(t, i, 31) < 0.62) put(x + i / 4 + hash(t, i, 32) * 0.12, z + hash(t, i, 33) * 0.1, 'bush', 0.6 + hash(t, i, 34) * 0.7);
          if (along) for (let i = 0; i < 4; i++) if (hash(t, i, 41) < 0.62) put(x + hash(t, i, 43) * 0.1, z + i / 4 + hash(t, i, 42) * 0.12, 'bush', 0.6 + hash(t, i, 44) * 0.7);
          if ((z % 4 === 0 || along) && hash(t, 51) < 0.1) put(x + 0.05, z + 0.05, 'oak', 1 + hash(t, 52) * 0.5);
        }
        return this.meshes(spots, (x0 + x1) / 2, (z0 + z1) / 2);
      },
    });
    this.beyond(w, land);
  }
  meshes(spots, x, z) {
    return Object.entries(spots).flatMap(([k, list]) => {
      if (!list.length) return [];
      const near = many(TREES[k].near, PAINT[k], list), far = many(TREES[k].far, PAINT[k], list);
      if (k === 'bush') near.castShadow = far.castShadow = false;
      this.pairs.push({ near, far, x, z });
      return [near, far];
    });
  }
  beyond(w, land) {
    const side = N + OUT * 2, squares = new Map();
    for (let k = 0; k < land.woods.length; k++) {
      const x = k % side - OUT, z = Math.floor(k / side) - OUT;
      if (!land.woods[k] || hash(x, z, 61) > 0.75) continue;
      const key = `${Math.floor((x + OUT) / 32)},${Math.floor((z + OUT) / 32)}`;
      if (!squares.has(key)) squares.set(key, { oak: [], fir: [] });
      for (let i = 0; i < 2; i++) { const u = x + hash(k, i, 62), v = z + hash(k, i, 63); squares.get(key)[hash(Math.floor(u / 7), Math.floor(v / 7), 64) < 0.4 ? 'fir' : 'oak'].push([u, heightAt(w, u, v) - 0.03, v, i * 2, 1.1 + hash(k, i, 65) * 0.8, TINTS[k % 5]]); }
    }
    for (const spots of squares.values()) for (const [k, list] of Object.entries(spots)) if (list.length) { const m = many(TREES[k].far, PAINT[k], list); m.castShadow = false; this.group.add(m); }
  }
  refresh() { this.chunks.refresh(); this.pairs = this.pairs.filter(p => p.near.parent); }
  dispose() { this.chunks.dispose(); for (const m of [...this.group.children]) if (m.isInstancedMesh) m.dispose(); }
}

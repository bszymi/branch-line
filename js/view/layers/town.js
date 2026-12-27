// Houses, streets, industries and research institutes.
import * as THREE from '../../../vendor/three/three.module.js';
import { N, hash, tx, tz } from '../../sim/map/grid.js';
import { HOUSE, ROAD, LAB } from '../../sim/map/land.js';
import { Chunks } from '../chunks.js';
import { Soup, bake, boxed, fuse, many } from '../kit.js';
import { painted } from '../materials.js';
import { HOUSES, hall, lookOf } from '../models/houses.js';
import { institute } from '../models/railway.js';
import { TREES } from '../models/trees.js';
import { works } from '../models/works.js';
import { leafy } from '../materials.js';
import { groundAt } from '../ground.js';

const TINTS = ['#ffffff', '#f4ece0', '#fff7ea', '#e9e6e2', '#ffeedd'];
const REGION = 32, plain = new Map();
let labMesh;

export class Town {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group(); this.homes = new THREE.Group(); this.streets = new THREE.Group(); this.works = new THREE.Group();
    this.group.add(this.homes, this.streets, this.works);
    this.vents = []; this.worksDone = 0; this.pairs = [];
    const w = game.world;
    this.roads = new Chunks(this.streets, { rim: 1, stamp: t => (w.occ[t] === ROAD ? 1 + w.h[t + tz(t)] : 0), build: (...box) => this.pave(...box) });
  }
  y(x, z) { return groundAt(this.game.world.h, x, z); }
  refresh() {
    const { game: g } = this, w = g.world;
    this.roads.refresh();
    this.openWorks();
    const year = g.date.year, era = year < 1950 ? 0 : year < 1972 ? 1 : 2; // newer buildings go up as the years pass
    let sum = era + (g.land ?? 0) * 7;
    for (let t = 0; t < N * N; t++) if (w.occ[t] === HOUSE || w.occ[t] === LAB) sum = Math.imul(sum ^ (t * 4 + w.house[t]), 0x01000193);
    if (sum === this.sum) return;
    this.sum = sum;
    this.clearHomes();
    // One set of buildings for each square of the map, close up and as plain boxes for the distance.
    const squares = new Map(), centres = new Set(w.towns.map(t => t.tile));
    this.pairs = [];
    const put = (t, geometry, material, at) => {
      const key = Math.floor(tx(t) / REGION) * 100 + Math.floor(tz(t) / REGION);
      if (!squares.has(key)) squares.set(key, new Map());
      const s = squares.get(key);
      if (!s.has(geometry)) s.set(geometry, { material, list: [] });
      s.get(geometry).list.push(at);
    };
    for (let t = 0; t < N * N; t++) {
      const occ = w.occ[t], x = tx(t), z = tz(t);
      if (occ === LAB) put(t, labMesh ??= (m => fuse([[m.body, 0], [m.lights, 1]]))(institute()), painted, [x + 0.5, this.y(x + 0.5, z + 0.5), z + 0.5]);
      if (occ === ROAD && hash(x, z, 71) < 0.3) put(t, TREES.oak.near, leafy, [x + 0.24, this.y(x + 0.24, z + 0.24), z + 0.24, t, 0.62]);
      if (occ !== HOUSE) continue;
      const size = w.house[t] - 1, on = (a, b) => w.occ[t + a + b * N] === ROAD;
      // Front doors look at a street.
      const turn = on(0, 1) ? 0 : on(1, 0) ? Math.PI / 2 : on(0, -1) ? Math.PI : on(-1, 0) ? -Math.PI / 2 : Math.floor(hash(x, z, 7) * 4) * Math.PI / 2;
      const grand = size > 0 && centres.has(t + 1 + N); // beside the middle of town stands the hall
      put(t, grand ? hall() : HOUSES[size][lookOf(size, hash(x, z, 6), year)](), painted, [x + 0.5, this.y(x + 0.5, z + 0.5), z + 0.5, turn, 0.94, TINTS[Math.floor(hash(x, z, 9) * 5)]]);
    }
    for (const [key, s] of squares) {
      const near = new THREE.Group(), away = [];
      for (const [geometry, { material, list }] of s) {
        near.add(many(geometry, material, list));
        if (material === leafy) continue;
        if (!plain.has(geometry)) plain.set(geometry, boxed(geometry));
        for (const at of list) away.push([plain.get(geometry), at]);
      }
      const far = new THREE.Mesh(bake(away), painted);
      far.castShadow = far.receiveShadow = true;
      this.homes.add(near, far);
      this.pairs.push({ near, far, x: (Math.floor(key / 100) + 0.5) * REGION, z: (key % 100 + 0.5) * REGION });
    }
  }
  clearHomes() { for (const o of [...this.homes.children]) { this.homes.remove(o); o.isGroup ? o.children.forEach(m => m.dispose()) : o.geometry.dispose(); } }
  openWorks() {
    for (const i of this.game.world.industries.slice(this.worksDone)) { // more open as the years go by
      this.worksDone++;
      const m = works[i.type](), x = i.x + 1.5, z = i.z + 1.5, y = this.y(x, z);
      const o = new THREE.Mesh(fuse([[m.body, 0], [m.lights, 1]]), painted);
      o.castShadow = o.receiveShadow = true; o.position.set(x, y, z); o.updateMatrix(); o.matrixAutoUpdate = false;
      this.works.add(o);
      for (const [a, b, c, size] of m.smoke) this.vents.push({ x: x + a, y: y + b, z: z + c, size, wait: Math.random(), dark: m.dark || i.type === 'mine' || i.type === 'sawmill', steam: i.type === 'power' && size > 1 });
    }
  }
  // Streets with pavements, and a dashed line down the middle of the straight ones.
  pave(x0, z0, x1, z1) {
    const w = this.game.world, s = new Soup().polish(0.03), TAR = '#6f6e70', WALK = '#b7ae9c';
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      if (w.occ[z * N + x] !== ROAD) continue;
      const cx = x + 0.5, cz = z + 0.5, on = (a, b) => { const u = x + a, v = z + b; return u >= 0 && v >= 0 && u < N && v < N && w.occ[v * N + u] === ROAD; };
      const at = (a, b, up) => [cx + a, this.y(cx + a, cz + b) + up, cz + b];
      const strip = (a0, b0, a1, b1, hex, up) => { // cut in two so that it follows the slope
        const am = (a0 + a1) / 2, bm = (b0 + b1) / 2;
        if (a1 - a0 > b1 - b0) for (const [p, q] of [[a0, am], [am, a1]]) s.quad(at(p, b1, up), at(q, b1, up), at(q, b0, up), at(p, b0, up), hex);
        else for (const [p, q] of [[b0, bm], [bm, b1]]) s.quad(at(a0, q, up), at(a1, q, up), at(a1, p, up), at(a0, p, up), hex);
      };
      const r = 0.15, k = 0.25, ways = [on(0, -1), on(1, 0), on(0, 1), on(-1, 0)];
      strip(-k, -k, k, k, WALK, 0.02); strip(-r, -r, r, r, TAR, 0.03);
      const arms = [[-1, -0.5, 1, -1], [1, -1, 0.5, 1], [-1, 1, 1, 0.5], [-0.5, -1, -1, 1]];
      ways.forEach((yes, d) => {
        if (!yes) return;
        const arm = (h, hex, up, from) => { const [a0, b0, a1, b1] = arms[d].map((v, i) => (Math.abs(v) === 0.5 ? v : (d % 2 === 0) === (i % 2 === 0) ? v * h : v * from)); strip(a0, b0, a1, b1, hex, up); };
        arm(k, WALK, 0.02, k); arm(r, TAR, 0.03, r);
      });
      const count = ways.filter(Boolean).length;
      if (count === 2 && ways[0] && ways[2]) for (const b of [-0.36, -0.12, 0.12, 0.36]) strip(-0.008, b - 0.05, 0.008, b + 0.05, '#e8e4d8', 0.034);
      if (count === 2 && ways[1] && ways[3]) for (const a of [-0.36, -0.12, 0.12, 0.36]) strip(a - 0.05, -0.008, a + 0.05, 0.008, '#e8e4d8', 0.034);
    }
    if (!s.p.length) return [];
    const m = new THREE.Mesh(s.packed(), painted); m.receiveShadow = true; m.matrixAutoUpdate = false;
    return [m];
  }
  dispose() { this.roads.dispose(); this.clearHomes(); for (const m of this.works.children) m.geometry.dispose(); }
}

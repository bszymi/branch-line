// Track, bridges, tunnel mouths, platforms and signals.
import * as THREE from '../../../vendor/three/three.module.js';
import { N, NN, NS, EW, PIECES, OVER, UNDER, LAYERS } from '../../sim/map/grid.js';
import { platformsOf } from '../../sim/lines/platforms.js';
import { Chunks } from '../chunks.js';
import { Soup, fuse } from '../kit.js';
import { painted } from '../materials.js';
import { platformTile } from '../models/railway.js';
import { Shape, trackSoup, portals } from '../rails.js';

const RED = new THREE.Color('#ff2a1f').multiplyScalar(2.2), GREEN = new THREE.Color('#2fe06a').multiplyScalar(1.7);

export class Lines {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group(); this.rails = new THREE.Group(); this.lampGroup = new THREE.Group(); this.group.add(this.rails, this.lampGroup);
    this.shape = new Shape(game);
    this.lamps = [];
    this.chunks = new Chunks(this.rails, { size: 16, rim: 1, stamp: t => this.stamp(t), build: (...box) => this.build(...box) });
  }
  // Everything that changes how the track on a tile looks.
  stamp(t) {
    const g = this.game, up = t + OVER * NN, down = t + UNDER * NN;
    let n = g.track[t] | g.track[up] << 6 | g.track[down] << 12;
    if (!n) return 0;
    for (let p = 0; p < 6; p++) if (g.track[t] >> p & 1) n = Math.imul(n ^ (g.own[t * 6 + p] * 8 + g.signal[t * 6 + p]), 0x01000193);
    n = Math.imul(n ^ (g.span[t] | g.span[up] << 4 | g.span[down] << 8 | g.mouth[down] << 12 | this.wiredBits << 16), 0x01000193);
    const h = g.world.h, z = Math.floor(t / N), c = t + z;
    n = Math.imul(n ^ (h[c] | h[c + 1] << 4 | h[c + N + 1] << 8 | h[c + N + 2] << 12), 0x01000193);
    if (g.track[up]) n = Math.imul(n ^ Math.round(g.rise[up * 4] * 8 + g.rise[up * 4 + 1] * 64 + g.rise[up * 4 + 2] * 512 + g.rise[up * 4 + 3] * 4096), 0x01000193);
    return Math.imul(n ^ (this.platform[t] ?? 0), 0x01000193);
  }
  refresh() {
    const g = this.game;
    this.shape = new Shape(g);
    this.wiredBits = g.companies.reduce((n, c, i) => n | (c.level.wires ? 1 << i : 0), 0);
    this.platform = {}; // tile -> 1 plain, 2 with the building, 3 at an end
    for (const st of g.stations) for (const p of platformsOf(g, st)) p.forEach((t, i) => { this.platform[t] = 1 + (i === p.length >> 1 ? 1 : 0) + (i === 0 || i === p.length - 1 ? 2 : 0); });
    this.chunks.refresh();
    this.setLamps();
  }
  build(x0, z0, x1, z1) {
    const g = this.game, pieces = [], plates = new Soup(), panes = new Soup(), extra = new Soup(), m = new THREE.Matrix4();
    for (let layer = 0; layer < LAYERS; layer++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const t = layer * NN + z * N + x, mask = g.track[t];
      for (let p = 0; mask >> p; p++) if (mask >> p & 1) pieces.push([t, p]);
    }
    if (!pieces.length) return [];
    const wired = (t, p) => g.companies[g.own[t * 6 + p] - 1]?.level.wires;
    const track = trackSoup(this.shape, pieces, { wired });
    for (const s of g.structures) if (s.kind === 'tunnel') portals(extra, s, t => { const u = t % NN, x = u % N, z = Math.floor(u / N); return x >= x0 && x < x1 && z >= z0 && z < z1; });
    for (const [t] of pieces) {
      const what = this.platform[t];
      if (!what) continue;
      const axis = g.track[t] & 1 ? NS : EW, [a, b] = PIECES[axis], c = this.shape.at(t, a, b, 0.5);
      m.makeRotationY(axis === NS ? 0 : Math.PI / 2).setPosition(c.x, c.y, c.z);
      platformTile(plates, panes, m, what === 2 || what === 4, what > 2);
    }
    for (const [t, p] of pieces) if (t < NN && g.signal[t * 6 + p]) { // a post on the left of the track, at the end of the tile
      const at = this.post(t, p);
      extra.base.copy(m.makeRotationY(at.yaw + Math.PI / 2).setPosition(at.x, at.y, at.z));
      extra.box(0, -0.15, 0, 0.03, 0.62, 0.03, '#f4f5f3').box(0, 0.42, 0, 0.1, 0.2, 0.05, '#26282e').box(0, -0.02, 0, 0.09, 0.04, 0.09, '#8d929c');
      extra.base.identity();
    }
    const o = new THREE.Mesh(fuse([[track.geometry(), 0], [plates.geometry(), 0], [panes.geometry(), 1], [extra.geometry(), 0]]), painted);
    o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false;
    return [o];
  }
  post(t, p) {
    const [a, b] = this.game.signal[t * 6 + p] === 1 ? PIECES[p] : [PIECES[p][1], PIECES[p][0]], at = this.shape.at(t, a, b, 0.8);
    return { b, yaw: Math.atan2(at.rz, -at.rx), x: at.x - at.rx * 0.3, y: at.y, z: at.z - at.rz * 0.3, fx: -at.rz, fz: at.rx }; // facing the train
  }
  setLamps() {
    const g = this.game, m = new THREE.Matrix4();
    this.lamps = [];
    g.signal.forEach((way, i) => { if (way) { const t = Math.floor(i / 6), p = i % 6; this.lamps.push({ t, p, ...this.post(t, p) }); } });
    if (this.lights) { this.lampGroup.remove(this.lights); this.lights.dispose(); this.lights = null; }
    if (!this.lamps.length) return;
    this.lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.042, 10, 8), new THREE.MeshBasicMaterial(), this.lamps.length);
    this.lamps.forEach((l, i) => this.lights.setMatrixAt(i, m.makeTranslation(l.x + l.fx * -0.03, l.y + 0.52, l.z + l.fz * -0.03)));
    this.lights.frustumCulled = false;
    this.lampGroup.add(this.lights);
  }
  // Red while another train holds the track just past the signal, otherwise green.
  frame() {
    const g = this.game;
    if (!this.lights) return;
    this.lamps.forEach((l, i) => {
      const own = g.reserved[l.t * 6 + l.p], owner = g.own[l.t * 6 + l.p];
      let busy = false;
      for (let t = l.t, d = l.b, k = 0; k < 4 && !busy; k++) {
        const n = g.next(t, d);
        if (n < 0) break;
        let on = -1;
        for (let p = 0; p < 6; p++) if (g.own[n * 6 + p] === owner) { const r = g.reserved[n * 6 + p]; if (r >= 0 && r !== own) busy = true; if (PIECES[p].includes((d + 2) & 3)) on = p; }
        if (on < 0) break;
        const [a, b] = PIECES[on];
        d = a === ((d + 2) & 3) ? b : a; t = n;
      }
      if (l.busy !== busy) { l.busy = busy; this.lights.setColorAt(i, busy ? RED : GREEN); this.lights.instanceColor.needsUpdate = true; }
    });
  }
  dispose() { this.chunks.dispose(); this.lights?.dispose(); }
}

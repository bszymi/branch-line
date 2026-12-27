// Trains. All cars of one kind are drawn together, however many trains there are.
import * as THREE from '../../../vendor/three/three.module.js';
import { NN, stepLen, stepTile, stepIn, stepOut } from '../../sim/map/grid.js';
import { ENGINES } from '../../sim/data/index.js';
import { capacityOf } from '../../sim/trains/size.js';
import { coachwork, painted } from '../materials.js';
import { engineMeshes, wagonMesh } from '../models/trains.js';
import { RAIL_TOP } from '../rails.js';

const M = new THREE.Matrix4(), S = new THREE.Matrix4(), V = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P1 = {}, P2 = {};

export class Trains {
  constructor(game, smoke) {
    this.game = game; this.smoke = smoke;
    this.group = new THREE.Group();
    this.pools = new Map(); // geometry -> one InstancedMesh
    this.views = new Map(); // train id -> its cars
  }
  put(geometry, material, matrix) {
    let p = this.pools.get(geometry);
    if (!p || p.n === p.mesh.instanceMatrix.count) {
      const size = p ? p.n * 2 : 16, mesh = new THREE.InstancedMesh(geometry, material, size);
      if (p) { mesh.instanceMatrix.array.set(p.mesh.instanceMatrix.array); this.group.remove(p.mesh); p.mesh.dispose(); }
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      this.pools.set(geometry, p = { mesh, n: p?.n ?? 0 });
    }
    p.mesh.setMatrixAt(p.n++, matrix);
  }
  // Where a point s along the route is, and which way it faces.
  place(tr, s, out) {
    let d = Math.max(0, s);
    const last = tr.route.length - 1;
    for (let i = 0; i <= last; i++) {
      const l = stepLen(tr.route[i]);
      if (d <= l || i === last) { out.step = tr.route[i]; out.f = Math.min(1, d / l); return this.shape.onStep(tr.route[i], out.f, out); }
      d -= l;
    }
  }
  viewOf(tr) {
    const look = `${tr.loco}/${tr.cargo}/${tr.wagons}/${tr.gen}`, was = this.views.get(tr.id);
    if (was?.look === look) return was;
    const livery = tr.owner ? this.game.companies[tr.owner].color : undefined, cars = [];
    let at = 0.01;
    for (const m of engineMeshes(tr.loco, livery)) { cars.push({ m, centre: at + m.len / 2, chimney: m.chimney }); at += m.len + 0.01; }
    const wagon = wagonMesh(tr.cargo, tr.gen, livery);
    for (let i = 0; i < tr.wagons; i++) cars.push({ m: wagon, centre: 1.25 + i * 0.5 });
    for (const c of cars) c.matrix = new THREE.Matrix4();
    const v = { cars, look, puff: 0, head: new THREE.Vector3() };
    this.views.set(tr.id, v);
    return v;
  }
  // Deep enough inside a tunnel that no part should show above the hill.
  buried(p) {
    const t = stepTile(p.step), m = this.game.mouth[t];
    return t >= NN && t < 2 * NN && Math.min(m >> stepIn(p.step) & 1 ? p.f : 1, m >> stepOut(p.step) & 1 ? 1 - p.f : 1) > 0.6;
  }
  frame(dt, ahead, shape, eye) {
    this.shape = shape;
    for (const p of this.pools.values()) p.n = 0;
    for (const id of this.views.keys()) if ((this.game.train(id)?.state ?? 'yard') === 'yard') this.views.delete(id);
    for (const tr of this.game.trains) {
      if (tr.state === 'yard') continue;
      const v = this.viewOf(tr), s = tr.s + tr.v * ahead, fill = tr.load ? tr.load.n / capacityOf(tr) : 0, kind = ENGINES[tr.loco].kind;
      for (const c of v.cars) {
        const { m, centre, matrix } = c, a = this.place(tr, s - centre + m.len * 0.33, P1), ax = a.x, ay = a.y, az = a.z, b = this.place(tr, s - centre - m.len * 0.33, P2);
        Z.set(ax - b.x, ay - b.y, az - b.z).normalize(); X.set(Z.z, 0, -Z.x).normalize(); Y.crossVectors(Z, X);
        matrix.makeBasis(X, Y, Z).setPosition((ax + b.x) / 2, (ay + b.y) / 2 + RAIL_TOP, (az + b.z) / 2);
        c.hidden = this.buried(this.place(tr, s - centre, P1));
        if (c.hidden) continue;
        this.put(m.mesh, coachwork, matrix);
        if (m.load && fill > 0.03) this.put(m.load, painted, M.multiplyMatrices(matrix, S.makeScale(1, 0.55 + 0.45 * fill, 1)));
        if (c.chimney && tr.v > 0.05 && dt > 0 && kind !== 'electric' && (v.puff -= dt * (0.5 + tr.v)) <= 0) {
          V.set(...c.chimney).applyMatrix4(matrix);
          if (eye.distanceToSquared(V) > 90 * 90) continue;
          v.puff = kind === 'diesel' ? 0.3 : 0.1;
          const hard = tr.labouring ? 1.35 : 1;
          kind === 'diesel' ? this.smoke.add(V.x, V.y, V.z, 0.05 * hard, 1.3, 0.35) : this.smoke.add(V.x, V.y, V.z, 0.085 * hard, 2.6, tr.labouring ? 0.75 : 1, 0.42);
        }
      }
      v.head.setFromMatrixPosition(v.cars[0].matrix);
    }
    if (!this.ready) { // draw a train of no size at once, so that the first real one does not hold up the game
      this.ready = true; M.makeScale(0, 0, 0);
      this.put(engineMeshes('pioneer')[0].mesh, coachwork, M); this.put(wagonMesh('coal', 0).load, painted, M);
    }
    for (const p of this.pools.values()) { p.mesh.count = p.n; p.mesh.visible = p.n > 0; p.mesh.instanceMatrix.needsUpdate = true; }
  }
  // The nearest train under a ray, with its distance.
  pick(ray) {
    let best = null;
    const local = ray.clone(), back = new THREE.Matrix4(), hit = new THREE.Vector3(), box = new THREE.Box3();
    for (const [id, v] of this.views) for (const c of v.cars) {
      if (c.hidden) continue;
      local.copy(ray).applyMatrix4(back.copy(c.matrix).invert());
      if (!local.intersectBox(box.copy(c.m.mesh.boundingBox).expandByScalar(0.05), hit)) continue;
      const d = hit.applyMatrix4(c.matrix).distanceTo(ray.origin);
      if (!best || d < best.distance) best = { id, distance: d };
    }
    return best;
  }
  cloud(tr) { // steam all round, when a train turns about
    for (const { matrix } of this.views.get(tr.id)?.cars ?? []) { V.setFromMatrixPosition(matrix); for (let i = 0; i < 4; i++) this.smoke.add(V.x + (Math.random() - 0.5) * 0.3, V.y + 0.08, V.z + (Math.random() - 0.5) * 0.3, 0.13, 1.6, 1, 0.2); }
  }
  dispose() { for (const p of this.pools.values()) p.mesh.dispose(); }
}

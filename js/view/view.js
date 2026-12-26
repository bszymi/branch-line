// Turns the game state into the scene. Reads the game, never changes it.
import * as THREE from 'three';
import { N, NN, NS, EW, PIECES, tx, tz, hash, stepLen, stepTile, stepIn, stepOut } from '../sim/grid.js';
import { HOUSE, ROAD, LAB } from '../sim/world.js';
import { ENGINES } from '../sim/data.js';
import { platformsOf } from '../sim/track.js';
import { capacityOf } from '../sim/trains.js';
import { Soup, paint, glow, solid, many, clear } from './kit.js';
import { buildLand, groundAt, drape } from './land.js';
import { Shape, trackSoup, portals, allPieces, RAIL_TOP } from './rails.js';
import { conifer, broadleaf, houses, works, institute, platformTile, engineCars, wagonCar } from './models.js';

const V = new THREE.Vector3(), P1 = {}, P2 = {};
const overlay = (hex, opacity) => new THREE.MeshBasicMaterial({ color: hex, vertexColors: false, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

// Cotton-wool smoke: solid puffs that swell, then shrink away.
class Puffs {
  constructor(scene, max = 420) {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.12 }), max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.max = max; this.next = 0;
    this.list = Array.from({ length: max }, () => ({ age: 1, life: 1 }));
    const c = new THREE.Color();
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, c.set('#fff'));
    scene.add(this.mesh);
  }
  add(x, y, z, size, life = 2.2, hex = '#ffffff', rise = 0.35) {
    const p = this.list[this.next];
    Object.assign(p, { x, y, z, size, life, rise, age: 0, dx: 0.08 + Math.random() * 0.06, dz: (Math.random() - 0.5) * 0.06 });
    this.mesh.setColorAt(this.next, new THREE.Color(hex));
    this.mesh.instanceColor.needsUpdate = true;
    this.next = (this.next + 1) % this.max;
  }
  frame(dt) {
    const m = new THREE.Matrix4();
    this.list.forEach((p, i) => {
      let r = 0;
      if (p.age < p.life) {
        p.age += dt; p.x += p.dx * dt; p.z += p.dz * dt; p.y += p.rise * dt * (1 - p.age / p.life * 0.6);
        const f = p.age / p.life;
        r = p.size * (f < 0.45 ? 0.35 + f * 1.45 : Math.max(0, 1 - (f - 0.45) / 0.55));
      }
      m.makeScale(r, r, r).setPosition(p.x ?? 0, p.y ?? -50, p.z ?? 0);
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const RED = new THREE.Color('#ff2a1f'), GREEN = new THREE.Color('#2fe06a');

export class View {
  constructor(stage, game) {
    this.stage = stage; this.game = game;
    this.root = new THREE.Group();
    stage.scene.add(this.root);
    this.shapeLand();
    for (const k of ['decor', 'rails', 'cars', 'marks', 'ghost']) { this[k] = new THREE.Group(); this.root.add(this[k]); }
    this.puffs = new Puffs(this.root);
    this.models = { conifer: conifer(), broadleaf: broadleaf(), houses: houses(), institute: institute() };
    this.trainViews = new Map();
    this.vents = [];
    this.worksDone = 0;
    this.buildWorks();
    this.version = -1;
    this.clock = 0;
  }
  dispose() { this.stage.scene.remove(this.root); this.root.traverse(o => o.geometry?.dispose()); }
  y(x, z) { return groundAt(this.game.world.h, x, z); }

  shapeLand() { // again whenever ground has been levelled
    const { group, land } = buildLand(this.game.world);
    if (this.ground) { this.root.remove(this.ground); this.ground.traverse(o => { o.geometry?.dispose(); }); }
    this.land = land; this.ground = group; this.landSeen = this.game.land;
    this.root.add(group);
  }
  buildWorks() {
    for (const i of this.game.world.industries.slice(this.worksDone)) { // more open as the years go by
      this.worksDone++;
      const m = works[i.type](), g = new THREE.Group(), x = i.x + 1.5, z = i.z + 1.5, y = this.y(x, z);
      const add = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; g.add(o); };
      add(m.body, paint); add(m.lights, glow);
      g.position.set(x, y, z);
      this.root.add(g);
      for (const [a, b, c, size] of m.smoke) this.vents.push({ x: x + a, y: y + b, z: z + c, size, wait: Math.random(), dark: m.dark || i.type === 'mine' || i.type === 'sawmill' });
    }
  }

  refresh() {
    const g = this.game, w = g.world;
    this.version = g.version;
    if (this.landSeen !== g.land) this.shapeLand();
    this.shape = new Shape(g);
    this.buildWorks();

    clear(this.decor);
    const pines = [], oaks = [], homes = this.models.houses.map(v => v.map(() => [])), road = new Soup();
    const tree = (x, z, k) => {
      const list = hash(Math.floor(x / 5), Math.floor(z / 5), 8) + hash(tx(k), tz(k), 9) * 0.5 > 0.75 ? pines : oaks;
      list.push([x, this.y(x, z) - 0.02, z, hash(k, 1) * 6, 0.85 + hash(k, 2) * 0.9]);
    };
    for (let t = 0; t < N * N; t++) {
      const x = tx(t), z = tz(t);
      for (let i = 0; i < w.trees[t]; i++) tree(x + 0.15 + hash(t, i, 1) * 0.7, z + 0.15 + hash(t, i, 2) * 0.7, t * 4 + i);
      if (w.occ[t] === HOUSE) {
        const size = w.house[t] - 1, look = Math.floor(hash(x, z, 6) * 3), low = this.y(x + 0.5, z + 0.5);
        homes[size][look].push([x + 0.5, low, z + 0.5, hash(x, z, 7) < 0.5 ? 0 : Math.PI / 2, 0.95]);
      }
      if (w.occ[t] === ROAD) this.road(road, t);
      if (w.occ[t] === LAB) for (const [geo, mat] of [[this.models.institute.body, paint], [this.models.institute.lights, glow]]) this.decor.add(many(geo, mat, [[x + 0.5, this.y(x + 0.5, z + 0.5), z + 0.5, 0.0]]));
    }
    for (const i of w.industries) if (i.type === 'forest') for (let k = 0; k < 26; k++) {
      const a = hash(i.id, k, 21) * 3, b = hash(i.id, k, 22) * 3;
      if (a > 1.1 && b > 1.2) continue;
      pines.push([i.x + a, this.y(i.x + a, i.z + b), i.z + b, k, 1.2 + hash(k, i.id) * 0.8]);
    }
    if (pines.length) this.decor.add(many(this.models.conifer, paint, pines));
    if (oaks.length) this.decor.add(many(this.models.broadleaf, paint, oaks));
    homes.forEach((v, a) => v.forEach((spots, b) => {
      if (!spots.length) return;
      this.decor.add(many(this.models.houses[a][b].body, paint, spots), many(this.models.houses[a][b].lights, glow, spots, false));
    }));
    if (road.p.length) this.decor.add(solid(road));

    clear(this.rails);
    const pieces = allPieces(g.track);
    const wired = (t, p) => g.companies[g.own[t * 6 + p] - 1]?.level.wires;
    if (pieces.length) this.rails.add(solid(trackSoup(this.shape, pieces, { wired })));
    // Signals stand on the left of the track, at the end of their tile. Their lamps are coloured every frame.
    const posts = new Soup(), quarter = new THREE.Matrix4();
    this.lamps = [];
    g.signal.forEach((way, i) => {
      if (!way) return;
      const t = Math.floor(i / 6), p = i % 6, [a, b] = way === 1 ? PIECES[p] : [...PIECES[p]].reverse(), at = this.shape.at(t, a, b, 0.8);
      const yaw = Math.atan2(at.rz, -at.rx), x = at.x - at.rx * 0.3, z = at.z - at.rz * 0.3; // facing the train
      posts.base.copy(quarter.makeRotationY(yaw + Math.PI / 2).setPosition(x, at.y, z));
      posts.box(0, -0.15, 0, 0.03, 0.62, 0.03, '#f4f5f3').box(0, 0.42, 0, 0.1, 0.2, 0.05, '#26282e').box(0, -0.02, 0, 0.09, 0.04, 0.09, '#8d929c');
      this.lamps.push({ t, p, b, x, y: at.y + 0.52, z, fx: -at.rz, fz: at.rx });
    });
    posts.base.identity();
    if (posts.p.length) this.rails.add(solid(posts));
    this.lights = null;
    if (this.lamps.length) {
      this.lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.042, 10, 8), new THREE.MeshBasicMaterial(), this.lamps.length);
      this.lamps.forEach((l, i) => this.lights.setMatrixAt(i, quarter.makeTranslation(l.x + l.fx * -0.03, l.y, l.z + l.fz * -0.03)));
      this.lights.frustumCulled = false;
      this.rails.add(this.lights);
    }
    const mouths = new Soup();
    for (const s of g.structures) if (s.kind === 'tunnel') portals(mouths, s);
    if (mouths.p.length) this.rails.add(solid(mouths));
    const body = new Soup(), lamps = new Soup(), m = new THREE.Matrix4();
    for (const st of g.stations) for (const p of platformsOf(g, st)) p.forEach((t, i) => {
      const axis = g.track[t] & 1 ? NS : EW, [a, b] = PIECES[axis], c = this.shape.at(t, a, b, 0.5);
      m.makeRotationY(axis === NS ? 0 : Math.PI / 2).setPosition(c.x, c.y, c.z);
      platformTile(body, lamps, m, i === p.length >> 1, i === 0 || i === p.length - 1);
    });
    if (body.p.length) this.rails.add(solid(body), solid(lamps, glow));
  }

  road(s, t) {
    const w = this.game.world, x = tx(t) + 0.5, z = tz(t) + 0.5, tarmac = '#8d8a84', lift = 0.022;
    const at = (a, b) => [x + a, this.y(x + a, z + b) + lift, z + b];
    const strip = (a0, b0, a1, b1) => {
      s.quad(at(a0, b1), at(a1, b1), at(a1, b0), at(a0, b0), tarmac);
    };
    const r = 0.17, on = (dx, dz) => { const u = tx(t) + dx, v = tz(t) + dz; return u >= 0 && v >= 0 && u < N && v < N && w.occ[v * N + u] === ROAD; };
    strip(-r, -r, r, r);
    if (on(0, -1)) strip(-r, -0.5, r, -r);
    if (on(0, 1)) strip(-r, r, r, 0.5);
    if (on(-1, 0)) strip(-0.5, -r, -r, r);
    if (on(1, 0)) strip(r, -r, 0.5, r);
  }

  // Red while another train holds the track just past the signal, otherwise green.
  signals() {
    const g = this.game;
    this.lamps?.forEach((l, i) => {
      const own = g.reserved[l.t * 6 + l.p];
      let busy = false;
      for (let t = l.t, d = l.b, k = 0; k < 4 && !busy; k++) {
        const n = g.next(t, d);
        if (n < 0) break;
        let on = -1;
        for (let p = 0; p < 6; p++) if (g.mine(n, p)) { const r = g.reserved[n * 6 + p]; if (r >= 0 && r !== own) busy = true; if (PIECES[p].includes((d + 2) & 3)) on = p; }
        if (on < 0) break;
        const [a, b] = PIECES[on];
        d = a === ((d + 2) & 3) ? b : a; t = n;
      }
      this.lights.setColorAt(i, busy ? RED : GREEN);
    });
    if (this.lights) this.lights.instanceColor.needsUpdate = true;
  }

  // ---- Trains ----
  place(tr, s, out) {
    let d = Math.max(0, s);
    const last = tr.route.length - 1;
    for (let i = 0; i <= last; i++) {
      const l = stepLen(tr.route[i]);
      if (d <= l || i === last) { out.step = tr.route[i]; out.f = Math.min(1, d / l); return this.shape.onStep(tr.route[i], out.f, out); }
      d -= l;
    }
  }
  trainView(tr) {
    let v = this.trainViews.get(tr.id);
    const look = `${tr.loco}/${tr.cargo}/${tr.wagons}/${tr.gen}`;
    if (v?.look === look) return v;
    if (v) this.cars.remove(v.group);
    const livery = tr.owner ? this.game.companies[tr.owner].color : undefined, group = new THREE.Group(), cars = [];
    const add = (m, centre, isWagon) => {
      const car = new THREE.Group();
      const mesh = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; car.add(o); return o; };
      mesh(m.body, paint);
      if (m.lights) mesh(m.lights, glow);
      const load = m.load ? mesh(m.load, paint) : null;
      car.traverse(o => { o.userData.train = tr.id; });
      group.add(car);
      cars.push({ car, centre, len: m.len, load, chimney: isWagon ? null : m.chimney });
    };
    let at = 0.01;
    for (const m of engineCars(tr.loco, livery)) { add(m, at + m.len / 2, false); at += m.len + 0.01; }
    for (let i = 0; i < tr.wagons; i++) add(wagonCar(tr.cargo, tr.gen, livery), 1.25 + i * 0.5, true);
    this.cars.add(group);
    v = { group, cars, look, puff: 0 };
    this.trainViews.set(tr.id, v);
    return v;
  }
  moveTrains(dt, ahead) {
    for (const [id, v] of this.trainViews) if ((this.game.train(id)?.state ?? 'yard') === 'yard') { this.cars.remove(v.group); this.trainViews.delete(id); }
    for (const tr of this.game.trains) {
      if (tr.state === 'yard') continue;
      const v = this.trainView(tr), s = tr.s + tr.v * ahead;
      const fill = tr.load ? tr.load.n / capacityOf(tr) : 0;
      for (const { car, centre, len, load, chimney } of v.cars) {
        const a = this.place(tr, s - centre + len * 0.33, P1), ax = a.x, ay = a.y, az = a.z, b = this.place(tr, s - centre - len * 0.33, P2);
        car.position.set((ax + b.x) / 2, (ay + b.y) / 2 + RAIL_TOP, (az + b.z) / 2);
        car.lookAt(V.set(car.position.x + ax - b.x, car.position.y + ay - b.y, car.position.z + az - b.z));
        car.visible = !this.buried(tr, s - centre);
        if (load) { load.visible = fill > 0.03; load.scale.y = 0.55 + 0.45 * fill; }
        if (chimney && car.visible && tr.v > 0.05 && dt > 0) {
          v.puff -= dt * (0.6 + tr.v);
          if (v.puff <= 0) {
            v.puff = ENGINES[tr.loco].kind === 'diesel' ? 0.5 : 0.24;
            V.set(...chimney).applyMatrix4(car.matrixWorld);
            ENGINES[tr.loco].kind === 'diesel' ? this.puffs.add(V.x, V.y, V.z, 0.045, 1.1, '#8a8d92') : this.puffs.add(V.x, V.y, V.z, 0.12, 2, '#ffffff');
          }
        }
      }
      v.head = v.cars[0].car.position;
    }
  }
  // Deep enough inside a tunnel that no part should show above the hill.
  buried(tr, s) {
    const { step, f } = this.place(tr, s, P1), t = stepTile(step), m = this.game.mouth[t];
    if (t < NN || t >= 2 * NN) return false;
    return Math.min(m >> stepIn(step) & 1 ? f : 1, m >> stepOut(step) & 1 ? 1 - f : 1) > 0.6;
  }
  steamCloud(tr) {
    const v = this.trainViews.get(tr.id);
    if (v) for (const { car } of v.cars) for (let i = 0; i < 4; i++) this.puffs.add(car.position.x + (Math.random() - 0.5) * 0.3, car.position.y + 0.08, car.position.z + (Math.random() - 0.5) * 0.3, 0.17, 1.3, '#ffffff', 0.2);
  }

  frame(dt, ahead, running) {
    if (this.version !== this.game.version) this.refresh();
    this.moveTrains(running ? dt : 0, ahead);
    this.signals();
    for (const v of this.vents) {
      v.wait -= dt;
      if (v.wait <= 0) { v.wait = v.size > 1 ? 0.55 : 0.4; this.puffs.add(v.x, v.y, v.z, v.size * 0.24, 3.4, v.dark ? '#c9c4bd' : '#ffffff', 0.4); }
    }
    this.puffs.frame(dt);
  }

  // ---- Pointing and previews ----
  pick(px, py) {
    const ray = this.stage.ray(px, py);
    const train = ray.intersectObjects(this.cars.children, true)[0], land = ray.intersectObject(this.land)[0];
    return { tile: land ? Math.floor(land.faceIndex / 4) : -1, train: train && (!land || train.distance < land.distance + 0.5) ? train.object.userData.train : undefined };
  }
  mark(groups) { // [{ tiles, colour, opacity }]
    clear(this.marks);
    for (const { tiles, colour, opacity = 0.35, lift = 0.035 } of groups) {
      if (!tiles.length) continue;
      const s = new Soup();
      for (const t of tiles) drape(s, this.game.world.h, t, '#fff', lift);
      const m = new THREE.Mesh(s.geometry(), overlay(colour, opacity));
      m.renderOrder = 2;
      this.marks.add(m);
    }
  }
  preview(pieces, bad, options) { // options: rises and look, for bridges and tunnels
    clear(this.ghost);
    if (!pieces?.length) return;
    const s = trackSoup(new Shape(this.game, pieces), pieces, { tint: '#fff', ...options });
    const m = new THREE.Mesh(s.geometry(), new THREE.MeshBasicMaterial({ color: bad ? '#e5383b' : '#ffffff', transparent: true, opacity: 0.8 }));
    m.position.y = 0.015;
    m.renderOrder = 3;
    this.ghost.add(m);
  }
}

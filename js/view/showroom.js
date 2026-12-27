// The big turning model in the shop, and the small pictures of every engine.
import * as THREE from '../../vendor/three/three.module.js';
import { Soup, solid } from './kit.js';
import { paint } from './materials.js';
import { engineCars, wagonCar } from './models/trains.js';

// A photographer's studio: soft panels of light for polished paint to reflect.
const gloss = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.12 });
const glass = new THREE.MeshStandardMaterial({ color: '#2f4454', roughness: 0.08, metalness: 0.2 });
function lights(renderer, scene) {
  const room = new THREE.Scene(), panel = (x, y, z, w, h, power) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6ea').multiplyScalar(power), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  room.add(new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), new THREE.MeshBasicMaterial({ color: '#8fa9b5', side: THREE.BackSide })));
  panel(0, 6, 0, 9, 3, 5); panel(5, 2.5, 3, 3, 4, 4); panel(-6, 2, -2, 2, 5, 2.5); panel(0, -5, 0, 14, 14, 0.25);
  const maker = new THREE.PMREMGenerator(renderer);
  scene.environment = maker.fromScene(room, 0.03).texture; scene.environmentIntensity = 0.75;
  maker.dispose();
  const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
  sun.position.set(2.2, 3.6, 2.4); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.01; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 14 });
  scene.add(sun);
}
function consist({ loco, cargo, wagons = 0, gen = 0 }) {
  const group = new THREE.Group();
  let at = 0;
  const add = (m, centre, loaded) => {
    for (const [geo, mat] of [[m.body, gloss], [m.lights, glass], [loaded && m.load, paint]]) if (geo) {
      const o = new THREE.Mesh(geo, mat);
      o.castShadow = o.receiveShadow = true; o.position.set(0, 0.1, -centre);
      group.add(o);
    }
  };
  for (const m of engineCars(loco)) { add(m, at + m.len / 2); at += m.len + 0.01; }
  for (let i = 0; i < wagons; i++) add(wagonCar(cargo, gen), 1.25 + i * 0.5, true);
  return group;
}
function board(length) {
  const s = new Soup(), z = 0.6 - length / 2, g = new THREE.Group();
  s.sweep([{ x: 0, y: 0, z: z + length / 2, rx: 1, rz: 0 }, { x: 0, y: 0, z: z - length / 2, rx: 1, rz: 0 }], [[-0.5, -0.12], [-0.33, 0], [0.33, 0], [0.5, -0.12]], '#8d8474');
  for (const x of [-0.085, 0.085]) s.box(x, 0.04, z, 0.026, 0.06, length, '#9aa0a8');
  for (let q = 0.52; q > 0.6 - length; q -= 0.14) s.box(0, 0.005, q, 0.27, 0.045, 0.05, '#5a3d2b');
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.28 }));
  floor.position.y = -0.12; floor.receiveShadow = true;
  g.add(solid(s, paint), floor);
  return g;
}

let pictures = null;
export function thumbnails(ids) {
  if (pictures) return pictures;
  pictures = {};
  const canvas = document.createElement('canvas'), W = 300, H = 150;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(W * 1.5, H * 1.5, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(15.5, W / H, 0.1, 20);
  lights(r, scene);
  cam.position.set(2.2, 0.85, 1.35); cam.lookAt(0, 0.225, -0.5);
  for (const id of ids) {
    const g = consist({ loco: id });
    scene.add(g); r.render(scene, cam); scene.remove(g);
    pictures[id] = canvas.toDataURL('image/webp', 0.9);
  }
  r.dispose(); r.forceContextLoss();
  return pictures;
}

export class Showroom {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.scene = new THREE.Scene();
    lights(this.renderer, this.scene);
    this.camera = new THREE.PerspectiveCamera(26, 2, 0.1, 40);
    this.time = 0; this.turn = 0; this.reach = 1;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let from = null;
    canvas.addEventListener('pointerdown', e => { from = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (from !== null) { this.turn += (e.clientX - from) * 0.008; from = e.clientX; } });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { from = null; });
  }
  show(spec) {
    const key = JSON.stringify(spec);
    if (key === this.key) return;
    this.key = key;
    if (this.train) { this.scene.remove(this.train, this.floor); this.floor.traverse(o => o.geometry?.dispose()); }
    this.length = 1 + spec.wagons * 0.5;
    this.train = consist(spec); this.floor = board(this.length + 1.2);
    this.scene.add(this.train, this.floor);
  }
  frame(dt) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h || !this.train) return;
    if (this.w !== w || this.h !== h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    if (!this.still) this.time += dt;
    this.reach += ((1.9 + this.length * 0.42) * Math.max(1, 1.9 / this.camera.aspect) - this.reach) * Math.min(1, dt * 6);
    const a = 0.98 + Math.sin(this.time * 0.35) * 0.22 + this.turn, mid = -this.length * 0.42;
    this.camera.position.set(Math.sin(a) * this.reach, 0.32 + this.reach * 0.27, mid + Math.cos(a) * this.reach);
    this.camera.lookAt(0, 0.1, mid);
    this.renderer.render(this.scene, this.camera);
  }
}

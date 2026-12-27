// The renderer, the camera and how the picture is put together.
import * as THREE from '../../vendor/three/three.module.js';
import { N } from '../sim/map/grid.js';
import { Post } from './post.js';
import { Sky } from './sky.js';
import { weather } from './materials.js';

const mix = (a, b, t) => a + (b - a) * t;
export const QUALITY = {
  high: { name: 'High', ratio: 2, shadows: 4096, corners: true, glow: true, soft: true, samples: 4, detail: 1 },
  medium: { name: 'Medium', ratio: 1.5, shadows: 2048, corners: true, glow: true, soft: false, samples: 4, detail: 0.7 },
  low: { name: 'Low', ratio: 1, shadows: 1024, corners: false, glow: false, soft: false, samples: 2, detail: 0.4 },
};
const STEPS = ['high', 'medium', 'low'];

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.info.autoReset = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 1, 400);
    this.sky = new Sky(this.renderer, this.scene);
    this.post = new Post(this.renderer);
    this.want = { x: N / 2, z: N / 2, yaw: 0.7, pitch: 0.72, dist: 60 };
    this.now = { ...this.want, y: 0.6 };
    this.hour = 10; this.day = 100;
    this.slow = 0;
    this.setQuality('auto');
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
  }
  // auto starts high and steps down for good if the machine cannot keep up.
  setQuality(name) {
    this.auto = name === 'auto';
    this.level = this.auto ? (this.autoLevel ?? 'high') : name;
    this.quality = QUALITY[this.level];
    const s = this.sky.sun.shadow;
    if (s.mapSize.x !== this.quality.shadows) { s.mapSize.set(this.quality.shadows, this.quality.shadows); s.map?.dispose(); s.map = null; }
    this.resize();
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h) return;
    this.w = w; this.h = h;
    const { ratio, corners, glow, soft, samples } = this.quality;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, ratio, Math.max(1, Math.sqrt(3.6e6 / (w * h))))); // very large windows need no finer dots
    this.renderer.setSize(w, h, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.post.size(size.x, size.y, { corners, glow, soft, samples });
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 42 : 30;
    this.camera.updateProjectionMatrix();
  }
  get farthest() { return 70 + N * 0.95; }
  look(x, z, dist, now) { this.want.x = x; this.want.z = z; if (dist) this.want.dist = dist; if (now) Object.assign(this.now, this.want); }
  clampView() {
    const w = this.want;
    w.x = Math.min(N, Math.max(0, w.x)); w.z = Math.min(N, Math.max(0, w.z));
    w.dist = Math.min(this.farthest, Math.max(4, w.dist)); w.pitch = Math.min(1.5, Math.max(0.16, w.pitch));
  }
  // Move across the ground by screen pixels.
  pan(dx, dy) {
    const k = this.now.dist * 2 * Math.tan(this.camera.fov * Math.PI / 360) / this.h, { yaw, pitch } = this.want;
    const a = -dx * k, b = -dy * k / Math.max(0.45, Math.sin(pitch));
    this.want.x += Math.cos(yaw) * a + Math.sin(yaw) * b;
    this.want.z += -Math.sin(yaw) * a + Math.cos(yaw) * b;
    this.clampView();
  }
  ray(px, py) {
    const r = new THREE.Raycaster();
    r.setFromCamera(new THREE.Vector2(px / this.w * 2 - 1, 1 - py / this.h * 2), this.camera);
    return r.ray;
  }
  // height(x, z): the ground there, so that the camera never dips into a hill.
  frame(dt, height) {
    this.clampView();
    const n = this.now, w = this.want, k = 1 - Math.exp(-dt * 11);
    for (const key of ['x', 'z', 'yaw', 'pitch', 'dist']) n[key] = mix(n[key], w[key], k);
    n.y = mix(n.y, Math.max(0.3, height(n.x, n.z)), 1 - Math.exp(-dt * 4));
    const cp = Math.cos(n.pitch) * n.dist, cam = this.camera;
    cam.position.set(n.x + Math.sin(n.yaw) * cp, n.y + Math.sin(n.pitch) * n.dist, n.z + Math.cos(n.yaw) * cp);
    cam.position.y = Math.max(cam.position.y, height(cam.position.x, cam.position.z) + 0.6);
    cam.lookAt(n.x, n.y, n.z);
    cam.near = Math.max(0.15, n.dist * 0.08); cam.far = n.dist + 620;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    weather.uTime.value += dt;
    this.sky.frame(this.hour, n, Math.min(76, n.dist * 0.72 + 4));
    this.renderer.info.reset();
    this.post.render(this.scene, cam, { focus: n.dist, haze: 150 + n.dist * 0.9, soft: Math.min(1.7, 17 / n.dist), night: this.sky.night });
    this.keepUp(dt);
  }
  keepUp(dt) {
    this.slow = mix(this.slow, dt > 0.027 && dt < 0.09 ? 1 : 0, 0.02);
    if (!this.auto || this.slow < 0.7 || this.level === 'low') return;
    this.slow = 0;
    this.autoLevel = STEPS[STEPS.indexOf(this.level) + 1];
    this.setQuality('auto');
  }
  toScreen(x, y, z, out) {
    out.set(x, y, z).project(this.camera);
    return { x: (out.x + 1) / 2 * this.w, y: (1 - out.y) / 2 * this.h, seen: out.z < 1 && Math.abs(out.x) < 1.15 && Math.abs(out.y) < 1.15 };
  }
}

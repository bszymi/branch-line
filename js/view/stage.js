// Renderer, camera rig, sun and sky.
import * as THREE from 'three';
import { N } from '../sim/grid.js';
import { glow } from './kit.js';

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Sky, sunlight and ambient through the day: [hour, sky, sun, sunPower, sky light, ground light, ambient]
const HOURS = [
  [0, '#1f3157', '#9db8ff', 0.9, '#5d78b8', '#2b3148', 1.0],
  [5, '#2f4270', '#a9bcff', 0.9, '#6d86bf', '#333850', 1.0],
  [7, '#f0b48a', '#ffc58a', 2.4, '#e8cdb8', '#7a6a58', 1.1],
  [9.5, '#8ecbd2', '#fff0d6', 3.3, '#cfe9ee', '#8f8a62', 1.25],
  [15.5, '#8ecbd2', '#fff0d6', 3.3, '#cfe9ee', '#8f8a62', 1.25],
  [18.5, '#eea272', '#ffad6b', 2.6, '#edc3ae', '#7a6255', 1.05],
  [20.5, '#2f4270', '#a9bcff', 0.9, '#6d86bf', '#333850', 1.0],
  [24, '#1f3157', '#9db8ff', 0.9, '#5d78b8', '#2b3148', 1.0],
];
const c1 = new THREE.Color(), c2 = new THREE.Color();
const blend = (out, a, b, t) => out.copy(c1.set(a)).lerp(c2.set(b), t);

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8ecbd2');
    this.camera = new THREE.PerspectiveCamera(28, 1, 1, 400);
    this.sun = new THREE.DirectionalLight('#fff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.bias = -0.0005;
    this.sky = new THREE.HemisphereLight('#cfe9ee', '#8f8a62', 1.2);
    this.scene.add(this.sun, this.sun.target, this.sky);
    this.want = { x: N / 2, z: N / 2, yaw: 0.7, pitch: 0.72, dist: 60 };
    this.now = { ...this.want, y: 0.6 };
    this.hour = 10;
    this.ratio = Math.min(devicePixelRatio || 1, 2);
    this.slow = 0;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h) return;
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 40 : 28;
    this.camera.updateProjectionMatrix();
  }
  look(x, z, dist) { this.want.x = x; this.want.z = z; if (dist) this.want.dist = dist; }
  clampView() {
    const w = this.want;
    w.x = Math.min(N, Math.max(0, w.x)); w.z = Math.min(N, Math.max(0, w.z));
    w.dist = Math.min(130, Math.max(6, w.dist)); w.pitch = Math.min(1.45, Math.max(0.3, w.pitch));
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
    return r;
  }
  frame(dt, groundY) {
    this.clampView();
    const n = this.now, w = this.want, k = 1 - Math.exp(-dt * 11);
    for (const key of ['x', 'z', 'yaw', 'pitch', 'dist']) n[key] = mix(n[key], w[key], k);
    n.y = mix(n.y, groundY, 1 - Math.exp(-dt * 4));
    const cp = Math.cos(n.pitch) * n.dist;
    this.camera.position.set(n.x + Math.sin(n.yaw) * cp, n.y + Math.sin(n.pitch) * n.dist, n.z + Math.cos(n.yaw) * cp);
    this.camera.lookAt(n.x, n.y, n.z);
    this.camera.near = Math.max(0.5, n.dist * 0.15); this.camera.far = n.dist + 260;
    this.camera.updateProjectionMatrix();
    this.light();
    this.renderer.render(this.scene, this.camera);
    // Drop resolution if the machine cannot keep up.
    this.slow = mix(this.slow, dt > 0.026 && dt < 0.09 ? 1 : 0, 0.02);
    if (this.slow > 0.7 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.5); this.slow = 0; this.resize(); }
  }
  light() {
    const H = this.hour;
    let i = 0;
    while (HOURS[i + 1][0] < H) i++;
    const a = HOURS[i], b = HOURS[i + 1], t = (H - a[0]) / (b[0] - a[0]);
    blend(this.scene.background, a[1], b[1], t);
    blend(this.sun.color, a[2], b[2], t); this.sun.intensity = mix(a[3], b[3], t);
    blend(this.sky.color, a[4], b[4], t); blend(this.sky.groundColor, a[5], b[5], t); this.sky.intensity = mix(a[6], b[6], t);
    this.night = 1 - smooth(5.5, 7.5, H) * (1 - smooth(18, 20, H));
    glow.emissiveIntensity = this.night * 2.2;

    const reach = Math.min(52, this.now.dist * 0.62 + 3), cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - reach) > reach * 0.06) {
      cam.left = cam.bottom = -reach; cam.right = cam.top = reach; cam.near = 1; cam.far = 220; cam.updateProjectionMatrix();
    }
    const day = (H - 6) / 14, angle = this.night > 0.5 ? 0.9 : mix(-0.9, 1.5, day), lift = this.night > 0.5 ? 0.95 : mix(0.55, 1.0, Math.sin(Math.PI * Math.min(1, Math.max(0, day))));
    const x = Math.round(this.now.x / 2) * 2, z = Math.round(this.now.z / 2) * 2;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + Math.sin(angle - 0.6) * 90 * Math.cos(lift), Math.sin(lift) * 90, z + Math.cos(angle - 0.6) * 90 * Math.cos(lift));
  }
  toScreen(x, y, z, out) {
    out.set(x, y, z).project(this.camera);
    return { x: (out.x + 1) / 2 * this.w, y: (1 - out.y) / 2 * this.h, seen: out.z < 1 && Math.abs(out.x) < 1.15 && Math.abs(out.y) < 1.15 };
  }
}

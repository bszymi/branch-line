// Platforms, tunnel mouths and the research institute.
import * as THREE from '../../../vendor/three/three.module.js';
import { Soup, slab } from '../kit.js';

const pane = (g, x, y, z, w, h, d) => g.box(x, y, z, w, h, d, '#ffffff');

// ---- Platforms. One tile, rails along z, origin at the base of the track. ----
export function platformTile(s, g, matrix, middle, end) {
  s.base.copy(matrix); g.base.copy(matrix);
  for (const e of [-1, 1]) {
    s.box(e * 0.4, -0.28, 0, 0.2, 0.43, 1, '#b9aa92').box(e * 0.315, 0.15, 0, 0.03, 0.006, 1, '#ffffff').box(e * 0.415, 0.15, 0, 0.17, 0.004, 1, '#cbbca2');
  }
  if (middle) {
    s.box(0.42, 0.15, 0, 0.12, 0.17, 0.5, '#f1e6cf').box(0.42, 0.15, 0.1, 0.125, 0.12, 0.07, '#7b1e2e');
    for (const z of [-0.36, 0.36]) s.box(0.35, 0.15, z, 0.02, 0.21, 0.02, '#7b1e2e');
    s.box(0.39, 0.36, 0, 0.24, 0.025, 0.9, '#7b1e2e').box(0.39, 0.345, 0, 0.25, 0.015, 0.91, '#ffffff');
    for (const z of [-0.14, 0.2]) pane(g, 0.355, 0.2, z, 0.012, 0.07, 0.08);
  } else {
    s.box(-0.44, 0.15, 0.1, 0.05, 0.05, 0.2, '#7b1e2e');
  }
  if (end) {
    s.box(-0.42, 0.15, 0, 0.016, 0.24, 0.016, '#2f3440'); pane(g, -0.42, 0.38, 0, 0.045, 0.04, 0.045);
  }
  s.base.identity(); g.base.identity();
}

// ---- The research institute: a small domed hall. ----
export function institute() {
  const s = new Soup(), g = new Soup();
  s.box(0, -0.1, 0, 0.86, 0.13, 0.7, '#cfc4ad').box(0, 0.03, 0, 0.74, 0.34, 0.5, '#efe3cd').box(0, 0.37, 0, 0.8, 0.04, 0.56, '#b9aa92');
  s.cyl(0, 0.41, 0, 0.17, 0.17, 0.1, '#efe3cd', 16).add(new THREE.SphereGeometry(0.175, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#3d8a86', 0, 0.51, 0).cyl(0, 0.67, 0, 0.012, 0.004, 0.14, '#ffc72c', 6);
  for (const e of [1, -1]) {
    for (const x of [-0.12, -0.04, 0.04, 0.12]) s.cyl(x, 0.03, e * 0.29, 0.016, 0.014, 0.28, '#ffffff', 8);
    s.box(0, 0.31, e * 0.28, 0.32, 0.04, 0.1, '#ffffff').gable(0, 0.35, e * 0.28, 0.1, 0.07, 0.32, '#b9aa92', '#ffffff', Math.PI / 2);
    for (const x of [-0.28, -0.21, 0.21, 0.28]) pane(g, x, 0.11, e * 0.25, 0.045, 0.16, 0.012);
  }
  return { body: s.geometry(), lights: g.geometry() };
}

// ---- Tunnel mouth. Track enters at the origin and runs in along +z. ----
const PORTAL = { timber: ['#7a5a3c', '#5d4229'], brick: ['#a4533f', '#d8cbb2'], iron: ['#8f8a80', '#5b6470'], concrete: ['#d3d1c9', '#b4b2aa'] };
export function portal(s, matrix, look, dips) { // dips: the line goes down here, so the roof sinks into the ground behind
  const [wall, trim] = PORTAL[look];
  s.base.copy(matrix);
  if (dips) {
    slab(s, [[0.05, -0.4], [0.05, 0.48], [0.2, 0.48], [1.15, -0.02], [1.15, -0.4]], 0.6, wall);
    slab(s, [[0.16, 0.47], [0.2, 0.51], [1.2, -0.01], [1.2, -0.06]], 0.78, '#7ca548').box(0, 0.48, 0.1, 0.68, 0.05, 0.14, trim);
  } else s.box(0, -0.3, 0.5, 0.56, 0.78, 0.9, wall).box(0, 0.48, 0.5, 0.64, 0.05, 0.98, trim);
  for (const x of [-0.36, 0.36]) s.box(x, -0.3, 0.13, 0.18, 0.62, 0.12, wall).box(x, 0.32, 0.13, 0.2, 0.04, 0.15, trim);
  s.box(0, 0, 0.04, 0.35, 0.3, 0.02, '#101114').add(new THREE.CylinderGeometry(0.175, 0.175, 0.02, 20), '#101114', 0, 0.27, 0.04, Math.PI / 2);
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; s.add(new THREE.BoxGeometry(0.07, 0.055, 0.03), trim, Math.cos(a) * 0.2, 0.27 + Math.sin(a) * 0.2, 0.035, 0, 0, a + Math.PI / 2); }
  for (const x of [-0.2, 0.2]) s.box(x, 0, 0.035, 0.05, 0.27, 0.03, trim);
  s.base.identity();
}


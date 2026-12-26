// Buildings, trees, platforms and rolling stock.
import * as THREE from 'three';
import { Soup } from './kit.js';
import { CARGO } from '../sim/data.js';

const pane = (g, x, y, z, w, h, d) => g.box(x, y, z, w, h, d, '#ffffff');

// ---- Trees ----
export function conifer() {
  const s = new Soup().cyl(0, 0, 0, 0.025, 0.02, 0.1, '#6b4a30', 6);
  s.cyl(0, 0.07, 0, 0.135, 0.03, 0.17, '#3f6b3c', 7).cyl(0, 0.18, 0, 0.105, 0.02, 0.15, '#47763f', 7).cyl(0, 0.28, 0, 0.07, 0, 0.14, '#528246', 7);
  return s.geometry();
}
export function broadleaf() {
  const s = new Soup().cyl(0, 0, 0, 0.025, 0.02, 0.14, '#6b4a30', 6);
  s.add(new THREE.IcosahedronGeometry(0.13, 1), '#5f8f3d', 0, 0.23, 0).add(new THREE.IcosahedronGeometry(0.09, 1), '#6d9c45', 0.07, 0.29, 0.04).add(new THREE.IcosahedronGeometry(0.08, 1), '#557f38', -0.06, 0.2, -0.06);
  return s.geometry();
}

// ---- Town houses: [size][look] -> { body, lights } ----
function cottage(wall, roof) {
  const s = new Soup(), g = new Soup();
  for (const [x, z, w] of [[-0.22, 0.12, 0.34], [0.23, -0.1, 0.32]]) {
    s.box(x, -0.3, z, w, 0.52, 0.42, wall).gable(x, 0.22, z, w + 0.06, 0.17, 0.48, roof, wall);
    s.box(x + 0.07, 0.28, z - 0.1, 0.05, 0.17, 0.05, '#8c4a3a');
    for (const e of [1, -1]) { pane(g, x - 0.08, 0.07, z + e * 0.21, 0.07, 0.08, 0.012); pane(g, x + 0.08, 0.07, z + e * 0.21, 0.07, 0.08, 0.012); }
  }
  return { body: s.geometry(), lights: g.geometry() };
}
function terrace(wall, roof) {
  const s = new Soup(), g = new Soup();
  s.box(0, -0.3, 0, 0.78, 0.74, 0.5, wall);
  s.gable(0, 0.44, 0, 0.56, 0.19, 0.84, roof, wall, Math.PI / 2);
  for (const x of [-0.26, 0, 0.26]) {
    s.box(x + 0.1, 0.5, 0, 0.06, 0.2, 0.07, '#8c4a3a');
    for (const e of [1, -1]) { s.box(x + 0.06, 0, e * 0.252, 0.07, 0.14, 0.01, '#394a63'); pane(g, x - 0.06, 0.06, e * 0.25, 0.08, 0.09, 0.014); pane(g, x, 0.27, e * 0.25, 0.09, 0.09, 0.014); }
  }
  return { body: s.geometry(), lights: g.geometry() };
}
function block(wall, trim) {
  const s = new Soup(), g = new Soup();
  s.box(0, -0.3, 0, 0.76, 1.12, 0.66, wall).box(0, 0.82, 0, 0.82, 0.05, 0.72, trim).box(0.15, 0.87, 0.05, 0.2, 0.1, 0.18, trim);
  s.box(0, 0.19, 0, 0.8, 0.04, 0.7, trim);
  for (let f = 0; f < 3; f++) for (let i = -1; i <= 1; i++) for (const e of [1, -1]) {
    pane(g, i * 0.23, 0.05 + f * 0.25 + (f ? 0.03 : 0), e * 0.33, f ? 0.1 : 0.17, 0.12, 0.014);
    pane(g, e * 0.38, 0.05 + f * 0.25 + (f ? 0.03 : 0), i * 0.2, 0.014, 0.12, 0.1);
  }
  return { body: s.geometry(), lights: g.geometry() };
}
export const houses = () => [
  [cottage('#f1e6cf', '#b3563f'), cottage('#d9a77c', '#6d4a43'), cottage('#e9ecec', '#56606e')],
  [terrace('#b8604a', '#4e5561'), terrace('#ead9b5', '#9c4b3a'), terrace('#cfa06a', '#5d4740')],
  [block('#c9785a', '#efe3cd'), block('#dccdaa', '#7c5a49'), block('#8fa3a6', '#e9e6da')],
];

// ---- Industries, three tiles square, centred on the origin ----
const heap = (s, x, z, r, h, hex) => s.cyl(x, 0, z, r, r * 0.15, h, hex, 9);
const logs = (s, x, z, ry = 0) => {
  const b = s.base.clone();
  s.base.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z));
  for (const [i, n] of [[0, 4], [1, 3], [2, 2]]) for (let k = 0; k < n; k++) s.barrel((k - (n - 1) / 2) * 0.13, 0.065 + i * 0.11, 0, 0.062, 0.7, k % 2 ? '#a8713f' : '#96623a', 7);
  s.base.copy(b);
};
export const works = {
  mine() {
    const s = new Soup(), g = new Soup();
    s.box(-0.65, -0.05, -0.55, 0.75, 0.55, 0.6, '#a5553f').gable(-0.65, 0.5, -0.55, 0.82, 0.22, 0.68, '#4e5561', '#a5553f');
    s.box(0.75, -0.05, 0.75, 0.9, 0.4, 0.45, '#b8604a').gable(0.75, 0.35, 0.75, 0.55, 0.18, 0.98, '#4e5561', '#b8604a', Math.PI / 2);
    // Headframe and winding wheels
    for (const x of [-0.17, 0.17]) for (const z of [-0.17, 0.17]) s.add(new THREE.CylinderGeometry(0.025, 0.035, 1.5, 6), '#3c4a58', 0.35 + x * 0.8, 0.74, -0.5 + z * 0.8, z * 0.25, 0, -x * 0.25);
    s.add(new THREE.BoxGeometry(0.05, 1.7, 0.05), '#3c4a58', 0, 0.72, -0.5, 0, 0, -0.55);
    s.box(0.35, 1.42, -0.5, 0.36, 0.05, 0.36, '#3c4a58').box(0.35, 0.7, -0.5, 0.3, 0.04, 0.3, '#3c4a58');
    for (const z of [-0.58, -0.42]) s.add(new THREE.TorusGeometry(0.17, 0.022, 6, 18), '#7b1e2e', 0.35, 1.6, z);
    s.cyl(-1.05, 0, -1.05, 0.1, 0.075, 1.35, '#8f4536', 10);
    heap(s, -0.7, 0.7, 0.5, 0.5, '#2b2d33'); heap(s, -0.15, 0.95, 0.35, 0.32, '#34363d');
    for (const x of [-0.85, -0.6, -0.35]) pane(g, x, 0.15, -0.25, 0.1, 0.14, 0.02);
    for (const x of [0.5, 0.75, 1]) pane(g, x, 0.1, 0.975, 0.1, 0.12, 0.02);
    return { body: s.geometry(), lights: g.geometry(), smoke: [[-1.05, 1.4, -1.05, 0.5]] };
  },
  power() {
    const s = new Soup(), g = new Soup();
    const curve = [[0.5, 0], [0.42, 0.35], [0.345, 0.75], [0.33, 1], [0.37, 1.35]].map(([x, y]) => new THREE.Vector2(x, y));
    const inside = [[0.36, 1.35], [0.3, 1], [0.3, 0.6]].map(([x, y]) => new THREE.Vector2(x, y));
    for (const x of [-0.85, 0.2]) s.add(new THREE.LatheGeometry(curve, 24), '#dcd5c6', x, 0, -0.8).add(new THREE.LatheGeometry(inside, 24), '#8d877c', x, 0, -0.8);
    s.box(-0.15, -0.05, 0.6, 1.7, 0.7, 0.7, '#a5553f').box(-0.15, 0.65, 0.6, 1.76, 0.06, 0.76, '#efe3cd').box(0.45, 0.65, 0.6, 0.5, 0.32, 0.6, '#a5553f');
    s.cyl(1.12, 0, 0.35, 0.13, 0.09, 1.9, '#b8604a', 14).cyl(1.12, 1.72, 0.35, 0.1, 0.1, 0.08, '#efe3cd', 14);
    heap(s, 1.05, 1.05, 0.35, 0.28, '#2b2d33');
    for (let i = 0; i < 6; i++) pane(g, -0.85 + i * 0.27, 0.15, 0.95, 0.13, 0.36, 0.02);
    return { body: s.geometry(), lights: g.geometry(), smoke: [[-0.85, 1.35, -0.8, 1.1], [0.2, 1.35, -0.8, 1.1], [1.12, 1.95, 0.35, 0.6]] };
  },
  forest() {
    const s = new Soup(), g = new Soup();
    s.box(0.7, -0.05, 0.75, 0.6, 0.35, 0.42, '#96623a').gable(0.7, 0.3, 0.75, 0.5, 0.2, 0.7, '#55704a', '#96623a', Math.PI / 2);
    logs(s, -0.1, 0.9, 0.3); logs(s, 0.75, 0.15, Math.PI / 2);
    pane(g, 0.6, 0.08, 0.96, 0.1, 0.1, 0.02);
    return { body: s.geometry(), lights: g.geometry(), smoke: [], trees: true };
  },
  sawmill() {
    const s = new Soup(), g = new Soup();
    s.box(-0.35, -0.05, -0.45, 1.5, 0.5, 1, '#c79a62');
    for (const x of [-0.85, -0.35, 0.15]) s.gable(x, 0.45, -0.45, 0.5, 0.26, 1.04, '#7b1e2e', '#c79a62');
    s.cyl(0.85, 0, -0.95, 0.11, 0.08, 1.15, '#8f4536', 12);
    logs(s, 0.9, 0.1); logs(s, -0.75, 0.85, Math.PI / 2);
    for (let i = 0; i < 3; i++) s.box(0.35 + (i % 2) * 0.03, i * 0.09, 0.9, 0.5, 0.07, 0.42, i % 2 ? '#ddb87c' : '#e6c68e');
    heap(s, 1.1, 0.95, 0.25, 0.2, '#e6c68e');
    for (const x of [-0.8, -0.35, 0.1]) pane(g, x, 0.13, 0.055, 0.2, 0.16, 0.02);
    return { body: s.geometry(), lights: g.geometry(), smoke: [[0.85, 1.2, -0.95, 0.45]] };
  },
  factory() {
    const s = new Soup(), g = new Soup();
    s.box(-0.1, -0.05, -0.3, 2, 0.6, 1.3, '#b8604a').box(-0.1, 0.55, -0.3, 2.06, 0.05, 1.36, '#efe3cd');
    // Saw-tooth roof with north lights
    for (const x of [-0.85, -0.35, 0.15, 0.65]) {
      s.add(new THREE.BoxGeometry(0.52, 0.04, 1.24), '#56606e', x, 0.72, -0.3, 0, 0, 0.5);
      s.box(x + 0.22, 0.6, -0.3, 0.03, 0.24, 1.24, '#efe3cd'); pane(g, x + 0.24, 0.63, -0.3, 0.02, 0.17, 1.1);
    }
    s.cyl(1.15, 0, -1, 0.13, 0.085, 1.7, '#8f4536', 14).cyl(1.15, 1.55, -1, 0.1, 0.1, 0.07, '#efe3cd', 14);
    s.box(-0.8, 0, 0.85, 0.8, 0.12, 0.5, '#b9aa92');
    for (const [x, z, h] of [[-1, 0.75, '#3f7f9c'], [-0.7, 0.8, '#a8713f'], [-0.75, 1, '#3f7f9c'], [0.35, 0.8, '#a8713f'], [0.6, 0.95, '#3f7f9c']]) s.box(x, x < 0 ? 0.12 : 0, z, 0.2, 0.18, 0.2, h);
    for (let i = 0; i < 6; i++) pane(g, -0.9 + i * 0.32, 0.12, 0.355, 0.18, 0.3, 0.02);
    return { body: s.geometry(), lights: g.geometry(), smoke: [[1.15, 1.75, -1, 0.6]], dark: true };
  },
  wells() {
    const s = new Soup(), g = new Soup();
    s.box(0, -0.02, 0, 2.8, 0.03, 2.8, '#b99f78');
    for (const [x, z, a] of [[-0.75, -0.7, 0.2], [0.55, 0.1, -0.15], [-0.6, 0.75, 0.1]]) { // nodding pumps
      s.box(x, 0, z, 0.3, 0.05, 0.85, '#8d877c');
      for (const e of [-0.09, 0.09]) s.add(new THREE.BoxGeometry(0.035, 0.52, 0.035), '#7b1e2e', x + e, 0.28, z + 0.06, 0.2).add(new THREE.BoxGeometry(0.035, 0.52, 0.035), '#7b1e2e', x + e, 0.28, z - 0.06, -0.2);
      s.add(new THREE.BoxGeometry(0.06, 0.07, 0.85), '#3c4a58', x, 0.56, z, a).add(new THREE.BoxGeometry(0.08, 0.2, 0.09), '#26282e', x, 0.54 - a * 0.42, z + 0.43, a);
      s.wheel(x, 0.18, z - 0.32, 0.13, 0.16, '#3c4a58').box(x, 0, z + 0.43, 0.03, 0.42, 0.03, '#d5d8dd');
    }
    const tower = [0.85, -0.85]; // the first derrick, in timber
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.add(new THREE.BoxGeometry(0.04, 1.6, 0.04), '#8d6b48', tower[0] + a * 0.15, 0.78, tower[1] + b * 0.15, b * 0.14 * -1, 0, a * 0.14);
    for (const [y, w] of [[0.3, 0.5], [0.7, 0.4], [1.1, 0.27], [1.5, 0.16]]) s.box(tower[0], y, tower[1], w, 0.035, w, '#8d6b48');
    for (const x of [0.75, 1.15]) s.cyl(x, 0, 0.95, 0.19, 0.19, 0.34, '#d9dcd9', 18).cyl(x, 0.34, 0.95, 0.19, 0.05, 0.06, '#8d929c', 18);
    pane(g, tower[0], 1.56, tower[1], 0.06, 0.05, 0.06);
    return { body: s.geometry(), lights: g.geometry(), smoke: [] };
  },
  rig() {
    const s = new Soup(), g = new Soup();
    for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) s.cyl(x, -0.6, z, 0.11, 0.1, 1.45, '#ffc72c', 14);
    for (const e of [-0.8, 0.8]) { s.box(0, 0.25, e, 1.6, 0.06, 0.06, '#ffc72c').box(e, 0.25, 0, 0.06, 0.06, 1.6, '#ffc72c'); }
    s.box(0, 0.8, 0, 2.1, 0.14, 2.1, '#5d6f7d').box(0, 0.94, 0, 2.16, 0.03, 2.16, '#8d929c');
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.add(new THREE.BoxGeometry(0.05, 1.5, 0.05), '#c8322f', 0.3 + a * 0.17, 1.68, -0.3 + b * 0.17, b * -0.16, 0, a * 0.16);
    for (const [y, w] of [[1.2, 0.6], [1.6, 0.44], [2, 0.3], [2.38, 0.16]]) s.box(0.3, y, -0.3, w, 0.035, w, '#c8322f');
    s.box(-0.65, 0.97, -0.6, 0.6, 0.42, 0.55, '#f4f5f3').box(-0.65, 1.39, -0.6, 0.66, 0.03, 0.6, '#d9641e');
    s.cyl(-0.65, 1.42, -0.6, 0.05, 0.05, 0.05, '#8d929c').cyl(-0.7, 0.97, 0.65, 0.4, 0.4, 0.05, '#3a3d45', 24).box(-0.7, 1.02, 0.65, 0.3, 0.004, 0.06, '#ffffff').box(-0.82, 1.02, 0.65, 0.05, 0.005, 0.34, '#ffffff').box(-0.58, 1.02, 0.65, 0.05, 0.005, 0.34, '#ffffff');
    s.cyl(0.8, 0.97, 0.75, 0.14, 0.14, 0.32, '#d9dcd9', 16).add(new THREE.CylinderGeometry(0.03, 0.03, 1, 8), '#5d6f7d', 1.3, 1.25, 0.2, 0, 0, -0.9);
    for (let i = 0; i < 4; i++) for (const y of [1.05, 1.22]) pane(g, -0.86 + i * 0.14, y, -0.32, 0.07, 0.07, 0.012);
    pane(g, 0.3, 2.42, -0.3, 0.06, 0.06, 0.06);
    return { body: s.geometry(), lights: g.geometry(), smoke: [[1.7, 1.6, 0.2, 0.5]], dark: true };
  },
  refinery() {
    const s = new Soup(), g = new Soup();
    s.box(0, -0.03, 0, 2.8, 0.04, 2.8, '#c4c2b9');
    for (const [x, z, r, h] of [[-0.95, -0.95, 0.11, 1.5], [-0.6, -0.95, 0.09, 1.85], [-0.3, -0.95, 0.14, 1.15]]) {
      s.cyl(x, 0, z, r, r, h, '#d9dcd9', 16).add(new THREE.SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), '#d9dcd9', x, h, z);
      for (let y = 0.35; y < h; y += 0.4) { s.cyl(x, y, z, r + 0.045, r + 0.045, 0.025, '#5d6f7d', 16); pane(g, x + r + 0.03, y + 0.05, z, 0.025, 0.03, 0.025); }
    }
    for (const [x, z] of [[0.55, -0.85], [1.05, -0.85], [0.8, -0.35]]) s.cyl(x, 0, z, 0.23, 0.23, 0.36, '#f4f5f3', 22).cyl(x, 0.36, z, 0.23, 0.04, 0.05, '#c9ccd0', 22).cyl(x, 0.1, z, 0.234, 0.234, 0.05, '#c23b3b', 22);
    for (const x of [-0.8, -0.2]) { s.add(new THREE.SphereGeometry(0.27, 20, 14), '#efe3cd', x, 0.38, 0.75); for (let i = 0; i < 5; i++) s.cyl(x + Math.cos(i * 1.257) * 0.2, 0, 0.75 + Math.sin(i * 1.257) * 0.2, 0.018, 0.018, 0.32, '#5d6f7d', 6); }
    for (const y of [0.3, 0.38, 0.46]) s.add(new THREE.CylinderGeometry(0.022, 0.022, 2.1, 8), '#8d929c', -0.1, y, -0.35 + (y - 0.3) * 0.5, 0, 0, Math.PI / 2);
    for (const x of [-1, -0.4, 0.2, 0.8]) s.box(x, 0, -0.32, 0.03, 0.5, 0.14, '#5d6f7d');
    s.box(0.85, 0, 0.75, 0.75, 0.35, 0.45, '#b8604a').box(0.85, 0.35, 0.75, 0.8, 0.03, 0.5, '#efe3cd');
    s.cyl(1.25, 0, 0.15, 0.03, 0.025, 1.6, '#8d929c', 8);
    for (const x of [0.65, 0.85, 1.05]) pane(g, x, 0.12, 0.98, 0.1, 0.12, 0.02);
    pane(g, 1.25, 1.6, 0.15, 0.05, 0.08, 0.05);
    return { body: s.geometry(), lights: g.geometry(), smoke: [[1.25, 1.72, 0.15, 0.4], [-0.6, 1.95, -0.95, 0.5]] };
  },
  plastics() {
    const s = new Soup(), g = new Soup();
    s.box(-0.35, -0.05, -0.35, 1.7, 0.6, 1.4, '#e9ecec').box(-0.35, 0.4, -0.35, 1.72, 0.1, 1.42, '#d0659b').box(-0.35, 0.55, -0.35, 1.6, 0.05, 1.3, '#c9ccd0');
    for (const x of [-0.8, -0.35, 0.1]) s.box(x, 0.6, -0.5, 0.24, 0.12, 0.24, '#8d929c');
    for (const z of [-0.95, -0.45, 0.05]) { s.cyl(0.95, 0.3, z, 0.2, 0.2, 0.85, '#f4f5f3', 20).cyl(0.95, 0.12, z, 0.05, 0.2, 0.18, '#c9ccd0', 20).cyl(0.95, 1.15, z, 0.2, 0.03, 0.1, '#d0659b', 20); for (const e of [-0.14, 0.14]) s.box(0.95 + e, 0, z, 0.03, 0.32, 0.03, '#5d6f7d'); }
    s.box(0.95, 1.26, -0.45, 0.08, 0.05, 1.2, '#5d6f7d');
    for (const [x, z, h] of [[-0.95, 0.85, '#d0659b'], [-0.6, 0.85, '#ffc72c'], [-0.25, 0.9, '#3f7f9c'], [-0.6, 1.1, '#d0659b']]) s.box(x, 0, z, 0.28, 0.16, 0.2, h);
    for (let i = 0; i < 5; i++) pane(g, -1 + i * 0.32, 0.14, 0.355, 0.2, 0.18, 0.02);
    return { body: s.geometry(), lights: g.geometry(), smoke: [[-0.8, 0.8, -0.5, 0.4]] };
  },
};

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

// ---- Rolling stock. Forward is +z, wheels stand on y = 0. An engine fills one tile. ----
const DARK = '#26282e';
const wheels = (s, zs, r = 0.036, hex = DARK) => { for (const z of zs) for (const x of [-0.088, 0.088]) s.wheel(x, r, z, r, 0.018, hex); };
// A side outline of [z, y] points given a width.
function slab(s, points, w, hex, x = 0) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2).rotateY(-Math.PI / 2);
  return s.add(g, hex, x);
}
const ball = (r, x, y, z) => { const g = new THREE.SphereGeometry(r, 14, 10); g.scale(x, y, z); return g; };

// Each steam engine: colours, wheels [leading, driving, radius, trailing], boiler radius, chimney [height, radius].
const STEAM = {
  pioneer: { body: '#e2b22d', trim: '#ffffff', wheels: [0, 1, 0.075, 1], boiler: 0.055, chimney: [0.24, 0.02], cab: 'none', tender: 'barrel', wheel: '#e2b22d' },
  hauler: { body: '#3b3f47', trim: '#b98b3e', wheels: [0, 2, 0.055, 0], boiler: 0.066, chimney: [0.19, 0.024], cab: 'none', tender: 'small' },
  single: { body: '#2f6b46', trim: '#e4c66a', wheels: [1, 1, 0.098, 1], boiler: 0.062, chimney: [0.13, 0.024], dome: 0.045, cab: 'open', tender: 'small', wheel: '#7b1e2e' },
  ironside: { body: '#8a4b2a', trim: '#e4c66a', wheels: [0, 3, 0.052, 0], boiler: 0.068, chimney: [0.12, 0.025], dome: 0.036, cab: 'open', tender: 'box' },
  meteor: { body: '#25557e', trim: '#ffffff', wheels: [1, 2, 0.076, 0], boiler: 0.066, chimney: [0.11, 0.024], dome: 0.038, cab: 'open', tender: 'box', wheel: '#7b1e2e' },
  tank: { body: '#2b2d33', trim: '#c8322f', wheels: [0, 3, 0.048, 1], boiler: 0.064, chimney: [0.09, 0.024], dome: 0.03, cab: 'full', tender: 'van', tanks: true },
  mammoth: { body: '#33363d', trim: '#8d929c', wheels: [0, 4, 0.05, 0], boiler: 0.079, chimney: [0.07, 0.03], dome: 0.033, cab: 'full', tender: 'box' },
  flyer: { body: '#4f8f5b', trim: '#f0cf73', wheels: [2, 2, 0.078, 1], boiler: 0.07, chimney: [0.085, 0.026], dome: 0.034, cab: 'full', tender: 'box' },
  allrounder: { body: '#7b1e2e', trim: '#f0cf73', wheels: [2, 3, 0.06, 0], boiler: 0.075, chimney: [0.07, 0.027], dome: 0.032, cab: 'full', tender: 'box' },
  pacific: { body: '#1f5a3c', trim: '#ffffff', wheels: [2, 3, 0.064, 1], boiler: 0.08, chimney: [0.05, 0.029], dome: 0.026, cab: 'full', tender: 'big', boards: true },
  streamliner: { body: '#8fa6b8', trim: '#33475b', wheels: [2, 3, 0.062, 1], boiler: 0.08, stream: true, cab: 'full', tender: 'big' },
  titan: { body: '#202227', trim: '#c8322f', wheels: [1, 5, 0.045, 0], boiler: 0.088, chimney: [0.035, 0.034], dome: 0.024, cab: 'full', tender: 'big', boards: true },
};
function steam(look, livery) {
  const s = new Soup(), g = new Soup(), body = livery ?? look.body, { trim, boiler: r } = look, y = 0.095 + r, [lead, drive, dr, trail] = look.wheels;
  s.box(0, 0.06, 0, 0.16, 0.03, 0.58, DARK).box(0, 0.062, 0.29, 0.2, 0.045, 0.02, '#c8322f');
  for (const x of [-0.06, 0.06]) s.barrel(x, 0.085, 0.305, 0.014, 0.02, '#8d929c', 8);
  let z = 0.245;
  for (let i = 0; i < lead; i++) { wheels(s, [z], 0.028); z -= 0.066; }
  z -= Math.max(0, dr - 0.036);
  const first = z;
  wheels(s, Array.from({ length: drive }, (_, i) => z - i * (dr * 2 + 0.006)), dr, look.wheel ?? '#7b1e2e');
  z -= (drive - 1) * (dr * 2 + 0.006);
  if (drive > 1) for (const x of [-0.102, 0.102]) s.box(x, dr - 0.008, (first + z) / 2, 0.008, 0.014, first - z + 0.03, '#d5d8dd');
  if (trail) wheels(s, [Math.max(-0.25, z - dr - 0.04)], 0.03);
  if (look.stream) {
    slab(s, [[-0.1, 0.07], [0.3, 0.07], [0.315, 0.1], [0.27, 0.19], [0.17, 0.255], [-0.1, 0.262]], 0.185, body);
    s.box(0, 0.11, 0.1, 0.19, 0.02, 0.37, trim).box(0, 0.255, 0.06, 0.05, 0.02, 0.1, DARK);
  } else {
    s.barrel(0, y, 0.08, r, 0.36, body).barrel(0, y, 0.262, r + 0.003, 0.045, DARK);
    for (const b of [-0.04, 0.07, 0.18]) s.barrel(0, y, b, r + 0.002, 0.01, trim);
    const [h, w] = look.chimney;
    s.cyl(0, y + r - 0.012, 0.255, w * 0.85, w, h + 0.012, DARK, 12).cyl(0, y + r + h - 0.012, 0.255, w * 1.25, w * 1.25, 0.014, look.trim, 12);
    if (look.dome) s.add(ball(look.dome, 1, 1.15, 1), '#d8a53a', 0, y + r, 0.08);
    if (look.tanks) for (const x of [-0.08, 0.08]) s.box(x, 0.095, 0.05, 0.04, 0.11, 0.28, body).box(x, 0.15, 0.05, 0.043, 0.01, 0.282, trim);
    else for (const x of [-0.09, 0.09]) s.box(x, 0.09, 0.09, 0.024, 0.014, 0.36, body);
    if (look.boards) for (const x of [-0.092, 0.092]) s.box(x, 0.1, 0.235, 0.006, 0.12, 0.09, DARK);
    s.barrel(0, y, 0.287, r * 0.8, 0.008, '#3a3d45');
  }
  if (look.cab === 'none') s.box(0, 0.09, -0.2, 0.15, 0.02, 0.18, '#6d4a2e').box(0, 0.09, -0.12, 0.13, y + r - 0.08, 0.05, look.body === '#e2b22d' ? '#b98b3e' : DARK);
  else {
    const deep = look.cab === 'open' ? 0.09 : 0.16;
    s.box(0, 0.09, -0.12 - deep / 2, 0.19, 0.17, deep, body).box(0, 0.26, -0.14 - deep / 2, 0.215, 0.016, deep + 0.07, look.stream ? body : DARK);
    for (const x of [-0.097, 0.097]) { s.box(x, 0.12, -0.12 - deep / 2, 0.004, 0.012, deep, trim); pane(g, x, 0.18, -0.12 - deep / 2, 0.006, 0.05, deep * 0.5); }
  }
  g.cyl(0, y + r + (look.stream ? 0.0 : 0.002), 0.288, 0.012, 0.012, 0.022, '#fff', 8);
  return { body: s.geometry(), lights: g.geometry(), len: 0.62, chimney: [0, look.stream ? 0.29 : y + r + look.chimney[0] + 0.02, look.stream ? 0.08 : 0.255] };
}
function tender(look, livery) {
  const s = new Soup(), g = new Soup(), body = livery ?? look.body, big = look.tender === 'big';
  s.box(0, 0.06, 0, 0.16, 0.028, 0.32, DARK);
  if (look.tender === 'barrel') { wheels(s, [-0.09, 0.09], 0.045, look.wheel); s.box(0, 0.088, 0, 0.17, 0.02, 0.3, body).barrel(0, 0.165, -0.05, 0.058, 0.17, '#8a5a34').barrel(0, 0.165, -0.1, 0.06, 0.012, DARK).barrel(0, 0.165, 0, 0.06, 0.012, DARK).box(0, 0.108, 0.1, 0.12, 0.04, 0.08, DARK); }
  else if (look.tender === 'van') { wheels(s, [-0.1, 0.1]); s.box(0, 0.088, 0, 0.18, 0.13, 0.3, '#6d4a43').box(0, 0.218, 0, 0.2, 0.016, 0.34, '#8d929c'); for (const x of [-0.092, 0.092]) pane(g, x, 0.15, 0.06, 0.006, 0.04, 0.05); }
  else {
    const h = big ? 0.155 : look.tender === 'small' ? 0.085 : 0.12;
    wheels(s, big ? [-0.12, -0.045, 0.045, 0.12] : [-0.1, 0, 0.1], big ? 0.032 : 0.038);
    s.box(0, 0.088, 0, 0.185, h, 0.32, body).box(0, 0.088 + h * 0.3, 0, 0.189, 0.01, 0.322, look.trim).box(0, 0.088 + h, 0.02, 0.14, 0.025, 0.24, '#1f2025');
  }
  return { body: s.geometry(), lights: g.p.length ? g.geometry() : null, len: 0.36 };
}
const MODERN = {
  diesel: { body: '#2f6b46', stripe: '#e8e4d4', roof: '#8d929c', nose: 'cab' },
  electric: { body: '#25557e', stripe: '#ffffff', roof: '#c9ccc8', nose: 'box', wires: true },
  twin: { body: '#1f6470', stripe: '#ffffff', roof: '#d9dcd9', nose: 'bulldog', front: '#ffc72c' },
  intercity: { body: '#2a4b8d', stripe: '#ffc72c', roof: '#d9dcd9', nose: 'wedge', front: '#ffc72c' },
  regent: { body: '#c9ccd0', stripe: '#7b1e2e', roof: '#3a3d45', nose: 'wedge', wires: true },
  bullet: { body: '#f4f5f3', stripe: '#1a87a8', roof: '#f4f5f3', nose: 'bullet', wires: true },
  atlas: { body: '#d9641e', stripe: '#26282e', roof: '#3a3d45', nose: 'cab', front: '#ffc72c' },
};
function modern(look, livery) {
  const s = new Soup(), g = new Soup(), body = livery ?? look.body, { stripe, roof, nose } = look, front = look.front ?? stripe;
  s.box(0, 0.05, 0, 0.16, 0.045, 0.86, DARK);
  for (const e of [-1, 1]) wheels(s, [e * 0.3 - 0.07, e * 0.3, e * 0.3 + 0.07], 0.034);
  const pair = (z, y, w, h, d) => { for (const e of [-1, 1]) pane(g, 0, y, e * z, w, h, d); };
  if (nose === 'cab') { // one cab, long low bonnet
    s.box(0, 0.09, 0, 0.19, 0.03, 0.96, body).box(0, 0.12, -0.12, 0.15, 0.13, 0.68, body).box(0, 0.12, 0.31, 0.195, 0.19, 0.18, body).box(0, 0.12, 0.435, 0.16, 0.09, 0.08, front);
    s.box(0, 0.31, 0.31, 0.21, 0.016, 0.21, roof).box(0, 0.16, -0.12, 0.154, 0.024, 0.684, stripe).box(0, 0.25, -0.12, 0.1, 0.014, 0.5, roof);
    for (const z of [0.215, 0.405]) pane(g, 0, 0.23, z, 0.15, 0.055, 0.012);
    for (const x of [-0.099, 0.099]) pane(g, x, 0.23, 0.31, 0.006, 0.055, 0.1);
  } else if (nose === 'box') {
    s.box(0, 0.09, 0, 0.195, 0.16, 0.94, body).box(0, 0.125, 0, 0.199, 0.022, 0.944, stripe).box(0, 0.25, 0, 0.18, 0.018, 0.88, roof);
    pair(0.468, 0.18, 0.15, 0.045, 0.012);
    for (const x of [-0.099, 0.099]) for (const z of [-0.36, -0.12, 0, 0.12, 0.36]) pane(g, x, 0.175, z, 0.006, 0.045, 0.06);
  } else if (nose === 'bulldog') {
    slab(s, [[-0.48, 0.09], [0.48, 0.09], [0.48, 0.17], [0.42, 0.19], [0.385, 0.25], [-0.385, 0.25], [-0.42, 0.19], [-0.48, 0.17]], 0.195, body);
    s.box(0, 0.12, 0, 0.199, 0.026, 0.9, stripe).box(0, 0.25, 0, 0.17, 0.016, 0.74, roof);
    for (const e of [-1, 1]) { s.box(0, 0.095, e * 0.48, 0.17, 0.07, 0.012, front); for (const x of [-0.046, 0.046]) g.add(new THREE.BoxGeometry(0.07, 0.05, 0.01), '#fff', x, 0.217, e * 0.41, e * -0.53); }
    for (const x of [-0.099, 0.099]) for (const z of [-0.33, 0.33]) pane(g, x, 0.19, z, 0.006, 0.04, 0.05);
  } else {
    const bullet = nose === 'bullet';
    slab(s, bullet
      ? [[-0.48, 0.07], [0.42, 0.07], [0.5, 0.09], [0.47, 0.115], [0.36, 0.17], [0.24, 0.225], [0.12, 0.25], [-0.48, 0.25]]
      : [[-0.48, 0.07], [0.47, 0.07], [0.49, 0.1], [0.46, 0.14], [0.35, 0.23], [0.29, 0.25], [-0.48, 0.25]], 0.195, body);
    s.box(0, bullet ? 0.1 : 0.115, -0.05, 0.199, bullet ? 0.02 : 0.045, bullet ? 0.86 : 0.8, stripe).box(0, 0.25, -0.12, 0.17, 0.014, 0.66, roof);
    if (!bullet) s.add(new THREE.BoxGeometry(0.175, 0.05, 0.01), front, 0, 0.115, 0.482, -0.45);
    g.add(new THREE.BoxGeometry(0.15, 0.07, 0.012), '#fff', 0, bullet ? 0.203 : 0.19, bullet ? 0.302 : 0.412, bullet ? -1.12 : -0.88);
    for (const x of [-0.099, 0.099]) { pane(g, x, 0.185, 0.24, 0.006, 0.04, 0.05); pane(g, x, 0.185, -0.4, 0.006, 0.04, 0.06); }
  }
  for (const x of [-0.06, 0.06]) pane(g, x, 0.1, nose === 'bullet' ? 0.482 : 0.484, 0.025, 0.018, 0.012);
  if (look.wires) { // pantograph up to the wire
    const z = -0.22;
    s.box(0, 0.268, z, 0.1, 0.012, 0.1, DARK);
    s.add(new THREE.BoxGeometry(0.012, 0.16, 0.012), DARK, 0, 0.33, z + 0.04, 0.75).add(new THREE.BoxGeometry(0.012, 0.13, 0.012), DARK, 0, 0.42, z + 0.045, -0.75).box(0, 0.462, z, 0.16, 0.01, 0.02, DARK);
  }
  return { body: s.geometry(), lights: g.geometry(), len: 0.98, chimney: look.wires ? null : [0, 0.29, -0.1] };
}

const COACH = [['#d8a53a', '#26282e', '#4a3a2c'], ['#7b1e2e', '#f1e6cf', '#5a5f68'], ['#7b1e2e', '#f1e6cf', '#8d929c'], ['#2a4b8d', '#e3e5e4', '#9aa0a8'], ['#e9ecec', '#26282e', '#d3d6d6']];
function wagon(cargo, gen, livery) {
  const kind = CARGO[cargo].look;
  const s = new Soup(), g = new Soup(), c = new Soup(), bogies = gen > 1, L = bogies ? 0.46 : 0.42, up = [0, 0, 0.015, 0.03, 0.03][gen], H = up;
  const frame = ['#5d4229', DARK, DARK, '#4b5058', '#6b6f78'][gen];
  s.box(0, 0.055, 0, 0.15, 0.03, L + 0.02, frame);
  wheels(s, bogies ? [-0.18, -0.115, 0.115, 0.18] : [-0.13, 0.13], bogies ? 0.028 : 0.036);
  const side = ['#7a5a3c', '#8f4536', '#6d4a43', '#4b5a63', '#a9b0b5'][gen];
  if (kind === 'coal') {
    s.box(0, 0.085, 0, 0.19, 0.015, L, side);
    for (const x of [-0.09, 0.09]) s.box(x, 0.085, 0, 0.014, 0.1 + H, L, side);
    for (const z of [-L / 2 + 0.005, L / 2 - 0.005]) s.box(0, 0.085, z, 0.19, 0.1 + H, 0.014, side);
    if (gen > 1) for (const z of [-0.12, 0, 0.12]) for (const x of [-0.099, 0.099]) s.box(x, 0.085, z, 0.008, 0.1 + H, 0.014, frame);
    c.box(0, 0.09, 0, 0.165, 0.07 + H, L - 0.025, '#24262b').gable(0, 0.16 + H, 0, 0.165, 0.045, L - 0.025, '#2f3138');
  } else if (kind === 'timber') {
    s.box(0, 0.085, 0, 0.18, 0.015, L, side);
    for (const z of [-0.16, 0, 0.16]) for (const x of [-0.092, 0.092]) s.box(x, 0.09, z, 0.012, 0.13 + H, 0.016, frame);
    const rows = gen > 1 ? 3 : 2;
    for (let j = 0; j < rows; j++) for (let i = 0; i < 3 - j % 2; i++) c.barrel((i - (2 - j % 2) / 2) * 0.056, 0.13 + j * 0.046, 0, 0.028, L - 0.02, i % 2 ? '#96623a' : '#a8713f', 8);
  } else if (kind === 'planks') {
    s.box(0, 0.085, 0, 0.19, 0.015, L, side);
    for (const z of [-0.15, 0.15]) for (const x of [-0.09, 0.09]) s.box(x, 0.09, z, 0.012, 0.12 + H, 0.016, frame);
    for (const z of [-0.105, 0.105]) for (let i = 0; i < 4; i++) c.box(i % 2 * 0.004, 0.1 + i * 0.032, z, 0.155, 0.028, 0.19, i % 2 ? '#ddb87c' : '#e6c68e');
  } else if (kind === 'tank') { // a barrel on a frame, banded in the colour of what it carries
    const r = 0.078 + H * 0.6, y = 0.1 + r;
    s.barrel(0, y, 0, r, L - 0.03, ['#5a4a3e', '#26282e', '#33363d', '#c9ccd0', '#e3e5e4'][gen], 18).barrel(0, y, 0, r + 0.003, 0.075, CARGO[cargo].color, 18).cyl(0, y + r - 0.012, 0, 0.032, 0.032, 0.04, frame, 12);
    for (const z of [-0.14, 0.14]) s.box(0, 0.085, z, 0.13, 0.04, 0.03, frame);
  } else if (kind === 'hopper') {
    s.box(0, 0.13, 0, 0.185, 0.11 + H, L, '#e3e5e4').box(0, 0.18, 0, 0.19, 0.03, L + 0.002, CARGO[cargo].color).box(0, 0.24 + H, 0, 0.1, 0.014, L - 0.04, '#8d929c');
    for (const z of [-0.11, 0.11]) s.add(new THREE.CylinderGeometry(0.11, 0.03, 0.06, 4), '#c9ccd0', 0, 0.105, z, 0, Math.PI / 4);
  } else if (kind === 'goods') {
    if (gen > 2) { // containers
      s.box(0, 0.085, 0, 0.18, 0.012, L, frame);
      const boxes = [['#3f7f9c', -1], ['#c2620e', 1]];
      for (const [hex, e] of boxes) { s.box(0, 0.097, e * L * 0.25, 0.185, 0.165, L * 0.48, hex); for (const z of [-0.06, 0, 0.06]) s.box(0, 0.11, e * L * 0.25 + z, 0.19, 0.14, 0.012, hex); }
    } else {
      const hex = ['#8a6a48', '#3f7f9c', '#6b4a3a'][gen];
      s.box(0, 0.085, 0, 0.19, 0.15 + H, L, hex).box(0, 0.09, 0, 0.196, 0.13 + H, 0.12, gen === 1 ? '#34697f' : '#5a4030').gable(0, 0.235 + H, 0, 0.2, 0.03, L + 0.02, '#d9dcd9');
    }
  } else {
    const [a, b, roof] = COACH[gen], paint1 = livery ?? (gen === 0 ? a : '#7b1e2e'), D = L + 0.03;
    const low = gen === 4 ? b : paint1, high = gen === 0 ? paint1 : gen === 4 ? '#f4f5f3' : b;
    s.box(0, 0.085, 0, 0.19, 0.075, D, gen === 4 ? '#f4f5f3' : low).box(0, 0.16, 0, 0.186, 0.065, D - 0.004, high).box(0, 0.225, 0, 0.2, 0.016, D + 0.01, roof);
    if (gen === 4) s.box(0, 0.1, 0, 0.194, 0.022, D + 0.002, paint1);
    if (gen > 0 && gen < 4) s.box(0, 0.24, 0, 0.13, 0.014, D - 0.02, roof);
    if (gen === 0) { for (const z of [-0.07, 0.07]) s.box(0, 0.085, z, 0.196, 0.14, 0.012, b); s.box(0, 0.24, 0, 0.12, 0.04, 0.2, '#6d4a2e'); }
    const zs = gen === 0 ? [-0.14, 0, 0.14] : gen > 2 ? [-0.18, -0.09, 0, 0.09, 0.18] : [-0.17, -0.085, 0, 0.085, 0.17];
    for (const z of zs) for (const x of [-0.094, 0.094]) pane(g, x, 0.168, z, 0.006, 0.045, gen > 2 ? 0.075 : 0.055);
  }
  return { body: s.geometry(), lights: g.p.length ? g.geometry() : null, load: c.p.length ? c.geometry() : null, len: 0.5 };
}

// Models are made once for each livery and shared by every train that uses them.
const made = new Map();
const once = (key, make) => { if (!made.has(key)) made.set(key, make()); return made.get(key); };
export const engineCars = (id, livery) => once(`${id}|${livery ?? ''}`, () => (STEAM[id] ? [steam(STEAM[id], livery), tender(STEAM[id], livery)] : [modern(MODERN[id], livery)]));
export const wagonCar = (cargo, gen, livery) => once(`${cargo}${gen}|${livery ?? ''}`, () => wagon(cargo, gen, livery));

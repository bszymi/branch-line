// Industries, three tiles square, centred on the origin.
import * as THREE from '../../../vendor/three/three.module.js';
import { Soup } from '../kit.js';

const pane = (g, x, y, z, w, h, d) => g.box(x, y, z, w, h, d, '#ffffff');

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


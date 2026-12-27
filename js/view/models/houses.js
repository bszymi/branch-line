// Town buildings, from cottages to office towers. Each takes up about one tile and faces south.
import * as THREE from '../../../vendor/three/three.module.js';
import { Soup, fuse } from '../kit.js';

const CHIMNEY = '#8a4b3b', STONE = '#d9cfba';
const done = (s, g) => fuse([[s.geometry(), 0], [g.geometry(), 1]]);
const pane = (g, x, y, z, w, h, d) => g.box(x, y, z, w, h, d, '#ffffff');
const garden = (s, hedge = '#58793a') => { // a low hedge round the plot, with a gap for the gate
  s.box(0, -0.12, 0, 0.94, 0.135, 0.94, '#8fa95c');
  for (const [x, z, w, d] of [[0, -0.45, 0.94, 0.05], [-0.45, 0, 0.05, 0.94], [0.45, 0, 0.05, 0.94], [-0.29, 0.45, 0.36, 0.05], [0.29, 0.45, 0.36, 0.05]]) s.box(x, 0, z, w, 0.065, d, hedge);
};
// A pitched roof with overhanging eaves, ridge along x, and a proper thickness.
function roof(s, x, y, z, w, h, d, hex, wall) {
  s.gable(x, y, z, d - 0.05, h * 0.94, w - 0.05, wall, wall, Math.PI / 2);
  const a = Math.atan2(h, d / 2), l = Math.hypot(h, d / 2) + 0.03;
  for (const e of [-1, 1]) s.add(new THREE.BoxGeometry(w + 0.05, 0.022, l), hex, x, y + h / 2 + 0.005, z + e * d / 4 * 1.02, e * a);
  s.box(x, y + h - 0.004, z, w + 0.05, 0.02, 0.03, hex);
}
function hip(s, x, y, z, w, h, d, hex) { // four slopes meeting in a short ridge
  const a = w / 2 + 0.03, b = d / 2 + 0.03, r = Math.max(0.02, a - b), P = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b]].map(([i, , j]) => [x + i, y, z + j]), L = [x - r, y + h, z], R = [x + r, y + h, z];
  s.quad(P[3], P[2], R, L, hex).quad(P[1], P[0], L, R, hex).tri(P[2], P[1], R, hex).tri(P[0], P[3], L, hex);
  s.box(x, y - 0.018, z, a * 2, 0.02, b * 2, STONE);
}
const stack = (s, x, y, z, h = 0.14) => s.box(x, y, z, 0.055, h, 0.07, CHIMNEY).box(x, y + h, z, 0.065, 0.014, 0.08, STONE).cyl(x, y + h, z - 0.015, 0.012, 0.01, 0.035, '#b0664c', 6).cyl(x, y + h, z + 0.018, 0.012, 0.01, 0.035, '#b0664c', 6);
function windows(g, s, x0, x1, n, y, z, w, h, sill = STONE) { // a row on the front and on the back
  for (let i = 0; i < n; i++) for (const e of [1, -1]) { const x = n < 2 ? (x0 + x1) / 2 : x0 + (x1 - x0) * i / (n - 1); pane(g, x, y, e * z, w, h, 0.012); s.box(x, y - 0.012, e * z, w + 0.02, 0.012, 0.026, sill).box(x, y + h, e * z, w + 0.014, 0.012, 0.02, sill); }
}

function cottage(wall, tiles, k) {
  const s = new Soup(), g = new Soup();
  garden(s);
  s.box(0.06, -0.1, -0.08, 0.5, 0.31, 0.32, wall); roof(s, 0.06, 0.21, -0.08, 0.5, 0.15, 0.34, tiles, wall);
  s.box(-0.2, -0.1, 0.0, 0.2, 0.25, 0.26, wall); roof(s, -0.2, 0.15, 0, 0.2, 0.1, 0.28, tiles, wall);
  stack(s, 0.27, 0.26, -0.08); if (k) stack(s, -0.14, 0.26, -0.08, 0.12);
  s.box(0.06, 0, 0.085, 0.06, 0.12, 0.012, k ? '#2f5d50' : '#7b1e2e').box(0.06, 0.125, 0.1, 0.1, 0.014, 0.05, tiles).box(0.06, 0.012, 0.26, 0.07, 0.008, 0.36, '#cbbd9d');
  for (const x of [-0.08, 0.2]) { pane(g, x, 0.05, 0.082, 0.07, 0.07, 0.012); pane(g, x, 0.05, -0.242, 0.07, 0.07, 0.012); }
  pane(g, -0.2, 0.04, 0.132, 0.07, 0.07, 0.012);
  s.polish(0).add(new THREE.IcosahedronGeometry(0.06, 1), '#6a9440', 0.33, 0.06, 0.28).add(new THREE.IcosahedronGeometry(0.045, 1), '#789e4a', -0.34, 0.05, 0.3);
  return done(s, g);
}
function pair(wall, tiles) {
  const s = new Soup(), g = new Soup();
  garden(s, '#4f7037');
  for (const [x, z, a] of [[-0.23, 0.02, wall], [0.22, -0.06, '#eadfc8']]) {
    s.box(x, -0.1, z, 0.33, 0.42, 0.36, a); hip(s, x, 0.33, z, 0.33, 0.15, 0.36, tiles); stack(s, x + 0.08, 0.4, z - 0.06, 0.13);
    s.box(x, 0, z + 0.185, 0.06, 0.12, 0.012, '#2b4a63').box(x, 0, z + 0.32, 0.06, 0.02, 0.26, '#cbbd9d');
    for (const e of [-0.1, 0.1]) for (const y of [0.05, 0.2]) { pane(g, x + e, y, z + 0.182, 0.055, 0.075, 0.012); pane(g, x + e, y, z - 0.182, 0.055, 0.075, 0.012); }
  }
  return done(s, g);
}
function terrace(wall, tiles, door) {
  const s = new Soup(), g = new Soup();
  s.box(0, -0.12, 0, 0.98, 0.135, 0.9, '#b9ad97');
  s.box(0, -0.1, -0.03, 0.96, 0.5, 0.48, wall); roof(s, 0, 0.4, -0.03, 0.95, 0.17, 0.5, tiles, wall);
  s.box(0, 0.385, -0.03, 0.985, 0.022, 0.51, STONE);
  for (let i = 0; i < 4; i++) {
    const x = -0.36 + i * 0.24;
    if (i % 2) stack(s, x + 0.12, 0.47, -0.03, 0.15);
    s.box(x - 0.045, 0.01, 0.213, 0.055, 0.13, 0.012, door[i % door.length]).box(x - 0.045, 0.012, 0.25, 0.08, 0.018, 0.06, STONE);
    pane(g, x + 0.045, 0.05, 0.21, 0.07, 0.09, 0.014); s.box(x + 0.045, 0.03, 0.225, 0.09, 0.018, 0.04, STONE);
    for (const e of [-0.045, 0.05]) { pane(g, x + e, 0.235, 0.21, 0.05, 0.085, 0.014); pane(g, x + e, 0.235, -0.27, 0.05, 0.085, 0.014); pane(g, x + e, 0.05, -0.27, 0.05, 0.085, 0.014); }
    s.box(x, 0.012, 0.42, 0.2, 0.05, 0.02, '#4a4f57');
  }
  return done(s, g);
}
function shops(wall, tiles, awnings) {
  const s = new Soup(), g = new Soup();
  s.box(0, -0.12, 0, 0.98, 0.135, 0.94, '#c0b6a2');
  s.box(0, -0.1, -0.03, 0.92, 0.72, 0.6, wall); hip(s, 0, 0.64, -0.03, 0.92, 0.15, 0.6, tiles); stack(s, -0.3, 0.68, -0.05, 0.15); stack(s, 0.3, 0.68, -0.05, 0.15);
  s.box(0, 0.2, -0.03, 0.95, 0.025, 0.63, STONE);
  awnings.forEach((hex, i) => {
    const x = -0.3 + i * 0.3;
    pane(g, x, 0.03, 0.275, 0.22, 0.13, 0.014);
    for (let k = 0; k < 5; k++) s.add(new THREE.BoxGeometry(0.052, 0.01, 0.13), k % 2 ? '#f6f1e4' : hex, x - 0.104 + k * 0.052, 0.175, 0.325, 0.42);
  });
  windows(g, s, -0.34, 0.34, 5, 0.27, 0.272, 0.07, 0.11); windows(g, s, -0.34, 0.34, 5, 0.46, 0.272, 0.07, 0.1);
  return done(s, g);
}
function mansion(wall, trim) {
  const s = new Soup(), g = new Soup();
  s.box(0, -0.12, 0, 0.98, 0.135, 0.94, '#bdb39f');
  s.box(0, -0.1, 0, 0.84, 1.02, 0.66, wall).box(0, 0.92, 0, 0.9, 0.045, 0.72, trim);
  hip(s, 0, 0.965, 0, 0.82, 0.2, 0.62, '#4d5560');
  for (const x of [-0.42, 0.42]) for (const z of [-0.33, 0.33]) s.box(x, -0.05, z, 0.05, 0.97, 0.05, trim);
  for (const x of [-0.24, 0, 0.24]) { s.box(x, 0.99, 0.27, 0.1, 0.12, 0.08, trim).gable(x, 1.11, 0.27, 0.13, 0.05, 0.1, '#4d5560', trim); pane(g, x, 1.01, 0.311, 0.06, 0.08, 0.008); stack(s, x * 1.2, 1.1, -0.1, 0.13); }
  s.box(0, 0.22, 0, 0.88, 0.03, 0.7, trim);
  s.box(0, 0.012, 0.36, 0.16, 0.03, 0.1, STONE).box(0, 0.02, 0.335, 0.09, 0.16, 0.012, '#5a2230').box(0, 0.2, 0.36, 0.2, 0.025, 0.09, trim);
  for (let f = 0; f < 4; f++) for (const x of [-0.31, -0.17, 0, 0.17, 0.31]) { if (!f && !x) continue; pane(g, x, 0.05 + f * 0.225, 0.332, 0.07, 0.115, 0.012); pane(g, x, 0.05 + f * 0.225, -0.332, 0.07, 0.115, 0.012); }
  for (let f = 0; f < 4; f++) for (const z of [-0.18, 0, 0.18]) for (const e of [-1, 1]) pane(g, e * 0.422, 0.05 + f * 0.225, z, 0.012, 0.115, 0.07);
  return done(s, g);
}
function clock(wall, trim) { // a town hall with a clock tower
  const s = new Soup(), g = new Soup();
  s.box(0, -0.12, 0, 0.98, 0.135, 0.98, '#c4baa6');
  s.box(0, -0.1, -0.08, 0.86, 0.62, 0.52, wall); hip(s, 0, 0.53, -0.08, 0.86, 0.19, 0.52, '#53616b'); s.box(0, 0.23, -0.08, 0.9, 0.025, 0.56, trim);
  s.box(0, -0.05, 0.16, 0.26, 1.14, 0.26, wall).box(0, 0.78, 0.16, 0.3, 0.025, 0.3, trim).box(0, 1.07, 0.16, 0.31, 0.03, 0.31, trim);
  s.polish(0.3); for (const [x, z, r] of [[0, 0.292, 0], [0, 0.028, 0], [0.132, 0.16, 1], [-0.132, 0.16, 1]]) s.add(new THREE.CylinderGeometry(0.085, 0.085, 0.012, 20), '#f7f3e6', x, 0.93, z, Math.PI / 2, 0, r * Math.PI / 2);
  s.polish(0); for (const z of [0.3]) s.box(0, 0.93, z, 0.012, 0.06, 0.006, '#23262c').add(new THREE.BoxGeometry(0.05, 0.012, 0.006), '#23262c', 0.02, 0.935, z);
  s.add(new THREE.ConeGeometry(0.22, 0.34, 4), '#3f7f76', 0, 1.27, 0.16, 0, Math.PI / 4).polish(0.4).cyl(0, 1.42, 0.16, 0.008, 0.003, 0.14, '#e8bd55', 5).polish(0);
  windows(g, s, -0.34, -0.2, 2, 0.04, 0.182, 0.07, 0.13, trim); windows(g, s, 0.2, 0.34, 2, 0.04, 0.182, 0.07, 0.13, trim); windows(g, s, -0.34, -0.2, 2, 0.31, 0.182, 0.07, 0.13, trim); windows(g, s, 0.2, 0.34, 2, 0.31, 0.182, 0.07, 0.13, trim);
  s.box(0, 0, 0.297, 0.1, 0.17, 0.012, '#5a2230'); pane(g, 0, 0.4, 0.29, 0.08, 0.2, 0.012);
  return done(s, g);
}
function flats(wall, band) { // post-war flats with balconies
  const s = new Soup(), g = new Soup();
  s.box(0, -0.12, 0, 0.98, 0.135, 0.98, '#aab58a');
  s.box(0, -0.1, -0.05, 0.86, 1.28, 0.46, wall).box(0, 1.18, -0.05, 0.9, 0.03, 0.5, '#8b9198').box(0.2, 1.2, -0.05, 0.2, 0.11, 0.2, '#a8adb2');
  for (let f = 0; f < 5; f++) { const y = 0.06 + f * 0.225; for (const x of [-0.32, -0.11, 0.11, 0.32]) { pane(g, x, y, 0.182, 0.14, 0.11, 0.012); pane(g, x, y, -0.282, 0.12, 0.1, 0.012); if (f) s.box(x, y - 0.03, 0.225, 0.18, 0.014, 0.09, '#d6d8d6').box(x, y - 0.03, 0.268, 0.18, 0.06, 0.008, band); } }
  return done(s, g);
}
function tower(glass, frame) { // offices behind glass
  const s = new Soup(), g = new Soup();
  s.box(0, -0.12, 0, 0.98, 0.135, 0.98, '#b4b3ad').box(0, 0, 0, 0.9, 0.16, 0.8, frame);
  s.polish(0.44).box(0, 0.16, 0, 0.64, 1.9, 0.56, glass).polish(0);
  for (let f = 0; f < 10; f++) { s.box(0, 0.17 + f * 0.19, 0, 0.665, 0.026, 0.585, frame); for (const x of [-0.24, -0.08, 0.08, 0.24]) if ((f * 7 + x * 50) % 3 < 1.6) for (const e of [-1, 1]) pane(g, x, 0.21 + f * 0.19, e * 0.281, 0.11, 0.11, 0.006); }
  for (const x of [-0.32, -0.16, 0, 0.16, 0.32]) for (const e of [-1, 1]) s.box(x, 0.16, e * 0.284, 0.014, 1.9, 0.014, frame);
  s.box(0, 2.06, 0, 0.68, 0.04, 0.6, frame).box(0.1, 2.1, 0, 0.26, 0.1, 0.24, '#8b9198').cyl(-0.2, 2.1, 0, 0.008, 0.004, 0.3, '#c8322f', 5);
  for (const x of [-0.3, -0.1, 0.1, 0.3]) pane(g, x, 0.03, 0.402, 0.16, 0.1, 0.01);
  return done(s, g);
}

// size 1 to 3, then the looks for that size. The last ones are only built once the year is late enough.
const once = f => { let m; return () => (m ??= f()); };
export const HOUSES = [
  [once(() => cottage('#f2e8d3', '#a9543d', 0)), once(() => cottage('#d8a57d', '#6b4b43', 1)), once(() => pair('#b9674f', '#525a66')), once(() => pair('#e4d2ae', '#94503f')), once(() => cottage('#e6e9e6', '#59636f', 1))],
  [once(() => terrace('#b5604a', '#4f5762', ['#25484f', '#7b1e2e'])), once(() => terrace('#e8d8b6', '#96493a', ['#2b4a63', '#4f6b3a'])), once(() => shops('#cf9d72', '#5b4a45', ['#7b1e2e', '#2f6b57', '#c98f2b'])), once(() => shops('#e6dcc6', '#68505a', ['#2b5a8a', '#7b1e2e', '#4c7a3a'])), once(() => terrace('#c78a63', '#5a4a48', ['#7b1e2e', '#25484f']))],
  [once(() => mansion('#c97d60', '#eee2cb')), once(() => mansion('#dbcca9', '#f4eddd')), once(() => mansion('#97a5a4', '#e7e3d6')), once(() => flats('#dcd6c8', '#4d86a0')), once(() => flats('#c9b9a4', '#c2673c')), once(() => tower('#5f8fa6', '#dfe3e3')), once(() => tower('#3f6670', '#c9b79b'))],
];
export const hall = once(() => clock('#c99a72', '#efe4cc'));
export function lookOf(size, dice, year) { // which look a building has, given a fixed dice throw for its tile
  const now = size === 2 ? (year < 1950 ? 3 : year < 1972 ? 5 : 7) : HOUSES[size].length;
  return Math.floor(dice * now);
}

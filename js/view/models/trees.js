// Trees and bushes. Each comes close up and, with far fewer sides, for the distance.
import * as THREE from '../../../vendor/three/three.module.js';
import { hash } from '../../sim/map/grid.js';
import { Soup } from '../kit.js';

const LEAF = 0.3; // marks leaves for the material
const col = new THREE.Color(), dark = new THREE.Color(), v = new THREE.Vector3(), o = new THREE.Vector3();
// A lumpy ball of leaves, darker underneath. Its normals point outwards, so light falls softly across it.
function clump(s, x, y, z, r, tall, hex, detail, seed) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  col.set(hex); dark.copy(col).multiplyScalar(0.55);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.84 + 0.34 * hash(Math.round(v.x * 40) + seed * 13, Math.round(v.y * 40), Math.round(v.z * 40));
    o.copy(v).multiplyScalar(k);
    const up = Math.min(1, Math.max(0, o.y * 0.5 + 0.5)), t = up * up * (3 - 2 * up);
    s.p.push(x + o.x * r, y + o.y * r * tall, z + o.z * r); s.n.push(v.x, v.y * 0.85 + 0.15, v.z);
    s.c.push(dark.r + (col.r - dark.r) * t, dark.g + (col.g - dark.g) * t, dark.b + (col.b - dark.b) * t); s.w.push(LEAF);
  }
}
const trunk = (s, h, r, hex = '#6a5140') => s.polish(0).cyl(0, -0.05, 0, r, r * 0.6, h, hex, 5);

function oak(near) {
  const s = new Soup();
  trunk(s, 0.22, 0.03);
  if (!near) { clump(s, 0, 0.31, 0, 0.2, 0.85, '#6f9a3f', 0, 1); return s.packed(); }
  for (const [x, y, z, r, i] of [[0, 0.3, 0, 0.165, 1], [0.11, 0.25, 0.05, 0.12, 2], [-0.1, 0.27, 0.06, 0.125, 3], [0.02, 0.24, -0.12, 0.12, 4], [0.03, 0.41, 0.01, 0.105, 5]]) clump(s, x, y, z, r, 0.86, i % 2 ? '#6f9a3f' : '#7ba648', 1, i);
  return s.packed();
}
function birch(near) {
  const s = new Soup();
  trunk(s, 0.3, 0.018, '#d8d4c8');
  if (!near) { clump(s, 0, 0.4, 0, 0.13, 1.5, '#8cb052', 0, 6); return s.packed(); }
  for (const [x, y, z, r, i] of [[0, 0.34, 0, 0.12, 6], [0.03, 0.46, 0.02, 0.1, 7], [-0.04, 0.4, -0.03, 0.095, 8], [0, 0.57, 0, 0.065, 9]]) clump(s, x, y, z, r, 1.2, i % 2 ? '#8cb052' : '#9abb5e', 1, i);
  return s.packed();
}
function fir(near) {
  const s = new Soup();
  trunk(s, 0.14, 0.024);
  const tiers = near ? [[0.07, 0.165, 0.2], [0.18, 0.135, 0.19], [0.29, 0.1, 0.17], [0.39, 0.065, 0.15]] : [[0.07, 0.16, 0.28], [0.27, 0.11, 0.27]], sides = near ? 9 : 5;
  tiers.forEach(([y, r, h], j) => {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2 + j * 0.5, b = (i + 1) / sides * Math.PI * 2 + j * 0.5, ra = r * (0.82 + 0.36 * hash(i, j, 5)), rb = r * (0.82 + 0.36 * hash((i + 1) % sides, j, 5));
      const A = [Math.cos(a) * ra, y - ra * 0.22, Math.sin(a) * ra], B = [Math.cos(b) * rb, y - rb * 0.22, Math.sin(b) * rb], T = [0, y + h, 0];
      for (const [q, up] of [[B, 0], [A, 0], [T, 1]]) {
        s.p.push(...q); v.set(q[0] * 3, 0.45, q[2] * 3); if (up) v.set(Math.cos((a + b) / 2) * 0.8, 0.6, Math.sin((a + b) / 2) * 0.8); v.normalize(); s.n.push(v.x, v.y, v.z);
        col.set(['#37603a', '#3e6a3e', '#477544', '#52824b'][Math.min(3, j + (near ? 0 : 1))]).multiplyScalar(up ? 1.15 : 0.5); s.c.push(col.r, col.g, col.b); s.w.push(LEAF);
      }
    }
  });
  return s.packed();
}
function pine(near) {
  const s = new Soup();
  trunk(s, 0.36, 0.022, '#8a5f45');
  if (!near) { clump(s, 0, 0.42, 0, 0.14, 0.7, '#4c7a48', 0, 12); return s.packed(); }
  for (const [x, y, z, r, i] of [[0.01, 0.44, 0, 0.115, 12], [0.08, 0.36, 0.03, 0.08, 13], [-0.07, 0.38, -0.04, 0.085, 14], [0, 0.52, 0.01, 0.07, 15]]) clump(s, x, y, z, r, 0.55, i % 2 ? '#4c7a48' : '#568552', 1, i);
  return s.packed();
}
function bush(near) { const s = new Soup(); clump(s, 0, 0.045, 0, 0.09, 0.8, '#5c8238', near ? 1 : 0, 20); return s.packed(); }

const both = make => { let n, f; return { get near() { return n ??= make(true); }, get far() { return f ??= make(false); } }; };
export const TREES = { oak: both(oak), birch: both(birch), fir: both(fir), pine: both(pine), bush: both(bush) };
// A plain one for the small pictures.
export function conifer() {
  const s = new Soup().cyl(0, 0, 0, 0.025, 0.02, 0.1, '#6b4a30', 6);
  s.cyl(0, 0.07, 0, 0.135, 0.03, 0.17, '#3f6b3c', 7).cyl(0, 0.18, 0, 0.105, 0.02, 0.15, '#47763f', 7).cyl(0, 0.28, 0, 0.07, 0, 0.14, '#528246', 7);
  return s.geometry();
}

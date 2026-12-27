// Small modelling kit: builds flat-coloured geometry out of boxes, cylinders and strips.
import * as THREE from '../../vendor/three/three.module.js';

const colour = new THREE.Color();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();

export class Soup {
  p = []; n = []; c = []; w = []; gloss = 0;
  constructor() { this.base = new THREE.Matrix4(); }
  tri(a, b, c, hex) {
    A.fromArray(a); B.fromArray(b); C.fromArray(c);
    B.sub(A); C.sub(A); B.cross(C).normalize();
    colour.set(hex);
    for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.n.push(B.x, B.y, B.z); this.c.push(colour.r, colour.g, colour.b); this.w.push(this.gloss); }
    return this;
  }
  quad(a, b, c, d, hex) { return this.tri(a, b, c, hex).tri(a, c, d, hex); }
  add(geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    M.compose(A.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), B.set(1, 1, 1)).premultiply(this.base);
    g.applyMatrix4(M);
    colour.set(hex);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      this.p.push(p[i], p[i + 1], p[i + 2]); this.n.push(n[i], n[i + 1], n[i + 2]);
      this.c.push(colour.r, colour.g, colour.b); this.w.push(this.gloss);
    }
    return this;
  }
  // Boxes and cylinders stand on y.
  box(x, y, z, w, h, d, hex, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), hex, x, y + h / 2, z, 0, ry); }
  cyl(x, y, z, r1, r2, h, hex, seg = 12) { return this.add(new THREE.CylinderGeometry(r2, r1, h, seg), hex, x, y + h / 2, z); }
  // Cylinder lying along z.
  barrel(x, y, z, r, len, hex, seg = 14) { return this.add(new THREE.CylinderGeometry(r, r, len, seg), hex, x, y, z, Math.PI / 2); }
  wheel(x, y, z, r, w, hex) { return this.add(new THREE.CylinderGeometry(r, r, w, 12), hex, x, y, z, 0, 0, Math.PI / 2); }
  // Pitched roof with its ridge along z.
  gable(x, y, z, w, h, d, hex, end = hex, ry = 0) {
    const a = w / 2, b = d / 2;
    const g = new THREE.BufferGeometry();
    const pts = [
      [-a, 0, b], [0, h, b], [0, h, -b], [-a, 0, b], [0, h, -b], [-a, 0, -b],
      [a, 0, -b], [0, h, -b], [0, h, b], [a, 0, -b], [0, h, b], [a, 0, b],
    ];
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    g.computeVertexNormals();
    this.add(g, hex, x, y, z, 0, ry);
    const e = new THREE.BufferGeometry();
    e.setAttribute('position', new THREE.Float32BufferAttribute([-a, 0, b, a, 0, b, 0, h, b, a, 0, -b, -a, 0, -b, 0, h, -b], 3));
    e.computeVertexNormals();
    return this.add(e, end, x, y, z, 0, ry);
  }
  // Sweep a profile of [offset, height] points, listed left to right, along frames {x,y,z,rx,rz}.
  sweep(frames, profile, hex) {
    const at = (f, [o, h]) => [f.x + f.rx * o, f.y + h, f.z + f.rz * o];
    for (let k = 1; k < frames.length; k++) for (let i = 1; i < profile.length; i++) {
      const a = frames[k - 1], b = frames[k];
      this.quad(at(a, profile[i - 1]), at(a, profile[i]), at(b, profile[i]), at(b, profile[i - 1]), hex);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.finishes = this.w;
    return g;
  }
  polish(n) { this.gloss = n; return this; } // from here on: 0 is matt, 0.03 swept, 0.45 shines, 1 lights up at night
  packed() { return fuse([[this.geometry(), 0]]); }
}

// A side outline of [z, y] points given a width.
export function slab(s, points, w, hex, x = 0) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2).rotateY(-Math.PI / 2);
  return s.add(g, hex, x);
}

// One compact mesh out of plain ones. Each part is [geometry, finish], where finish is polish up to 0.45, or 1 for
// windows and lamps. See painted in materials.js. Parts without colours of their own get dark glass.
export function fuse(parts) {
  parts = parts.filter(([g]) => g);
  const total = parts.reduce((n, [g]) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), nor = new Int8Array(total * 4), col = new Uint8Array(total * 4), glass = new THREE.Color('#52697c');
  let at = 0;
  for (const [g, finish] of parts) {
    const { position: P, normal: M, color: K } = g.attributes, w = g.finishes;
    for (let i = 0; i < P.count; i++, at++) {
      for (let k = 0; k < 3; k++) { pos[at * 3 + k] = P.array[i * 3 + k]; nor[at * 4 + k] = Math.round(M.array[i * 3 + k] * 127); }
      const r = K && finish < 0.6 ? K.array[i * 3] : glass.r, e = K && finish < 0.6 ? K.array[i * 3 + 1] : glass.g, b = K && finish < 0.6 ? K.array[i * 3 + 2] : glass.b;
      col[at * 4] = Math.sqrt(r) * 255; col[at * 4 + 1] = Math.sqrt(e) * 255; col[at * 4 + 2] = Math.sqrt(b) * 255; col[at * 4 + 3] = (finish >= 0.6 ? 1 : Math.max(finish, w?.[i] ?? 0)) * 255;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  out.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}

// A stand-in for something far away: one box, its walls and top in the average colours of the real thing.
export function boxed(geometry) {
  const { normal: N, color: K } = geometry.attributes, sums = [[0, 0, 0, 0], [0, 0, 0, 0]], b = geometry.boundingBox;
  for (let i = 0; i < N.count; i++) { if (K.array[i * 4 + 3] > 200) continue; const s = sums[N.array[i * 4 + 1] > 40 ? 1 : 0]; for (let k = 0; k < 3; k++) s[k] += K.array[i * 4 + k]; s[3]++; }
  const w = (b.max.x - b.min.x) * 0.78, d = (b.max.z - b.min.z) * 0.72, h = b.max.y * 0.86, box = new THREE.BoxGeometry(w, h + 0.1, d).toNonIndexed();
  box.translate((b.max.x + b.min.x) / 2, h / 2 - 0.05, (b.max.z + b.min.z) / 2);
  const n = box.attributes.normal, col = new Uint8Array(n.count * 4);
  for (let i = 0; i < n.count; i++) { const s = sums[n.array[i * 3 + 1] > 0.5 ? 1 : 0]; for (let k = 0; k < 3; k++) col[i * 4 + k] = s[k] / Math.max(1, s[3]); col[i * 4 + 3] = 0; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', box.attributes.position); out.setAttribute('normal', n); out.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  out.computeBoundingSphere();
  return out;
}

// Many small copies as one mesh: a list of [geometry, spot], with spots as in many().
export function bake(list) {
  const total = list.reduce((n, [g]) => n + g.attributes.position.count, 0), pos = new Float32Array(total * 3), nor = new Int8Array(total * 4), col = new Uint8Array(total * 4), p = new THREE.Vector3(), turned = new THREE.Matrix3();
  let at = 0;
  for (const [g, [x, y, z, r = 0, s = 1]] of list) {
    dummy.position.set(x, y, z); dummy.rotation.set(0, r, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); turned.setFromMatrix4(dummy.matrix);
    const { position: P, normal: M, color: K } = g.attributes;
    for (let i = 0; i < P.count; i++, at++) {
      p.fromBufferAttribute(P, i).applyMatrix4(dummy.matrix).toArray(pos, at * 3);
      p.fromBufferAttribute(M, i).applyMatrix3(turned).normalize(); nor[at * 4] = p.x * 127; nor[at * 4 + 1] = p.y * 127; nor[at * 4 + 2] = p.z * 127;
      for (let k = 0; k < 4; k++) col[at * 4 + k] = K.array[i * 4 + k];
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); out.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  out.computeBoundingSphere();
  return out;
}

export function solid(soup, material, shadow = true) {
  const m = new THREE.Mesh(soup.geometry(), material);
  m.castShadow = m.receiveShadow = shadow;
  return m;
}
// One InstancedMesh from a list of [x, y, z, turn, scale, tint].
const dummy = new THREE.Object3D(), tint = new THREE.Color();
export function many(geometry, material, spots, shadow = true) {
  const m = new THREE.InstancedMesh(geometry, material, spots.length);
  spots.forEach(([x, y, z, r = 0, s = 1, hex], i) => {
    dummy.position.set(x, y, z); dummy.rotation.set(0, r, 0); dummy.scale.setScalar(s); dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    if (hex) m.setColorAt(i, tint.set(hex));
  });
  m.castShadow = m.receiveShadow = shadow;
  m.computeBoundingSphere();
  m.matrixAutoUpdate = false;
  return m;
}

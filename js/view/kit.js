// Small modelling kit: builds flat-coloured geometry out of boxes, cylinders and strips.
import * as THREE from 'three';

const colour = new THREE.Color();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();

export class Soup {
  p = []; n = []; c = [];
  constructor() { this.base = new THREE.Matrix4(); }
  tri(a, b, c, hex) {
    A.fromArray(a); B.fromArray(b); C.fromArray(c);
    B.sub(A); C.sub(A); B.cross(C).normalize();
    colour.set(hex);
    for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.n.push(B.x, B.y, B.z); this.c.push(colour.r, colour.g, colour.b); }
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
      this.c.push(colour.r, colour.g, colour.b);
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
    return g;
  }
}

export const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
export const glow = new THREE.MeshStandardMaterial({ color: '#39424d', roughness: 0.4, emissive: '#ffb95e', emissiveIntensity: 0 });

export function solid(soup, material = paint, shadow = true) {
  const m = new THREE.Mesh(soup.geometry(), material);
  m.castShadow = m.receiveShadow = shadow;
  return m;
}
export function clear(group) {
  for (const c of [...group.children]) {
    group.remove(c);
    if (c.isInstancedMesh) c.dispose(); // its geometry is a shared model
    else c.geometry?.dispose();
  }
}
// One InstancedMesh from a list of [x, y, z, turn, scale].
const dummy = new THREE.Object3D();
export function many(geometry, material, spots, shadow = true) {
  const m = new THREE.InstancedMesh(geometry, material, spots.length);
  spots.forEach(([x, y, z, r = 0, s = 1], i) => {
    dummy.position.set(x, y, z); dummy.rotation.set(0, r, 0); dummy.scale.setScalar(s); dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
  });
  m.castShadow = m.receiveShadow = shadow;
  m.frustumCulled = false;
  return m;
}

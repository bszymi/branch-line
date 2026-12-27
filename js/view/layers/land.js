// The land and the water, on the map and in the country around it, out to the horizon.
import * as THREE from '../../../vendor/three/three.module.js';
import { N, hash, tx, tz } from '../../sim/map/grid.js';
import { WORKS, ROAD, HOUSE, LAB, isWet, isFlat, highest } from '../../sim/map/land.js';
import { wildHeight } from '../../sim/map/generate.js';
import { fbm } from '../../sim/map/noise.js';
import { WOODS } from '../../sim/data/index.js';
import { natural } from '../materials.js';
import { OUT, WATER, LH, cornerY } from '../ground.js';

// Fields are five tiles by four, each row shifted against the next. The shader below works them out the same way.
const field = (x, z) => { const row = Math.floor(z / 4); return [Math.floor((x + (row & 1) * 2) / 5), row]; };
export const farmed = (x, z, seed) => { const [a, b] = field(x, z); return hash(a, b, seed) < 0.62; };

const CELL = 32;
export class Land {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    const side = this.side = N + OUT * 2, tex = () => { const t = new THREE.DataTexture(new Uint8Array(side * side * 4), side, side); t.magFilter = t.minFilter = THREE.LinearFilter; return t; };
    this.uniforms = { uKind: { value: tex() }, uShore: { value: tex() }, uSide: { value: side }, uN: { value: N }, uOut: { value: OUT }, uSeed: { value: world.seed % 97 } };
    this.material = ground(this.uniforms);
    this.wild();
    this.meshes = new Map();
    for (let z = -OUT; z < N + OUT; z += CELL) for (let x = -OUT; x < N + OUT; x += CELL) this.build(x, z);
    this.group.add(this.distance(), this.water());
    this.heights = world.h.slice();
    this.paint();
  }
  // One square of land. Corners and tile centres are shared, so light rolls smoothly over the hills.
  build(x0, z0) {
    const w = this.world, a = Math.min(CELL, N + OUT - x0), b = Math.min(CELL, N + OUT - z0), across = a + 3, Y = new Float32Array(across * (b + 3));
    for (let j = 0; j < b + 3; j++) for (let i = 0; i < across; i++) Y[j * across + i] = cornerY(w, x0 + i - 1, z0 + j - 1);
    const at = (i, j) => Y[(j + 1) * across + i + 1], many = (a + 1) * (b + 1) + a * b, pos = new Float32Array(many * 3), nor = new Int8Array(many * 4), index = new Uint16Array(a * b * 12);
    const v = new THREE.Vector3();
    let n = 0;
    const put = (x, y, z, dx, dz) => { v.set(-dx, 1, -dz).normalize(); pos.set([x0 + x, y, z0 + z], n * 3); nor.set([v.x * 127, v.y * 127, v.z * 127], n * 4); n++; };
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) put(i, at(i, j), j, (at(i + 1, j) - at(i - 1, j)) / 2, (at(i, j + 1) - at(i, j - 1)) / 2);
    const mid = n;
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const p = at(i, j), q = at(i + 1, j), r = at(i + 1, j + 1), s = at(i, j + 1); put(i + 0.5, (p + q + r + s) / 4, j + 0.5, (q + r - p - s) / 2, (r + s - p - q) / 2); }
    let k = 0;
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
      const p = j * (a + 1) + i, q = p + 1, s = p + a + 1, r = s + 1, m = mid + j * a + i;
      for (const t of [q, p, m, r, q, m, s, r, m, p, s, m]) index[k++] = t;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingSphere();
    const key = `${x0},${z0}`, old = this.meshes.get(key);
    if (old) { old.geometry.dispose(); old.geometry = g; return; }
    const m = new THREE.Mesh(g, this.material);
    m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false;
    this.meshes.set(key, m); this.group.add(m);
  }
  distance() { // a coarse ring that carries the hills on into the haze
    const step = 8, far = 440, from = -OUT - far, count = Math.ceil((this.side + far * 2) / step), pos = [], index = [], { seed, settings } = this.world;
    for (let j = 0; j <= count; j++) for (let i = 0; i <= count; i++) {
      const x = from + i * step, z = from + j * step, near = Math.min(x + OUT, z + OUT, N + OUT - x, N + OUT - z);
      const v = wildHeight(x, z, seed, settings);
      pos.push(x, (v < 1 ? -0.12 + (LH + 0.12) * v : v * LH) - (near > -step ? 0.35 : 0), z);
    }
    for (let j = 0; j < count; j++) for (let i = 0; i < count; i++) {
      const x = from + i * step, z = from + j * step;
      if (x > -OUT && z > -OUT && x + step < N + OUT && z + step < N + OUT) continue;
      const p = j * (count + 1) + i;
      index.push(p, p + count + 1, p + 1, p + 1, p + count + 1, p + count + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.material); m.receiveShadow = false; m.matrixAutoUpdate = false;
    return m;
  }
  water() {
    const size = this.side + 860, g = new THREE.PlaneGeometry(size, size, 1, 1).rotateX(-Math.PI / 2).translate(N / 2, WATER, N / 2);
    const m = new THREE.Mesh(g, sea(this.uniforms));
    m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 1;
    return m;
  }
  // What grows in the country around the map, and how far every bit of water is from land.
  wild() {
    const { world: w, side } = this, kind = this.uniforms.uKind.value.image.data, shore = this.uniforms.uShore.value.image.data, wet = new Uint8Array(side * side), woods = WOODS[w.settings.woods];
    this.woods = new Uint8Array(side * side);
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const x = i - OUT, z = j - OUT, k = j * side + i, inside = x >= 0 && z >= 0 && x < N && z < N;
      if (inside) { wet[k] = isWet(w.h, z * N + x) ? 1 : 0; continue; }
      const v = wildHeight(x + 0.5, z + 0.5, w.seed, w.settings);
      wet[k] = v < 0.9 ? 1 : 0;
      const wood = !wet[k] && fbm(x / 9 + 70, z / 9 + 30, w.seed + 90) > woods.at;
      this.woods[k] = wood ? 1 : 0;
      kind[k * 4] = !wet[k] && !wood && v < 4.5 && farmed(x, z, w.seed) ? 255 : 0; kind[k * 4 + 2] = wood ? 255 : 0;
    }
    const d = new Float32Array(side * side), big = 99; // sweep there and back
    for (let k = 0; k < d.length; k++) d[k] = wet[k] ? big : 0;
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) { const k = j * side + i; if (i) d[k] = Math.min(d[k], d[k - 1] + 1); if (j) d[k] = Math.min(d[k], d[k - side] + 1, i ? d[k - side - 1] + 1.4 : big, i < side - 1 ? d[k - side + 1] + 1.4 : big); }
    for (let j = side - 1; j >= 0; j--) for (let i = side - 1; i >= 0; i--) { const k = j * side + i; if (i < side - 1) d[k] = Math.min(d[k], d[k + 1] + 1); if (j < side - 1) d[k] = Math.min(d[k], d[k + side] + 1, i ? d[k + side - 1] + 1.4 : big, i < side - 1 ? d[k + side + 1] + 1.4 : big); }
    for (let k = 0; k < d.length; k++) shore[k * 4] = Math.min(255, d[k] * 40);
    this.uniforms.uShore.value.needsUpdate = true;
  }
  // What each tile of the map is used for, as a soft-edged mask.
  paint(track, shade) {
    const { world: w, side } = this, kind = this.uniforms.uKind.value.image.data;
    for (let t = 0; t < N * N; t++) {
      const x = tx(t), z = tz(t), k = ((z + OUT) * side + x + OUT) * 4, occ = w.occ[t], rails = track?.[t] || shade?.[t];
      kind[k] = occ === 0 && !w.trees[t] && !rails && isFlat(w.h, t) && highest(w.h, t) < 5 && !isWet(w.h, t) && farmed(x, z, w.seed) ? 255 : 0;
      kind[k + 1] = occ === HOUSE || occ === ROAD || occ === LAB ? 255 : 0;
      kind[k + 2] = w.trees[t] > 1 ? 255 : w.trees[t] ? 90 : 0;
      kind[k + 3] = occ === WORKS ? 255 : rails ? 70 : 0;
    }
    this.uniforms.uKind.value.needsUpdate = true;
  }
  refresh(track, shade) {
    const { h } = this.world, C = N + 1, dirty = new Set();
    for (let i = 0; i < h.length; i++) if (h[i] !== this.heights[i]) {
      const x = i % C, z = Math.floor(i / C);
      for (const a of [-2, 2]) for (const b of [-2, 2]) dirty.add(`${Math.floor((x + a + OUT) / CELL) * CELL - OUT},${Math.floor((z + b + OUT) / CELL) * CELL - OUT}`);
    }
    for (const key of dirty) if (this.meshes.has(key)) this.build(...key.split(',').map(Number));
    if (dirty.size) this.heights = h.slice();
    this.paint(track, shade);
  }
  dispose() { this.group.traverse(o => o.geometry?.dispose()); this.material.dispose(); for (const k of ['uKind', 'uShore']) this.uniforms[k].value.dispose(); }
}

const MASK = 'uniform sampler2D uKind, uShore; uniform float uSide, uN, uOut, uSeed;';
const ground = uniforms => natural(new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 }), {
  name: 'land', uniforms, pars: MASK, colour: `
vec2 p = vWP.xz; float y = vWP.y; vec3 n = normalize(vWN);
vec4 big = texture2D(uNoise, p * 0.011), mid = texture2D(uNoise, p * 0.067), fine = texture2D(uNoise, p * 0.41);
float close = 1.0 - smoothstep(0.02, 0.16, fwidth(p.x) + fwidth(p.y)); // how much small detail can be seen
vec2 bend = (vec2(mid.g, texture2D(uNoise, p * 0.067 + 0.43).g) - 0.5) * 1.1 + (fine.rg - 0.5) * 0.3;
float outside = max(max(-p.x, p.x - uN), max(-p.y, p.y - uN));
vec2 q = p + bend * 0.28; float row = floor(q.y / 4.0); q.x += mod(row, 2.0) * 2.0;
vec2 cell = vec2(floor(q.x / 5.0), row), in01 = vec2(fract(q.x / 5.0), fract(q.y / 4.0));
float pick = hash21(cell + uSeed), turn = hash21(cell + uSeed + 7.3);
vec4 kind = texture2D(uKind, (p + bend * 0.55 + uOut) / uSide);
kind = mix(kind, vec4(step(0.4, turn), 0.0, smoothstep(0.55, 0.62, big.g), 0.0), smoothstep(uOut - 2.0, uOut, outside)); // far away, a guess will do

// Grass: lush in the hollows, drier on the tops.
vec3 c = mix(srgb(vec3(0.36, 0.5, 0.2)), srgb(vec3(0.5, 0.61, 0.27)), smoothstep(0.3, 0.7, big.r * 0.6 + mid.g * 0.4));
c = mix(c, srgb(vec3(0.62, 0.63, 0.34)), smoothstep(0.52, 0.85, big.g * 0.55 + mid.r * 0.45) * 0.55);
c *= 0.93 + 0.14 * fine.g * (0.3 + 0.7 * close) + 0.12 * (texture2D(uNoise, p * 2.9).b - 0.3) * close;

// Fields, each with its own crop and direction, with dark hedges between them.
vec3 crop = pick < 0.2 ? srgb(vec3(0.83, 0.71, 0.36)) : pick < 0.36 ? srgb(vec3(0.72, 0.72, 0.38)) : pick < 0.62 ? srgb(vec3(0.42, 0.57, 0.22)) : pick < 0.74 ? srgb(vec3(0.52, 0.41, 0.3)) : pick < 0.82 ? srgb(vec3(0.86, 0.78, 0.25)) : srgb(vec3(0.5, 0.64, 0.3));
crop = mix(crop, srgb(vec3(0.5, 0.4, 0.29)), uBare * step(pick, 0.62) * 0.75);
vec2 way = turn < 0.5 ? vec2(1.0, 0.12) : vec2(0.1, 1.0); float furrow = dot(q, way) * 24.0;
float lines = sin(furrow) * (1.0 - smoothstep(0.6, 2.2, fwidth(furrow)));
crop *= 1.0 + 0.1 * lines + 0.1 * (fine.g - 0.5) * close + 0.07 * sin(dot(q, way) * 3.1 + mid.r * 5.0);
float isField = smoothstep(0.35, 0.6, kind.r);
c = mix(c, crop, isField * 0.94);
vec2 rim = min(in01, 1.0 - in01) * vec2(5.0, 4.0); float hedge = 1.0 - smoothstep(0.05, 0.16, min(rim.x, rim.y) + (fine.r - 0.5) * 0.12);
c = mix(c, srgb(vec3(0.25, 0.36, 0.16)), hedge * smoothstep(0.1, 0.3, kind.r) * 0.75);

// Under trees, in towns, and on the ground of works.
c = mix(c, srgb(vec3(0.27, 0.34, 0.15)) * (0.8 + 0.4 * fine.g), smoothstep(0.25, 0.75, kind.b) * 0.8);
c = mix(c, srgb(vec3(0.5, 0.58, 0.33)) * (0.86 + 0.28 * fine.g), smoothstep(0.3, 0.7, kind.g) * 0.85);
vec3 dirt = srgb(vec3(0.6, 0.53, 0.42)) * (0.76 + 0.3 * mid.b + 0.24 * fine.g);
c = mix(c, dirt, smoothstep(0.2, 0.62, kind.a + (fine.g - 0.5) * 0.2));

// Heather on high ground, bare rock where it is steep, and snow on the tallest peaks.
float high = smoothstep(1.7, 2.7, y + (mid.g - 0.5) * 1.2);
c = mix(c, mix(srgb(vec3(0.47, 0.44, 0.27)), srgb(vec3(0.43, 0.35, 0.36)), smoothstep(0.45, 0.65, mid.r)) * (0.8 + 0.4 * fine.g), high * 0.85);
float steep = 1.0 - n.y, stone = smoothstep(0.045, 0.085, steep + (mid.g - 0.5) * 0.05) * smoothstep(1.0, 2.4, y + (fine.r - 0.5));
vec3 rock = mix(srgb(vec3(0.44, 0.42, 0.4)), srgb(vec3(0.62, 0.59, 0.54)), fine.g) * (0.72 + 0.5 * texture2D(uNoise, vec2(p.x + p.y, y * 5.0) * 0.22).g);
c = mix(c, rock, stone);
c = mix(c, srgb(vec3(0.33, 0.45, 0.18)), smoothstep(0.02, 0.06, steep) * (1.0 - high) * 0.28);

// The shore, and the bed of rivers and lakes.
float beach = smoothstep(0.285, 0.23, y + (fine.g - 0.5) * 0.06);
c = mix(c, srgb(vec3(0.84, 0.76, 0.58)) * (0.84 + 0.3 * fine.g), beach);
c = mix(c, srgb(vec3(0.42, 0.46, 0.36)), smoothstep(0.16, -0.08, y) * 0.75);

float white = max(snowOn(n, p, 0.0), smoothstep(3.3, 4.2, y + (mid.g - 0.5) * 1.6) * smoothstep(0.82, 0.93, n.y)) * step(0.2, y);
c = mix(c, vec3(0.84, 0.89, 0.96), white * 0.94);
// Beyond the map the colours fade a little, so its edge can be seen.
c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(0.92, 1.0, 1.02), 0.34 * smoothstep(0.0, 2.5, outside));
c *= 1.0 - 0.45 * (1.0 - smoothstep(0.02, 0.09, abs(outside)));
diffuseColor.rgb = c;`,
  surface: `
{ vec2 b = vWP.xz; float e = 0.06, h0 = texture2D(uNoise, b * 0.41).g + 0.5 * texture2D(uNoise, b * 1.9).b;
  vec2 g = vec2(texture2D(uNoise, (b + vec2(e, 0.0)) * 0.41).g + 0.5 * texture2D(uNoise, (b + vec2(e, 0.0)) * 1.9).b, texture2D(uNoise, (b + vec2(0.0, e)) * 0.41).g + 0.5 * texture2D(uNoise, (b + vec2(0.0, e)) * 1.9).b) - h0;
  normal = normalize(normal - (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz * 0.5 * (1.0 - smoothstep(0.012, 0.06, fwidth(b.x) + fwidth(b.y)))); }`,
});

const sea = uniforms => natural(new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 0, transparent: true, envMapIntensity: 1.25 }), {
  name: 'sea', uniforms, pars: `${MASK} float roughBy;`, shine: 'roughnessFactor = roughBy;', colour: `
vec2 p = vWP.xz; float outside = max(max(-p.x, p.x - uN), max(-p.y, p.y - uN)) - uOut;
float deep = mix(texture2D(uShore, (p + uOut) / uSide).r * 6.375, 6.0, smoothstep(-2.0, 1.0, outside)); // tiles from land
vec3 c = mix(srgb(vec3(0.36, 0.63, 0.62)), srgb(vec3(0.16, 0.45, 0.53)), smoothstep(0.2, 2.2, deep));
c = mix(c, srgb(vec3(0.08, 0.31, 0.44)), smoothstep(1.8, 5.5, deep));
float ripple = texture2D(uNoise, p * 0.32 + uTime * vec2(0.013, 0.008)).g * 0.6 + texture2D(uNoise, p * 0.9 - uTime * vec2(0.02, 0.012)).b * 0.4;
float edge = 0.78 + 0.13 * sin(uTime * 0.7 + p.x * 0.5 + p.y * 0.4);
roughBy = 0.05 + 0.16 * smoothstep(0.03, 0.25, fwidth(p.x) + fwidth(p.y));
float foam = smoothstep(edge, edge - 0.3, deep) * smoothstep(0.47, 0.6, ripple) * smoothstep(0.25, 0.5, deep);
c = mix(c, vec3(0.9), foam * 0.75);
diffuseColor = vec4(c, mix(mix(0.42, 0.93, smoothstep(0.35, 2.6, deep)), 0.95, foam));`,
  surface: `
{ vec2 b = vWP.xz; float e = 0.09; vec2 a1 = uTime * vec2(0.021, 0.013), a2 = uTime * vec2(-0.017, 0.024);
  #define WAVE(o) (texture2D(uNoise, (b + o) * 0.13 + a1).g + 0.55 * texture2D(uNoise, (b + o) * 0.47 + a2).g + 0.25 * texture2D(uNoise, (b + o) * 1.3 - a1).b)
  float h0 = WAVE(vec2(0.0)); vec2 g = vec2(WAVE(vec2(e, 0.0)), WAVE(vec2(0.0, e))) - h0;
  normal = normalize(normal - (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz * 0.55 * (1.0 - 0.86 * smoothstep(0.015, 0.16, fwidth(b.x) + fwidth(b.y)))); }`,
});

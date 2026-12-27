// What happens to the picture after the world is drawn: shading in the corners, haze over the distance,
// a gentle glow, shallow focus up close, and the final colours.
import * as THREE from '../../vendor/three/three.module.js';
import { SKY, air } from './sky.js';

const full = new THREE.BufferGeometry();
full.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const flat = new THREE.Camera();
const pass = (fragmentShader, uniforms, defines = {}) => {
  const m = new THREE.Mesh(full, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, defines, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, v && typeof v === 'object' && 'value' in v ? v : { value: v }])),
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 vUv;\n${fragmentShader}` }));
  m.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(m); scene.matrixWorldAutoUpdate = false;
  return { scene, u: m.material.uniforms, material: m.material };
};
const target = (w, h, type = THREE.HalfFloatType, format = THREE.RGBAFormat) => new THREE.WebGLRenderTarget(w, h, { type, format, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

const DEPTH = `uniform sampler2D tDepth; uniform mat4 uUnproject; uniform vec2 uNearFar;
float depthAt(vec2 uv) { return texture2D(tDepth, uv).x; }
float far(float d) { return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); }
vec3 seen(vec2 uv, float d) { vec4 p = uUnproject * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;

const LEVELS = 5;
export class Post {
  constructor(renderer) {
    this.r = renderer;
    const lens = this.lens = { tDepth: { value: null }, uUnproject: { value: new THREE.Matrix4() }, uNearFar: { value: new THREE.Vector2() } };
    this.ao = pass(`${DEPTH} uniform float uRadius, uTall;
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  float d = depthAt(vUv);
  if (d > 0.99999) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
  vec3 p = seen(vUv, d), n = normalize(cross(dFdx(p), dFdy(p)));
  float z = -p.z, r = uRadius * clamp(z * 0.03, 0.35, 2.6), size = r * uTall / z, spin = noise(gl_FragCoord.xy) * 6.2832, dark = 0.0;
  size = min(size, 0.12);
  for (int i = 0; i < 12; i++) {
    float k = (float(i) + 0.5) / 12.0, a = spin + float(i) * 2.4;
    vec2 q = vUv + vec2(cos(a), sin(a)) * k * size * vec2(ASPECT, 1.0);
    vec3 v = seen(q, depthAt(q)) - p; float l = dot(v, v);
    dark += max(dot(v, n) - 0.012 * r - 0.0015 * z, 0.0) / (l + 0.02 * r * r) * r * max(0.0, 1.0 - l / (r * r * 4.0));
  }
  gl_FragColor = vec4(clamp(1.0 - dark * 0.16, 0.0, 1.0), z / 1000.0, 0.0, 1.0);
}`, { ...lens, uRadius: 0.75, uTall: 1 }, { ASPECT: '1.0' });
    this.blur = pass(`uniform sampler2D tMap; uniform vec2 uStep;
void main() {
  vec2 c = texture2D(tMap, vUv).xy; float sum = c.x, w = 1.0;
  for (int i = -4; i <= 4; i++) if (i != 0) { vec2 s = texture2D(tMap, vUv + uStep * float(i)).xy; float k = exp(-float(i * i) * 0.09) * max(0.0, 1.0 - abs(s.y - c.y) / (c.y * 0.03 + 0.00001)); sum += s.x * k; w += k; }
  gl_FragColor = vec4(sum / w, c.y, 0.0, 1.0);
}`, { tMap: null, uStep: new THREE.Vector2() });
    this.down = pass(`uniform sampler2D tMap; uniform vec2 uTexel; uniform float uFirst;
vec3 at(float x, float y) { return texture2D(tMap, vUv + uTexel * vec2(x, y)).rgb; }
void main() {
  vec3 c = at(0.0, 0.0) * 0.25 + (at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0)) * 0.125 + (at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0) + at(0.0, 2.0)) * 0.0625;
  if (uFirst > 0.5) { c = min(c, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.0, 2.6, l); }
  gl_FragColor = vec4(c, 1.0);
}`, { tMap: null, uTexel: new THREE.Vector2(), uFirst: 0 });
    this.up = pass(`uniform sampler2D tMap; uniform vec2 uTexel;
void main() { vec3 c = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(tMap, vUv + uTexel * vec2(float(x), float(y))).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); gl_FragColor = vec4(c / 16.0, 1.0); }`, { tMap: null, uTexel: new THREE.Vector2() });
    Object.assign(this.up.material, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.last = pass(`${DEPTH} ${SKY} uniform sampler2D tMap, tAO, tGlow; uniform mat4 uWorld; uniform vec3 uEye; uniform float uFocus, uHaze, uSoft, uAO, uBloom, uNight, uLift; uniform vec2 uTexel;
vec3 aces(vec3 v) { // a filmic curve fitted by Stephen Hill
  v = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v;
  v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0);
}
float blurAt(float z) { return clamp((abs(z - uFocus) / uFocus - 0.2) * uSoft, 0.0, 1.0); }
void main() {
  float d = depthAt(vUv), z = far(d);
  vec3 c = texture2D(tMap, vUv).rgb;
  #ifdef SOFT
  float b = d > 0.99999 ? uSoft * 0.35 : blurAt(z);
  if (b > 0.03) {
    float w = 1.0;
    for (int i = 0; i < 18; i++) {
      float r = sqrt((float(i) + 0.5) / 18.0), a = float(i) * 2.39996;
      vec2 q = vUv + vec2(cos(a), sin(a)) * r * b * uTexel * 9.0;
      float k = 0.15 + step(0.02, blurAt(far(depthAt(q)))); // sharp things do not bleed into the blur
      c += min(texture2D(tMap, q).rgb, vec3(8.0)) * k; w += k;
    }
    c /= w;
  }
  #endif
  vec3 ray = normalize((uWorld * vec4(seen(vUv, 0.5), 0.0)).xyz);
  if (d < 0.99999) {
    #ifdef CORNERS
    float ao = texture2D(tAO, vUv).x; c *= mix(vec3(1.0), mix(vec3(0.2, 0.18, 0.24), vec3(1.0), ao), uAO);
    #endif
    float way = length(seen(vUv, d));
    float haze = 1.0 - exp(-pow(max(0.0, way - uFocus * 0.95) / uHaze, 1.35));
    c = mix(c, skyColour(normalize(vec3(ray.x, max(ray.y, 0.015), ray.z))), haze);
  }
  #ifdef GLOW
  c += texture2D(tGlow, vUv).rgb * uBloom;
  #endif
  c = aces(c * uLift);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.2);                                             // a little richer
  c += (vec3(0.012, 0.004, -0.014) * smoothstep(0.4, 1.0, l) + vec3(-0.008, -0.001, 0.014) * (1.0 - smoothstep(0.0, 0.45, l))) * (1.0 - uNight); // warm lights, cool shadows
  vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * 0.34;
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`, { ...lens, ...air, tMap: null, tAO: null, tGlow: null, uWorld: new THREE.Matrix4(), uEye: new THREE.Vector3(), uFocus: 40, uHaze: 260, uSoft: 1, uAO: 1, uBloom: 0.5, uNight: 0, uLift: 1, uTexel: new THREE.Vector2() });
  }
  // want: { corners, glow, soft, samples }
  size(w, h, want) {
    const key = [w, h, ...Object.values(want)].join();
    if (key === this.key) return;
    this.key = key; this.want = want; this.w = w; this.h = h;
    this.main?.depthTexture.dispose(); for (const t of [this.main, this.a, this.b, ...(this.mips ?? [])]) t?.dispose();
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: want.samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    this.a = want.corners ? target(hw, hh) : null; this.b = want.corners ? target(hw, hh) : null;
    this.mips = want.glow ? Array.from({ length: LEVELS }, (_, i) => target(Math.max(2, hw >> i), Math.max(2, hh >> i))) : [];
    this.ao.material.defines.ASPECT = (h / w).toFixed(5); this.ao.material.needsUpdate = true;
    this.last.material.defines = { ...(want.corners ? { CORNERS: '' } : {}), ...(want.glow ? { GLOW: '' } : {}), ...(want.soft ? { SOFT: '' } : {}) }; this.last.material.needsUpdate = true;
  }
  draw(p, to) { this.r.setRenderTarget(to); this.r.render(p.scene, flat); }
  render(scene, camera, { focus, haze, soft, night }) {
    const { r, lens, want } = this;
    r.setRenderTarget(this.main); r.render(scene, camera);
    r.shadowMap.autoUpdate = false;
    lens.tDepth.value = this.main.depthTexture; lens.uUnproject.value.copy(camera.projectionMatrixInverse); lens.uNearFar.value.set(camera.near, camera.far);
    if (want.corners) {
      this.ao.u.uTall.value = 0.5 / Math.tan(camera.fov * Math.PI / 360);
      this.draw(this.ao, this.a);
      this.blur.u.tMap.value = this.a.texture; this.blur.u.uStep.value.set(1 / this.a.width, 0); this.draw(this.blur, this.b);
      this.blur.u.tMap.value = this.b.texture; this.blur.u.uStep.value.set(0, 1 / this.a.height); this.draw(this.blur, this.a);
    }
    if (want.glow) {
      let from = this.main;
      this.mips.forEach((m, i) => { this.down.u.tMap.value = from.texture; this.down.u.uTexel.value.set(1 / from.width, 1 / from.height); this.down.u.uFirst.value = i ? 0 : 1; this.draw(this.down, m); from = m; });
      const auto = r.autoClear; r.autoClear = false;
      for (let i = LEVELS - 2; i >= 0; i--) { this.up.u.tMap.value = this.mips[i + 1].texture; this.up.u.uTexel.value.set(1 / this.mips[i + 1].width, 1 / this.mips[i + 1].height); this.draw(this.up, this.mips[i]); }
      r.autoClear = auto;
    }
    const u = this.last.u;
    u.tMap.value = this.main.texture; u.tAO.value = this.a?.texture ?? null; u.tGlow.value = this.mips[0]?.texture ?? null;
    u.uWorld.value.copy(camera.matrixWorld); u.uFocus.value = focus; u.uHaze.value = haze; u.uSoft.value = soft; u.uNight.value = night; u.uBloom.value = 0.1 + night * 0.12; u.uLift.value = 1.42 + night * 0.7;
    u.uTexel.value.set(1 / this.h, 1 / this.h).multiplyScalar(this.h / 900); u.uTexel.value.x *= this.h / this.w;
    this.draw(this.last, null);
    r.shadowMap.autoUpdate = true;
  }
}

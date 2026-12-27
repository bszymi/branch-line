// The sky through the day: its colours, the sun and moon, clouds and stars, and the light it gives.
import * as THREE from '../../vendor/three/three.module.js';
import { weather } from './materials.js';

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// hour, overhead, horizon, light colour, light strength, how much the sky itself lights things
const HOURS = [
  [0, '#0f1d42', '#2c4070', '#a9beff', 1.05, 0.75],
  [5, '#1a2a56', '#5a5f86', '#a9bcff', 0.95, 0.7],
  [6.6, '#5b7fb4', '#f3b58c', '#ff9f62', 2.1, 0.75],
  [8.5, '#3f8fdc', '#c4e0f0', '#ffe2b8', 3.6, 0.95],
  [12, '#2f80d8', '#b4d9f0', '#fff1da', 4.1, 1.0],
  [16, '#3c86d0', '#cfe0e6', '#ffe3b4', 3.7, 0.95],
  [18.6, '#53679f', '#f7a873', '#ff9550', 2.5, 0.75],
  [20.2, '#1f2f5e', '#7a6a86', '#a9bcff', 0.95, 0.7],
  [24, '#0f1d42', '#2c4070', '#a9beff', 1.05, 0.75],
];
const a1 = new THREE.Color(), a2 = new THREE.Color();
const blend = (out, a, b, t) => out.copy(a1.set(a)).lerp(a2.set(b), t);

export const air = { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColour: { value: new THREE.Color() }, uGlow: { value: 1 } };
export const SKY = `
uniform vec3 uTop, uHorizon, uSunDir, uSunColour; uniform float uGlow;
vec3 skyColour(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uTop, 1.0 - exp(-up * 5.0));
  float near = max(dot(d, uSunDir), 0.0);
  c += uSunColour * uGlow * (0.10 * pow(near, 5.0) + 0.16 * pow(near, 40.0)) * exp(-up * 1.5);
  return c;
}`;

export class Sky {
  constructor(renderer, scene) {
    this.scene = scene;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...air, ...weather, uDisc: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }',
      fragmentShader: `${SKY} uniform sampler2D uNoise; uniform float uTime, uNight, uDisc; varying vec3 vD;
void main() {
  vec3 d = normalize(vD), c = skyColour(d);
  vec2 star = floor(d.xz / (d.y + 0.4) * 190.0); float s = fract(sin(dot(star, vec2(12.9, 78.2))) * 43758.5);
  c += uNight * step(0.9975, s) * smoothstep(0.05, 0.4, d.y) * 0.9;
  if (d.y > 0.01) {
    vec2 q = d.xz / (d.y + 0.12) * 0.10 + uTime * 0.0004;
    float n = texture2D(uNoise, q).r * 0.6 + texture2D(uNoise, q * 2.7 + 0.2).r * 0.28 + texture2D(uNoise, q * 7.0).g * 0.16;
    float cover = smoothstep(0.5, 0.78, n) * smoothstep(0.01, 0.14, d.y);
    vec3 cloud = mix(uHorizon * 1.05, vec3(1.0), 0.45) * (0.28 + 0.75 * (1.0 - uNight)) + uSunColour * 0.05;
    c = mix(c, cloud, cover * 0.85);
  }
  c += uSunColour * uDisc * smoothstep(0.99965, 0.9999, dot(d, uSunDir)) * 9.0;
  gl_FragColor = vec4(c, 1.0);
}` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10;
    scene.add(this.dome);
    this.sun = new THREE.DirectionalLight('#fff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.normalBias = 0.035; this.sun.shadow.bias = -0.0004; this.sun.shadow.radius = 2.2;
    scene.add(this.sun, this.sun.target);
    // The light of the sky, and its reflection in water and paintwork.
    this.probe = new THREE.PMREMGenerator(renderer);
    this.inner = new THREE.Scene(); this.innerDome = this.dome.clone(); this.innerDome.material = this.dome.material.clone(); Object.assign(this.innerDome.material.uniforms, air, weather, { uDisc: { value: 0 } });
    const ground = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI / 2), this.ground = new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
    this.inner.add(this.innerDome, ground);
    this.lit = -99;
  }
  frame(hour, look, reach) {
    let i = 0;
    while (HOURS[i + 1][0] < hour) i++;
    const a = HOURS[i], b = HOURS[i + 1], t = (hour - a[0]) / (b[0] - a[0]);
    blend(air.uTop.value, a[1], b[1], t); blend(air.uHorizon.value, a[2], b[2], t); blend(air.uSunColour.value, a[3], b[3], t);
    const night = 1 - smooth(5.4, 7.2, hour) * (1 - smooth(18.4, 20.2, hour));
    weather.uNight.value = this.night = night;
    air.uGlow.value = 1 - night * 0.7;
    this.sun.color.copy(air.uSunColour.value); this.sun.intensity = mix(a[4], b[4], t);

    // The sun crosses from east to west. At night the moon takes over, high up.
    const day = (hour - 5.6) / 14, up = Math.sin(Math.PI * Math.min(1, Math.max(0, day))), moon = night > 0.5;
    const turn = moon ? 0.4 : mix(1.35, -1.75, day), lift = moon ? 0.95 : mix(0.24, 0.98, up);
    const dir = air.uSunDir.value.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift));
    const cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - reach) > reach * 0.05) { cam.left = cam.bottom = -reach; cam.right = cam.top = reach; cam.near = 1; cam.far = 420; cam.updateProjectionMatrix(); }
    const snap = Math.max(0.5, reach / 24), x = Math.round(look.x / snap) * snap, z = Math.round(look.z / snap) * snap; // moving in steps stops the shadows shimmering
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x, 0, z).addScaledVector(dir, 200);

    if (Math.abs(hour - this.lit) > 0.3) { // the reflections need not follow every minute
      this.lit = hour;
      blend(this.ground.color, '#6f7f4c', '#1c2436', night).multiplyScalar(0.35 + 0.25 * (1 - night));
      const was = this.env;
      this.env = this.probe.fromScene(this.inner, 0.02, 0.05, 10);
      this.scene.environment = this.env.texture;
      this.scene.environmentIntensity = mix(a[5], b[5], t) * 0.95;
      was?.dispose();
    }
  }
}

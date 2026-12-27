// Steam and smoke: soft, lit puffs that billow, drift with the wind and thin out.
import * as THREE from '../../../vendor/three/three.module.js';
import { weather } from '../materials.js';
import { air } from '../sky.js';

export class Smoke {
  constructor(max = 900) {
    this.max = max; this.next = 0; this.count = 0;
    const quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); // place and size
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); // shade, age, seed
    g.setAttribute('puff', this.a); g.setAttribute('look', this.b);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...weather, ...air },
      vertexShader: `attribute vec4 puff, look; varying vec2 vP; varying vec4 vLook; varying vec3 vSun; uniform vec3 uSunDir;
void main() { vP = position.xy; vLook = look; vSun = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  float a = look.z * 6.28 + look.y * (look.z - 0.5) * 1.6; vec4 v = viewMatrix * vec4(puff.xyz, 1.0); v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * puff.w; gl_Position = projectionMatrix * v; vP = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy; }`,
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uSunColour, uHorizon; uniform float uNight; varying vec2 vP; varying vec4 vLook; varying vec3 vSun;
void main() {
  float r = length(vP), age = vLook.y;
  float n = texture2D(uNoise, vP * 0.16 + vLook.z * 9.0 + age * 0.05).g * 0.6 + texture2D(uNoise, vP * 0.4 + vLook.z * 5.0).g * 0.4;
  float body = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.95);
  float alpha = body * smoothstep(0.0, 0.08, age) * pow(1.0 - age, 1.3) * 0.72;
  if (alpha < 0.004) discard;
  vec3 normal = normalize(vec3(vP + (n - 0.5) * 0.6, sqrt(max(0.05, 1.0 - r * r))));
  float light = 0.5 + 0.5 * dot(normal, vSun);
  vec3 c = vLook.x * (uHorizon * 0.55 + uSunColour * mix(0.95, 0.1, uNight) * (0.25 + light * light * 0.95));
  gl_FragColor = vec4(c * alpha, alpha);
}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    this.list = Array.from({ length: max }, () => ({ age: 1, life: 1, dead: true }));
  }
  add(x, y, z, size, life = 2.2, shade = 1, rise = 0.35) {
    Object.assign(this.list[this.next], { x, y, z, size, life, shade, rise, age: 0, dead: false, seed: Math.random(), dx: 0.12 + Math.random() * 0.08, dz: 0.05 + (Math.random() - 0.5) * 0.08 });
    this.next = (this.next + 1) % this.max;
  }
  frame(dt) {
    let n = 0;
    for (const p of this.list) {
      if (p.dead) continue;
      if ((p.age += dt) >= p.life) { p.dead = true; continue; }
      const f = p.age / p.life;
      p.x += p.dx * dt * (0.4 + f); p.z += p.dz * dt * (0.4 + f); p.y += p.rise * dt * (1 - f * 0.65);
      this.a.setXYZW(n, p.x, p.y, p.z, p.size * (0.55 + 2.3 * Math.sqrt(f))); this.b.setXYZW(n, p.shade, f, p.seed, 0); n++;
    }
    this.mesh.geometry.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// What the world is painted with. Every material shares the same weather: season, cloud shadows, wind and night.
import * as THREE from '../../vendor/three/three.module.js';

// ---- A tile of noise: r soft hills, g finer, b grain, a cells. Made once, repeats without a seam. ----
function noiseTile(size = 256) {
  let s = 1234567;
  const rnd = () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
  const layer = cells => { // smooth noise with so many cells across
    const g = Float32Array.from({ length: cells * cells }, rnd), out = new Float32Array(size * size), k = cells / size;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x * k, v = y * k, i = u | 0, j = v | 0, f = u - i, h = v - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h), i1 = (i + 1) % cells, j1 = (j + 1) % cells;
      out[y * size + x] = (g[j * cells + i] * (1 - a) + g[j * cells + i1] * a) * (1 - b) + (g[j1 * cells + i] * (1 - a) + g[j1 * cells + i1] * a) * b;
    }
    return out;
  };
  const mix = list => { const l = list.map(([c, w]) => [layer(c), w]); return i => l.reduce((n, [d, w]) => n + d[i] * w, 0); };
  const R = mix([[4, 0.5], [8, 0.28], [16, 0.14], [32, 0.08]]), G = mix([[16, 0.5], [32, 0.3], [64, 0.2]]), B = mix([[64, 0.4], [128, 0.6]]), A = mix([[8, 0.4], [64, 0.6]]);
  const data = new Uint8Array(size * size * 4), stretch = v => Math.max(0, Math.min(255, (v - 0.5) * 1.7 * 255 + 128));
  for (let i = 0; i < size * size; i++) { data[i * 4] = stretch(R(i)); data[i * 4 + 1] = stretch(G(i)); data[i * 4 + 2] = stretch(B(i)); data[i * 4 + 3] = stretch(A(i)); }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export const weather = {
  uNoise: { value: noiseTile() }, uTime: { value: 0 }, uNight: { value: 0 },
  uSnow: { value: 0 }, uAutumn: { value: 0 }, uSpring: { value: 0 }, uBare: { value: 0 }, uClouds: { value: 1 },
};
// The four seasons, from the day of the year (0 to 365).
export function season(day) {
  const hump = (from, to, soft) => { const d = ((day - from) % 365 + 365) % 365, w = ((to - from) % 365 + 365) % 365; return d > w ? 0 : Math.min(1, d / soft, (w - d) / soft); };
  weather.uSnow.value = hump(340, 55, 22); weather.uAutumn.value = hump(262, 345, 30); weather.uSpring.value = hump(45, 150, 28); weather.uBare.value = hump(318, 58, 24);
}

export const GLSL = `
uniform sampler2D uNoise; uniform float uTime, uNight, uSnow, uAutumn, uSpring, uBare, uClouds;
varying vec3 vWP; varying vec3 vWN;
vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cloudShade(vec2 p) {
  vec2 q = (p + uTime * vec2(0.9, 0.5)) * 0.0048;
  float c = texture2D(uNoise, q).r * 0.7 + texture2D(uNoise, q * 3.1 + 0.37).g * 0.3;
  return 1.0 - 0.24 * uClouds * smoothstep(0.5, 0.66, c);
}
// Snow lies on whatever faces the sky, in patches at first.
float snowOn(vec3 n, vec2 p, float extra) {
  float patchy = texture2D(uNoise, p * 0.19).g * 0.6 + texture2D(uNoise, p * 0.9).b * 0.4;
  return smoothstep(0.0, 0.22, uSnow * 1.25 + extra - patchy * 0.75 - 0.12) * smoothstep(0.35, 0.8, n.y);
}
`;
const VARY = `
vec4 wp4 = vec4(transformed, 1.0); vec3 wn = objectNormal;
#ifdef USE_INSTANCING
  wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
#endif
vWP = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn);`;

// Adds our own steps to a standard material. Each option is a piece of shader code.
export function natural(material, { name, uniforms = {}, pars = '', sway = '', colour = '', surface = '', shine = '', light = '' }) {
  material.customProgramCacheKey = () => name;
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, weather, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL}\n${pars}`)
      .replace('#include <color_vertex>', `#include <color_vertex>
#ifdef USE_COLOR_ALPHA
  vColor.rgb *= color.rgb; // colours are stored as square roots, which keeps the dark ones smooth
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${sway}\n${VARY}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL}\n${pars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}\ndiffuseColor.rgb *= cloudShade(vWP.xz);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${shine}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${surface}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${light}`);
  };
  return material;
}

// ---- Buildings, bridges, track and trains. The fourth number of a colour says what the surface is:
// 0 is matt, up to 0.45 it is polish, 1 is glass that lights up at night. 0.03 is matt and swept clear of snow. ----
const PAINTED = {
  colour: `
float finish = vColor.a, lit = step(0.6, finish), gloss = (1.0 - lit) * finish / 0.45;
float grain = texture2D(uNoise, vWP.xz * 1.7 + vWP.y * 1.3).b * 0.5 + texture2D(uNoise, (vWP.xy + vWP.zy) * 0.6).g * 0.5;
diffuseColor.rgb *= mix(0.84 + 0.32 * grain, 1.0, gloss);`,
  shine: 'roughnessFactor = mix(mix(0.92, 0.26, gloss), 0.12, lit); ',
  light: `
float home = hash21(floor(vWP.xz * 5.0) + floor(vWP.y * 6.0));
totalEmissiveRadiance += lit * uNight * step(home, 0.72) * mix(vec3(1.0, 0.52, 0.2), vec3(1.0, 0.74, 0.44), fract(home * 7.0)) * 1.5;`,
};
export const painted = natural(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), {
  name: 'painted', ...PAINTED, colour: `${PAINTED.colour}
float snow = snowOn(normalize(vWN), vWP.xz, 0.0) * (1.0 - lit) * (1.0 - gloss * 0.5) * (1.0 - 0.8 * step(0.01, finish) * step(finish, 0.06));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.96), snow * 0.92);`,
});
// Trains are kept polished, and run too often for snow to settle.
export const coachwork = natural(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05, clearcoat: 0.55, clearcoatRoughness: 0.18, envMapIntensity: 1.15 }), {
  name: 'coachwork', ...PAINTED, shine: 'roughnessFactor = mix(mix(0.5, 0.2, gloss), 0.1, lit); metalnessFactor = 0.05;'.replace('metalnessFactor = 0.05;', ''),
});

// ---- Trees. The fourth number marks leaves; each tree has a tint of its own. ----
const SWAY = `
#ifdef USE_INSTANCING
  float gust = sin(uTime * 1.7 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.9) + 0.5 * sin(uTime * 3.9 + instanceMatrix[3].x * 2.1);
  transformed.x += gust * 0.035 * transformed.y * transformed.y;
#endif`;
const tree = (name, colour) => natural(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), {
  name, sway: SWAY, colour: `float leaf = step(0.2, vColor.a); float tint = hash21(floor(vWP.xz * 1.3));
float speck = texture2D(uNoise, (vWP.xz + vWP.yx * 0.63) * 1.45).b * 0.55 + texture2D(uNoise, (vWP.zy + vWP.xx * 0.4) * 0.8).b * 0.45;
diffuseColor.rgb *= mix(1.0, 0.42 + 1.18 * speck, leaf);\n${colour}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.96), snowOn(normalize(vWN), vWP.xz * 3.0, -0.12) * 0.9);`,
  surface: `if (vColor.a > 0.2) { float e1 = texture2D(uNoise, (vWP.xz + vWP.yx * 0.63) * 1.45 + vec2(0.012, 0.0)).b - speck, e2 = texture2D(uNoise, (vWP.zy + vWP.xx * 0.4) * 0.8 + vec2(0.0, 0.012)).b - speck; normal = normalize(normal + vec3(e1, e2, 0.0) * 0.75); }`,
  // Leaves let some light through, so the far side of a tree is never black.
  light: 'totalEmissiveRadiance += leaf * diffuseColor.rgb * (0.16 - 0.06 * uNight);',
});
export const leafy = tree('leafy', `
vec3 turned = mix(srgb(vec3(0.86, 0.6, 0.2)), srgb(vec3(0.74, 0.33, 0.16)), tint) * (0.55 + dot(diffuseColor.rgb, vec3(1.4)));
diffuseColor.rgb = mix(diffuseColor.rgb, turned, leaf * uAutumn * smoothstep(0.0, 0.35, tint + 0.2) * 0.9);
diffuseColor.rgb = mix(diffuseColor.rgb, srgb(vec3(0.47, 0.39, 0.32)) * (0.45 + dot(diffuseColor.rgb, vec3(1.2))), leaf * uBare * 0.85);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.2, 0.8), leaf * uSpring * 0.8);`);
export const evergreen = tree('evergreen', '');

// ---- For the small pictures and the showroom, which stand outside the weather. ----
export const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.04 });

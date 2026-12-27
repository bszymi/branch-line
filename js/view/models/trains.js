// Engines, coaches and wagons.
import * as THREE from '../../../vendor/three/three.module.js';
import { Soup, slab, fuse } from '../kit.js';
import { CARGO } from '../../sim/data/index.js';

const pane = (g, x, y, z, w, h, d) => g.box(x, y, z, w, h, d, '#ffffff');

// ---- Rolling stock. Forward is +z, wheels stand on y = 0. An engine fills one tile. ----
const DARK = '#26282e';
const wheels = (s, zs, r = 0.036, hex = DARK) => { for (const z of zs) for (const x of [-0.088, 0.088]) s.wheel(x, r, z, r, 0.018, hex); };
const ball = (r, x, y, z) => { const g = new THREE.SphereGeometry(r, 14, 10); g.scale(x, y, z); return g; };

// Each steam engine: colours, wheels [leading, driving, radius, trailing], boiler radius, chimney [height, radius].
const STEAM = {
  pioneer: { body: '#e2b22d', trim: '#ffffff', wheels: [0, 1, 0.075, 1], boiler: 0.055, chimney: [0.24, 0.02], cab: 'none', tender: 'barrel', wheel: '#e2b22d' },
  hauler: { body: '#3b3f47', trim: '#b98b3e', wheels: [0, 2, 0.055, 0], boiler: 0.066, chimney: [0.19, 0.024], cab: 'none', tender: 'small' },
  single: { body: '#2f6b46', trim: '#e4c66a', wheels: [1, 1, 0.098, 1], boiler: 0.062, chimney: [0.13, 0.024], dome: 0.045, cab: 'open', tender: 'small', wheel: '#7b1e2e' },
  ironside: { body: '#8a4b2a', trim: '#e4c66a', wheels: [0, 3, 0.052, 0], boiler: 0.068, chimney: [0.12, 0.025], dome: 0.036, cab: 'open', tender: 'box' },
  meteor: { body: '#25557e', trim: '#ffffff', wheels: [1, 2, 0.076, 0], boiler: 0.066, chimney: [0.11, 0.024], dome: 0.038, cab: 'open', tender: 'box', wheel: '#7b1e2e' },
  tank: { body: '#2b2d33', trim: '#c8322f', wheels: [0, 3, 0.048, 1], boiler: 0.064, chimney: [0.09, 0.024], dome: 0.03, cab: 'full', tender: 'van', tanks: true },
  mammoth: { body: '#33363d', trim: '#8d929c', wheels: [0, 4, 0.05, 0], boiler: 0.079, chimney: [0.07, 0.03], dome: 0.033, cab: 'full', tender: 'box' },
  flyer: { body: '#4f8f5b', trim: '#f0cf73', wheels: [2, 2, 0.078, 1], boiler: 0.07, chimney: [0.085, 0.026], dome: 0.034, cab: 'full', tender: 'box' },
  allrounder: { body: '#7b1e2e', trim: '#f0cf73', wheels: [2, 3, 0.06, 0], boiler: 0.075, chimney: [0.07, 0.027], dome: 0.032, cab: 'full', tender: 'box' },
  pacific: { body: '#1f5a3c', trim: '#ffffff', wheels: [2, 3, 0.064, 1], boiler: 0.08, chimney: [0.05, 0.029], dome: 0.026, cab: 'full', tender: 'big', boards: true },
  streamliner: { body: '#8fa6b8', trim: '#33475b', wheels: [2, 3, 0.062, 1], boiler: 0.08, stream: true, cab: 'full', tender: 'big' },
  titan: { body: '#202227', trim: '#c8322f', wheels: [1, 5, 0.045, 0], boiler: 0.088, chimney: [0.035, 0.034], dome: 0.024, cab: 'full', tender: 'big', boards: true },
};
function steam(look, livery) {
  const s = new Soup(), g = new Soup(), body = livery ?? look.body, { trim, boiler: r } = look, y = 0.095 + r, [lead, drive, dr, trail] = look.wheels;
  s.box(0, 0.06, 0, 0.16, 0.03, 0.58, DARK).box(0, 0.062, 0.29, 0.2, 0.045, 0.02, '#c8322f');
  for (const x of [-0.06, 0.06]) s.barrel(x, 0.085, 0.305, 0.014, 0.02, '#8d929c', 8);
  let z = 0.245;
  for (let i = 0; i < lead; i++) { wheels(s, [z], 0.028); z -= 0.066; }
  z -= Math.max(0, dr - 0.036);
  const first = z;
  wheels(s, Array.from({ length: drive }, (_, i) => z - i * (dr * 2 + 0.006)), dr, look.wheel ?? '#7b1e2e');
  z -= (drive - 1) * (dr * 2 + 0.006);
  if (drive > 1) for (const x of [-0.102, 0.102]) s.box(x, dr - 0.008, (first + z) / 2, 0.008, 0.014, first - z + 0.03, '#d5d8dd');
  if (trail) wheels(s, [Math.max(-0.25, z - dr - 0.04)], 0.03);
  if (look.stream) {
    slab(s, [[-0.1, 0.07], [0.3, 0.07], [0.315, 0.1], [0.27, 0.19], [0.17, 0.255], [-0.1, 0.262]], 0.185, body);
    s.box(0, 0.11, 0.1, 0.19, 0.02, 0.37, trim).box(0, 0.255, 0.06, 0.05, 0.02, 0.1, DARK);
  } else {
    s.barrel(0, y, 0.08, r, 0.36, body).barrel(0, y, 0.262, r + 0.003, 0.045, DARK);
    for (const b of [-0.04, 0.07, 0.18]) s.barrel(0, y, b, r + 0.002, 0.01, trim);
    const [h, w] = look.chimney;
    s.cyl(0, y + r - 0.012, 0.255, w * 0.85, w, h + 0.012, DARK, 12).cyl(0, y + r + h - 0.012, 0.255, w * 1.25, w * 1.25, 0.014, look.trim, 12);
    if (look.dome) s.add(ball(look.dome, 1, 1.15, 1), '#d8a53a', 0, y + r, 0.08);
    if (look.tanks) for (const x of [-0.08, 0.08]) s.box(x, 0.095, 0.05, 0.04, 0.11, 0.28, body).box(x, 0.15, 0.05, 0.043, 0.01, 0.282, trim);
    else for (const x of [-0.09, 0.09]) s.box(x, 0.09, 0.09, 0.024, 0.014, 0.36, body);
    if (look.boards) for (const x of [-0.092, 0.092]) s.box(x, 0.1, 0.235, 0.006, 0.12, 0.09, DARK);
    s.barrel(0, y, 0.287, r * 0.8, 0.008, '#3a3d45');
  }
  if (look.cab === 'none') s.box(0, 0.09, -0.2, 0.15, 0.02, 0.18, '#6d4a2e').box(0, 0.09, -0.12, 0.13, y + r - 0.08, 0.05, look.body === '#e2b22d' ? '#b98b3e' : DARK);
  else {
    const deep = look.cab === 'open' ? 0.09 : 0.16;
    s.box(0, 0.09, -0.12 - deep / 2, 0.19, 0.17, deep, body).box(0, 0.26, -0.14 - deep / 2, 0.215, 0.016, deep + 0.07, look.stream ? body : DARK);
    for (const x of [-0.097, 0.097]) { s.box(x, 0.12, -0.12 - deep / 2, 0.004, 0.012, deep, trim); pane(g, x, 0.18, -0.12 - deep / 2, 0.006, 0.05, deep * 0.5); }
  }
  g.cyl(0, y + r + (look.stream ? 0.0 : 0.002), 0.288, 0.012, 0.012, 0.022, '#fff', 8);
  return { body: s.geometry(), lights: g.geometry(), len: 0.62, chimney: [0, look.stream ? 0.29 : y + r + look.chimney[0] + 0.02, look.stream ? 0.08 : 0.255] };
}
function tender(look, livery) {
  const s = new Soup(), g = new Soup(), body = livery ?? look.body, big = look.tender === 'big';
  s.box(0, 0.06, 0, 0.16, 0.028, 0.32, DARK);
  if (look.tender === 'barrel') { wheels(s, [-0.09, 0.09], 0.045, look.wheel); s.box(0, 0.088, 0, 0.17, 0.02, 0.3, body).barrel(0, 0.165, -0.05, 0.058, 0.17, '#8a5a34').barrel(0, 0.165, -0.1, 0.06, 0.012, DARK).barrel(0, 0.165, 0, 0.06, 0.012, DARK).box(0, 0.108, 0.1, 0.12, 0.04, 0.08, DARK); }
  else if (look.tender === 'van') { wheels(s, [-0.1, 0.1]); s.box(0, 0.088, 0, 0.18, 0.13, 0.3, '#6d4a43').box(0, 0.218, 0, 0.2, 0.016, 0.34, '#8d929c'); for (const x of [-0.092, 0.092]) pane(g, x, 0.15, 0.06, 0.006, 0.04, 0.05); }
  else {
    const h = big ? 0.155 : look.tender === 'small' ? 0.085 : 0.12;
    wheels(s, big ? [-0.12, -0.045, 0.045, 0.12] : [-0.1, 0, 0.1], big ? 0.032 : 0.038);
    s.box(0, 0.088, 0, 0.185, h, 0.32, body).box(0, 0.088 + h * 0.3, 0, 0.189, 0.01, 0.322, look.trim).box(0, 0.088 + h, 0.02, 0.14, 0.025, 0.24, '#1f2025');
  }
  return { body: s.geometry(), lights: g.p.length ? g.geometry() : null, len: 0.36 };
}
const MODERN = {
  diesel: { body: '#2f6b46', stripe: '#e8e4d4', roof: '#8d929c', nose: 'cab' },
  electric: { body: '#25557e', stripe: '#ffffff', roof: '#c9ccc8', nose: 'box', wires: true },
  twin: { body: '#1f6470', stripe: '#ffffff', roof: '#d9dcd9', nose: 'bulldog', front: '#ffc72c' },
  intercity: { body: '#2a4b8d', stripe: '#ffc72c', roof: '#d9dcd9', nose: 'wedge', front: '#ffc72c' },
  regent: { body: '#c9ccd0', stripe: '#7b1e2e', roof: '#3a3d45', nose: 'wedge', wires: true },
  bullet: { body: '#f4f5f3', stripe: '#1a87a8', roof: '#f4f5f3', nose: 'bullet', wires: true },
  atlas: { body: '#d9641e', stripe: '#26282e', roof: '#3a3d45', nose: 'cab', front: '#ffc72c' },
};
function modern(look, livery) {
  const s = new Soup(), g = new Soup(), body = livery ?? look.body, { stripe, roof, nose } = look, front = look.front ?? stripe;
  s.box(0, 0.05, 0, 0.16, 0.045, 0.86, DARK);
  for (const e of [-1, 1]) wheels(s, [e * 0.3 - 0.07, e * 0.3, e * 0.3 + 0.07], 0.034);
  const pair = (z, y, w, h, d) => { for (const e of [-1, 1]) pane(g, 0, y, e * z, w, h, d); };
  if (nose === 'cab') { // one cab, long low bonnet
    s.box(0, 0.09, 0, 0.19, 0.03, 0.96, body).box(0, 0.12, -0.12, 0.15, 0.13, 0.68, body).box(0, 0.12, 0.31, 0.195, 0.19, 0.18, body).box(0, 0.12, 0.435, 0.16, 0.09, 0.08, front);
    s.box(0, 0.31, 0.31, 0.21, 0.016, 0.21, roof).box(0, 0.16, -0.12, 0.154, 0.024, 0.684, stripe).box(0, 0.25, -0.12, 0.1, 0.014, 0.5, roof);
    for (const z of [0.215, 0.405]) pane(g, 0, 0.23, z, 0.15, 0.055, 0.012);
    for (const x of [-0.099, 0.099]) pane(g, x, 0.23, 0.31, 0.006, 0.055, 0.1);
  } else if (nose === 'box') {
    s.box(0, 0.09, 0, 0.195, 0.16, 0.94, body).box(0, 0.125, 0, 0.199, 0.022, 0.944, stripe).box(0, 0.25, 0, 0.18, 0.018, 0.88, roof);
    pair(0.468, 0.18, 0.15, 0.045, 0.012);
    for (const x of [-0.099, 0.099]) for (const z of [-0.36, -0.12, 0, 0.12, 0.36]) pane(g, x, 0.175, z, 0.006, 0.045, 0.06);
  } else if (nose === 'bulldog') {
    slab(s, [[-0.48, 0.09], [0.48, 0.09], [0.48, 0.17], [0.42, 0.19], [0.385, 0.25], [-0.385, 0.25], [-0.42, 0.19], [-0.48, 0.17]], 0.195, body);
    s.box(0, 0.12, 0, 0.199, 0.026, 0.9, stripe).box(0, 0.25, 0, 0.17, 0.016, 0.74, roof);
    for (const e of [-1, 1]) { s.box(0, 0.095, e * 0.48, 0.17, 0.07, 0.012, front); for (const x of [-0.046, 0.046]) g.add(new THREE.BoxGeometry(0.07, 0.05, 0.01), '#fff', x, 0.217, e * 0.41, e * -0.53); }
    for (const x of [-0.099, 0.099]) for (const z of [-0.33, 0.33]) pane(g, x, 0.19, z, 0.006, 0.04, 0.05);
  } else {
    const bullet = nose === 'bullet';
    slab(s, bullet
      ? [[-0.48, 0.07], [0.42, 0.07], [0.5, 0.09], [0.47, 0.115], [0.36, 0.17], [0.24, 0.225], [0.12, 0.25], [-0.48, 0.25]]
      : [[-0.48, 0.07], [0.47, 0.07], [0.49, 0.1], [0.46, 0.14], [0.35, 0.23], [0.29, 0.25], [-0.48, 0.25]], 0.195, body);
    s.box(0, bullet ? 0.1 : 0.115, -0.05, 0.199, bullet ? 0.02 : 0.045, bullet ? 0.86 : 0.8, stripe).box(0, 0.25, -0.12, 0.17, 0.014, 0.66, roof);
    if (!bullet) s.add(new THREE.BoxGeometry(0.175, 0.05, 0.01), front, 0, 0.115, 0.482, -0.45);
    g.add(new THREE.BoxGeometry(0.15, 0.07, 0.012), '#fff', 0, bullet ? 0.203 : 0.19, bullet ? 0.302 : 0.412, bullet ? -1.12 : -0.88);
    for (const x of [-0.099, 0.099]) { pane(g, x, 0.185, 0.24, 0.006, 0.04, 0.05); pane(g, x, 0.185, -0.4, 0.006, 0.04, 0.06); }
  }
  for (const x of [-0.06, 0.06]) pane(g, x, 0.1, nose === 'bullet' ? 0.482 : 0.484, 0.025, 0.018, 0.012);
  if (look.wires) { // pantograph up to the wire
    const z = -0.22;
    s.box(0, 0.268, z, 0.1, 0.012, 0.1, DARK);
    s.add(new THREE.BoxGeometry(0.012, 0.16, 0.012), DARK, 0, 0.33, z + 0.04, 0.75).add(new THREE.BoxGeometry(0.012, 0.13, 0.012), DARK, 0, 0.42, z + 0.045, -0.75).box(0, 0.462, z, 0.16, 0.01, 0.02, DARK);
  }
  return { body: s.geometry(), lights: g.geometry(), len: 0.98, chimney: look.wires ? null : [0, 0.29, -0.1] };
}

const COACH = [['#d8a53a', '#26282e', '#4a3a2c'], ['#7b1e2e', '#f1e6cf', '#5a5f68'], ['#7b1e2e', '#f1e6cf', '#8d929c'], ['#2a4b8d', '#e3e5e4', '#9aa0a8'], ['#e9ecec', '#26282e', '#d3d6d6']];
function wagon(cargo, gen, livery) {
  const kind = CARGO[cargo].look;
  const s = new Soup(), g = new Soup(), c = new Soup(), bogies = gen > 1, L = bogies ? 0.46 : 0.42, up = [0, 0, 0.015, 0.03, 0.03][gen], H = up;
  const frame = ['#5d4229', DARK, DARK, '#4b5058', '#6b6f78'][gen];
  s.box(0, 0.055, 0, 0.15, 0.03, L + 0.02, frame);
  wheels(s, bogies ? [-0.18, -0.115, 0.115, 0.18] : [-0.13, 0.13], bogies ? 0.028 : 0.036);
  const side = ['#7a5a3c', '#8f4536', '#6d4a43', '#4b5a63', '#a9b0b5'][gen];
  if (kind === 'coal') {
    s.box(0, 0.085, 0, 0.19, 0.015, L, side);
    for (const x of [-0.09, 0.09]) s.box(x, 0.085, 0, 0.014, 0.1 + H, L, side);
    for (const z of [-L / 2 + 0.005, L / 2 - 0.005]) s.box(0, 0.085, z, 0.19, 0.1 + H, 0.014, side);
    if (gen > 1) for (const z of [-0.12, 0, 0.12]) for (const x of [-0.099, 0.099]) s.box(x, 0.085, z, 0.008, 0.1 + H, 0.014, frame);
    c.box(0, 0.09, 0, 0.165, 0.07 + H, L - 0.025, '#24262b').gable(0, 0.16 + H, 0, 0.165, 0.045, L - 0.025, '#2f3138');
  } else if (kind === 'timber') {
    s.box(0, 0.085, 0, 0.18, 0.015, L, side);
    for (const z of [-0.16, 0, 0.16]) for (const x of [-0.092, 0.092]) s.box(x, 0.09, z, 0.012, 0.13 + H, 0.016, frame);
    const rows = gen > 1 ? 3 : 2;
    for (let j = 0; j < rows; j++) for (let i = 0; i < 3 - j % 2; i++) c.barrel((i - (2 - j % 2) / 2) * 0.056, 0.13 + j * 0.046, 0, 0.028, L - 0.02, i % 2 ? '#96623a' : '#a8713f', 8);
  } else if (kind === 'planks') {
    s.box(0, 0.085, 0, 0.19, 0.015, L, side);
    for (const z of [-0.15, 0.15]) for (const x of [-0.09, 0.09]) s.box(x, 0.09, z, 0.012, 0.12 + H, 0.016, frame);
    for (const z of [-0.105, 0.105]) for (let i = 0; i < 4; i++) c.box(i % 2 * 0.004, 0.1 + i * 0.032, z, 0.155, 0.028, 0.19, i % 2 ? '#ddb87c' : '#e6c68e');
  } else if (kind === 'tank') { // a barrel on a frame, banded in the colour of what it carries
    const r = 0.078 + H * 0.6, y = 0.1 + r;
    s.barrel(0, y, 0, r, L - 0.03, ['#5a4a3e', '#26282e', '#33363d', '#c9ccd0', '#e3e5e4'][gen], 18).barrel(0, y, 0, r + 0.003, 0.075, CARGO[cargo].color, 18).cyl(0, y + r - 0.012, 0, 0.032, 0.032, 0.04, frame, 12);
    for (const z of [-0.14, 0.14]) s.box(0, 0.085, z, 0.13, 0.04, 0.03, frame);
  } else if (kind === 'hopper') {
    s.box(0, 0.13, 0, 0.185, 0.11 + H, L, '#e3e5e4').box(0, 0.18, 0, 0.19, 0.03, L + 0.002, CARGO[cargo].color).box(0, 0.24 + H, 0, 0.1, 0.014, L - 0.04, '#8d929c');
    for (const z of [-0.11, 0.11]) s.add(new THREE.CylinderGeometry(0.11, 0.03, 0.06, 4), '#c9ccd0', 0, 0.105, z, 0, Math.PI / 4);
  } else if (kind === 'goods') {
    if (gen > 2) { // containers
      s.box(0, 0.085, 0, 0.18, 0.012, L, frame);
      const boxes = [['#3f7f9c', -1], ['#c2620e', 1]];
      for (const [hex, e] of boxes) { s.box(0, 0.097, e * L * 0.25, 0.185, 0.165, L * 0.48, hex); for (const z of [-0.06, 0, 0.06]) s.box(0, 0.11, e * L * 0.25 + z, 0.19, 0.14, 0.012, hex); }
    } else {
      const hex = ['#8a6a48', '#3f7f9c', '#6b4a3a'][gen];
      s.box(0, 0.085, 0, 0.19, 0.15 + H, L, hex).box(0, 0.09, 0, 0.196, 0.13 + H, 0.12, gen === 1 ? '#34697f' : '#5a4030').gable(0, 0.235 + H, 0, 0.2, 0.03, L + 0.02, '#d9dcd9');
    }
  } else {
    const [a, b, roof] = COACH[gen], paint1 = livery ?? (gen === 0 ? a : '#7b1e2e'), D = L + 0.03;
    const low = gen === 4 ? b : paint1, high = gen === 0 ? paint1 : gen === 4 ? '#f4f5f3' : b;
    s.box(0, 0.085, 0, 0.19, 0.075, D, gen === 4 ? '#f4f5f3' : low).box(0, 0.16, 0, 0.186, 0.065, D - 0.004, high).box(0, 0.225, 0, 0.2, 0.016, D + 0.01, roof);
    if (gen === 4) s.box(0, 0.1, 0, 0.194, 0.022, D + 0.002, paint1);
    if (gen > 0 && gen < 4) s.box(0, 0.24, 0, 0.13, 0.014, D - 0.02, roof);
    if (gen === 0) { for (const z of [-0.07, 0.07]) s.box(0, 0.085, z, 0.196, 0.14, 0.012, b); s.box(0, 0.24, 0, 0.12, 0.04, 0.2, '#6d4a2e'); }
    const zs = gen === 0 ? [-0.14, 0, 0.14] : gen > 2 ? [-0.18, -0.09, 0, 0.09, 0.18] : [-0.17, -0.085, 0, 0.085, 0.17];
    for (const z of zs) for (const x of [-0.094, 0.094]) pane(g, x, 0.168, z, 0.006, 0.045, gen > 2 ? 0.075 : 0.055);
  }
  return { body: s.geometry(), lights: g.p.length ? g.geometry() : null, load: c.p.length ? c.geometry() : null, len: 0.5 };
}

// Models are made once for each livery and shared by every train that uses them.
const made = new Map();
const once = (key, make) => { if (!made.has(key)) made.set(key, make()); return made.get(key); };
export const engineCars = (id, livery) => once(`${id}|${livery ?? ''}`, () => (STEAM[id] ? [steam(STEAM[id], livery), tender(STEAM[id], livery)] : [modern(MODERN[id], livery)]));
export const wagonCar = (cargo, gen, livery) => once(`${cargo}${gen}|${livery ?? ''}`, () => wagon(cargo, gen, livery));

// The same cars as the world draws them: one mesh with its windows, and one for the load.
const polished = m => ({ mesh: fuse([[m.body, 0.24], [m.lights, 1]]), load: m.load ? fuse([[m.load, 0]]) : null, len: m.len, chimney: m.chimney });
export const engineMeshes = (id, livery) => once(`${id}|${livery ?? ''}|mesh`, () => engineCars(id, livery).map(polished));
export const wagonMesh = (cargo, gen, livery) => once(`${cargo}${gen}|${livery ?? ''}|mesh`, () => polished(wagonCar(cargo, gen, livery)));

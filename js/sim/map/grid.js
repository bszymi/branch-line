// Grid geometry shared by the simulation and the view.
// Directions are tile edges: 0 north (z-), 1 east (x+), 2 south (z+), 3 west (x-).
// A track piece joins the midpoints of two edges of one tile.
// A "step" is a piece with a direction of travel, packed as tile * 16 + entry * 4 + exit.

// The size of the map being played. Only one map is in play at a time; Game sets this.
export let N = 64; // tiles along one side
export let NN = N * N;
export let C = N + 1; // corners along one side
export function setSize(n) { N = n; NN = n * n; C = n + 1; }

// Tiles are numbered layer * NN + z * N + x. The ground, then tunnels, then bridges.
export const LAYERS = 3, GROUND = 0, UNDER = 1, OVER = 2;
export const layerOf = t => (t / NN) | 0;
export const groundOf = t => t % NN;
export const DX = [0, 1, 0, -1];
export const DZ = [-1, 0, 1, 0];
export const opp = d => (d + 2) & 3;

export const NS = 0, EW = 1, NE = 2, SE = 3, SW = 4, NW = 5;
export const PIECES = [[0, 2], [1, 3], [0, 1], [1, 2], [2, 3], [3, 0]];
export const LEN = [1, 1, Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2];

const pieceTable = Array.from({ length: 4 }, () => [-1, -1, -1, -1]);
PIECES.forEach(([a, b], p) => { pieceTable[a][b] = p; pieceTable[b][a] = p; });
export const pieceOf = (a, b) => pieceTable[a][b];

// Opposite corner pieces run side by side without touching; every other pair fouls.
export const CONFLICTS = PIECES.map((_, p) => {
  const clear = { [NE]: SW, [SW]: NE, [SE]: NW, [NW]: SE }[p];
  return [0, 1, 2, 3, 4, 5].filter(q => q !== clear);
});

export const tileAt = (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? -1 : z * N + x);
export const tx = t => t % N;
export const tz = t => ((t / N) | 0) % N;
export const neighbour = (t, d) => { // within one layer; see Game.next for moving between layers
  const n = tileAt(tx(t) + DX[d], tz(t) + DZ[d]);
  return n < 0 ? -1 : n + t - t % NN;
};

export const step = (t, a, b) => t * 16 + a * 4 + b;
export const stepTile = s => s >> 4;
export const stepIn = s => (s >> 2) & 3;
export const stepOut = s => s & 3;
export const stepPiece = s => pieceTable[(s >> 2) & 3][s & 3];
export const stepLen = s => LEN[stepPiece(s)];
export const stepBack = s => step(stepTile(s), stepOut(s), stepIn(s));

// Turn between a step (a -> b) and the next one leaving by b2: 0 straight, 1 gentle, -1 too sharp.
const TURN = new Int8Array(64);
for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) {
  const i = opp(b);
  let r = -1;
  if (a !== b && c !== i) {
    const hx = DX[b] - DX[a], hz = DZ[b] - DZ[a], kx = DX[c] - DX[i], kz = DZ[c] - DZ[i];
    const cos = (hx * kx + hz * kz) / (Math.hypot(hx, hz) * Math.hypot(kx, kz));
    r = cos > 0.99 ? 0 : cos > 0.7 ? 1 : -1;
  }
  TURN[a * 16 + b * 4 + c] = r;
}
export const turn = (a, b, next) => TURN[a * 16 + b * 4 + next];

export const chebyshev = (a, b) => Math.max(Math.abs(tx(a) - tx(b)), Math.abs(tz(a) - tz(b)));

// Small seeded generator whose state is one integer, so it can be saved.
export function rng(state) {
  const r = () => {
    r.state = (r.state + 0x6d2b79f5) | 0;
    let t = Math.imul(r.state ^ (r.state >>> 15), 1 | r.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.state = state | 0;
  r.int = n => Math.floor(r() * n);
  r.pick = list => list[r.int(list.length)];
  return r;
}

export function hash(x, z, k = 0) {
  let h = Math.imul(x + 101, 374761393) ^ Math.imul(z + 57, 668265263) ^ Math.imul(k + 13, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Binary heap of [priority, value] kept in two arrays.
export class Heap {
  k = []; v = [];
  get size() { return this.k.length; }
  push(key, val) {
    const { k, v } = this;
    let i = k.length;
    k.push(key); v.push(val);
    while (i) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const { k, v } = this;
    const top = v[0], key = k.pop(), val = v.pop(), n = k.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= key) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = key; v[i] = val;
    }
    return top;
  }
}

// Working memory for searches over steps, kept between searches so that long ones stay quick.
// Each search has its own number; anything stamped with an older one counts as empty.
export class Search {
  static take() { // searches do not overlap, except where one planner calls another, which takes a second set
    const s = Search.free.pop() ?? new Search();
    if (s.size !== NN * LAYERS * 16) { s.size = NN * LAYERS * 16; s.cost = new Float64Array(s.size); s.from = new Int32Array(s.size); s.stamp = new Uint32Array(s.size); s.done = new Uint32Array(s.size); s.run = 0; }
    s.run++; s.open = new Heap();
    return s;
  }
  static free = [];
  release() { Search.free.push(this); }
  better(k, cost) { return this.stamp[k] !== this.run || cost < this.cost[k]; }
  set(k, cost, from) { this.stamp[k] = this.run; this.cost[k] = cost; this.from[k] = from; }
  close(k) { if (this.done[k] === this.run) return false; this.done[k] = this.run; return true; }
}

// Saving and loading, including games saved by earlier versions.
// A saved game may have been edited or damaged, so everything in it is checked before it is used.
import { dateOf } from './calendar.js';
import { rounded, newCompany, nothingCarried, blankBooks } from './economy/company.js';
import { rng, setSize, C, NN, LAYERS, stepTile, stepPiece } from './map/grid.js';
import { openings } from './map/industries.js';
import { isWet } from './map/land.js';
import { reserve } from './trains/path.js';
import { FIRST_YEAR, STARTS, MAX_PROJECTS, RIVALS, mapSettings, SIZES, CARGO, TECH, CARE, FARES, STYLES, INDUSTRY, BRIDGES, TUNNELS, ENGINES, WAGONS } from './data/index.js';

const SAVE_VERSION = 3;

// Bytes as text: a letter for the value, then how many times it repeats. Maps are mostly runs of one value.
export function pack(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length;) {
    let n = 1;
    while (bytes[i + n] === bytes[i]) n++;
    out += String.fromCharCode(65 + bytes[i]) + (n > 1 ? n : '');
    i += n;
  }
  return out;
}
export function unpack(text, length) {
  const out = new Uint8Array(length);
  let i = 0;
  for (const [, c, n] of String(text).matchAll(/([A-z])(\d*)/g)) { const to = i + (Number(n) || 1); if (to > length) throw new Error('Saved map does not fit'); out.fill(c.charCodeAt(0) - 65, i, to); i = to; }
  if (i !== length) throw new Error('Saved map is incomplete');
  return out;
}

export const saving = {
  save() {
    const w = this.world, rails = [], spans = [], signals = [];
    let last = 0; // tiles are kept as steps from the one before, which makes shorter numbers
    this.track.forEach((m, t) => { if (m) for (let p = 0; p < 6; p++) if (m >> p & 1) { rails.push(t - last, p + 6 * this.own[t * 6 + p]); last = t; } });
    this.span.forEach((v, t) => { if (v) spans.push(t, v); });
    this.signal.forEach((v, i) => { if (v) signals.push(i, v); });
    return {
      version: SAVE_VERSION,
      world: { seed: w.seed, size: w.size, settings: w.settings, h: pack(w.h), occ: pack(w.occ), house: pack(w.house), trees: pack(w.trees), towns: w.towns, industries: w.industries, openings: w.openings },
      rails, spans, signals, structures: this.structures, rand: this.rand.state,
      stations: this.stations.map(({ id, owner, name, tiles, cargo }) => ({ id, owner, name, tiles, cargo })),
      trains: this.trains, companies: this.companies.map(({ level, ...c }) => c), day: this.day, nextId: this.nextId,
    };
  },
};

// Fills a blank game from saved data. Returns null if it comes from a version this one does not know.
export function restore(g, data) {
  const d = structuredClone(data), w = d?.world;
  if (d?.version === 1) return restore(g, fromFirstVersion(d));
  if (d?.version === 2) { // the map was always 64 tiles wide, and rails were kept as tile, piece, owner
    let last = 0;
    const rails = [];
    for (let i = 0; i < d.rails.length; i += 3) { const [t, p, o] = d.rails.slice(i, i + 3); rails.push(t - last, p + 6 * o); last = t; }
    return restore(g, { ...d, version: 3, rails, world: { ...w, size: 64, settings: mapSettings(), ...Object.fromEntries(['h', 'occ', 'house', 'trees'].map(k => [k, pack(w[k])])) } });
  }
  if (d?.version !== SAVE_VERSION) return null;
  if (!Object.hasOwn(SIZES, w.size)) throw new Error('Unknown map size');
  setSize(w.size);
  check(d);
  w.h = unpack(w.h, C * C);
  for (const k of ['occ', 'house', 'trees']) w[k] = unpack(w[k], NN);
  w.settings = mapSettings({ ...w.settings, size: w.size });
  g.world = w;
  g.rand = rng(d.rand);
  for (const k of ['stations', 'trains', 'structures', 'companies', 'day', 'nextId']) g[k] = d[k];
  g.blank();
  for (let i = 0, t = 0; i < d.rails.length; i += 2) { t += d.rails[i]; const p = d.rails[i + 1] % 6; tile(t, LAYERS); g.track[t] |= 1 << p; g.own[t * 6 + p] = whole(Math.floor(d.rails[i + 1] / 6), g.companies.length, 1); }
  for (let i = 0; i < d.spans.length; i += 2) g.span[tile(d.spans[i], LAYERS)] = whole(d.spans[i + 1], 5);
  for (let i = 0; i < d.signals.length; i += 2) g.signal[whole(d.signals[i], NN * 6)] = whole(d.signals[i + 1], 2);
  for (const s of g.stations) for (const t of s.tiles) g.stationAt[t] = s.id;
  for (const t of g.trains) reserve(g, t, t.route);
  for (const c of g.companies) c.tech = rounded(c.tech);
  g.companies[0].lab.lanes = MAX_PROJECTS;
  g.setup();
  return g;
}

// ---- Checks. Each throws when something could not have come from this game. ----
const need = (ok, what) => { if (!ok) throw new Error(`Saved game is damaged: ${what}`); };
const whole = (n, most, least = 0) => { need(Number.isInteger(n) && n >= least && n <= most, 'number out of range'); return n; };
const tile = (t, layers = 1) => whole(t, NN * layers - 1);
const amount = n => need(Number.isFinite(n), 'not a number');
const text = s => need(typeof s === 'string' && s.length <= 120, 'text');
const known = (table, key) => need(Object.hasOwn(table, key), `unknown ${key}`);
const list = (a, fn, most = 1e5) => { need(Array.isArray(a) && a.length <= most, 'list'); a.forEach(fn); };
function check(d) {
  const w = d.world, owner = o => whole(o, d.companies.length - 1), ids = new Set(), fresh = o => { whole(o.id, 1e9); need(!ids.has(o.id), 'two things share a number'); ids.add(o.id); };
  const cargoes = o => { for (const [c, p] of Object.entries(o)) { known(CARGO, c); if (p && typeof p === 'object') Object.values(p).forEach(amount); else amount(p); } };
  amount(d.day); amount(d.rand); whole(d.nextId, 1e9);
  need(d.day >= 0 && d.day < 365 * 5000, 'date');
  list(d.rails, amount, NN * 36); list(d.spans, amount); list(d.signals, amount);
  list(d.companies, (c, i) => {
    whole(c.id, i, i); text(c.name); need(/^#[0-9a-f]{6}$/i.test(c.color), 'colour'); amount(c.cash); amount(c.loan); need(c.books.length > 0, 'accounts');
    list(c.books, b => Object.values(b).forEach(amount)); list(c.tech, id => known(TECH, id)); list(c.lab.list, id => known(TECH, id)); known(CARE, c.care);
    for (const k of ['passengers', 'freight']) known(FARES, c.fares[k]);
    for (const o of [c.progress, c.lab.share]) for (const [id, n] of Object.entries(o)) { known(TECH, id); amount(n); }
    if (c.style !== null) known(STYLES, c.style);
    if (c.institute !== null) tile(c.institute);
    cargoes(c.carried); amount(c.lab.budget); whole(c.lab.lanes, MAX_PROJECTS, 1);
  }, 1 + RIVALS.length);
  need(d.companies.length > 0, 'no company');
  list(w.towns, (t, i) => { whole(t.id, i, i); text(t.name); tile(t.tile); amount(t.served); amount(t.lastServed); if (t.reach !== undefined) whole(t.reach, 20); });
  need(w.towns.length > 0, 'no towns');
  list(w.industries, (o, i) => { whole(o.id, i, i); known(INDUSTRY, o.type); text(o.name); tile(o.tile); whole(o.x, w.size - 3); whole(o.z, w.size - 3); cargoes(o.stock); for (const k of ['rate', 'made', 'moved', 'lastMade', 'lastMoved', 'received']) amount(o[k]); });
  list(w.openings, o => { known(INDUSTRY, o.type); amount(o.year); amount(o.month); });
  list(d.stations, s => { fresh(s); owner(s.owner); text(s.name); need(s.tiles.length > 0, 'station'); list(s.tiles, t => tile(t)); cargoes(s.cargo); });
  const stops = new Set(d.stations.map(s => s.id));
  list(d.structures, s => { fresh(s); owner(s.owner); need(s.kind === 'bridge' || s.kind === 'tunnel', 'structure'); whole(s.type, (s.kind === 'bridge' ? BRIDGES : TUNNELS).length - 1); whole(s.d, 3); whole(s.axis, 1); list(s.tiles, t => tile(t, LAYERS)); need(s.heights.length === s.tiles.length + 1, 'structure'); s.heights.forEach(amount); });
  list(d.trains, t => {
    fresh(t); owner(t.owner); known(ENGINES, t.loco); known(CARGO, t.cargo); known(CARE, t.care); whole(t.wagons, 20, 1); whole(t.gen, WAGONS.length - 1); whole(t.number, 1e6);
    need(['yard', 'loading', 'waiting', 'running'].includes(t.state), 'train'); text(t.status); need(t.state === 'yard' || t.route.length > 0, 'train');
    list(t.route, s => { tile(stepTile(s), LAYERS); need(stepPiece(s) >= 0, 'route'); }); list(t.orders, o => need(stops.has(o), 'route'));
    for (const k of ['s', 'v', 'wear', 'value', 'earned', 'lastYear', 'bought']) amount(t[k]);
    if (t.load) { amount(t.load.n); amount(t.load.day); }
    if (t.refit) { known(ENGINES, t.refit.loco); known(CARGO, t.refit.cargo); whole(t.refit.wagons, 20, 1); whole(t.refit.gen, WAGONS.length - 1); }
  });
}

const renamed = cargo => (cargo === 'goods' ? 'planks' : cargo);
// Railways saved by the first version began in 1950 with a single company and one kind of bridge.
function fromFirstVersion(d) {
  const shift = (1950 - FIRST_YEAR) * 365, day = d.day + shift, year = dateOf(day).year, rails = [], spans = [];
  d.track.forEach((m, t) => {
    for (let p = 0; p < 6; p++) if (m >> p & 1) rails.push(t, p, 1);
    if (m && isWet(d.world.h, t)) spans.push(t, 4);
  });
  const me = newCompany(0, 'Branch Line', '#7b1e2e', d.cash, year);
  Object.assign(me, { loan: d.loan, carried: { ...nothingCarried(), ...d.carried }, books: d.books.map(b => ({ ...blankBooks(b.year), ...b })) });
  const companies = [me, ...RIVALS.slice(0, 2).map((r, i) => {
    const c = newCompany(i + 1, r.name, r.color, STARTS[1950], year, r.style);
    c.plan.next = day + 200 + i * 130;
    return c;
  })];
  const names = { tank: 'allrounder', express: 'flyer', diesel: 'diesel' };
  const trains = d.trains.map(t => ({
    ...t, owner: 0, cargo: renamed(t.cargo), loco: names[t.loco], gen: 2, dest: t.state === 'running' ? t.orders[t.next] : null, refit: null, recall: false, bought: day, wear: 0.2, care: 'normal', halt: 0, lastOrders: null, partial: false, waitFrom: null, claim: null,
    jammed: t.jammed ?? false, waitFor: null, load: t.load && { ...t.load, day: t.load.day + shift },
  }));
  // Sawmills used to send out goods. Now they make planks, and the newer works open over the next few years.
  const stations = d.stations.map(s => ({ ...s, owner: 0, cargo: Object.fromEntries(Object.entries(s.cargo).map(([c, p]) => [renamed(c), p])) }));
  for (const i of d.world.industries) i.stock = i.type === 'sawmill' ? { planks: i.stock } : {};
  let n = 0;
  d.world.openings = openings(rng(d.world.seed ^ 77)).map(o => (o.year > year ? o : { ...o, year: year + (n++ >> 1), month: 11 }));
  for (const s of stations) for (const p of Object.values(s.cargo)) if (p.lastPickup >= 0) p.lastPickup += shift;
  return { version: 2, world: d.world, rails, spans, signals: [], structures: [], rand: d.rand, stations, trains, companies, day, nextId: d.nextId };
}

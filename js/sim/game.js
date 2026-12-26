// The whole game state and the actions a company can take. No graphics in here.
// Every action is done by the acting company, `g.co`: the player unless inside g.as(...).
import { N, NN, LAYERS, UNDER, OVER, tx, tz, neighbour, opp, groundOf, chebyshev, rng } from './grid.js';
import { generate, growTown, nearestTown, openWorks, openings, edgeHeight, corners, isWet, HOUSE, FREE, LAB } from './world.js';
import { planTracks, planSignals, planStation, planBridge, planTunnel, planUnder, planExtend, movable, platformsOf } from './track.js';
import { updateTrain, spawnRoute, reserve, releaseAll, lengthOf, routeLength } from './trains.js';
import { runRival } from './ai.js';
import {
  FIRST_YEAR, STARTS, CARGO, STATIONS, NEEDED_FOR, FARE_LEVEL, BANKRUPT, RETIRE_AGE, RETIRE_AFTER, wages, COST, INDUSTRY, ENGINES, TECH, TEAMWORK, FIELDS, MAX_PROJECTS, FARES, DEMAND, RIVALS, STYLES, CARE, LIFESPAN, WORN_OUT, REPAIR_DAYS, breakdownRisk, CATCHMENT, DAYS_PER_SECOND,
  LOAN_STEP, LOAN_MAX, LOAN_RATE, maxWagons, wagonCarries, wagonPrice, workDone, workNeeded,
} from './data.js';

export const TICK = 1 / 30;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const blankBooks = year => ({ year, income: 0, running: 0, building: 0, maintenance: 0, trains: 0, interest: 0, research: 0 });
const SAVE_VERSION = 2;

export function dateOf(day) {
  let d = Math.floor(day) % 365, m = 0;
  while (d >= DAYS[m]) d -= DAYS[m++];
  const year = FIRST_YEAR + Math.floor(day / 365);
  return { day: d + 1, month: m, year, text: `${d + 1} ${MONTHS[m]} ${year}` };
}
// Knowing something means knowing what it rests on, even in a game saved before the tree had grown.
const rounded = tech => { const all = new Set(tech), put = id => { for (const n of TECH[id].needs) if (!all.has(n)) { all.add(n); put(n); } }; for (const id of [...tech, ...inYear(FIRST_YEAR)]) { all.add(id); put(id); } return [...all]; };
const inYear = year => Object.values(TECH).filter(t => t.year <= year).map(t => t.id);
const nothingCarried = () => Object.fromEntries(Object.keys(CARGO).map(c => [c, 0]));
const newCompany = (id, name, color, cash, year, style = null) => ({
  id, name, color, cash, loan: 0, books: [blankBooks(year)], tech: inYear(year), carried: nothingCarried(), style,
  care: STYLES[style]?.care ?? 'normal', institute: null, fares: { passengers: 0, freight: 0, ...STYLES[style]?.fares },
  lab: { budget: 500, lanes: id ? 3 : MAX_PROJECTS, // rivals keep to three projects at a time, you run as many as you add
     list: [], share: {}, stalled: false }, progress: {}, plan: { next: 0, lines: [] },
});

export class Game {
  constructor(seed, { year = FIRST_YEAR, rivals = 2 } = {}) {
    if (seed === undefined) return;
    this.world = generate(seed);
    this.rand = rng(seed ^ 0x5bd1e995);
    this.stations = []; this.trains = []; this.structures = [];
    this.day = (year - FIRST_YEAR) * 365 + 60; // start on 2 March
    this.nextId = 1;
    const cash = STARTS[year] ?? 120000;
    this.companies = [newCompany(0, 'Branch Line', '#7b1e2e', cash, year)];
    RIVALS.slice(0, rivals).forEach((r, i) => {
      const c = newCompany(i + 1, r.name, r.color, cash, year, r.style);
      c.plan.next = this.day + 100 + i * 130; // rivals open for business a little after you
      this.companies.push(c);
    });
    this.blank();
    this.setup();
    this.openWorks(true);
    this.events = []; this.version = 0;
  }
  blank() {
    this.track = new Uint8Array(LAYERS * NN); // pieces per tile, whoever owns them
    this.own = new Uint8Array(LAYERS * NN * 6); // owner of each piece, plus one
    this.signal = new Uint8Array(NN * 6); // 1: trains may pass from the first edge of the piece to the second, 2: the other way
    this.span = new Uint8Array(LAYERS * NN); // bridge or tunnel type, plus one
    this.stationAt = new Int16Array(NN).fill(-1);
    this.reserved = new Int16Array(LAYERS * NN * 6).fill(-1);
  }
  setup() {
    this.co = this.companies[0];
    this.events = [];
    this.undoStack = [];
    this.version = 0; // goes up whenever the map changes
    this.companies.forEach(c => this.levels(c));
    this.shapeStructures();
    this.refreshCover();
    this.noteRetired(true);
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  news(text, bad) { this.emit('news', { text, bad }); }
  as(company, fn) { const was = this.co; this.co = company; try { return fn(); } finally { this.co = was; } }
  get me() { return this.companies[0]; }
  get cash() { return this.co.cash; }
  set cash(v) { this.co.cash = v; }
  get loan() { return this.co.loan; }
  get books() { return this.co.books; }
  get carried() { return this.co.carried; }
  get year() { return this.co.books.at(-1); }
  station(id) { return this.stations.find(s => s.id === id); }
  train(id) { return this.trains.find(t => t.id === id); }
  stationsOf(co = this.co) { return this.stations.filter(s => s.owner === co.id); }
  trainsOf(co = this.co) { return this.trains.filter(t => t.owner === co.id); }
  get date() { return dateOf(this.day); }
  spend(kind, amount, co = this.co) { co.cash -= amount; co.books.at(-1)[kind] += amount; }

  // ---- The network: ground, tunnels and bridges joined at their mouths ----
  mine(t, p) { return this.own[t * 6 + p] === this.co.id + 1; }
  height(t, d) { return t < NN ? edgeHeight(this.world.h, t, d) : this.rise[t * 4 + d]; }
  next(t, d) { // the tile reached by leaving t through edge d
    const n = neighbour(t, d);
    if (n < 0) return -1;
    if (t >= NN && !(this.mouth[t] >> d & 1)) return n;
    const g = groundOf(n), from = opp(d);
    for (const layer of [UNDER, OVER]) if (this.mouth[g + layer * NN] >> from & 1) return g + layer * NN;
    return g;
  }
  // The tile meant by pointing at t: the end of a bridge or tunnel stands in for the ground.
  resolve(t) {
    if (t >= NN || !this.shade[t] || this.track[t]) return t;
    for (const layer of [OVER, UNDER]) if (this.track[t + layer * NN]) return t + layer * NN;
    return t;
  }
  shapeStructures() {
    this.rise = new Float32Array(LAYERS * NN * 4);
    this.mouth = new Uint8Array(LAYERS * NN);
    this.shade = new Uint8Array(NN); // ground that a low deck or a tunnel mouth uses up
    for (const s of this.structures) s.tiles.forEach((t, i) => {
      const g = groundOf(t), last = i === s.tiles.length - 1;
      this.rise[t * 4 + opp(s.d)] = s.heights[i];
      this.rise[t * 4 + s.d] = s.heights[i + 1];
      this.mouth[t] = (i === 0 ? 1 << opp(s.d) : 0) | (last ? 1 << s.d : 0);
      if (s.kind === 'tunnel' ? i === 0 || last : Math.min(s.heights[i], s.heights[i + 1]) - Math.max(...corners(this.world.h, g)) < 2) this.shade[g] = 1;
    });
  }

  // ---- Building ----
  planTrack(a, b, bridge, opts) { return planTracks(this, a, b, bridge, opts); }
  planSignals(a, b) { return planSignals(this, a, b); }
  planStation(t, axis, length, lanes, join) { return planStation(this, t, axis, length, lanes, join); }
  planBridge(a, b, type) { return planBridge(this, a, b, type); }
  planTunnel(t, type, d) { return planTunnel(this, t, type, d); }
  planUnder(a, b, type) { return planUnder(this, a, b, type); }

  cut(t, list) { if (this.world.trees[t]) { list.push([t, this.world.trees[t]]); this.world.trees[t] = 0; } }
  lay(fresh, bridge = 0) {
    const cut = [], spans = [];
    for (const [t, p] of fresh) {
      this.track[t] |= 1 << p;
      this.own[t * 6 + p] = this.co.id + 1;
      if (t < NN) {
        this.cut(t, cut);
        if (isWet(this.world.h, t) && !this.span[t]) { this.span[t] = bridge + 1; spans.push(t); }
      }
    }
    return { fresh, cut, spans };
  }
  unlay(fresh) {
    for (const [t, p] of fresh) { this.track[t] &= ~(1 << p); this.own[t * 6 + p] = 0; if (t < NN) this.signal[t * 6 + p] = 0; if (!this.track[t]) this.span[t] = 0; }
  }
  changed(type) { this.version++; this.emit(type); }
  built(plan, laid, extra = {}) {
    this.spend('building', plan.cost);
    if (this.co.id === 0) {
      this.undoStack.push({ ...laid, cost: plan.cost, tiles: [], year: this.year.year, ...extra });
      if (this.undoStack.length > 60) this.undoStack.shift();
    }
  }

  buildTrack(a, b, bridge = 0, opts) { // opts: { lanes, join, signals } for several tracks side by side
    const plan = this.planTrack(a, b, bridge, opts);
    if (plan.error) return plan;
    const laid = this.lay(plan.fresh, bridge), ids = plan.structures.map(p => this.raise(p, laid));
    for (const [t, p, way] of plan.signals) this.signal[t * 6 + p] = way;
    this.built(plan, laid, { structures: ids });
    this.changed('track');
    return plan;
  }
  // A click adds a signal, turns it round, then takes it away. Dragging sets a row of them facing that way.
  buildSignals(a, b = a) {
    if (!this.co.level.signals) return { error: 'Your institute has to develop signals first' };
    if (a === b) {
      const at = this.signalSpot(a);
      if (at.error) return at;
      const now = this.signal[at.t * 6 + at.p];
      if (!now && this.cash < COST.signal) return { error: 'Not enough money' };
      if (!now) this.spend('building', COST.signal);
      this.signal[at.t * 6 + at.p] = now === 0 ? 1 : now === 1 ? 2 : 0;
      this.changed('track');
      return { way: this.signal[at.t * 6 + at.p] };
    }
    const plan = this.planSignals(a, b);
    if (plan.error) return plan;
    for (const [t, p, way] of plan.signals) this.signal[t * 6 + p] = way;
    this.spend('building', plan.cost);
    this.changed('track');
    return plan;
  }
  signalSpot(t) {
    const list = [0, 1, 2, 3, 4, 5].filter(p => this.mine(t, p));
    if (!list.length) return { error: 'Signals stand beside your own track' };
    if (list.length > 1 || this.track[t] !== 1 << list[0]) return { error: 'Signals cannot stand on points or crossings' };
    if (this.stationAt[t] >= 0) return { error: 'Platforms already hold trains, so they need no signal' };
    return { t, p: list[0] };
  }
  raise(plan, laid) { // put up one bridge or tunnel, adding what it changed to laid
    const id = this.nextId++;
    this.structures.push({ id, kind: plan.kind, type: plan.type, owner: this.co.id, d: plan.d, axis: plan.axis, tiles: plan.tiles, heights: plan.heights });
    laid.fresh = [...laid.fresh, ...this.lay(plan.fresh).fresh];
    for (const t of plan.tiles) this.span[t] = plan.type + 1;
    this.shapeStructures();
    for (const t of plan.ground) if (this.shade[t]) this.cut(t, laid.cut);
    return id;
  }
  buildUnder(a, b, type) { return this.buildStructure(this.planUnder(a, b, type)); }
  buildStructure(plan) {
    if (plan.error) return plan;
    const laid = { fresh: [], cut: [], spans: [] };
    this.built(plan, laid, { structures: [this.raise(plan, laid)] });
    this.changed('track');
    return plan;
  }
  buildBridge(a, b, type) { return this.buildStructure(this.planBridge(a, b, type)); }
  buildTunnel(t, type, d) { return this.buildStructure(this.planTunnel(t, type, d)); }
  structureAt(t) { return this.structures.find(s => s.tiles.includes(t)); }
  dropStructure(s) {
    this.unlay(s.tiles.map(t => [t, s.axis]));
    this.structures = this.structures.filter(o => o !== s);
    this.shapeStructures();
  }

  buildStation(t, axis, length, lanes = 1, join = true) {
    const plan = this.planStation(t, axis, length, lanes, join);
    if (plan.error) return plan;
    const laid = this.lay(plan.fresh);
    let st = this.station(plan.joins);
    if (!st) {
      st = { id: this.nextId++, owner: this.co.id, name: this.nameStation(plan.tiles), tiles: [], cargo: {} };
      this.stations.push(st);
    }
    st.tiles.push(...plan.tiles);
    for (const u of plan.tiles) this.stationAt[u] = st.id;
    this.built(plan, laid, { tiles: plan.tiles });
    this.refreshCover();
    this.changed('stations');
    return { ...plan, station: st };
  }

  planExtend(id, kind) { return planExtend(this, this.station(id), kind); }
  extendStation(id, kind, choice = 0) { // kind: wider or longer. choice: which of the plans
    const plan = this.planExtend(id, kind)[choice];
    if (!plan || plan.error) return plan ?? { error: 'Nothing to extend' };
    if (plan.wait) return { error: 'A train is using this track', wait: true };
    const earth = this.shapeGround(plan.earth);
    this.unlay(plan.gone);
    const laid = this.lay(plan.fresh), st = this.station(id);
    st.tiles.push(...plan.tiles);
    for (const u of plan.tiles) { this.stationAt[u] = id; this.signal[u * 6 + plan.axis] = 0; }
    this.built(plan, laid, { tiles: plan.tiles, gone: plan.gone, earth });
    this.refreshCover();
    this.changed('stations');
    return { ...plan, station: st };
  }

  shapeGround(list) { // returns what it was before
    const was = list.map(([i]) => [i, this.world.h[i]]);
    for (const [i, v] of list) this.world.h[i] = v;
    if (list.length) this.land = (this.land ?? 0) + 1;
    return was;
  }

  nameStation(tiles) {
    const mid = tiles[tiles.length >> 1], town = nearestTown(this.world, mid);
    const works = this.world.industries.find(i => tiles.some(t => chebyshev(t, i.tile) <= this.co.level.reach + 1));
    const dx = tx(mid) - tx(town.tile), dz = tz(mid) - tz(town.tile);
    const side = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'East' : 'West') : (dz > 0 ? 'South' : 'North');
    const names = [
      Math.hypot(dx, dz) < 6 && town.name,
      works && `${works.name.replace(` ${INDUSTRY[works.type].name}`, '')} ${INDUSTRY[works.type].short}`,
      !works && Math.hypot(dx, dz) < 11 && town.name,
      `${town.name} ${side}`, `${town.name} Junction`, `${town.name} Road`, `${town.name} Halt`, `${town.name} Parkway`,
    ].filter(Boolean);
    const taken = new Set(this.stations.map(s => s.name));
    let n = 2;
    return names.find(x => !taken.has(x)) ?? (() => { while (taken.has(`${town.name} ${n}`)) n++; return `${town.name} ${n}`; })();
  }

  inUse(t) { for (let p = 0; p < 6; p++) if (this.reserved[t * 6 + p] >= 0) return true; return false; }

  // Why these platform tiles cannot go, or null.
  stationHeld(tiles) {
    for (const st of this.stations) {
      if (st.tiles.length && st.tiles.every(t => tiles.includes(t)) && this.trains.some(tr => tr.orders.includes(st.id) || (tr.state === 'running' && tr.dest === st.id))) return `Trains still call at ${st.name}`;
    }
    return null;
  }
  removePlatforms(tiles) {
    for (const t of tiles) this.stationAt[t] = -1;
    for (const st of this.stations) st.tiles = st.tiles.filter(t => this.stationAt[t] === st.id);
    this.stations = this.stations.filter(s => s.tiles.length);
    this.refreshCover();
  }

  bulldoze(t) {
    const pieces = u => [0, 1, 2, 3, 4, 5].filter(p => this.mine(u, p));
    const held = u => pieces(u).some(p => this.reserved[u * 6 + p] >= 0);
    // Bridges come down first, then tunnels at their mouths, then what is on the ground.
    for (const layer of [OVER, UNDER]) {
      const u = t + layer * NN;
      if (!pieces(u).length || (layer === UNDER && !this.mouth[u])) continue;
      const s = this.structureAt(u);
      if (s.tiles.some(held)) return { error: 'A train is using this track' };
      this.dropStructure(s);
      this.undoStack = this.undoStack.filter(e => !e.structures?.includes(s.id));
      this.changed('stations');
      return {};
    }
    if (this.world.trees[t] && !this.track[t]) {
      if (this.cash < COST.trees) return { error: 'Not enough money' };
      this.world.trees[t] = 0;
      this.spend('building', COST.trees);
      this.changed('trees');
      return {};
    }
    if (this.world.occ[t] !== FREE) return { error: 'You can only clear track, platforms and trees' };
    if (!this.track[t]) return { error: 'Nothing to clear here' };
    const list = pieces(t);
    if (!list.length) return { error: `This belongs to ${this.companies[this.ownerOf(t)].name}` };
    if (held(t)) return { error: 'A train is using this track' };
    if (this.stationAt[t] >= 0) {
      const why = this.stationHeld([t]);
      if (why) return { error: why };
      this.removePlatforms([t]);
    }
    this.unlay(list.map(p => [t, p]));
    this.undoStack = this.undoStack.filter(u => !u.tiles.includes(t) && !u.fresh.some(f => f[0] === t));
    this.changed('stations');
    return {};
  }
  ownerOf(t) { for (let p = 0; p < 6; p++) if (this.own[t * 6 + p]) return this.own[t * 6 + p] - 1; return -1; }

  undo() {
    const u = this.undoStack.at(-1);
    if (!u) return { error: 'Nothing to undo' };
    if (u.fresh.some(([t, p]) => this.reserved[t * 6 + p] >= 0) || u.tiles.some(t => this.inUse(t))) return { error: 'A train is using this track' };
    const held = this.stationHeld(u.tiles);
    if (held) return { error: held };
    this.undoStack.pop();
    if (u.tiles.length) this.removePlatforms(u.tiles);
    for (const id of u.structures ?? []) this.dropStructure(this.structures.find(s => s.id === id));
    this.unlay(u.fresh);
    if (u.earth?.every(([i]) => movable(this, i, true))) this.shapeGround(u.earth);
    if (u.gone) this.lay(u.gone);
    for (const [t, n] of u.cut) if (this.world.occ[t] === FREE && !this.track[t] && !this.shade[t]) this.world.trees[t] = n;
    this.cash += u.cost;
    (this.books.find(b => b.year === u.year) ?? this.year).building -= u.cost;
    this.changed('stations');
    return { refund: u.cost };
  }

  // ---- Catchment: who supplies and who accepts what ----
  covered(t) { return this.track[t] > 0 || this.stationAt[t] >= 0 || this.shade[t] > 0 || this.track[t + OVER * NN] > 0; }
  refreshCover() {
    this.cover = new Map(); // tile -> station ids
    for (const st of this.stations) {
      const area = this.areaOf(st.tiles, this.companies[st.owner]);
      for (const t of area) this.cover.has(t) ? this.cover.get(t).push(st.id) : this.cover.set(t, [st.id]);
      st.area = area;
      st.links = this.linksFor(area);
      for (const c in st.links.supply) st.cargo[c] ??= { waiting: 0, rating: 0.5, lastPickup: -1 };
    }
  }
  areaOf(tiles, co = this.co) {
    const area = new Set(), r = co.level.reach;
    for (const t of tiles) for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) {
      const u = tx(t) + x, v = tz(t) + z;
      if (u >= 0 && v >= 0 && u < N && v < N) area.add(v * N + u);
    }
    return area;
  }
  linksFor(area) {
    const supply = {}, accepts = {}, works = [];
    let homes = 0;
    for (const t of area) if (this.world.occ[t] === HOUSE) homes += this.world.house[t];
    if (homes) supply.passengers = homes * 3.2;
    for (const c in DEMAND) if (homes >= DEMAND[c].homes) accepts[c] = true;
    for (const i of this.world.industries) {
      let hit = false;
      for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) hit ||= area.has((i.z + z) * N + i.x + x);
      if (!hit) continue;
      works.push(i.id);
      const d = INDUSTRY[i.type];
      for (const c in d.makes) supply[c] = (supply[c] ?? 0) + i.rate;
      for (const c in d.turns) supply[c] = (supply[c] ?? 0) + 1;
      for (const c of d.takes) accepts[c] = true;
    }
    return { supply, accepts, works, homes };
  }
  supply(st) { return st.links.supply; }

  // Cargo that earns money between these stops: made at one, wanted at another.
  cargoFor(stops) {
    const out = {};
    for (const a of stops) for (const b of stops) if (a !== b) for (const c in a.links.supply) if (b.links.accepts[c]) out[c] = Math.max(out[c] ?? 0, a.links.supply[c]);
    return Object.keys(out).sort((x, y) => out[y] - out[x]);
  }
  farePolicy(cargo, co) { return FARES[co.fares[cargo === 'passengers' ? 'passengers' : 'freight']]; }
  fare(cargo, n, from, to, days, co = this.co) {
    const c = CARGO[cargo], a = this.centre(from), b = this.centre(to);
    const dist = Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
    const late = Math.max(0, days - c.patience) / c.patience;
    const nice = (cargo === 'passengers' ? 1 + 0.12 * co.level.comfort : 1) * (co.level.pay[cargo] ?? 1);
    return Math.round(n * dist * c.rate * FARE_LEVEL * nice * this.farePolicy(cargo, co).pay * Math.max(0.25, 1 - late * 0.6));
  }
  centre(st) {
    let x = 0, z = 0;
    for (const t of st.tiles) { x += tx(t) + 0.5; z += tz(t) + 0.5; }
    return { x: x / st.tiles.length, z: z / st.tiles.length };
  }

  // ---- Technology ----
  has(id, co = this.co) { return co.tech.includes(id); }
  best(key, co = this.co) { let n = -1; while (this.has(`${key}:${n + 1}`, co)) n++; return n; } // -1 when there is none
  levels(co) {
    const n = key => this.best(key, co), done = key => n(key) + 1;
    const L = co.level = {
      station: STATIONS[Math.max(0, n('station'))], signals: this.has('signals', co), study: Object.fromEntries(Object.keys(FIELDS).map(f => [f, 1])), pay: {},
      reach: CATCHMENT + done('reach'), draw: 1, fix: 1, track: 1, interest: 1, bridgeCost: 1, tunnelCost: 1,
      rail: n('rail'), wagon: n('wagon'), bridge: n('bridge'), tunnel: n('tunnel'), wires: this.has('wires', co),
      power: 1 + 0.15 * done('power'), comfort: done('comfort'), load: 1 + 0.7 * done('load'),
      build: 1 - 0.09 * done('build'), run: 1 - 0.12 * done('run'), care: 1 - 0.18 * done('care'), life: 1 + 0.2 * done('life'), faults: 0.67 ** done('life'), shop: 1 - 0.09 * done('shop'),
    };
    for (const id of co.tech) for (const [k, v] of Object.entries(TECH[id].gives ?? {})) {
      if (k === 'study') for (const f in L.study) L.study[f] *= typeof v === 'number' ? v : v[f] ?? 1;
      else if (k === 'pay') for (const c in v) L.pay[c] = (L.pay[c] ?? 1) * v[c];
      else L[{ bridge: 'bridgeCost', tunnel: 'tunnelCost' }[k] ?? k] *= v;
    }
  }
  ready(id, co) { return TECH[id].needs.every(n => this.has(n, co)); }
  // What the institute is working on now: the first few things on the list that can be started.
  projects(co = this.co) { return co.lab.list.filter(id => this.ready(id, co)).slice(0, co.lab.lanes); }
  techState(id, co = this.co) {
    if (this.has(id, co)) return 'known';
    if (this.projects(co).includes(id)) return 'active';
    return co.lab.list.includes(id) ? 'queued' : this.ready(id, co) ? 'open' : 'later';
  }
  shareOf(id, co = this.co) { return co.lab.share[id] ?? 2; }
  // Money a month, years left and money left for one piece of work. Things not yet
  // started are judged as if they took an equal place beside the current projects.
  forecast(id, co = this.co, from = this.day) { // from: the day the work would begin
    const now = this.projects(co), { budget, lanes } = co.lab, on = now.includes(id);
    const n = on ? now.length : Math.min(lanes, now.length + 1);
    const month = on ? budget * this.shareOf(id, co) / now.reduce((s, q) => s + this.shareOf(q, co), 0) : budget / n;
    const speed = month ? workDone(month) * TEAMWORK[n] * co.level.study[TECH[id].branch] : 0; // work a year
    let years = speed ? 0 : Infinity; // step through the years, as the work gets easier when its time comes
    if (speed) for (let left = 1 - (co.progress[id] ?? 0), day = from; left > 0; day += 73) {
      const part = speed / 5 / workNeeded(TECH[id], dateOf(day).year);
      years += Math.min(1, left / part) / 5;
      left -= part;
    }
    return { month, speed, years, money: speed ? years * 12 * month : Infinity };
  }
  foundInstitute() {
    const co = this.co;
    if (co.institute !== null) return { error: 'You already have an institute' };
    if (co.cash < COST.institute) return { error: 'Not enough money' };
    const homes = this.stationsOf().map(s => nearestTown(this.world, s.tiles[0]));
    let site = -1;
    for (const town of [...homes, ...this.world.towns]) {
      for (let r = 2; r < 9 && site < 0; r++) for (let z = -r; z <= r && site < 0; z++) for (let x = -r; x <= r; x++) {
        if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
        const u = tx(town.tile) + x, v = tz(town.tile) + z, t = v * N + u;
        if (u < 1 || v < 1 || u > N - 2 || v > N - 2) continue;
        const c = corners(this.world.h, t);
        if (this.world.occ[t] === FREE && !this.covered(t) && Math.min(...c) > 0 && Math.min(...c) === Math.max(...c)) { site = t; break; }
      }
      if (site >= 0) break;
    }
    if (site < 0) return { error: 'There is no level ground near a town for the institute' };
    this.world.occ[site] = LAB; this.world.trees[site] = 0;
    co.institute = site;
    this.spend('research', COST.institute);
    this.undoStack = this.undoStack.filter(u => !u.cut.some(c => c[0] === site));
    this.changed('town');
    return { tile: site };
  }
  research(id) { // add to a department's list, with anything it depends on, or take it off again
    const co = this.co;
    if (co.institute === null) return { error: 'Found a research institute first' };
    if (this.has(id)) return { error: 'You already have this' };
    const { lab } = co;
    if (lab.list.includes(id)) {
      const drop = q => {
        lab.list = lab.list.filter(o => o !== q);
        delete lab.share[q];
        for (const t of Object.values(TECH)) if (t.needs.includes(q) && lab.list.includes(t.id)) drop(t.id);
      };
      drop(id);
      return { stopped: true };
    }
    const added = [], put = q => { if (this.has(q) || lab.list.includes(q)) return; TECH[q].needs.forEach(put); lab.list.push(q); added.push(q); };
    put(id);
    return { added };
  }
  setBudget(month) { this.co.lab.budget = Math.max(0, month); }
  setLanes(n) { this.co.lab.lanes = Math.min(MAX_PROJECTS, Math.max(1, n)); }
  setShare(id, n) { this.co.lab.share[id] = Math.min(9, Math.max(1, n)); }
  studyDay(co) {
    const { lab } = co, now = this.projects(co), bill = lab.budget * 12 / 365;
    if (co.institute === null || !now.length || !bill) { lab.stalled = false; return; }
    lab.stalled = co.cash < bill;
    if (lab.stalled) return;
    this.spend('research', bill, co);
    for (const [id, { speed }] of now.map(id => [id, this.forecast(id, co)])) {
      co.progress[id] = (co.progress[id] ?? 0) + speed / 365 / workNeeded(TECH[id], this.date.year);
      if (co.progress[id] < 1) continue;
      delete co.progress[id]; delete lab.share[id];
      lab.list = lab.list.filter(q => q !== id);
      co.tech.push(id);
      this.levels(co);
      if (id === 'wires') this.version++;
      if (id.startsWith('reach:')) { this.refreshCover(); this.changed('stations'); }
      this.emit('invented', { tech: TECH[id], company: co });
      if (!co.id && id.startsWith('engine:')) this.noteRetired();
    }
  }

  // ---- Trains ----
  engines(co = this.co) { return Object.keys(ENGINES).filter(k => this.has(`engine:${k}`, co)); }
  retired(k, co = this.co) {
    const e = ENGINES[k];
    return this.date.year - e.year >= RETIRE_AGE && this.engines(co).filter(o => ENGINES[o].year > e.year && ENGINES[o].speed >= e.speed && ENGINES[o].pull >= e.pull).length >= RETIRE_AFTER;
  }
  forSale(co = this.co) { return this.engines(co).filter(k => !this.retired(k, co)); }
  noteRetired(quiet) { // tell the player when an engine leaves the showroom
    const now = this.engines(this.me).filter(k => this.retired(k, this.me)), was = this.gone ?? [];
    this.gone = now;
    if (!quiet) for (const k of now) if (!was.includes(k)) this.news(`The ${ENGINES[k].name} is no longer made. Trains that use it keep running.`);
  }
  quote(loco, cargo, wagons, gen = this.co.level.wagon) { return Math.round((ENGINES[loco].cost + wagons * wagonPrice(cargo, gen)) * this.co.level.shop / 10) * 10; }
  worth(tr) { return Math.round(tr.value * 0.5 * (1 - 0.8 * Math.min(1, tr.wear)) / 10) * 10; }
  // Years a new train lasts on this maintenance budget.
  lifespan(care, co = this.co) { return LIFESPAN * co.level.life / CARE[care].wear; }
  runningCost(loco, care, co = this.co) { const u = ENGINES[loco].upkeep / 2 * wages(this.date.year); return u * co.level.run + u * CARE[care].cost * co.level.care; } // a year
  setCare(care, id) { // for one train, or for all of them and any bought later
    if (id) { this.train(id).care = care; return {}; }
    this.co.care = care;
    for (const t of this.trainsOf()) t.care = care;
    return {};
  }
  ageTrains() {
    for (const tr of this.trains) {
      if (tr.state === 'yard') continue;
      const co = this.companies[tr.owner], was = tr.wear;
      tr.wear += 1 / 365 / this.lifespan(tr.care, co);
      if (was < 1 && tr.wear >= 1 && !co.id) this.news(`Train ${tr.number} is past its best and will break down more often. Replace it soon.`, true);
      if (tr.wear >= WORN_OUT && !tr.recall) {
        tr.recall = true;
        if (!co.id) this.news(`Train ${tr.number} is worn out and is going to the yard`, true);
      }
      if (tr.state !== 'running' || tr.halt || this.rand() > breakdownRisk(tr.wear) * co.level.faults) continue;
      tr.halt = (REPAIR_DAYS[0] + this.rand() * (REPAIR_DAYS[1] - REPAIR_DAYS[0])) * co.level.fix;
      tr.v = 0;
      tr.status = 'Broken down, waiting for repairs';
      this.emit('broken', { train: tr });
    }
  }
  wagonLimit(stops) {
    if (!stops.length) return 0;
    return maxWagons(Math.min(...stops.map(s => Math.max(...platformsOf(this, s).map(p => p.length)))));
  }
  // A new train waits in the yard until it is given a route.
  canCarry(cargo, co = this.co) { return !NEEDED_FOR[cargo] || this.has(NEEDED_FOR[cargo], co); }
  buyTrain({ loco, cargo, wagons, gen = this.co.level.wagon, orders }) {
    if (!this.has(`engine:${loco}`)) return { error: 'This engine has not been invented yet' };
    if (this.retired(loco)) return { error: `The ${ENGINES[loco].name} is no longer made` };
    if (!this.canCarry(cargo)) return { error: `Develop ${TECH[NEEDED_FOR[cargo]].name.toLowerCase()} first` };
    if (wagons < 1) return { error: 'Add at least one wagon' };
    const price = this.quote(loco, cargo, wagons, gen);
    if (price > this.cash) return { error: 'Not enough money' };
    const number = 1 + Math.max(0, ...this.trainsOf().map(t => t.number));
    const tr = {
      id: this.nextId, owner: this.co.id, number, loco, cargo, wagons, gen, orders: [], next: 0, at: null, dest: null, state: 'yard', route: [],
      s: 0, v: 0, load: null, unloaded: true, partial: false, waitFrom: null, claim: null, dwell: 0, retry: 0, stuck: false, jammed: false, waitFor: null, refit: null, recall: false,
      fullLoad: cargo !== 'passengers', status: 'In the yard', value: price, earned: 0, lastYear: 0, bought: this.day,
      wear: 0, care: this.co.care, halt: 0, lastOrders: null,
    };
    if (orders) { // buy and send out in one go
      const bad = this.routeError(tr, orders) ?? spawnRoute(this, this.station(orders[0]), wagons).error;
      if (bad) return { error: bad };
    }
    this.nextId++;
    this.trains.push(tr);
    this.spend('trains', price);
    this.emit('bought', { train: tr });
    if (orders) this.setRoute(tr.id, orders);
    return { train: tr };
  }
  routeError(tr, orders) {
    const stops = orders.map(id => this.station(id));
    if (tr.wear >= WORN_OUT) return 'This train is worn out. Upgrade or replace it first';
    if (stops.length < 2 || stops.includes(undefined)) return 'Choose at least two stations';
    if (stops.some(s => s.owner !== tr.owner)) return 'That station belongs to another company';
    if (stops.some((s, i) => s === stops[(i + 1) % stops.length])) return 'A train cannot call at the same station twice in a row';
    if (tr.wagons > this.wagonLimit(stops)) return `This train needs platforms ${Math.ceil(lengthOf(tr))} tiles long at every stop`;
    return null;
  }
  setRoute(id, orders) {
    const tr = this.train(id), error = this.routeError(tr, orders);
    if (error) return { error };
    if (tr.state === 'yard') {
      const spot = spawnRoute(this, this.station(orders[0]), tr.wagons);
      if (spot.error) return spot;
      tr.route = spot.route.slice(-Math.max(1, Math.ceil(lengthOf(tr) - 1e-6)));
      tr.s = routeLength(tr.route);
      Object.assign(tr, { v: 0, state: 'loading', at: orders[0], unloaded: true, dwell: 0, load: null, status: `Loading at ${this.station(orders[0]).name}` });
      reserve(this, tr, tr.route);
    } else if (tr.state === 'waiting') tr.retry = 0;
    tr.orders = [...orders];
    tr.next = (orders.indexOf(tr.state === 'running' ? tr.dest : tr.at) + 1) % orders.length;
    if (tr.state === 'running') tr.next = Math.max(0, orders.indexOf(tr.dest));
    tr.stuck = tr.jammed = false; tr.waitFor = null; tr.recall = false;
    return { train: tr };
  }
  toYard(tr) {
    releaseAll(this, tr);
    tr.lastOrders = tr.orders;
    Object.assign(tr, { partial: false, waitFrom: null, claim: null, state: 'yard', route: [], s: 0, v: 0, load: null, at: null, dest: null, orders: [], halt: 0, stuck: false, jammed: false, waitFor: null, recall: false, status: 'In the yard' });
    this.emit('sold', { train: tr });
  }
  // Take a train off the line. A moving train goes when it reaches its next stop.
  recallTrain(id) {
    const tr = this.train(id);
    if (tr.wear >= WORN_OUT && tr.recall) return { error: 'It is worn out, so it has to come in' };
    if (tr.state === 'running') { tr.recall = !tr.recall; return { later: tr.recall }; }
    this.toYard(tr);
    return {};
  }
  refitPrice(tr, spec) { return this.quote(spec.loco, spec.cargo, spec.wagons, spec.gen) - this.worth(tr); }
  // Trade in engine and wagons. Done at once in the yard or at a platform, otherwise at the next stop.
  refitTrain(id, spec) {
    const tr = this.train(id);
    spec = { gen: this.co.level.wagon, ...spec };
    if (!this.has(`engine:${spec.loco}`)) return { error: 'This engine has not been invented yet' };
    if (spec.loco !== tr.loco && this.retired(spec.loco)) return { error: `The ${ENGINES[spec.loco].name} is no longer made` };
    if (!this.canCarry(spec.cargo)) return { error: `Develop ${TECH[NEEDED_FOR[spec.cargo]].name.toLowerCase()} first` };
    if (spec.wagons < 1) return { error: 'Add at least one wagon' };
    if (tr.orders.length && spec.wagons > this.wagonLimit(tr.orders.map(o => this.station(o)))) return { error: 'Too long for the platforms on its route' };
    const price = this.refitPrice(tr, spec);
    if (price > this.cash) return { error: 'Not enough money' };
    if (tr.state === 'running') { tr.refit = spec; return { later: true }; }
    return this.applyRefit(tr, spec);
  }
  applyRefit(tr, spec) {
    const co = this.companies[tr.owner], price = this.refitPrice(tr, spec);
    tr.refit = null;
    if (price > co.cash) { if (!co.id) this.news(`Not enough money to upgrade Train ${tr.number}`, true); return { error: 'Not enough money' }; }
    if (tr.state !== 'yard' && lengthOf({ wagons: spec.wagons }) > lengthOf(tr)) { // must still fit where it stands
      const old = tr.route;
      releaseAll(this, tr);
      const spot = spawnRoute(this, this.station(tr.at), spec.wagons);
      if (spot.error) { reserve(this, tr, old); if (!co.id) this.news(spot.error, true); return spot; }
      tr.route = spot.route.slice(-Math.ceil(lengthOf({ wagons: spec.wagons }) - 1e-6));
      tr.s = routeLength(tr.route);
      reserve(this, tr, tr.route);
    }
    if (tr.load && tr.cargo !== spec.cargo) tr.load = null;
    tr.recall = false;
    Object.assign(tr, { loco: spec.loco, cargo: spec.cargo, wagons: spec.wagons, gen: spec.gen, wear: 0, bought: this.day, value: this.quote(spec.loco, spec.cargo, spec.wagons, spec.gen) });
    if (tr.load) tr.load.n = Math.min(tr.load.n, tr.wagons * wagonCarries(tr.cargo, tr.gen));
    this.spend('trains', price, co);
    this.emit('refit', { train: tr });
    return { price };
  }
  serviceStop(tr) { // called while standing at a platform; true if the train has left the map
    if (tr.refit) this.applyRefit(tr, tr.refit); // a renewed train need not be withdrawn
    if (tr.recall) { this.toYard(tr); return true; }
    return false;
  }
  sellTrain(id) {
    const tr = this.train(id);
    if (!tr) return { error: 'That train is already gone' };
    releaseAll(this, tr);
    this.trains = this.trains.filter(t => t !== tr);
    const price = this.worth(tr);
    this.spend('trains', -price, this.companies[tr.owner]);
    this.emit('sold', { train: tr });
    return { price };
  }

  deliver(tr) {
    tr.unloaded = true;
    const st = this.station(tr.at), from = this.station(tr.load.from), co = this.companies[tr.owner];
    if (!st.links.accepts[tr.cargo]) return;
    const n = Math.round(tr.load.n);
    const pay = from ? this.fare(tr.cargo, n, from, st, this.day - tr.load.day, co) : 0;
    co.cash += pay;
    co.books.at(-1).income += pay;
    tr.earned += pay;
    co.carried[tr.cargo] += n;
    tr.load = null;
    if (DEMAND[tr.cargo]) {
      const homes = [...st.area].find(t => this.world.occ[t] === HOUSE);
      if (homes !== undefined) nearestTown(this.world, homes).served += n * DEMAND[tr.cargo].grow;
    }
    for (const id of st.links.works) {
      const w = this.world.industries[id], d = INDUSTRY[w.type];
      if (!d.takes.includes(tr.cargo)) continue;
      w.received += n;
      for (const c in d.turns) w.stock[c] = (w.stock[c] ?? 0) + n * d.turns[c];
      break;
    }
    this.emit('paid', { train: tr, station: st, amount: pay, cargo: tr.cargo, n });
  }

  // ---- Money ----
  borrow() {
    if (this.loan >= LOAN_MAX) return { error: 'The bank will not lend any more' };
    this.co.loan += LOAN_STEP; this.cash += LOAN_STEP;
    return {};
  }
  repay() {
    if (!this.loan) return { error: 'Nothing to repay' };
    const n = Math.min(LOAN_STEP, this.loan);
    if (this.cash < n) return { error: 'Not enough money' };
    this.co.loan -= n; this.cash -= n;
    return {};
  }
  valueOf(co) { return co.cash - co.loan + this.trainsOf(co).reduce((n, t) => n + this.worth(t), 0) + this.stationsOf(co).reduce((n, s) => n + s.tiles.length * COST.platform * 0.5, 0); }

  // ---- Time ----
  tick() {
    const days = TICK * DAYS_PER_SECOND, before = Math.floor(this.day);
    for (const tr of [...this.trains]) updateTrain(this, tr, TICK, days);
    this.day += days;
    if (Math.floor(this.day) !== before) this.newDay();
  }
  newDay() {
    const date = this.date;
    this.produce();
    this.ageTrains();
    for (const co of this.companies) this.studyDay(co);
    for (const co of this.companies) if (co.id && Math.floor(this.day) % 30 === co.id * 7) this.as(co, () => runRival(this, co));
    if (date.day === 1) this.newMonth();
    if (date.day === 1 && date.month === 0) {
      for (const co of this.companies) {
        co.books.push(blankBooks(date.year));
        if (co.books.length > 5) co.books.shift();
      }
      for (const t of this.trains) { t.lastYear = t.earned; t.earned = 0; }
      this.emit('year', { year: date.year });
      this.noteRetired();
    }
    // A rival without a single train left gives up sooner, as nothing could save it.
    for (const co of this.companies) if (co.cash <= BANKRUPT || (co.id && co.cash < -5000 && !this.trainsOf(co).length)) this.bankrupt(co);
  }
  give(ids, cargo, amount) { // customers choose between the stations in reach; returns what was taken
    let moved = 0, total = 0;
    const draws = ids.map(id => {
      const st = this.station(id), pile = st?.cargo[cargo], co = st && this.companies[st.owner];
      const draw = pile ? pile.rating * this.farePolicy(cargo, co).draw * (cargo === 'passengers' ? (1 + 0.2 * co.level.comfort) * co.level.draw : 1) : 0;
      total += draw;
      return [pile, draw];
    });
    for (const [pile, draw] of draws) {
      if (!draw) continue;
      const n = amount * draw / total * pile.rating;
      pile.waiting = Math.min(900, pile.waiting + n);
      moved += n;
    }
    return moved;
  }
  produce() {
    for (const st of this.stations) for (const c in st.cargo) {
      const p = st.cargo[c], since = p.lastPickup < 0 ? 99 : this.day - p.lastPickup;
      const goal = 0.25 + 0.45 * Math.max(0, Math.min(1, 1 - (since - 12) / 50)) + 0.3 * Math.max(0, 1 - p.waiting / 350) + this.farePolicy(c, this.companies[st.owner]).rating;
      p.rating += Math.max(-0.01, Math.min(0.02, Math.min(1, goal) - p.rating));
      if (!st.links.supply[c]) p.waiting *= 0.9;
      else if (c === 'passengers') p.waiting *= 0.985; // people give up and walk
    }
    for (const w of this.world.industries) {
      const d = INDUSTRY[w.type], ids = this.stations.filter(s => s.links.works.includes(w.id)).map(s => s.id);
      for (const c in { ...d.makes, ...d.turns }) {
        const n = d.makes ? w.rate / 30 : Math.min(w.stock[c] ?? 0, 20);
        if (!n) continue;
        if (d.turns) w.stock[c] -= n;
        w.made += n;
        w.moved += this.give(ids, c, n);
      }
    }
    for (const [t, ids] of this.cover) if (this.world.occ[t] === HOUSE) this.give(ids, 'passengers', this.world.house[t] * 3.2 / 30);
  }
  newMonth() {
    const pieces = new Array(this.companies.length).fill(0), wage = wages(this.date.year);
    for (const o of this.own) if (o) pieces[o - 1]++;
    for (const co of this.companies) {
      const out = this.trainsOf(co).filter(t => t.state !== 'yard');
      this.spend('running', Math.round((pieces[co.id] * COST.upkeep * co.level.track + this.stationsOf(co).reduce((n, s) => n + s.tiles.length, 0) * COST.staff + out.reduce((n, t) => n + ENGINES[t.loco].upkeep / 24, 0)) * co.level.run * wage), co);
      this.spend('maintenance', Math.round(out.reduce((n, t) => n + ENGINES[t.loco].upkeep / 24 * CARE[t.care].cost, 0) * co.level.care * wage), co);
      if (co.loan) this.spend('interest', Math.round(co.loan * LOAN_RATE * co.level.interest / 12), co);
    }
    for (const w of this.world.industries) {
      w.lastMade = w.made; w.lastMoved = w.moved; w.made = w.moved = w.received = 0;
      if (w.rate && this.rand() < 0.12) { // well served works expand
        const good = w.lastMoved > w.lastMade * 0.5;
        if (good && w.rate < 900) { w.rate = Math.min(900, Math.round(w.rate * 1.1)); this.news(`${w.name} increases production`); }
      }
    }
    this.openWorks();
    let grew = false;
    for (const town of this.world.towns) {
      const n = Math.min(3, Math.floor(town.served / 70 + this.rand() * 0.9));
      town.lastServed = town.served; town.served = 0;
      for (let i = 0; i < n; i++) grew = growTown(this.world, town, this.rand, t => this.covered(t)) >= 0 || grew;
    }
    if (grew) { this.refreshCover(); this.changed('town'); }
    if (this.me.cash < 0) {
      const left = this.me.cash - BANKRUPT, pounds = n => `£${Math.round(n).toLocaleString('en-GB')}`;
      this.news(left > -BANKRUPT / 2 ? `The company is overdrawn. At ${pounds(-BANKRUPT)} in debt it goes bankrupt. ${this.me.loan < LOAN_MAX ? 'Borrow money or sell' : 'Sell'} a train.` : `Only ${pounds(left)} from bankruptcy! ${this.me.loan < LOAN_MAX ? 'Borrow money or sell' : 'Sell'} a train now.`, true);
    }
  }

  // A company that runs out of money loses everything it built. New owners start again with fresh money and what it knew.
  bankrupt(co) {
    const lost = { trains: this.trainsOf(co).length, stations: this.stationsOf(co).length };
    for (const t of this.trainsOf(co)) releaseAll(this, t);
    this.trains = this.trains.filter(t => t.owner !== co.id);
    for (const s of this.structures.filter(o => o.owner === co.id)) this.dropStructure(s);
    this.removePlatforms(this.stationsOf(co).flatMap(s => s.tiles));
    const pieces = [];
    this.own.forEach((o, i) => { if (o === co.id + 1) pieces.push([Math.floor(i / 6), i % 6]); });
    this.unlay(pieces);
    if (co.institute !== null) { this.world.occ[co.institute] = FREE; co.institute = null; }
    co.lab.list = []; co.loan = 0;
    co.cash = STARTS[FIRST_YEAR] * (1 + (this.date.year - FIRST_YEAR) / 90);
    co.plan = { next: this.day + 500, lines: [] };
    this.changed('stations');
    if (co.id) return this.news(`${co.name} has gone bankrupt. Its line is pulled up, and new owners will start again.`);
    co.lab.share = {}; co.lab.stalled = false;
    co.books = [blankBooks(this.date.year)];
    this.undoStack = [];
    this.emit('bankrupt', { ...lost, cash: co.cash });
  }

  // New kinds of works open as the years go by.
  openWorks(quiet) {
    const { year, month } = this.date, w = this.world, due = w.openings.filter(o => o.year < year || (o.year === year && o.month <= month));
    if (!due.length) return;
    w.openings = w.openings.filter(o => !due.includes(o));
    for (const o of due) {
      const blocked = t => this.covered(t) || this.track[t + UNDER * NN] > 0;
      // Where there is no open water for a rig, the oil is found on land instead.
      const it = openWorks(w, o.type, this.rand, blocked) ?? (o.type === 'rig' && openWorks(w, 'wells', this.rand, blocked));
      if (it && !quiet) this.emit('opened', { works: it });
    }
    this.undoStack = this.undoStack.map(u => ({ ...u, cut: u.cut.filter(([t]) => w.occ[t] === FREE) }));
    this.refreshCover();
    this.changed('works');
  }

  // ---- Saving ----
  save() {
    const w = this.world, rails = [];
    for (let t = 0; t < this.track.length; t++) if (this.track[t]) for (let p = 0; p < 6; p++) if (this.track[t] >> p & 1) rails.push(t, p, this.own[t * 6 + p]);
    const spans = [];
    this.span.forEach((v, t) => { if (v) spans.push(t, v); });
    return {
      version: SAVE_VERSION,
      world: { seed: w.seed, h: [...w.h], occ: [...w.occ], house: [...w.house], trees: [...w.trees], towns: w.towns, industries: w.industries, openings: w.openings },
      rails, spans, signals: [...this.signal].flatMap((v, i) => (v ? [i, v] : [])), structures: this.structures, rand: this.rand.state,
      stations: this.stations.map(({ id, owner, name, tiles, cargo }) => ({ id, owner, name, tiles, cargo })),
      trains: this.trains, companies: this.companies, day: this.day, nextId: this.nextId,
    };
  }
  static load(data) {
    if (data?.version === 1) data = fromFirstVersion(structuredClone(data));
    if (data?.version !== SAVE_VERSION) return null;
    const d = structuredClone(data), g = new Game(), w = d.world;
    for (const k of ['h', 'occ', 'house', 'trees']) w[k] = Uint8Array.from(w[k]);
    g.world = w;
    g.rand = rng(d.rand);
    for (const k of ['stations', 'trains', 'structures', 'companies', 'day', 'nextId']) g[k] = d[k];
    g.blank();
    for (let i = 0; i < d.rails.length; i += 3) { const [t, p, o] = d.rails.slice(i, i + 3); g.track[t] |= 1 << p; g.own[t * 6 + p] = o; }
    for (let i = 0; i < d.spans.length; i += 2) g.span[d.spans[i]] = d.spans[i + 1];
    for (let i = 0; i < d.signals.length; i += 2) g.signal[d.signals[i]] = d.signals[i + 1];
    for (const s of g.stations) for (const t of s.tiles) g.stationAt[t] = s.id;
    for (const t of g.trains) reserve(g, t, t.route);
    for (const c of g.companies) c.tech = rounded(c.tech);
    g.companies[0].lab.lanes = MAX_PROJECTS;
    g.setup();
    return g;
  }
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

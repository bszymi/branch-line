// Everything a company can build, take down and undo.
import { movable, planExtend } from './plan-extend.js';
import { planStation } from './plan-station.js';
import { planBridge, planUnder, planTunnel } from './plan-structures.js';
import { planTracks, planSignals } from './plan-track.js';
import { NN, LAYERS, UNDER, OVER, groundOf, opp, tx, tz, neighbour, chebyshev } from '../map/grid.js';
import { FREE, edgeHeight, isWet, corners } from '../map/land.js';
import { nearestTown } from '../map/towns.js';
import { COST, INDUSTRY } from '../data/index.js';

export const construction = {
  mine(t, p) { return this.own[t * 6 + p] === this.co.id + 1; },
  height(t, d) { return t < NN ? edgeHeight(this.world.h, t, d) : this.rise[t * 4 + d]; },
  next(t, d) { // the tile reached by leaving t through edge d
    const n = neighbour(t, d);
    if (n < 0) return -1;
    if (t >= NN && !(this.mouth[t] >> d & 1)) return n;
    const g = groundOf(n), from = opp(d);
    for (const layer of [UNDER, OVER]) if (this.mouth[g + layer * NN] >> from & 1) return g + layer * NN;
    return g;
  },
  // The tile meant by pointing at t: the end of a bridge or tunnel stands in for the ground.
  resolve(t) {
    if (t >= NN || !this.shade[t] || this.track[t]) return t;
    for (const layer of [OVER, UNDER]) if (this.track[t + layer * NN]) return t + layer * NN;
    return t;
  },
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
  },

  planTrack(a, b, bridge, opts) { return planTracks(this, a, b, bridge, opts); },
  planSignals(a, b) { return planSignals(this, a, b); },
  planStation(t, axis, length, lanes, join) { return planStation(this, t, axis, length, lanes, join); },
  planBridge(a, b, type) { return planBridge(this, a, b, type); },
  planTunnel(t, type, d) { return planTunnel(this, t, type, d); },
  planUnder(a, b, type) { return planUnder(this, a, b, type); },
  planExtend(id, kind) { return planExtend(this, this.station(id), kind); },

  cut(t, list) { if (this.world.trees[t]) { list.push([t, this.world.trees[t]]); this.world.trees[t] = 0; } },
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
  },
  unlay(fresh) {
    for (const [t, p] of fresh) { this.track[t] &= ~(1 << p); this.own[t * 6 + p] = 0; if (t < NN) this.signal[t * 6 + p] = 0; if (!this.track[t]) this.span[t] = 0; }
  },
  changed(type) { this.version++; this.emit(type); },
  built(plan, laid, extra = {}) {
    this.spend('building', plan.cost);
    if (this.co.id === 0) {
      this.undoStack.push({ ...laid, cost: plan.cost, tiles: [], year: this.year.year, ...extra });
      if (this.undoStack.length > 60) this.undoStack.shift();
    }
  },
  buildTrack(a, b, bridge = 0, opts) { // opts: { lanes, join, signals } for several tracks side by side
    const plan = this.planTrack(a, b, bridge, opts);
    if (plan.error) return plan;
    const laid = this.lay(plan.fresh, bridge), ids = plan.structures.map(p => this.raise(p, laid));
    for (const [t, p, way] of plan.signals) this.signal[t * 6 + p] = way;
    this.built(plan, laid, { structures: ids });
    this.changed('track');
    return plan;
  },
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
  },
  signalSpot(t) {
    const list = [0, 1, 2, 3, 4, 5].filter(p => this.mine(t, p));
    if (!list.length) return { error: 'Signals stand beside your own track' };
    if (list.length > 1 || this.track[t] !== 1 << list[0]) return { error: 'Signals cannot stand on points or crossings' };
    if (this.stationAt[t] >= 0) return { error: 'Platforms already hold trains, so they need no signal' };
    return { t, p: list[0] };
  },
  raise(plan, laid) { // put up one bridge or tunnel, adding what it changed to laid
    const id = this.nextId++;
    this.structures.push({ id, kind: plan.kind, type: plan.type, owner: this.co.id, d: plan.d, axis: plan.axis, tiles: plan.tiles, heights: plan.heights });
    laid.fresh = [...laid.fresh, ...this.lay(plan.fresh).fresh];
    for (const t of plan.tiles) this.span[t] = plan.type + 1;
    this.shapeStructures();
    for (const t of plan.ground) if (this.shade[t]) this.cut(t, laid.cut);
    return id;
  },
  buildUnder(a, b, type) { return this.buildStructure(this.planUnder(a, b, type)); },
  buildStructure(plan) {
    if (plan.error) return plan;
    const laid = { fresh: [], cut: [], spans: [] };
    this.built(plan, laid, { structures: [this.raise(plan, laid)] });
    this.changed('track');
    return plan;
  },
  buildBridge(a, b, type) { return this.buildStructure(this.planBridge(a, b, type)); },
  buildTunnel(t, type, d) { return this.buildStructure(this.planTunnel(t, type, d)); },
  structureAt(t) { return this.structures.find(s => s.tiles.includes(t)); },
  dropStructure(s) {
    this.unlay(s.tiles.map(t => [t, s.axis]));
    this.structures = this.structures.filter(o => o !== s);
    this.shapeStructures();
  },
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
  },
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
  },
  shapeGround(list) { // returns what it was before
    const was = list.map(([i]) => [i, this.world.h[i]]);
    for (const [i, v] of list) this.world.h[i] = v;
    if (list.length) this.land = (this.land ?? 0) + 1;
    return was;
  },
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
  },
  inUse(t) { for (let p = 0; p < 6; p++) if (this.reserved[t * 6 + p] >= 0) return true; return false; },
  // Why these platform tiles cannot go, or null.
  stationHeld(tiles) {
    for (const st of this.stations) {
      if (st.tiles.length && st.tiles.every(t => tiles.includes(t)) && this.trains.some(tr => tr.orders.includes(st.id) || (tr.state === 'running' && tr.dest === st.id))) return `Trains still call at ${st.name}`;
    }
    return null;
  },
  removePlatforms(tiles) {
    for (const t of tiles) this.stationAt[t] = -1;
    for (const st of this.stations) st.tiles = st.tiles.filter(t => this.stationAt[t] === st.id);
    this.stations = this.stations.filter(s => s.tiles.length);
    this.refreshCover();
  },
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
  },
  ownerOf(t) { for (let p = 0; p < 6; p++) if (this.own[t * 6 + p]) return this.own[t * 6 + p] - 1; return -1; },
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
  },
};

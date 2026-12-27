// Who supplies what, who wants it, and what they pay.
import { N, NN, OVER, tx, tz } from '../map/grid.js';
import { HOUSE } from '../map/land.js';
import { nearestTown } from '../map/towns.js';
import { FARE_LEVEL, FARES, CARGO, INDUSTRY, DEMAND } from '../data/index.js';

export const trade = {
  covered(t) { return this.track[t] > 0 || this.stationAt[t] >= 0 || this.shade[t] > 0 || this.track[t + OVER * NN] > 0; },
  refreshCover() {
    this.cover = new Map(); // tile -> station ids
    for (const st of this.stations) {
      const area = this.areaOf(st.tiles, this.companies[st.owner]);
      for (const t of area) this.cover.has(t) ? this.cover.get(t).push(st.id) : this.cover.set(t, [st.id]);
      st.area = area;
      st.links = this.linksFor(area);
      for (const c in st.links.supply) st.cargo[c] ??= { waiting: 0, rating: 0.5, lastPickup: -1 };
    }
  },
  areaOf(tiles, co = this.co) {
    const area = new Set(), r = co.level.reach;
    for (const t of tiles) for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) {
      const u = tx(t) + x, v = tz(t) + z;
      if (u >= 0 && v >= 0 && u < N && v < N) area.add(v * N + u);
    }
    return area;
  },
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
  },
  supply(st) { return st.links.supply; },
  // Cargo that earns money between these stops: made at one, wanted at another.
  cargoFor(stops) {
    const out = {};
    for (const a of stops) for (const b of stops) if (a !== b) for (const c in a.links.supply) if (b.links.accepts[c]) out[c] = Math.max(out[c] ?? 0, a.links.supply[c]);
    return Object.keys(out).sort((x, y) => out[y] - out[x]);
  },
  farePolicy(cargo, co) { return FARES[co.fares[cargo === 'passengers' ? 'passengers' : 'freight']]; },
  fare(cargo, n, from, to, days, co = this.co) {
    const c = CARGO[cargo], a = this.centre(from), b = this.centre(to);
    const dist = Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
    const late = Math.max(0, days - c.patience) / c.patience;
    const nice = (cargo === 'passengers' ? 1 + 0.12 * co.level.comfort : 1) * (co.level.pay[cargo] ?? 1);
    return Math.round(n * dist * c.rate * FARE_LEVEL * nice * this.farePolicy(cargo, co).pay * Math.max(0.25, 1 - late * 0.6));
  },
  centre(st) {
    let x = 0, z = 0;
    for (const t of st.tiles) { x += tx(t) + 0.5; z += tz(t) + 0.5; }
    return { x: x / st.tiles.length, z: z / st.tiles.length };
  },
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
  },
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
  },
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
  },

  hooks: {
    daily(g) { g.produce(); },
  },
};

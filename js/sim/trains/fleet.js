// Buying, routing, looking after and selling trains.
import { updateTrain } from './motion.js';
import { spawnRoute, reserve, releaseAll } from './path.js';
import { lengthOf, routeLength } from './size.js';
import { wages, ENGINES, RETIRE_AGE, RETIRE_AFTER, LIFESPAN, CARE, WORN_OUT, breakdownRisk, REPAIR_DAYS, maxWagons, wagonCarries, wagonPrice, TECH, NEEDED_FOR } from '../data/index.js';
import { platformsOf } from '../lines/platforms.js';

export const fleet = {
  engines(co = this.co) { return Object.keys(ENGINES).filter(k => this.has(`engine:${k}`, co)); },
  retired(k, co = this.co) {
    const e = ENGINES[k];
    return this.date.year - e.year >= RETIRE_AGE && this.engines(co).filter(o => ENGINES[o].year > e.year && ENGINES[o].speed >= e.speed && ENGINES[o].pull >= e.pull).length >= RETIRE_AFTER;
  },
  forSale(co = this.co) { return this.engines(co).filter(k => !this.retired(k, co)); },
  noteRetired(quiet) { // tell the player when an engine leaves the showroom
    const now = this.engines(this.me).filter(k => this.retired(k, this.me)), was = this.gone ?? [];
    this.gone = now;
    if (!quiet) for (const k of now) if (!was.includes(k)) this.news(`The ${ENGINES[k].name} is no longer made. Trains that use it keep running.`);
  },
  quote(loco, cargo, wagons, gen = this.co.level.wagon) { return Math.round((ENGINES[loco].cost + wagons * wagonPrice(cargo, gen)) * this.co.level.shop / 10) * 10; },
  worth(tr) { return Math.round(tr.value * 0.5 * (1 - 0.8 * Math.min(1, tr.wear)) / 10) * 10; },
  // Years a new train lasts on this maintenance budget.
  lifespan(care, co = this.co) { return LIFESPAN * co.level.life / CARE[care].wear; },
  runningCost(loco, care, co = this.co) { const u = ENGINES[loco].upkeep / 2 * wages(this.date.year); return u * co.level.run + u * CARE[care].cost * co.level.care; }, // a year
  setCare(care, id) { // for one train, or for all of them and any bought later
    if (id) { this.train(id).care = care; return {}; }
    this.co.care = care;
    for (const t of this.trainsOf()) t.care = care;
    return {};
  },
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
  },
  wagonLimit(stops) {
    if (!stops.length) return 0;
    return maxWagons(Math.min(...stops.map(s => Math.max(...platformsOf(this, s).map(p => p.length)))));
  },
  // A new train waits in the yard until it is given a route.
  canCarry(cargo, co = this.co) { return !NEEDED_FOR[cargo] || this.has(NEEDED_FOR[cargo], co); },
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
  },
  routeError(tr, orders) {
    const stops = orders.map(id => this.station(id));
    if (tr.wear >= WORN_OUT) return 'This train is worn out. Upgrade or replace it first';
    if (stops.length < 2 || stops.includes(undefined)) return 'Choose at least two stations';
    if (stops.some(s => s.owner !== tr.owner)) return 'That station belongs to another company';
    if (stops.some((s, i) => s === stops[(i + 1) % stops.length])) return 'A train cannot call at the same station twice in a row';
    if (tr.wagons > this.wagonLimit(stops)) return `This train needs platforms ${Math.ceil(lengthOf(tr))} tiles long at every stop`;
    return null;
  },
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
  },
  toYard(tr) {
    releaseAll(this, tr);
    tr.lastOrders = tr.orders;
    Object.assign(tr, { partial: false, waitFrom: null, claim: null, state: 'yard', route: [], s: 0, v: 0, load: null, at: null, dest: null, orders: [], halt: 0, stuck: false, jammed: false, waitFor: null, recall: false, status: 'In the yard' });
    this.emit('sold', { train: tr });
  },
  // Take a train off the line. A moving train goes when it reaches its next stop.
  recallTrain(id) {
    const tr = this.train(id);
    if (tr.wear >= WORN_OUT && tr.recall) return { error: 'It is worn out, so it has to come in' };
    if (tr.state === 'running') { tr.recall = !tr.recall; return { later: tr.recall }; }
    this.toYard(tr);
    return {};
  },
  refitPrice(tr, spec) { return this.quote(spec.loco, spec.cargo, spec.wagons, spec.gen) - this.worth(tr); },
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
  },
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
  },
  serviceStop(tr) { // called while standing at a platform; true if the train has left the map
    if (tr.refit) this.applyRefit(tr, tr.refit); // a renewed train need not be withdrawn
    if (tr.recall) { this.toYard(tr); return true; }
    return false;
  },
  sellTrain(id) {
    const tr = this.train(id);
    if (!tr) return { error: 'That train is already gone' };
    releaseAll(this, tr);
    this.trains = this.trains.filter(t => t !== tr);
    const price = this.worth(tr);
    this.spend('trains', -price, this.companies[tr.owner]);
    this.emit('sold', { train: tr });
    return { price };
  },

  hooks: {
    tick(g, dt, days) { for (const tr of [...g.trains]) updateTrain(g, tr, dt, days); },
    daily(g) { g.ageTrains(); },
    yearly(g) {
      for (const t of g.trains) { t.lastYear = t.earned; t.earned = 0; }
      g.noteRetired();
    },
  },
};

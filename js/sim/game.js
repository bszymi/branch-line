// The whole game state, the clock, and the parts that make up the rules. No graphics in here.
// Every action is done by the acting company, `g.co`: the player unless inside g.as(...).
//
// To add something new to the rules (road vehicles, say), write a part: an object of methods that
// become part of the game, with optional hooks called as time passes, and add it to PARTS.
//   hooks: { tick(g, seconds, days), daily(g), monthly(g), yearly(g), evening(g) }
import { dateOf } from './calendar.js';
import { newCompany, company } from './economy/company.js';
import { growth } from './economy/growth.js';
import { money } from './economy/money.js';
import { research } from './economy/research.js';
import { rivals } from './economy/rivals.js';
import { trade } from './economy/trade.js';
import { construction } from './lines/construction.js';
import { generate } from './map/generate.js';
import { NN, LAYERS, rng, N, setSize } from './map/grid.js';
import { saving, restore } from './save.js';
import { fleet } from './trains/fleet.js';
import { FIRST_YEAR, DAYS_PER_SECOND, STARTS, RIVALS } from './data/index.js';

export const TICK = 1 / 30;
// The order matters: each day the parts take their turn from first to last.
const PARTS = [construction, company, trade, fleet, research, rivals, money, growth, saving];

export class Game {
  constructor(seed, { year = FIRST_YEAR, rivals = 2, map } = {}) { // map: see data/maps.js
    if (seed === undefined) return;
    this.world = generate(seed, map);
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
    this.stationAt = new Int32Array(NN).fill(-1);
    this.reserved = new Int32Array(LAYERS * NN * 6).fill(-1);
  }
  setup() {
    this.index = {};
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
  station(id) { return this.find('stations', id); }
  train(id) { return this.find('trains', id); }
  find(list, id) { // by number, from an index made afresh whenever the list has changed
    let x = this.index[list];
    if (x?.of !== this[list] || x.last !== this[list].at(-1)) x = this.index[list] = { of: this[list], last: this[list].at(-1), by: new Map(this[list].map(o => [o.id, o])) };
    return x.by.get(id);
  }
  get date() { return dateOf(this.day); }

  tick() {
    if (N !== this.world.size) setSize(this.world.size); // another map was looked at in between
    const days = TICK * DAYS_PER_SECOND, before = Math.floor(this.day);
    HOOKS.tick.forEach(f => f(this, TICK, days));
    this.day += days;
    if (Math.floor(this.day) !== before) this.newDay();
  }
  newDay() {
    const { day, month } = this.date, run = when => HOOKS[when].forEach(f => f(this));
    run('daily');
    if (day === 1) run('monthly');
    if (day === 1 && month === 0) run('yearly');
    run('evening');
  }
  static load(data) { return restore(new Game(), data); }
}

const HOOKS = Object.fromEntries(['tick', 'daily', 'monthly', 'yearly', 'evening'].map(when => [when, PARTS.map(p => p.hooks?.[when]).filter(Boolean)]));
for (const { hooks, ...methods } of PARTS) Object.assign(Game.prototype, methods);

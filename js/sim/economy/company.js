// What a company starts with, and what its technologies add up to.
import { FIRST_YEAR, CATCHMENT, CARGO, STATIONS, FIELDS, TECH, MAX_PROJECTS, STYLES } from '../data/index.js';

export const blankBooks = year => ({ year, income: 0, running: 0, building: 0, maintenance: 0, trains: 0, interest: 0, research: 0 });
// Knowing something means knowing what it rests on, even in a game saved before the tree had grown.
export const rounded = tech => { const all = new Set(tech), put = id => { for (const n of TECH[id].needs) if (!all.has(n)) { all.add(n); put(n); } }; for (const id of [...tech, ...inYear(FIRST_YEAR)]) { all.add(id); put(id); } return [...all]; };
export const inYear = year => Object.values(TECH).filter(t => t.year <= year).map(t => t.id);
export const nothingCarried = () => Object.fromEntries(Object.keys(CARGO).map(c => [c, 0]));
export const newCompany = (id, name, color, cash, year, style = null) => ({
  id, name, color, cash, loan: 0, books: [blankBooks(year)], tech: inYear(year), carried: nothingCarried(), style,
  care: STYLES[style]?.care ?? 'normal', institute: null, fares: { passengers: 0, freight: 0, ...STYLES[style]?.fares },
  lab: { budget: 500, lanes: id ? 3 : MAX_PROJECTS, // rivals keep to three projects at a time, you run as many as you add
     list: [], share: {}, stalled: false }, progress: {}, plan: { next: 0, lines: [] },
});

export const company = {
  has(id, co = this.co) { return co.tech.includes(id); },
  best(key, co = this.co) { let n = -1; while (this.has(`${key}:${n + 1}`, co)) n++; return n; }, // -1 when there is none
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
  },
  stationsOf(co = this.co) { return this.stations.filter(s => s.owner === co.id); },
  trainsOf(co = this.co) { return this.trains.filter(t => t.owner === co.id); },
  spend(kind, amount, co = this.co) { co.cash -= amount; co.books.at(-1)[kind] += amount; },

  hooks: {
    yearly(g) {
      for (const co of g.companies) {
        co.books.push(blankBooks(g.date.year));
        if (co.books.length > 5) co.books.shift();
      }
      g.emit('year', { year: g.date.year });
    },
  },
};

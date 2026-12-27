// Loans, bills and bankruptcy.
import { blankBooks } from './company.js';
import { FREE } from '../map/land.js';
import { releaseAll } from '../trains/path.js';
import { FIRST_YEAR, STARTS, BANKRUPT, LOAN_STEP, LOAN_MAX, LOAN_RATE, COST, wages, ENGINES, CARE } from '../data/index.js';

export const money = {
  payBills() {
    const pieces = new Array(this.companies.length).fill(0), wage = wages(this.date.year);
    for (const o of this.own) if (o) pieces[o - 1]++;
    for (const co of this.companies) {
      const out = this.trainsOf(co).filter(t => t.state !== 'yard'), platforms = this.stationsOf(co).reduce((n, s) => n + s.tiles.length, 0);
      const upkeep = out.reduce((n, t) => n + ENGINES[t.loco].upkeep / 24, 0), care = out.reduce((n, t) => n + ENGINES[t.loco].upkeep / 24 * CARE[t.care].cost, 0);
      this.spend('running', Math.round((pieces[co.id] * COST.upkeep * co.level.track + platforms * COST.staff + upkeep) * co.level.run * wage), co);
      this.spend('maintenance', Math.round(care * co.level.care * wage), co);
      if (co.loan) this.spend('interest', Math.round(co.loan * LOAN_RATE * co.level.interest / 12), co);
    }
  },
  warnOfDebt() {
    if (this.me.cash >= 0) return;
    const left = this.me.cash - BANKRUPT, pounds = n => `£${Math.round(n).toLocaleString('en-GB')}`, sell = this.me.loan < LOAN_MAX ? 'Borrow money or sell' : 'Sell';
    this.news(left > -BANKRUPT / 2 ? `The company is overdrawn. At ${pounds(-BANKRUPT)} in debt it goes bankrupt. ${sell} a train.` : `Only ${pounds(left)} from bankruptcy! ${sell} a train now.`, true);
  },
  borrow() {
    if (this.loan >= LOAN_MAX) return { error: 'The bank will not lend any more' };
    this.co.loan += LOAN_STEP; this.cash += LOAN_STEP;
    return {};
  },
  repay() {
    if (!this.loan) return { error: 'Nothing to repay' };
    const n = Math.min(LOAN_STEP, this.loan);
    if (this.cash < n) return { error: 'Not enough money' };
    this.co.loan -= n; this.cash -= n;
    return {};
  },
  valueOf(co) { return co.cash - co.loan + this.trainsOf(co).reduce((n, t) => n + this.worth(t), 0) + this.stationsOf(co).reduce((n, s) => n + s.tiles.length * COST.platform * 0.5, 0); },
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
  },

  hooks: {
    monthly(g) { g.payBills(); g.warnOfDebt(); },
    // A rival without a single train left gives up sooner, as nothing could save it.
    evening(g) { for (const co of g.companies) if (co.cash <= BANKRUPT || (co.id && co.cash < -5000 && !g.trainsOf(co).length)) g.bankrupt(co); },
  },
};

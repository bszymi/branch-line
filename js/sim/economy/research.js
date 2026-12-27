// The research institute.
import { dateOf } from '../calendar.js';
import { N, tx, tz } from '../map/grid.js';
import { FREE, LAB, corners } from '../map/land.js';
import { nearestTown } from '../map/towns.js';
import { COST, TECH, MAX_PROJECTS, workDone, TEAMWORK, workNeeded } from '../data/index.js';

export const research = {
  ready(id, co) { return TECH[id].needs.every(n => this.has(n, co)); },
  // What the institute is working on now: the first few things on the list that can be started.
  projects(co = this.co) { return co.lab.list.filter(id => this.ready(id, co)).slice(0, co.lab.lanes); },
  techState(id, co = this.co) {
    if (this.has(id, co)) return 'known';
    if (this.projects(co).includes(id)) return 'active';
    return co.lab.list.includes(id) ? 'queued' : this.ready(id, co) ? 'open' : 'later';
  },
  shareOf(id, co = this.co) { return co.lab.share[id] ?? 2; },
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
  },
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
  },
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
  },
  setBudget(month) { this.co.lab.budget = Math.max(0, month); },
  setLanes(n) { this.co.lab.lanes = Math.min(MAX_PROJECTS, Math.max(1, n)); },
  setShare(id, n) { this.co.lab.share[id] = Math.min(9, Math.max(1, n)); },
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
  },

  hooks: {
    daily(g) { for (const co of g.companies) g.studyDay(co); },
  },
};

// Works expand and open, and towns grow.
import { NN, UNDER } from '../map/grid.js';
import { openNear } from '../map/industries.js';
import { FREE } from '../map/land.js';
import { growTown } from '../map/towns.js';

export const growth = {
  growWorks() { // works that are served well expand
    for (const w of this.world.industries) {
      w.lastMade = w.made; w.lastMoved = w.moved; w.made = w.moved = w.received = 0;
      if (w.rate && this.rand() < 0.12) {
        const good = w.lastMoved > w.lastMade * 0.5;
        if (good && w.rate < 900) { w.rate = Math.min(900, Math.round(w.rate * 1.1)); this.news(`${w.name} increases production`); }
      }
    }
  },
  growTowns() {
    let grew = false;
    for (const town of this.world.towns) {
      const n = Math.min(3, Math.floor(town.served / 70 + this.rand() * 0.9));
      town.lastServed = town.served; town.served = 0;
      for (let i = 0; i < n; i++) grew = growTown(this.world, town, this.rand, t => this.covered(t)) >= 0 || grew;
    }
    if (grew) { this.refreshCover(); this.changed('town'); }
  },
  // New kinds of works open as the years go by.
  openWorks(quiet) {
    const { year, month } = this.date, w = this.world, due = w.openings.filter(o => o.year < year || (o.year === year && o.month <= month));
    if (!due.length) return;
    w.openings = w.openings.filter(o => !due.includes(o));
    for (const o of due) {
      const blocked = t => this.covered(t) || this.track[t + UNDER * NN] > 0;
      // Where there is no open water for a rig, the oil is found on land instead.
      const it = openNear(w, o.type, this.rand, blocked) ?? (o.type === 'rig' && openNear(w, 'wells', this.rand, blocked));
      if (it && !quiet) this.emit('opened', { works: it });
    }
    this.undoStack = this.undoStack.map(u => ({ ...u, cut: u.cut.filter(([t]) => w.occ[t] === FREE) }));
    this.refreshCover();
    this.changed('works');
  },

  hooks: {
    monthly(g) { g.growWorks(); g.openWorks(); g.growTowns(); },
  },
};

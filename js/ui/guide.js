// First steps for a new player.
import { platformsOf } from '../sim/lines/platforms.js';
import { PIECES, step } from '../sim/map/grid.js';
import { findPath } from '../sim/trains/path.js';
import { $, esc } from './format.js';

export const guide = {
  linked(a, b) {
    const p = platformsOf(this.g, a)[0], [i, o] = PIECES[this.g.track[p[0]] & 1 ? 0 : 1];
    return !!findPath(this.g, { id: -1, owner: 0, wagons: 0, route: p.map(t => step(t, i, o)) }, b.id, false);
  },
  guide() {
    const { g, app } = this, el = $('guide');
    el.hidden = app.hideGuide || app.shopping || app.labOpen || (innerWidth <= 720 && !!app.panel);
    if (el.hidden) return;
    const own = g.stationsOf(), mines = own.filter(s => s.links.supply.coal), burners = own.filter(s => s.links.accepts.coal), trains = g.trainsOf();
    const [mine, power] = g.world.industries;
    if (this.linkVersion !== g.version) {
      this.linkVersion = g.version;
      this.isLinked = mines.some(a => burners.some(b => a !== b && this.linked(a, b)));
    }
    const steps = [
      [mines.length > 0, `Put a station beside ${esc(mine.name)}`, mine.tile],
      [burners.length > 0, `Put another beside ${esc(power.name)}`, power.tile],
      [this.isLinked, 'Join the two stations with track', mine.tile],
      [trains.length > 0, 'Buy an engine and some coal wagons', mine.tile],
      [trains.some(t => t.orders.length), 'Give the train its route', mine.tile],
      [g.carried.coal > 0, 'Wait for the first delivery', power.tile],
    ];
    const now = steps.findIndex(s => !s[0]);
    this.put(el, now < 0
      ? `<h2>Your first line is running</h2><p class="note">${g.me.institute === null ? 'Next, found a research institute. Without it you never get faster engines, better track or tunnels. ' : ''}To run several trains on one line, develop signals first, then lay two tracks at once.</p><footer><button class="main" data-act="hideGuide">Carry on</button></footer>`
      : `<h2>Open your first line</h2><ol>${steps.map(([d, t], i) => `<li class="${d ? 'done' : i === now ? 'now' : ''}">${t}</li>`).join('')}</ol><footer><button class="main" data-act="${now === 3 ? 'tool' : 'goto'}" data-v="${now === 3 ? 'shop' : steps[now][2]}">${now === 3 ? 'Open the showroom' : 'Show me'}</button><button class="plain" data-act="hideGuide">Hide</button></footer>`);
  },
};

// Shown when your own company goes bankrupt.
import { $, plural, money, listed } from './format.js';
import { BANKRUPT } from '../sim/data/index.js';

export const fallen = {
  // Shown when your own company goes bankrupt.
  fallen() {
    const f = this.app.fallen, el = $('fallen');
    el.hidden = !f;
    if (!f) return;
    const lost = [f.trains && plural(f.trains, 'train'), f.stations && plural(f.stations, 'station')].filter(Boolean);
    this.put(el, `<div role="alertdialog" aria-labelledby="fallenTitle"><h2 id="fallenTitle">Your company is bankrupt</h2>
      <p>The debt reached ${money(-BANKRUPT)}. The bank has sold ${lost.length ? `your ${listed(lost)} and ` : ''}everything else you built, and the track is pulled up.</p>
      <p>New owners will back you with ${money(f.cash)} if you want to try again here. You keep everything your institute has learned.</p>
      <div class="row"><button class="main" data-act="carryOn">Start again on this map</button><button class="plain" data-act="freshMap">New map</button></div></div>`);
  },
};

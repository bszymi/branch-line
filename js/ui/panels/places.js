// Industries and towns.
import { INDUSTRY, CARGO } from '../../sim/data/index.js';
import { listed, cargoTag, amount, esc } from '../format.js';
import { population, townHouses } from '../../sim/map/towns.js';

export const placesPanels = {
  worksPanel({ id }) {
    const w = this.g.world.industries[id], d = INDUSTRY[w.type], share = w.lastMade ? Math.round(w.lastMoved / w.lastMade * 100) : 0;
    const tags = list => listed(list.map(c => cargoTag(c))), out = Object.keys({ ...d.makes, ...d.turns }), rows = [];
    for (const c in d.makes) rows.push(['Produces each month', amount(c, w.rate)]);
    for (const c in d.turns) rows.push([`${CARGO[c].name} still to be made`, amount(c, w.stock[c] ?? 0)]);
    if (d.turns) rows.push(['Made last month', Math.round(w.lastMade)]);
    if (out.length) rows.push(['Collected last month', `${share}%`]);
    if (d.takes.length) rows.push(['Received this month', Math.round(w.received)]);
    const buyers = c => [...new Set([...Object.values(INDUSTRY).filter(i => i.takes.includes(c)).map(i => i.name.toLowerCase() + 's'), ...(this.g.world.industries && ['planks', 'goods', 'fuel'].includes(c) ? ['towns'] : [])])];
    return [esc(w.name), `<section>${d.takes.length ? `<p>Needs ${tags(d.takes)}</p>` : ''}${out.length ? `<p>${d.turns ? 'Makes' : 'Supplies'} ${tags(out)}</p>` : ''}${out.map(c => `<p class="note">${CARGO[c].name} can go to ${listed(buyers(c))}.</p>`).join('')}</section>
      <section><dl class="pairs">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></section>
      <section><p class="note">Place a station within ${this.g.me.level.reach} tiles to serve it.${d.makes ? ' Works that are served well expand. If a rival calls here too, you share the cargo.' : ''}</p></section>`];
  },
  townPanel({ id }) {
    const { g } = this, t = g.world.towns[id];
    return [esc(t.name), `<section><dl class="pairs"><dt>Population</dt><dd>${population(g.world, t).toLocaleString('en-GB')}</dd><dt>Buildings</dt><dd>${townHouses(g.world, t).length}</dd><dt>Arrivals last month</dt><dd>${Math.round(t.lastServed)}</dd></dl></section>
      <section><p class="note">Towns supply and want passengers. Larger ones also buy planks, goods and fuel. A town grows faster the more is brought to it.</p></section>`];
  },
};

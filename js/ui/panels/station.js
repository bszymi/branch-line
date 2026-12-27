// What is waiting at a station, and making it bigger.
import { platformsOf } from '../../sim/lines/platforms.js';
import { esc, plural, cargoTag, amount, money } from '../format.js';
import { CARGO, TECH } from '../../sim/data/index.js';

export const stationPanels = {
  stationPanel({ id }) {
    const { g } = this, st = g.station(id);
    if (!st) return null;
    const own = st.owner === 0, piles = Object.entries(st.cargo).filter(([c, p]) => st.links.supply[c] || p.waiting >= 1);
    const wants = Object.keys(st.links.accepts), calls = g.trains.filter(t => t.orders.includes(id)), lanes = platformsOf(g, st);
    return [esc(st.name), `
      <section><p class="note">${own ? '' : `Owned by ${esc(g.companies[st.owner].name)}. `}${plural(lanes.length, 'platform')}, the longest ${Math.max(...lanes.map(l => l.length))} tiles.</p></section>
      <section><h3>Waiting here</h3>${piles.length ? piles.map(([c, p]) => `<div class="pairs"><dt>${cargoTag(c)}</dt><dd>${amount(c, p.waiting)}</dd></div><div class="bar" style="--c:${CARGO[c].color}" title="Service rating"><i style="width:${Math.round(p.rating * 100)}%"></i></div>`).join('') + (own ? '<p class="note">The bars show how well you serve each cargo. Regular trains raise it, and more cargo arrives.</p>' : '') : `<p class="note">Nothing is produced within reach. Your stations collect from ${g.me.level.reach} tiles around them.</p>`}</section>
      <section><h3>Wanted here</h3>${wants.length ? `<p class="row">${wants.map(c => cargoTag(c)).join('')}</p>` : '<p class="note">No one here buys anything yet.</p>'}</section>
      ${own ? `<section><h3>Make it bigger</h3><div class="bigger">${[['wider', 'Add a track'], ['longer', 'Longer platforms']].map(([k, name]) => { const p = g.planExtend(id, k)[0], short = p.error === 'Not enough money', locked = /institute/.test(p.error ?? '') && g.best('station') < 2; return `<div><button class="plain" data-act="${locked ? 'seeTech' : 'extend'}" data-v="${locked ? `station:${g.best('station') + 1}` : `${id}|${k}`}" ${p.error && !short && !locked ? 'disabled' : ''}>${name}${p.cost ? `<b>${money(p.cost)}</b>` : ''}</button>${p.error && !short ? `<small>${esc(locked ? `Needs ${TECH[`station:${g.best('station') + 1}`].name.toLowerCase()}` : /institute/.test(p.error) ? 'This is as big as stations get' : p.error)}</small>` : ''}</div>`; }).join('')}</div></section>
      <section><h3>Trains calling</h3>${this.trainList(calls) || '<p class="note">None yet.</p>'}</section>` : ''}`];
  },
};

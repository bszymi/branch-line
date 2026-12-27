// The list of trains, one train, and its route.
import { cargoTag, esc, money, plural } from '../format.js';
import { ENGINES, CARE, CARGO, WAGONS, WORN_OUT } from '../../sim/data/index.js';
import { capacityOf } from '../../sim/trains/size.js';
import { thumbnails } from '../../view/showroom.js';

export const trainsPanels = {
  trainList(list) {
    return list.length ? `<div class="list">${list.map(t => `<button data-act="openTrain" data-v="${t.id}"><span>${cargoTag(t.cargo, `Train ${t.number}, ${esc(ENGINES[t.loco].name)}`)}</span><b>${money(t.earned)}</b><small class="${t.stuck || t.jammed ? 'warn' : ''}">${esc(t.status)}</small></button>`).join('')}</div>` : '';
  },
  trainsPanel() {
    const all = this.g.trainsOf(), yard = all.filter(t => t.state === 'yard'), out = all.filter(t => t.state !== 'yard');
    return ['Trains', `${yard.length ? `<section><h3>In the yard</h3>${this.trainList(yard)}</section>` : ''}<section><h3>On the line</h3>${this.trainList(out) || '<p class="note">None yet. Buy a train, then give it a route between two stations.</p>'}</section>${all.length ? `<section><h3>Maintenance budget for all trains</h3>${this.careTabs(this.g.me.care, 0)}</section>` : ''}<section><button class="main" data-act="tool" data-v="shop">Buy a train</button></section>`];
  },
  careTabs(now, id) {
    return `<div class="tabs" role="group" aria-label="Maintenance budget">${Object.entries(CARE).map(([k, c]) => `<button data-act="care" data-v="${k}:${id}" aria-pressed="${k === now}">${c.name}</button>`).join('')}</div><p class="note">Trains last about ${Math.round(this.g.lifespan(now, this.g.me))} years. ${{ low: 'Cheap now, but they wear out sooner.', normal: 'More money makes them last longer.', high: 'Costs more, and they break down less.' }[now]}</p>`;
  },
  trainPanel({ id }) {
    const { g, app } = this, t = g.train(id);
    if (!t) return null;
    const cap = capacityOf(t), n = t.load?.n ?? 0, own = t.owner === 0, yard = t.state === 'yard', e = ENGINES[t.loco];
    const old = t.wear >= 1, better = own && g.forSale().some(k => ENGINES[k].year > e.year && ENGINES[k].speed + ENGINES[k].pull > e.speed + e.pull);
    return [`Train ${t.number}`, `
      <section class="portrait"><img src="${thumbnails(Object.keys(ENGINES))[t.loco]}" alt=""><h3>${esc(e.name)}</h3><p class="note">${own ? '' : `${esc(g.companies[t.owner].name)}. `}${plural(t.wagons, CARGO[t.cargo].wagon.toLowerCase())}, ${WAGONS[t.gen].name.toLowerCase().replace(' wagons', '')}</p></section>
      <section><p class="${t.stuck || t.jammed ? 'warn' : ''}">${esc(t.status)}</p>${t.refit ? `<p class="note">Becomes a new ${esc(ENGINES[t.refit.loco].name)} at its next stop.</p>` : ''}${t.labouring && !t.halt ? '<p class="note">Struggling up a hill. A stronger engine, fewer wagons or a tunnel would help.</p>' : ''}${t.recall ? '<p class="note">Goes to the yard at its next stop.</p>' : ''}${t.jammed ? '<p class="note">Each is standing where the other needs to go. Give one of their stations another track, or send one train to the yard.</p>' : ''}${t.stuck ? '<p class="note">Check that the track is joined up, has no sharp corner, that the platform is long enough, and that no signal faces the wrong way.</p>' : ''}
      ${own ? `<div class="row"><button class="${yard ? 'main' : 'plain'}" data-act="editRoute" data-v="${id}">${yard ? 'Give it a route' : 'Change route'}</button><button class="${better || old ? 'main' : 'plain'}" data-act="upgrade" data-v="${id}">${better || t.wear < 1 ? 'Upgrade' : 'Replace'}</button></div>` : ''}</section>
      ${yard ? '' : `<section><div class="pairs"><dt>${cargoTag(t.cargo)}</dt><dd>${Math.floor(n)} of ${cap}${CARGO[t.cargo].unit}</dd></div><div class="bar" style="--c:${CARGO[t.cargo].color}"><i style="width:${Math.round(n / cap * 100)}%"></i></div>
      ${own ? `<label class="tick"><input type="checkbox" id="full" data-act="full" data-v="${id}" ${t.fullLoad ? 'checked' : ''}>Wait for a full load, up to a month</label>` : ''}</section>
      <section><h3>Calls at</h3><ol class="stops">${t.orders.map((o, i) => `<li><span class="sign" style="background:${g.companies[t.owner].color}">${esc(g.station(o)?.name)}</span>${i === t.next ? '<span class="note">next</span>' : ''}</li>`).join('')}</ol></section>`}
      <section><dl class="pairs"><dt>Earned this year</dt><dd>${money(t.earned)}</dd><dt>Earned last year</dt><dd>${money(t.lastYear)}</dd><dt>Costs a year</dt><dd>${money(g.runningCost(t.loco, t.care, g.companies[t.owner]))}</dd></dl></section>
      <section><h3>Condition</h3><div class="bar" style="--c:${old ? 'var(--bad)' : 'var(--good)'}"><i style="width:${Math.round(Math.max(3, 100 - t.wear / WORN_OUT * 100))}%"></i></div><p class="${old ? 'warn' : 'note'}">${plural(Math.floor((g.day - t.bought) / 365), 'year')} old. ${t.wear >= WORN_OUT ? 'Worn out. It cannot run until you replace it.' : old ? 'Past its best and breaking down more often.' : t.wear > 0.6 ? 'Showing its age.' : 'In good order.'}</p>${own ? this.careTabs(t.care, id) : ''}</section>
      <section class="row">${yard ? '' : `<button class="plain" data-act="follow" data-v="${id}">${app.follow === id ? 'Stop following' : 'Follow'}</button>`}${own ? `${yard ? '' : `<button class="plain" data-act="recall" data-v="${id}">${t.recall ? 'Keep it running' : 'Send to the yard'}</button>`}<button class="plain" data-act="sell" data-v="${id}">${app.confirm === `sell${id}` ? `Click again to sell for ${money(g.worth(t))}` : 'Sell'}</button>` : ''}</section>`];
  },
  routePanel({ id }) {
    const { g, app } = this, t = g.train(id);
    if (!t) return null;
    const stops = app.stops.map(s => g.station(s)).filter(Boolean), mine = g.stationsOf(), pick = mine.filter(s => s.id !== app.stops.at(-1));
    const cargos = g.cargoFor(stops), useful = cargos.includes(t.cargo), error = stops.length > 1 && g.routeError(t, app.stops);
    return [`Route for Train ${t.number}`, `
      <section><h3>Calls at</h3>${stops.length ? `<ol class="stops">${stops.map((s, i) => `<li><span class="sign">${esc(s.name)}</span><button class="plain" data-act="dropStop" data-v="${i}" aria-label="Remove ${esc(s.name)}">&times;</button></li>`).join('')}</ol>` : ''}
      <p class="note">${mine.length < 2 ? 'You need two stations first. Use the Station tool.' : stops.length < 2 ? `Choose ${stops.length ? 'where it goes next' : 'the first station'}, here or on the map.` : 'It then returns to the first. Add more stops if you like.'}</p>
      <div class="list">${mine.length > 1 ? pick.map(s => { const c = Object.keys(s.links.supply).includes(t.cargo) ? 'Supplies' : s.links.accepts[t.cargo] ? 'Wants' : ''; return `<button data-act="addStop" data-v="${s.id}"><span>${esc(s.name)}</span>${c ? `<span class="note">${c} ${CARGO[t.cargo].name.toLowerCase()}</span>` : ''}</button>`; }).join('') : ''}</div></section>
      ${stops.length > 1 && !useful ? `<section><p class="warn">${CARGO[t.cargo].name} made at one of these stations is not wanted at another, so this train would earn nothing.</p><p class="note">Click a works on the map to see what it needs and where its products can go.</p></section>` : ''}
      ${error ? `<section><p class="warn">${esc(error)}.</p></section>` : ''}
      <section class="pay"><button class="main" data-act="saveRoute" data-v="${id}" ${stops.length < 2 || error ? 'disabled' : ''}>${t.state === 'yard' ? 'Send it out' : 'Use this route'}</button></section>`];
  },
};

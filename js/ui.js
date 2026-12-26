// Everything drawn in HTML: the bar, tools, panels, shop, guide and map labels.
import * as THREE from 'three';
import { Lab } from './lab.js';
import { CARGO, ENGINES, WAGONS, RAILS, BRIDGES, TUNNELS, TECH, NEEDED_FOR, FARES, STYLES, CARE, WORN_OUT, INDUSTRY, COST, BANKRUPT, LOAN_MAX, LOAN_RATE, LOAN_STEP, STARTS, wagonCarries, wagonPrice, workDone } from './sim/data.js';
import { population, townHouses } from './sim/world.js';
import { platformsOf } from './sim/track.js';
import { capacityOf, findPath, lengthOf, strain, haulSpeed } from './sim/trains.js';
import { tx, tz, step, PIECES } from './sim/grid.js';
import { Showroom, thumbnails } from './view/showroom.js';

const $ = id => document.getElementById(id);
export const money = n => (n < 0 ? '-£' : '£') + Math.abs(Math.round(n)).toLocaleString('en-GB');
export const mph = v => `${Math.round(v * 37 / 5) * 5} mph`;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const amount = (cargo, n) => `${Math.floor(n).toLocaleString('en-GB')}${CARGO[cargo].unit}`;
const cargoTag = (c, text = CARGO[c].name) => `<span class="cargo" style="--c:${CARGO[c].color}">${text}</span>`;
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const listed = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const ICONS = {
  look: icon('<path d="M5 3l14 8-6 1.5L10 19z"/>'),
  track: icon('<path d="M8 3L5 21M16 3l3 18M7.4 7h9.2M6.7 12h10.6M5.9 17h12.2"/>'),
  station: icon('<path d="M3 9h18M5 9l2-4h10l2 4M6 9v8M18 9v8M2 17h20M2 20h20"/>'),
  bridge: icon('<path d="M2 9h20M2 13h20M5 13v7M19 13v7M8.500 20a3.500 4.500 0 017 0M2 9l3-3h14l3 3"/>'),
  tunnel: icon('<path d="M3 20v-8a9 9 0 0118 0v8zM8 20v-7a4 4 0 018 0v7M12 17v3"/>'),
  signal: icon('<path d="M9 21V8M6 21h6"/><rect x="5" y="2" width="8" height="6" rx="3"/><path d="M15 14h6M18.500 11l3 3-3 3"/>'),
  clear: icon('<path d="M3 17h11a2.500 2.500 0 010 4H4.500a2 2 0 01-1.500-4zM5 17v-5h5l2 5M14 15l3-6M17 9h4l-2 7c-2 0-4-1-5-3"/>'),
  undo: icon('<path d="M8 5L4 9l4 4M4 9h10a5.500 5.500 0 010 11H8"/>'),
  shop: icon('<path d="M4 16V9h7v7M11 11h6v5M4 9V7h7M15 11V7M2 16h18l1 2"/><circle cx="7" cy="18.500" r="2"/><circle cx="14" cy="18.500" r="2"/>'),
  trains: icon('<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1.300"/><circle cx="4" cy="12" r="1.300"/><circle cx="4" cy="18" r="1.300"/>'),
  research: icon('<path d="M9 3h6M10 3v6L4.500 18.500A1.700 1.700 0 006 21h12a1.700 1.700 0 001.500-2.500L14 9V3M7.500 14h9"/>'),
  companies: icon('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
};
for (const k in ICONS) ICONS[k] = ICONS[k].replace(/(\d)\.(\d)00/g, '$1.$2');
const TOOLS = [['look', 'Look', 'Esc'], ['track', 'Track', 'T'], ['station', 'Station', 'P'], ['signal', 'Signals', 'S'], ['bridge', 'Bridge', 'G'], ['tunnel', 'Tunnel', 'U'], ['clear', 'Clear', 'B'], ['undo', 'Undo', 'Z'], null,
  ['shop', 'Buy train', 'N'], ['trains', 'Trains', 'L'], ['research', 'Research', 'I'], ['companies', 'Rivals', 'C']];
const SPEEDS = [[0, icon('<path d="M8 5v14M16 5v14" stroke-width="3"/>').replace('<svg', '<svg width="18" height="18"'), 'Pause'], [1, '1x', 'Normal speed'], [2, '2x', 'Double speed'], [5, '5x', 'Five times speed'], [10, '10x', 'Ten times speed']];
const short = name => name.split(/[ -]/)[0];

export class UI {
  constructor(app) {
    this.app = app;
    this.labels = new Map();
    this.v = new THREE.Vector3();
    $('tools').innerHTML = TOOLS.map(t => t ? `<button data-act="tool" data-v="${t[0]}" title="${t[1]} (${t[2]})">${ICONS[t[0]]}${t[1]}</button>` : '<i></i>').join('');
    $('compass').innerHTML = [['turnMap', -1, 'Turn the map left (Q). Hold to keep turning', '<path d="M4 9a9 9 0 1 1-1 5M4 3v6h6"/>'], ['turnMap', 1, 'Turn the map right (E). Hold to keep turning', '<path d="M20 9a9 9 0 1 0 1 5M20 3v6h-6"/>'], ['zoom', -1, 'Zoom in (+)', '<path d="M12 5v14M5 12h14"/>'], ['zoom', 1, 'Zoom out (-)', '<path d="M5 12h14"/>']]
      .map(([act, v, name, d]) => `<button data-act="${act}" data-v="${v}" title="${name}" aria-label="${name}">${icon(d)}</button>`).join('');
    $('speed').innerHTML = SPEEDS.map(([n, t, name]) => `<button data-act="speed" data-v="${n}" aria-label="${name}">${t}</button>`).join('');
    $('game').addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (b && !b.disabled) app.act(b.dataset.act, b.dataset.v, b);
    });
    // Do not redraw a panel between press and release, or the click would be lost.
    addEventListener('pointerdown', () => { this.held = true; }, true);
    for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { this.held = false; }), true);
  }
  get g() { return this.app.game; }

  put(el, html) {
    if (el.last === html || (this.held && el.contains(document.activeElement))) return;
    const act = document.activeElement, key = el.contains(act) && act.dataset.act && `[data-act="${act.dataset.act}"]${act.dataset.v !== undefined ? `[data-v="${act.dataset.v}"]` : ''}`;
    el.last = html; el.innerHTML = html;
    if (key) el.querySelector(key)?.focus({ preventScroll: true });
  }

  toast(text, bad, picture) {
    const d = document.createElement('div');
    if (picture) { const i = document.createElement('img'); i.src = picture; i.alt = ''; d.append(i); }
    d.append(text); if (bad) d.classList.add('bad');
    $('toasts').append(d);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    setTimeout(() => d.remove(), picture ? 7000 : 4200);
  }
  tip(text, x, y, bad) {
    const t = $('tip');
    t.hidden = !text;
    if (!text) return;
    t.textContent = text; t.className = bad ? 'bad' : '';
    const w = t.offsetWidth;
    t.style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, x + 18))}px,${Math.max(64, y - 40)}px)`;
  }

  // ---- Redrawn a few times a second ----
  refresh() {
    const { g, app } = this;
    $('cash').textContent = money(g.cash);
    $('cash').classList.toggle('debt', g.cash < 0);
    $('date').textContent = g.date.text;
    for (const b of $('speed').children) b.setAttribute('aria-pressed', Number(b.dataset.v) === app.speed);
    for (const b of $('tools').children) if (b.dataset.v) {
      b.setAttribute('aria-pressed', b.dataset.v === app.tool || (b.dataset.v !== 'station' && b.dataset.v === app.panel?.kind) || (b.dataset.v === 'research' && app.labOpen) || (b.dataset.v === 'shop' && !!app.shopping));
      if (b.dataset.v === 'undo') b.disabled = !g.undoStack.length;
    }
    $('labels').classList.toggle('quiet', app.tool !== 'look');
    this.fallen();
    this.options(); this.guide(); this.panel(); this.shop();
    if (app.labOpen || this.labs) (this.labs ??= new Lab(app, this)).refresh();
  }

  kinds(key, list) { // choice of bridge or tunnel
    const { g, app } = this, n = app.kind[key], t = list[n];
    if (n < 0) return this.wants('tunnel:0', 'Your institute has to learn tunnelling first');
    return `<span class="kinds">${list.map((k, i) => (g.has(`${key}:${i}`) ? `<button data-act="${key}Kind" data-v="${i}" aria-pressed="${i === n}">${short(k.name)}</button>` : '')).join('')}</span><span>${money(t.cost)} a tile, up to ${t.span} tiles, ${mph(t.limit)}</span>`;
  }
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
  }
  wants(id, why) { return `${why ? `<span>${why}</span>` : ''}<button data-act="seeTech" data-v="${id}">See ${esc(TECH[id].name.toLowerCase())}</button>`; }
  options() {
    const { app } = this, el = $('options'), stop = '<button data-act="cancel">Stop here</button>';
    el.hidden = app.tool === 'look' && app.panel?.kind !== 'route' && !app.extending;
    if (el.hidden) return;
    const stepper = (act, value, less, more) => `<span class="stepper"><button data-act="${act}" data-v="-1" aria-label="${less}">-</button><b>${value}</b><button data-act="${act}" data-v="1" aria-label="${more}">+</button></span>`;
    this.put(el, {
      signal: () => !this.g.co.level.signals ? this.wants('signals', 'Your institute has to develop signals first') : '<span>Click your track to add a signal, again to turn it round, and again to remove it.</span><span class="break"></span><span>Or drag along a line, the way trains should run, to set a row of them.</span>',
      track: () => `${stepper('tracks', plural(app.tracks, 'track'), 'Fewer tracks', 'More tracks')}${app.tracks > 1 ? `<button data-act="joinTracks" aria-pressed="${app.joinTracks}">Join at both ends</button>${this.g.co.level.signals ? `<button data-act="withSignals" aria-pressed="${app.withSignals}">With signals</button>` : this.wants('signals', '')}` : `<span>${app.anchor >= 0 ? 'Choose where the line goes' : 'Click or drag to lay track'}</span>`}${app.anchor >= 0 ? stop : ''}<span class="break"></span><span>At other lines:</span><span class="kinds">${[['level', 'Cross'], ['over', 'Go over'], ['under', 'Go under']].map(([k, name]) => `<button data-act="${k === 'under' && this.g.best('tunnel') < 0 ? 'seeTech' : 'crossing'}" data-v="${k === 'under' && this.g.best('tunnel') < 0 ? 'tunnel:0' : k}" ${k === 'under' && this.g.best('tunnel') < 0 ? 'class="shy" title="Needs a hand-dug tunnel"' : ''} aria-pressed="${app.crossing === k}">${name}</button>`).join('')}</span><span>Bridges:</span>${this.kinds('bridge', BRIDGES)}`,
      bridge: () => `<span>${app.anchor >= 0 ? 'Choose the far end' : 'Drag straight across water, a valley or another line'}</span>${app.anchor >= 0 ? stop : ''}<span class="break"></span>${this.kinds('bridge', BRIDGES)}`,
      tunnel: () => `<span>${app.anchor >= 0 ? 'Choose where it comes out' : 'Point at the foot of a hill, or drag under a line, a town or water'}</span>${app.anchor >= 0 ? stop : ''}<span class="break"></span>${this.kinds('tunnel', TUNNELS)}`,
      clear: () => '<span>Click or drag over track, stations, bridges, tunnel mouths or trees</span>',
      station: () => `${stepper('lanes', plural(app.lanes, 'track'), 'Fewer tracks', 'More tracks')}${stepper('length', `${app.length} tiles`, 'Shorter', 'Longer')}<button data-act="turn">Turn (R)</button>${app.lanes > 1 ? `<button data-act="join" aria-pressed="${app.join}">Join the tracks at each end</button>` : ''}${app.full ? `<span class="break"></span>${this.wants(app.full, app.full === 'station:1' ? 'Longer and wider stations need research' : 'Bigger stations need research')}` : ''}`,
      look: () => {
        if (!app.extending) return '<span>Click stations on the map in the order the train should call</span>';
        const { plan: p, places, choice, waiting } = app.extending;
        if (waiting) return `<span>${app.speed ? 'Building starts as soon as the trains have cleared the points' : 'A train is in the way. Start the clock to let it leave'}</span><button data-act="stopExtend">Cancel</button>`;
        return `<span>${p.kind === 'wider' ? 'One more track' : 'Platforms one tile longer'}${p.earth.length ? ', with the ground levelled' : ''}</span><button data-act="doExtend" class="go">Build for ${money(p.cost)}</button>${places > 1 ? `<button data-act="nextExtend">Other place (${choice + 1} of ${places})</button>` : ''}<button data-act="stopExtend">Cancel</button>`;
      },
    }[app.tool]());
  }

  // ---- First steps ----
  linked(a, b) {
    const p = platformsOf(this.g, a)[0], [i, o] = PIECES[this.g.track[p[0]] & 1 ? 0 : 1];
    return !!findPath(this.g, { id: -1, owner: 0, wagons: 0, route: p.map(t => step(t, i, o)) }, b.id, false);
  }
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
  }

  // ---- The showroom ----
  shop() {
    const { app, g } = this, b = app.shopping, el = $('shop');
    el.hidden = !b;
    if (!b) return;
    const known = g.forSale(), pics = thumbnails(Object.keys(ENGINES)), tr = b.refit && g.train(b.refit);
    if (b.refit && !tr) { app.shopping = null; el.hidden = true; return; }
    const e = ENGINES[b.loco], w = WAGONS[b.gen], total = g.quote(b.loco, b.cargo, b.wagons, b.gen), price = tr ? total - g.worth(tr) : total;
    const load = strain(b, g.co.level), best = haulSpeed(b.loco, load), hill = haulSpeed(b.loco, load, 0.5);
    const top = Math.min(best, w.limit, RAILS[g.co.level.rail].limit), held = top < best - 0.01 ? (w.limit <= RAILS[g.co.level.rail].limit ? `The ${w.name.toLowerCase()} hold it to ${mph(top)}.` : `Your ${RAILS[g.co.level.rail].name.toLowerCase()} hold it to ${mph(top)}.`) : '';
    if (!this.room) { this.room = new Showroom($('shopView')); }
    this.room.show({ loco: b.loco, cargo: b.cargo, wagons: b.wagons, gen: b.gen });
    $('shopTitle').textContent = tr ? `Upgrade Train ${tr.number}` : 'Showroom';
    const list = known.includes(b.loco) ? known : [b.loco, ...known]; // a train may keep an engine that is no longer made
    this.put($('shopList'), `${list.map(k => `<button data-act="pickEngine" data-v="${k}" aria-pressed="${k === b.loco}"><img src="${pics[k]}" alt=""><span>${esc(ENGINES[k].name)}</span><b>${known.includes(k) ? money(Math.round(ENGINES[k].cost * g.co.level.shop / 10) * 10) : 'No longer made'}</b></button>`).join('')}<button class="more" data-act="tool" data-v="research">${g.me.institute === null ? 'Newer engines need a research institute' : 'Develop newer engines'}</button>`);
    const bar = (name, v, max, text) => `<dt>${name}</dt><dd><div class="bar"><i style="width:${Math.round(v / max * 100)}%"></i></div></dd><dd>${text}</dd>`;
    const gens = WAGONS.map((x, i) => i).filter(i => g.has(`wagon:${i}`));
    this.put($('shopInfo'), `<div class="about"><h3>${esc(e.name)}</h3><p>${e.year}. ${e.note}.</p><dl class="stats">${bar('Speed', e.speed, 5, mph(e.speed))}${bar('Power', e.pull * g.co.level.power, 6, (e.pull * g.co.level.power * 1000).toFixed(0) + ' hp')}${bar('With this load', Math.min(top, best), 5, mph(top))}${bar('And uphill', Math.min(hill, top), 5, mph(Math.min(hill, top)))}</dl>${held ? `<p class="note">${held}</p>` : ''}${load > 3 ? '<p class="warn">Too heavy for this engine. It will crawl up hills.</p>' : ''}<p class="note">Costs ${money(g.runningCost(b.loco, tr?.care ?? g.co.care))} a year to run. Lasts about ${Math.round(g.lifespan(tr?.care ?? g.co.care))} years.</p></div>
      <div class="load"><div class="tabs" role="group" aria-label="Cargo">${Object.entries(CARGO).map(([k, c]) => `<button data-act="${g.canCarry(k) ? 'pickCargo' : 'seeTech'}" data-v="${g.canCarry(k) ? k : NEEDED_FOR[k]}" class="${g.canCarry(k) ? '' : 'shy'}" ${g.canCarry(k) ? '' : `title="Needs ${esc(TECH[NEEDED_FOR[k]].name.toLowerCase())}"`} aria-pressed="${k === b.cargo}">${cargoTag(k)}</button>`).join('')}</div>
      <div class="row"><span class="stepper"><button data-act="wagons" data-v="-1" aria-label="Fewer wagons" ${b.wagons < 2 ? 'disabled' : ''}>-</button><b>${b.wagons}</b><button data-act="wagons" data-v="1" aria-label="More wagons" ${b.wagons >= 10 ? 'disabled' : ''}>+</button></span><span class="grow">${CARGO[b.cargo].wagon}${b.wagons > 1 ? 's' : ''} at ${money(wagonPrice(b.cargo, b.gen))}<br><small>Carries ${b.wagons * wagonCarries(b.cargo, b.gen)}${CARGO[b.cargo].unit}. Needs platforms ${Math.ceil(lengthOf(b))} tiles long.</small></span></div>
      ${gens.length > 1 ? `<div class="tabs" role="group" aria-label="Wagon type">${gens.map(i => `<button data-act="pickGen" data-v="${i}" aria-pressed="${i === b.gen}">${WAGONS[i].name.replace(' wagons', '')}</button>`).join('')}</div>` : ''}
      <div class="row pay"><span class="total grow">${money(price)}${tr ? `<small>after ${money(g.worth(tr))} for the old train</small>` : ''}</span><button class="main" data-act="purchase" ${price > g.cash ? 'disabled' : ''}>${tr ? 'Upgrade' : 'Buy train'}</button></div>${price > g.cash ? '<p class="warn">Not enough money.</p>' : ''}</div>`);
  }

  // ---- Side panel ----
  panel() {
    const { app } = this, el = $('panel'), p = app.panel;
    el.hidden = !p || !!app.shopping || app.labOpen;
    if (!p) { el.last = null; return; }
    const out = this[`${p.kind}Panel`]?.(p);
    if (!out) { app.open(null); el.hidden = true; return; }
    el.classList.toggle('wide', p.kind === 'companies' || p.kind === 'money');
    this.put(el, `<header><h2>${out[0]}</h2><button data-act="close" aria-label="Close">&times;</button></header>${out[1]}`);
  }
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
  }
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
  }
  townPanel({ id }) {
    const { g } = this, t = g.world.towns[id];
    return [esc(t.name), `<section><dl class="pairs"><dt>Population</dt><dd>${population(g.world, t).toLocaleString('en-GB')}</dd><dt>Buildings</dt><dd>${townHouses(g.world, t).length}</dd><dt>Arrivals last month</dt><dd>${Math.round(t.lastServed)}</dd></dl></section>
      <section><p class="note">Towns supply and want passengers. Larger ones also buy planks, goods and fuel. A town grows faster the more is brought to it.</p></section>`];
  }
  trainList(list) {
    return list.length ? `<div class="list">${list.map(t => `<button data-act="openTrain" data-v="${t.id}"><span>${cargoTag(t.cargo, `Train ${t.number}, ${esc(ENGINES[t.loco].name)}`)}</span><b>${money(t.earned)}</b><small class="${t.stuck || t.jammed ? 'warn' : ''}">${esc(t.status)}</small></button>`).join('')}</div>` : '';
  }
  trainsPanel() {
    const all = this.g.trainsOf(), yard = all.filter(t => t.state === 'yard'), out = all.filter(t => t.state !== 'yard');
    return ['Trains', `${yard.length ? `<section><h3>In the yard</h3>${this.trainList(yard)}</section>` : ''}<section><h3>On the line</h3>${this.trainList(out) || '<p class="note">None yet. Buy a train, then give it a route between two stations.</p>'}</section>${all.length ? `<section><h3>Maintenance budget for all trains</h3>${this.careTabs(this.g.me.care, 0)}</section>` : ''}<section><button class="main" data-act="tool" data-v="shop">Buy a train</button></section>`];
  }
  careTabs(now, id) {
    return `<div class="tabs" role="group" aria-label="Maintenance budget">${Object.entries(CARE).map(([k, c]) => `<button data-act="care" data-v="${k}:${id}" aria-pressed="${k === now}">${c.name}</button>`).join('')}</div><p class="note">Trains last about ${Math.round(this.g.lifespan(now, this.g.me))} years. ${{ low: 'Cheap now, but they wear out sooner.', normal: 'More money makes them last longer.', high: 'Costs more, and they break down less.' }[now]}</p>`;
  }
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
  }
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
  }
  // ---- The research institute ----
  companiesPanel() {
    const { g } = this, list = [...g.companies].sort((a, b) => g.valueOf(b) - g.valueOf(a)), last = c => c.books.at(-2)?.income ?? 0;
    const top = Math.max(1, ...list.map(c => g.valueOf(c)));
    return ['Railway companies', `<section>${list.map((c, i) => `<div class="firm"><div class="pairs"><dt><span class="cargo" style="--c:${c.color}">${i + 1}. ${c.id ? esc(c.name) : `<strong>${esc(c.name)}</strong> (you)`}</span></dt><dd>${money(g.valueOf(c))}</dd></div><div class="bar" style="--c:${c.color}"><i style="width:${Math.max(0, Math.round(g.valueOf(c) / top * 100))}%"></i></div><p class="note">${plural(g.trainsOf(c).length, 'train')}, ${plural(g.stationsOf(c).length, 'station')}, ${money(last(c))} in fares last year${c.style ? `. ${STYLES[c.style].about}` : ''}</p></div>`).join('')}</section>
      <section><p class="note">${g.companies.length > 1 ? 'Companies are ranked by what they are worth. You can cross a rival’s track squarely or go over or under it, but not run on it. Where you both call, better service wins the cargo.' : 'You have this map to yourself. Start a new map from the menu to play against others.'}</p></section>`];
  }
  moneyPanel() {
    const { g } = this, years = g.books.slice(-2).reverse();
    const rows = [['Fares and freight', 'income', 1], ['Crew, fuel and track', 'running', -1], ['Maintenance', 'maintenance', -1], ['Interest', 'interest', -1], ['Trains', 'trains', -1], ['Construction', 'building', -1], ['Research', 'research', -1]];
    const total = b => rows.reduce((n, [, k, s]) => n + b[k] * s, 0);
    return ['Accounts', `<section><table><thead><tr><th></th>${years.map(b => `<th>${b.year}</th>`).join('')}</tr></thead><tbody>${rows.map(([n, k, s]) => `<tr><th>${n}</th>${years.map(b => `<td>${money(b[k] ? b[k] * s : 0)}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><th>Balance</th>${years.map(b => `<td>${money(total(b))}</td>`).join('')}</tr></tfoot></table></section>
      <section><dl class="pairs"><dt>Cash</dt><dd>${money(g.cash)}</dd>${g.cash < 0 ? `<dt class="warn">Left before bankruptcy</dt><dd>${money(g.cash - BANKRUPT)}</dd>` : ''}<dt>Loan, at ${+(LOAN_RATE * g.me.level.interest * 100).toFixed(1)}% a year</dt><dd>${money(g.loan)}</dd></dl><div class="row" style="margin-top:10px"><button class="plain" data-act="borrow" ${g.loan >= LOAN_MAX ? 'disabled' : ''}>Borrow ${money(LOAN_STEP)}</button><button class="plain" data-act="repay" ${!g.loan || g.cash < LOAN_STEP ? 'disabled' : ''}>Repay ${money(LOAN_STEP)}</button></div></section>
      <section><h3>What you charge</h3>${[['passengers', 'Passengers'], ['freight', 'Freight']].map(([k, n]) => `<div class="fare"><span>${n}</span><div class="tabs" role="group" aria-label="${n} fares">${[-1, 0, 1].map(v => `<button data-act="fare" data-v="${k}:${v}" aria-pressed="${g.me.fares[k] === v}">${FARES[v].name}</button>`).join('')}</div></div>`).join('')}<p class="note">Low fares pay 20% less and win customers from rivals. High fares pay 20% more, but fewer people choose you unless your trains are comfortable.</p></section>
      <section><h3>Carried so far</h3><dl class="pairs">${Object.entries(g.carried).filter(([c, n]) => n || ['passengers', 'coal'].includes(c)).map(([c, n]) => `<dt>${cargoTag(c)}</dt><dd>${amount(c, n)}</dd>`).join('')}</dl></section>`];
  }
  menuPanel() {
    const { app } = this;
    return ['Menu', `<section><h3>New map</h3><p class="note">Start in</p><div class="tabs">${Object.keys(STARTS).map(y => `<button data-act="startYear" data-v="${y}" aria-pressed="${Number(y) === app.fresh.year}">${y}</button>`).join('')}</div><p class="note">Rival companies</p><div class="tabs">${[0, 1, 2, 3].map(n => `<button data-act="startRivals" data-v="${n}" aria-pressed="${n === app.fresh.rivals}">${n || 'None'}</button>`).join('')}</div><div class="row"><button class="plain" data-act="newMap">${app.confirm === 'newMap' ? 'Click again to give up this railway' : 'Start a new map'}</button></div></section>
      <section><p class="note">The game saves itself in this browser.</p><label class="tick"><input type="checkbox" id="cycle" data-act="cycle" ${app.cycle ? 'checked' : ''}>Day and night</label><label class="tick"><input type="checkbox" id="names" data-act="names" ${app.names ? 'checked' : ''}>Show names</label><label class="tick"><input type="checkbox" id="edges" data-act="edges" ${app.edges ? 'checked' : ''}>Move the map at the edges of the screen</label><button class="plain" data-act="showGuide">Show first steps</button></section>
      <section><h3>Controls</h3><dl class="pairs"><dt>Move</dt><dd>Mouse to an edge, drag, or arrow keys</dd><dt>Move while building</dt><dd>Shift and drag</dd><dt>Zoom</dt><dd>Scroll or pinch</dd><dt>Turn the map</dt><dd>Right-drag, or Q and E</dd><dt>Pause</dt><dd>Space</dd><dt>Speed</dt><dd>1 to 4</dd><dt>Undo</dt><dd>Z</dd></dl></section>`];
  }

  // ---- Names on the map, every frame ----
  label(key, cls, act, v) {
    let l = this.labels.get(key);
    if (!l) {
      const el = document.createElement(act ? 'button' : 'div');
      el.className = `label ${cls}`;
      if (act) { el.dataset.act = act; el.dataset.v = v; }
      $('labels').append(el);
      this.labels.set(key, l = { el });
    }
    l.used = true;
    return l;
  }
  float(text, x, y, z) { (this.floats ??= []).push({ text, x, y, z, age: 0, key: `pay${Math.random()}` }); }
  drawLabels(dt) {
    const { app, g } = this, { stage, view } = app, far = stage.now.dist, taken = [];
    for (const l of this.labels.values()) l.used = false;
    // Drawn in order of importance. A name that would cover one already drawn is left out.
    const at = (key, cls, html, x, y, z, { act, v, color, force } = {}) => {
      const p = stage.toScreen(x, y, z, this.v);
      if (!p.seen) return;
      const l = this.label(key, cls, act, v);
      if (l.html !== html) { l.html = html; l.el.innerHTML = html; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
      if (color && l.color !== color) { l.color = color; l.el.style.backgroundColor = color; }
      const box = [p.x - l.w / 2 - 2, p.y - l.h - 2, p.x + l.w / 2 + 2, p.y + 2];
      const hide = !force && taken.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
      if (!hide) taken.push(box);
      l.el.style.visibility = hide ? 'hidden' : '';
      l.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`;
    };
    this.floats = (this.floats ?? []).filter(f => (f.age += dt) < 2.6);
    for (const t of g.trains) if ((t.stuck || t.jammed) && !t.owner) { const h = view.trainViews.get(t.id)?.head; if (h) at(`x${t.id}`, 'stuck', `Train ${t.number}: ${t.stuck ? 'no route' : 'blocked'}`, h.x, h.y + 0.5, h.z, { act: 'openTrain', v: t.id }); }
    if (app.names) {
      const own = [...g.stations].sort((a, b) => a.owner - b.owner);
      for (const s of own) {
        const c = g.centre(s), piles = far < 60 && !s.owner ? Object.entries(s.cargo).filter(([, p]) => p.waiting >= 1) : [];
        if (s.owner && far > 80) continue;
        at(`s${s.id}`, 'stn', esc(s.name) + (piles.length ? `<span>${piles.map(([k, p]) => cargoTag(k, amount(k, p.waiting))).join('')}</span>` : ''), c.x, view.y(c.x, c.z) + 0.75, c.z, { act: 'openStation', v: s.id, color: g.companies[s.owner].color });
      }
      for (const t of g.world.towns) if (!g.stations.some(s => s.name === t.name)) { const x = tx(t.tile) + 0.5, z = tz(t.tile) + 0.5; at(`t${t.id}`, 'town', esc(t.name), x, view.y(x, z) + 1.5, z); }
      if (far < 95) for (const w of g.world.industries) at(`w${w.id}`, 'works', INDUSTRY[w.type].name, w.x + 1.5, view.y(w.x + 1.5, w.z + 1.5) + 2.1, w.z + 1.5);
      if (g.me.institute !== null && far < 60) { const x = tx(g.me.institute) + 0.5, z = tz(g.me.institute) + 0.5; at('lab', 'works', 'Research institute', x, view.y(x, z) + 0.95, z); }
    }
    for (const f of this.floats) at(f.key, 'pay', f.text, f.x, f.y + 1.3 + f.age * 0.5, f.z, { force: true });
    for (const [k, l] of this.labels) if (!l.used) { l.el.remove(); this.labels.delete(k); }
  }
}

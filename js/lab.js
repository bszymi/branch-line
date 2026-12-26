// The research institute: the budget and the projects along the top, and the whole tree of technologies below.
// The tree is built once and then only repainted, so it keeps its place while the game runs.
import { TECH, FIELDS, ENGINES, RAILS, BRIDGES, TUNNELS, WAGONS, FIRST_YEAR, BUDGETS, MAX_PROJECTS, TEAMWORK, COST } from './sim/data.js';
import { layout, behind, uses, CARD } from './tree.js';
import { picture } from './view/pictures.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = n => `£${Math.round(n).toLocaleString('en-GB')}`;
const mph = v => `${Math.round(v * 37 / 5) * 5} mph`;
const time = y => {
  if (y === Infinity) return 'no budget';
  const months = y < 0.95, n = months ? Math.max(1, Math.round(y * 12)) : y < 10 ? +y.toFixed(1) : Math.round(y);
  return `${n} ${months ? 'month' : 'year'}${n === 1 ? '' : 's'}`;
};
const ZOOMS = [0.5, 0.65, 0.8, 1, 1.25];

export class Lab {
  picked = null; pointed = null; zoom = innerWidth < 900 ? 2 : 3;
  constructor(app, ui) {
    this.app = app; this.ui = ui;
    this.map = layout();
    const { cards, lines, eras, bands, width, height } = this.map;
    $('labTree').innerHTML = `<div class="tree" style="width:${width}px;height:${height}px">
      <div class="eras">${eras.map((e, i) => `<b style="left:${e.x}px;width:${e.w}px"><span>${e.name}<small>from ${e.year}</small></span></b>${i % 2 ? `<i style="left:${e.x}px;width:${e.w}px;height:${height}px"></i>` : ''}`).join('')}</div>
      <svg class="rails" width="${width}" height="${height}">${lines.map((l, i) => `<path id="line${i}" d="${l.d}"/>`).join('')}</svg>
      <svg class="rails lit" width="${width}" height="${height}"></svg>
      ${bands.map(b => `<div class="band" style="top:${b.y}px;height:${b.h}px"><h3>${b.name}<small>${b.aim}</small></h3></div>`).join('')}
      ${Object.entries(cards).map(([id, c]) => `<button class="node" id="tech-${id}" data-act="pickTech" data-v="${id}" style="left:${c.x}px;top:${c.y}px;width:${CARD.w}px;height:${CARD.h}px"><img alt="" class="${TECH[id].branch}"><span><b>${esc(TECH[id].name)}</b><small></small></span><em></em><u></u></button>`).join('')}</div>`;
    this.scroller = $('labTree'); this.tree = this.scroller.firstChild; this.lit = this.tree.querySelector('.lit');
    this.nodes = Object.fromEntries(Object.keys(cards).map(id => { const el = $(`tech-${id}`); return [id, { el, img: el.children[0], text: el.querySelector('small'), badge: el.querySelector('em'), bar: el.querySelector('u'), was: '' }]; }));
    this.paths = lines.map((l, i) => ({ ...l, el: $(`line${i}`) }));
    this.tree.style.zoom = ZOOMS[this.zoom];
    this.listen();
  }
  listen() {
    const s = this.scroller;
    let from = null, moved = false;
    s.addEventListener('pointerdown', e => { moved = false; if (e.pointerType === 'mouse' && e.button === 0 && e.offsetX < s.clientWidth) from = { x: e.clientX, y: e.clientY, l: s.scrollLeft, t: s.scrollTop }; });
    addEventListener('pointermove', e => {
      if (!from) return;
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 5) { moved = true; s.classList.add('held'); }
      if (moved) { s.scrollLeft = from.l - e.clientX + from.x; s.scrollTop = from.t - e.clientY + from.y; }
    });
    addEventListener('pointerup', () => { from = null; s.classList.remove('held'); });
    s.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
    s.addEventListener('dblclick', e => { const b = e.target.closest('.node'); if (b && !['active', 'queued', 'known'].includes(this.app.game.techState(b.dataset.v, this.app.game.me))) this.app.act('study', b.dataset.v); });
    const point = id => { if (this.pointed !== id) { this.pointed = id; this.light(); } };
    s.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && !from) point(e.target.closest('.node')?.dataset.v ?? null); });
    s.addEventListener('pointerleave', () => point(null));
    // Pinching a trackpad, or holding Ctrl and scrolling.
    s.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); this.pinch = (this.pinch ?? 0) + e.deltaY; if (Math.abs(this.pinch) > 30) { this.setZoom(this.zoom - Math.sign(this.pinch)); this.pinch = 0; } }, { passive: false });
  }
  // Pictures are taken the first time the tree is opened.
  develop() {
    if (this.developed) return;
    this.developed = true;
    const c = this.map.cards, near = this.picked ? c[this.picked].x : 0;
    for (const id of Object.keys(c).sort((a, b) => Math.abs(c[a].x - near) - Math.abs(c[b].x - near))) picture(id, url => { this.nodes[id].img.src = url; this.pictures ??= {}; this.pictures[id] = url; if (id === this.picked || this.app.game.me.lab.list.includes(id)) this.refresh(); });
  }
  setZoom(n) {
    const s = this.scroller, was = ZOOMS[this.zoom];
    this.zoom = Math.min(ZOOMS.length - 1, Math.max(0, n));
    const k = ZOOMS[this.zoom] / was, x = (s.scrollLeft + s.clientWidth / 2) * k, y = (s.scrollTop + s.clientHeight / 2) * k;
    this.tree.style.zoom = ZOOMS[this.zoom];
    s.scrollLeft = x - s.clientWidth / 2; s.scrollTop = y - s.clientHeight / 2;
  }
  show(id, smooth = true) { // bring one card to the middle
    const c = this.map.cards[id], k = ZOOMS[this.zoom], s = this.scroller;
    s.scrollTo({ left: (c.x + CARD.w / 2) * k - s.clientWidth / 2, top: (c.y + CARD.h / 2) * k - s.clientHeight / 2, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  }
  pick(id, go) { this.picked = id; this.light(); if (go && id) this.show(id); }
  // The way to the card you point at, or have picked, lights up.
  light() {
    const id = this.pointed ?? this.picked, need = id ? behind(id) : new Set(), known = this.app.game.me.tech;
    const way = this.paths.filter(l => id && (l.to === id || need.has(l.to)) && (need.has(l.from)) && !known.includes(l.to));
    this.lit.innerHTML = way.map(l => `<path d="${l.d}"/>`).join('');
    for (const [k, n] of Object.entries(this.nodes)) { n.el.classList.toggle('way', need.has(k) && !known.includes(k)); n.el.classList.toggle('picked', k === this.picked); }
  }

  refresh() {
    const { app, ui } = this, g = app.game, co = g.me, el = $('lab');
    el.hidden = !app.labOpen;
    if (el.hidden) { this.open = false; return; }
    const want = app.wantTech;
    if (want) { this.picked = want; app.wantTech = null; this.open = false; }
    const now = g.projects(co), first = !this.open;
    if (first) {
      this.open = true;
      const open = Object.keys(TECH).filter(id => g.techState(id, co) === 'open').sort((a, b) => TECH[a].year - TECH[b].year);
      const at = want ?? (this.picked && !g.has(this.picked, co) ? this.picked : now[0] ?? open[0] ?? 'engine:atlas');
      if (innerWidth >= 900) this.picked = at;
      this.show(at, false); this.develop(); this.light();
    }
    this.top(g, co, now);
    const line = id => {
      const state = g.techState(id, co), t = TECH[id];
      if (state === 'known') return [state, 'Known', 0, ''];
      const done = Math.floor((co.progress[id] ?? 0) * 100);
      if (state === 'active') return [state, `${done}%, ${time(g.forecast(id, co).years)} left`, done, now.indexOf(id) + 1];
      if (state === 'queued') return [state, 'Waiting its turn', done, co.lab.list.indexOf(id) + 1];
      if (state === 'open') return [state, co.institute === null ? 'Ready to start' : time(g.forecast(id, co).years), done, ''];
      const miss = t.needs.filter(n => !g.has(n, co));
      return [state, `After ${TECH[miss[0]].name.toLowerCase()}${miss.length > 1 ? ` + ${miss.length - 1}` : ''}`, done, ''];
    };
    let changed = false;
    for (const [id, n] of Object.entries(this.nodes)) {
      const [state, text, done, badge] = line(id), key = `${state}|${text}|${done}|${badge}`;
      if (key === n.was) continue;
      if (n.state !== state) { n.el.classList.remove(n.state); n.el.classList.add(state); n.state = state; changed = true; }
      n.was = key; n.text.textContent = text; n.badge.textContent = badge; n.badge.hidden = !badge; n.bar.style.width = `${done}%`;
      n.el.setAttribute('aria-label', `${TECH[id].name}. ${text}`);
    }
    if (changed) {
      for (const l of this.paths) l.el.setAttribute('class', g.has(l.to, co) ? 'done' : g.has(l.from, co) ? 'next' : '');
      this.light();
    }
    this.side(g, co);
  }

  top(g, co, now) {
    const el = $('labTop');
    if (co.institute === null) return this.ui.put(el, `<div class="pitch"><div><h3>Get ahead of the others</h3><p>Nothing new reaches you by itself. Found an institute, give it money every month, and choose your own way through the tree.</p></div><span class="total">${money(COST.institute)}</span><button class="main" data-act="found" ${g.cash < COST.institute ? 'disabled' : ''}>Found the institute</button></div>`);
    const { lab } = co, at = BUDGETS.indexOf(lab.budget), slow = Math.round((1 - TEAMWORK[now.length]) * 100), waiting = lab.list.length - now.length;
    const card = id => {
      const f = g.forecast(id, co), share = g.shareOf(id, co), done = (co.progress[id] ?? 0) * 100, name = esc(TECH[id].name), alone = now.length < 2;
      return `<li><button class="shot ${TECH[id].branch}" data-act="showTech" data-v="${id}" aria-label="Show ${name} in the tree">${this.pictures?.[id] ? `<img src="${this.pictures[id]}" alt="">` : ''}</button><div><h4>${name}</h4><p>${time(f.years)}${f.years < Infinity ? ' left' : ''}</p>
        <div class="bar big"><i style="width:${done.toFixed(0)}%"></i></div><div class="split"><button data-act="share" data-v="${id}|-1" aria-label="Less for ${name}" ${share < 2 || alone ? 'disabled' : ''}>-</button><b>${money(f.month)}</b><button data-act="share" data-v="${id}|1" aria-label="More for ${name}" ${share > 8 || alone ? 'disabled' : ''}>+</button></div></div></li>`;
    };
    this.ui.put(el, `<section class="purse"><div class="budget"><button data-act="budget" data-v="-1" aria-label="Smaller budget" ${at < 1 ? 'disabled' : ''}>-</button><b>${money(lab.budget)}<small>a month</small></b><button data-act="budget" data-v="1" aria-label="Bigger budget" ${at >= BUDGETS.length - 1 ? 'disabled' : ''}>+</button></div>
        <div class="lanes"><span id="lanesName">Projects at once</span><div role="group" aria-labelledby="lanesName">${Array.from({ length: MAX_PROJECTS }, (_, i) => `<button data-act="projects" data-v="${i + 1}" aria-pressed="${lab.lanes === i + 1}">${i + 1}</button>`).join('')}</div></div></section>
      <section class="running"><ul>${now.map(card).join('')}${now.length < lab.lanes ? `<li class="free"><p>${now.length ? 'Room for another project. Pick one from the tree.' : 'Your people have nothing to do. Pick a project from the tree.'}</p></li>` : ''}</ul>
        <p class="note ${lab.stalled ? 'warn' : ''}">${lab.stalled ? 'Work has stopped until there is money.' : `${now.length > 1 && slow ? `Running ${now.length} projects at once slows each by ${slow}%.` : 'Twice the money on one project gives 80% more progress, not double.'}${waiting ? ` ${waiting} more waiting.` : ''}`}</p></section>`);
  }

  side(g, co) {
    const id = this.picked, el = $('labSide');
    el.hidden = !id;
    if (!id) return;
    const t = TECH[id], state = g.techState(id, co), e = id.startsWith('engine:') && ENGINES[id.slice(7)], f = state === 'known' ? null : g.forecast(id, co);
    const missing = [...behind(id)].filter(n => !g.has(n, co)), others = g.companies.filter(c => c.id && g.has(id, c)).map(c => c.name);
    const [key, i] = id.split(':'), made = { rail: RAILS, bridge: BRIDGES, tunnel: TUNNELS, wagon: WAGONS }[key]?.[i];
    const facts = e ? [['Speed', mph(e.speed)], ['Power', `${(e.pull * 1000).toFixed(0)} hp`], ['Price', money(e.cost)]]
      : made ? [['Fastest trains', mph(made.limit)], ...(made.span ? [['Longest', `${made.span} tiles`], ['Price', `${money(made.cost)} a tile`]] : []), ...(made.carry ? [['Coal in each', `${Math.round(20 * made.carry)} t`]] : [])] : [];
    const chip = n => `<button class="chip ${g.has(n, co) ? 'known' : ''}" data-act="showTech" data-v="${n}">${esc(TECH[n].name)}</button>`;
    // What lies further ahead is priced as if it were done in its own time, which is when most of it will be.
    const cost = missing.reduce((n, m) => n + g.forecast(m, co, Math.max(g.day, (TECH[m].year - FIRST_YEAR) * 365)).money, missing.length ? g.forecast(id, co, Math.max(g.day, (t.year - FIRST_YEAR) * 365)).money : f?.money ?? 0), pay = v => (v === Infinity ? 'set a budget first' : `about ${money(Math.round(v / 500) * 500)}`);
    const button = state === 'known' ? '' : co.institute === null ? '<p class="note">Found the institute to begin.</p>'
      : state === 'active' || state === 'queued' ? `<button class="plain" data-act="study" data-v="${id}">${state === 'active' ? 'Stop this work' : 'Take it off the list'}</button>`
      : `<button class="main" data-act="study" data-v="${id}">${missing.length ? `Research this and the ${missing.length > 1 ? `${missing.length} before it` : 'one before it'}` : 'Research this'}</button>`;
    this.ui.put(el, `<button class="shut" data-act="pickTech" data-v="" aria-label="Close">&times;</button><div class="photo ${t.branch}">${this.pictures?.[id] ? `<img src="${this.pictures[id]}" alt="">` : ''}</div>
      <h3>${esc(t.name)}</h3><p class="note">${FIELDS[t.branch].name}, ${t.year <= 1830 ? 'from the beginning' : `around ${t.year}`}</p><p>${esc(t.note ?? '')}.</p>
      ${facts.length ? `<dl class="pairs">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
      ${state === 'known' ? '<p class="have">You have this</p>' : `<dl class="pairs"><dt>${missing.length ? 'Steps before it' : 'Time left'}</dt><dd>${missing.length || time(f.years)}</dd><dt>${missing.length ? 'Cost of the whole way' : 'Still to pay'}</dt><dd>${pay(cost)}</dd></dl>`}
      ${others.length ? `<p class="rival">${esc(others.join(' and '))} already ${others.length > 1 ? 'have' : 'has'} this.</p>` : ''}
      ${button ? `<div class="do">${button}</div>` : ''}
      ${t.needs.length ? `<h4>Needs</h4><div class="chips">${t.needs.map(chip).join('')}</div>` : ''}
      ${uses[id].length ? `<h4>Leads to</h4><div class="chips">${uses[id].map(chip).join('')}</div>` : '<h4>Leads to</h4><p class="note">Nothing further. This is the end of its line.</p>'}`);
  }
}

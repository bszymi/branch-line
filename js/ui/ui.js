// Everything drawn in HTML over the world. The parts below are mixed into one class.
import * as THREE from '../../vendor/three/three.module.js';
import { icon, $, money } from './format.js';
import { ICONS } from './icons.js';
import { Lab } from './lab.js';
import { fallen } from './fallen.js';
import { options } from './options.js';
import { guide } from './guide.js';
import { shop } from './shop.js';
import { labels } from './labels.js';
import { stationPanels } from './panels/station.js';
import { placesPanels } from './panels/places.js';
import { trainsPanels } from './panels/trains.js';
import { companyPanels } from './panels/company.js';
import { menuPanels } from './panels/menu.js';
import { title } from './title.js';
import { minimap } from './minimap.js';

const TOOLS = [['look', 'Look', 'Esc'], ['track', 'Track', 'T'], ['station', 'Station', 'P'], ['signal', 'Signals', 'S'], ['bridge', 'Bridge', 'G'], ['tunnel', 'Tunnel', 'U'], ['clear', 'Clear', 'B'], ['undo', 'Undo', 'Z'], null,
  ['shop', 'Buy train', 'N'], ['trains', 'Trains', 'L'], ['research', 'Research', 'I'], ['companies', 'Rivals', 'C']];
const SPEEDS = [[0, icon('<path d="M8 5v14M16 5v14" stroke-width="3"/>').replace('<svg', '<svg width="18" height="18"'), 'Pause'], [1, '1x', 'Normal speed'], [2, '2x', 'Double speed'], [5, '5x', 'Five times speed'], [10, '10x', 'Ten times speed']];

export class UI {
  constructor(app) {
    this.app = app;
    this.listenMinimap();
    this.labels = new Map();
    this.v = new THREE.Vector3();
    $('tools').innerHTML = TOOLS.map(t => t ? `<button data-act="tool" data-v="${t[0]}" title="${t[1]} (${t[2]})">${ICONS[t[0]]}<span>${t[1]}</span></button>` : '<i></i>').join('');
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
  refresh() {
    const { g, app } = this;
    this.screens();
    if (app.screen) return;
    $('cash').textContent = money(g.cash);
    $('cash').classList.toggle('debt', g.cash < 0);
    const y = g.year, net = y.income - y.running - y.maintenance - y.interest;
    $('trend').textContent = `${net < 0 ? 'losing' : 'earned'} ${money(Math.abs(net))} this year`;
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
  panel() {
    const { app } = this, el = $('panel'), p = app.panel;
    el.hidden = !p || !!app.shopping || app.labOpen;
    if (!p) { el.last = null; return; }
    const out = this[`${p.kind}Panel`]?.(p);
    if (!out) { app.open(null); el.hidden = true; return; }
    el.classList.toggle('wide', p.kind === 'companies' || p.kind === 'money');
    this.put(el, `<header><h2>${out[0]}</h2><button data-act="close" aria-label="Close">&times;</button></header>${out[1]}`);
  }
}
for (const part of [fallen, options, guide, shop, labels, stationPanels, placesPanels, trainsPanels, companyPanels, menuPanels, title, minimap]) Object.assign(UI.prototype, part);

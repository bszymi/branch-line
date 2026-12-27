// Names on the map, placed again for every picture.
import { $, esc, cargoTag, amount } from './format.js';
import { tx, tz } from '../sim/map/grid.js';
import { INDUSTRY } from '../sim/data/index.js';

export const labels = {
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
  },
  float(text, x, y, z) { (this.floats ??= []).push({ text, x, y, z, age: 0, key: `pay${Math.random()}` }); },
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
    for (const t of g.trains) if ((t.stuck || t.jammed) && !t.owner) { const h = view.head(t.id); if (h) at(`x${t.id}`, 'stuck', `Train ${t.number}: ${t.stuck ? 'no route' : 'blocked'}`, h.x, h.y + 0.5, h.z, { act: 'openTrain', v: t.id }); }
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
  },
};

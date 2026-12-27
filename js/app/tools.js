// What each tool shows under the pointer, and what it does when you let go.
import { STATIONS, BRIDGES, TUNNELS } from '../sim/data/index.js';
import { PIECES, groundOf, tx, tz } from '../sim/map/grid.js';
import { money, mph } from '../ui/format.js';
import { LAB, WORKS, HOUSE, ROAD } from '../sim/map/land.js';
import { nearestTown } from '../sim/map/towns.js';

export const tools = {
  setTool(tool) {
    if (tool !== this.tool) this.ui?.tip('');
    this.extending = null;
    this.tool = tool; this.anchor = -1; this.confirm = null;
    if (tool !== 'look') { if (this.panel?.kind === 'route' || innerWidth <= 720) this.panel = null; this.shopping = null; this.labOpen = false; }
    this.canvas.style.cursor = tool === 'look' ? 'grab' : 'crosshair';
    this.preview(); this.ui.refresh();
  },
  // Making a station bigger: choose where on the map, then build once no train is in the way.
  showExtend(id, kind, choice = 0) {
    const plans = this.game.planExtend(id, kind).filter(p => !p.error || p.error === 'Not enough money');
    if (!plans.length) { this.extending = null; return this.preview(); }
    choice %= plans.length;
    this.extending = { id, kind, choice, plan: plans[choice], places: plans.length, waiting: false };
    this.preview();
  },
  tryExtend() {
    const x = this.extending, r = this.game.extendStation(x.id, x.kind, x.choice);
    if (r.wait) { x.waiting = true; return; }
    this.extending = null;
    this.result(r, r.station && (x.kind === 'wider' ? `${r.station.name} has another track` : `${r.station.name} has longer platforms`));
    this.preview();
  },
  size(lanes, length) { // as big as your institute allows, with a word on how to go further
    const most = this.game.co.level.station, next = this.game.best('station') + 1;
    this.full = (lanes > most.lanes || length > most.length) && next < STATIONS.length ? `station:${next}` : null;
    this.lanes = Math.min(most.lanes, Math.max(1, lanes)); this.length = Math.min(most.length, Math.max(2, length));
    this.preview();
  },
  preview(x, y) {
    const { game: g, view, hover: t, panel } = this;
    const marks = [];
    let pieces = null, bad = false, tip = '', rises, look;
    const show = x !== undefined;
    if (this.tool === 'track') {
      if (this.anchor >= 0) marks.push({ tiles: [this.anchor], colour: '#ffc72c', opacity: 0.7 });
      if (t >= 0 && this.anchor >= 0 && t !== this.anchor) {
        const p = g.planTrack(this.anchor, t, this.kind.bridge, this.laying);
        bad = !!p.error; look = BRIDGES[this.kind.bridge].look;
        // Bridges are drawn at their height, tunnels only shaded on the ground.
        const built = p.structures ?? [], over = built.filter(s => s.kind === 'bridge'), under = built.filter(s => s.kind === 'tunnel');
        pieces = [...p.fresh, ...over.flatMap(s => s.fresh)];
        rises = [...p.fresh.map(() => undefined), ...over.flatMap(s => s.ground.map((_, i) => (s.d === PIECES[s.axis][1] ? [s.heights[i], s.heights[i + 1]] : [s.heights[i + 1], s.heights[i]])))];
        for (const s of under) marks.push({ tiles: s.ground, colour: bad ? '#e5383b' : '#26282e', opacity: 0.45, lift: 0.05 });
        const count = (n, one) => (n ? `, ${n} ${one}${n > 1 ? 's' : ''}` : '');
        tip = p.error ? (p.cost ? `${p.error}: ${money(p.cost)}` : p.error) : `${money(p.cost)} for ${p.fresh.length} ${p.fresh.length === 1 ? 'piece' : 'pieces'}${count(over.length, 'bridge')}${count(under.length, 'tunnel')}${p.signals.length ? ` and ${p.signals.length} ${p.signals.length === 1 ? 'signal' : 'signals'}` : ''}`;
        if (p.signals.length) marks.push({ tiles: p.signals.map(s => s[0]), colour: '#ffc72c', opacity: 0.7, lift: 0.05 });
      }
      if (t >= 0) marks.push({ tiles: [t], colour: bad ? '#e5383b' : '#ffffff', opacity: 0.5 });
    } else if (this.tool === 'signal' && t >= 0) {
      if (this.anchor >= 0 && t !== this.anchor) {
        const p = g.planSignals(this.anchor, t);
        bad = !!p.error;
        marks.push({ tiles: p.tiles, colour: bad ? '#e5383b' : '#ffffff', opacity: 0.4 }, { tiles: p.signals.map(s => s[0]), colour: '#ffc72c', opacity: 0.8, lift: 0.05 });
        tip = p.error ?? `${money(p.cost)} for ${p.signals.length} ${p.signals.length === 1 ? 'signal' : 'signals'}`;
      } else {
        const s = g.signalSpot(t), now = s.error ? 0 : g.signal[t * 6 + s.p];
        bad = !!s.error;
        marks.push({ tiles: [t], colour: bad ? '#e5383b' : '#ffc72c', opacity: 0.6 });
        tip = s.error ?? ['Add a signal', 'Turn it round', 'Remove it'][now];
      }
    } else if (this.tool === 'bridge') {
      const show = t >= 0 ? (this.anchor >= 0 ? this.anchor : t) : -1;
      if (this.anchor >= 0 && t >= 0 && t !== this.anchor) {
        const p = g.planBridge(this.anchor, t, this.kind.bridge), along = p.d === PIECES[p.axis][1];
        bad = !!p.error; pieces = p.fresh; look = BRIDGES[this.kind.bridge].look;
        rises = p.ground.map((_, i) => (along ? [p.heights[i], p.heights[i + 1]] : [p.heights[i + 1], p.heights[i]]));
        tip = p.error ?? `${money(p.cost)} for ${p.ground.length} tiles, ${mph(BRIDGES[p.type].limit)}`;
        marks.push({ tiles: p.ground, colour: bad ? '#e5383b' : '#ffffff', opacity: 0.35 });
      }
      if (show >= 0) marks.push({ tiles: [show], colour: '#ffc72c', opacity: 0.6 });
    } else if (this.tool === 'tunnel') {
      for (const s of g.structures) if (s.kind === 'tunnel') marks.push({ tiles: s.tiles.map(u => groundOf(u)), colour: '#26282e', opacity: 0.35 });
      if (t >= 0) {
        const p = this.anchor >= 0 && t !== this.anchor ? g.planUnder(this.anchor, t, this.kind.tunnel) : g.planTunnel(t, this.kind.tunnel);
        const waiting = p.error && !p.cost && this.kind.tunnel >= 0 && (this.anchor < 0 || t === this.anchor); // level ground, where a drag may begin
        bad = !!p.error && !waiting;
        marks.push({ tiles: waiting ? [t] : p.ground, colour: bad ? '#e5383b' : '#ffc72c', opacity: 0.6, lift: 0.05 });
        tip = waiting ? 'Drag from here to go under something' : p.error ?? `${money(p.cost)} for ${p.ground.length} tiles, ${mph(TUNNELS[p.type].limit)}`;
      }
    } else if (this.tool === 'station' && t >= 0) {
      const p = g.planStation(t, this.axis, this.length, this.lanes, this.join);
      bad = !!p.error; pieces = p.error ? p.tiles.map(u => [u, p.axis]) : p.fresh;
      const area = g.areaOf(p.tiles), l = g.linksFor(area), names = o => Object.keys(o).join(', ');
      marks.push({ tiles: [...area], colour: '#ffffff', opacity: 0.42 }, { tiles: p.tiles, colour: bad ? '#e5383b' : '#7b1e2e', opacity: 0.6, lift: 0.05 });
      tip = p.error ?? `${money(p.cost)}${names(l.supply) ? `. Supplies ${names(l.supply)}` : ''}${names(l.accepts) ? `. Wants ${names(l.accepts)}` : ''}${this.lanes > 1 && this.join && p.joined < 2 ? `. ${p.joined ? 'Room to join the tracks at one end only' : 'No room to join the tracks'}` : ''}`;
    } else if (this.extending) {
      const p = this.extending.plan;
      bad = !!p.error; pieces = p.fresh;
      marks.push({ tiles: p.tiles, colour: bad ? '#e5383b' : '#ffc72c', opacity: 0.6, lift: 0.05 });
    } else if (this.tool === 'clear' && t >= 0) {
      marks.push({ tiles: [t], colour: '#e5383b', opacity: 0.55 });
    }
    const chosen = panel?.kind === 'station' ? [g.station(panel.id)] : panel?.kind === 'route' ? this.stops.map(id => g.station(id)) : [];
    for (const s of chosen) if (s) marks.push({ tiles: panel.kind === 'station' ? [...s.area] : s.tiles, colour: panel.kind === 'station' ? '#ffffff' : '#ffc72c', opacity: panel.kind === 'station' ? 0.25 : 0.7 });
    view.mark(marks);
    view.preview(pieces, bad, { rises, look });
    if (show || !tip) this.ui.tip(tip, x, y, bad);
  },
  apply(t) { // a finished click or drag with a building tool
    const g = this.game;
    if (this.tool === 'station') { const r = g.buildStation(t, this.axis, this.length, this.lanes, this.join); this.result(r, r.station && `${r.station.name} is open`); }
    if (this.tool === 'tunnel') {
      if (this.anchor >= 0 && t !== this.anchor) { if (this.result(g.buildUnder(this.anchor, t, this.kind.tunnel))) this.anchor = -1; }
      else if (this.kind.tunnel < 0 || g.planTunnel(t, this.kind.tunnel).cost) { this.result(g.buildTunnel(t, this.kind.tunnel)); this.anchor = -1; } // a hillside: one click is enough
      else this.anchor = t; // level ground: now choose the other end
    }
    if (this.tool === 'signal') { this.result(g.buildSignals(this.anchor >= 0 ? this.anchor : t, t)); this.anchor = -1; }
    if (this.tool === 'bridge') {
      if (this.anchor < 0) this.anchor = t;
      else if (t !== this.anchor && this.result(g.buildBridge(this.anchor, t, this.kind.bridge))) this.anchor = -1;
    }
    if (this.tool === 'track') {
      if (this.anchor < 0) this.anchor = t;
      else if (t !== this.anchor) {
        const ok = this.result(g.buildTrack(this.anchor, t, this.kind.bridge, this.laying));
        if (ok) this.anchor = g.stationAt[t] >= 0 ? -1 : t;
      }
    }
    this.ui.refresh();
  },
  select({ tile: t, train }) {
    const g = this.game, w = g.world;
    if (train !== undefined && this.panel?.kind !== 'route') return this.open({ kind: 'train', id: train });
    if (t < 0) return this.open(null);
    if (g.stationAt[t] >= 0) return this.act('openStation', g.stationAt[t]);
    if (this.panel?.kind === 'route') return;
    if (w.occ[t] === LAB) return this.game.me.institute === t ? this.act('tool', 'research') : this.open({ kind: 'companies' });
    if (w.occ[t] === WORKS) return this.open({ kind: 'works', id: w.industries.find(i => tx(t) >= i.x && tx(t) < i.x + 3 && tz(t) >= i.z && tz(t) < i.z + 3).id });
    if (w.occ[t] === HOUSE || w.occ[t] === ROAD) return this.open({ kind: 'town', id: nearestTown(w, t).id });
    this.open(null);
  },
};

// Ties the game, the 3D view and the interface together, and handles input.
import { Game, TICK } from './sim/game.js';
import { NS, PIECES, tx, tz } from './sim/grid.js';
import { edgePush, leftBy } from './edges.js';
import { picture } from './view/pictures.js';
import { BRIDGES, TUNNELS, ENGINES, BUDGETS, STATIONS, MAX_TRACKS } from './sim/data.js';
import { HOUSE, ROAD, WORKS, LAB, nearestTown } from './sim/world.js';
import { Stage } from './view/stage.js';
import { View } from './view/view.js';
import { thumbnails } from './view/showroom.js';
import { UI, money, mph } from './ui.js';

const SAVE = 'branch-line-save', PREFS = 'branch-line-prefs';
const $ = id => document.getElementById(id);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: play on without saving */ } },
};
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

class App {
  tool = 'look'; speed = 1; axis = NS; length = 3; lanes = 1; join = true; tracks = 1; joinTracks = true; withSignals = true; crossing = 'level'; kind = { bridge: 0, tunnel: 0 }; anchor = -1; hover = -1; panel = null; follow = null; confirm = null;
  shopping = null; labOpen = false; stops = []; lastBuy = { cargo: 'coal', wagons: 4 }; fresh = { year: 1830, rivals: 2 };
  pointers = new Map(); keys = new Set(); left = 0; since = 0; sinceSave = 0; time = 0;

  constructor(saved) {
    const prefs = store.get(PREFS) ?? {};
    this.cycle = prefs.cycle ?? !calm; this.names = prefs.names ?? true; this.edges = prefs.edges ?? true; this.hideGuide = prefs.hideGuide ?? false;
    this.canvas = $('view');
    this.stage = new Stage(this.canvas);
    this.ui = new UI(this);
    let game = null;
    try { game = Game.load(saved ?? store.get(SAVE)); } catch (e) { console.warn('Saved game could not be read', e); }
    this.start(game ?? new Game((Math.random() * 1e9) | 0, this.fresh));
    this.listen();
    this.last = performance.now();
    requestAnimationFrame(t => this.loop(t));
  }
  start(game) {
    this.view?.dispose();
    this.game = game;
    this.view = new View(this.stage, game);
    this.lanes = 1; this.length = 3; this.full = null; this.fallen = null;
    this.anchor = -1; this.follow = null; this.panel = null; this.shopping = null; this.labOpen = false; this.stops = [];
    for (const [k, list] of [['bridge', BRIDGES], ['tunnel', TUNNELS]]) this.kind[k] = Math.min(1, list.filter((_, i) => game.has(`${k}:${i}`)).length - 1);
    const [a, b] = game.world.industries;
    const spot = game.stationsOf().length ? game.centre(game.stationsOf()[0]) : { x: (a.x + b.x) / 2 + 1.5, z: (a.z + b.z) / 2 + 1.5 };
    this.stage.look(spot.x, spot.z, 46);
    this.setTool('look');
  }
  savePrefs() { store.set(PREFS, { cycle: this.cycle, names: this.names, edges: this.edges, hideGuide: this.hideGuide }); }
  save() { store.set(SAVE, this.game.save()); }

  loop(now) {
    requestAnimationFrame(t => this.loop(t));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
  }
  step(dt) {
    this.left += dt * this.speed;
    while (this.left >= TICK) { this.game.tick(); this.left -= TICK; }
    this.events();
    this.moveCamera(dt);
    this.time += dt;
    if (this.cycle) this.stage.hour = (10 + this.time / 12) % 24; else this.stage.hour = 11;
    this.view.frame(dt, this.speed ? this.left : 0, this.speed > 0);
    if (this.follow) { const h = this.view.trainViews.get(this.follow)?.head; h ? this.stage.look(h.x, h.z) : this.follow = null; }
    this.stage.frame(dt, Math.max(0.3, this.view.y(this.stage.now.x, this.stage.now.z)));
    this.ui.drawLabels(dt);
    if (this.shopping) this.ui.room?.frame(dt);
    if ((this.since += dt) > 0.2) { this.since = 0; if (this.extending?.waiting) this.tryExtend(); this.ui.refresh(); }
    if ((this.sinceSave += dt) > 10) { this.sinceSave = 0; this.save(); }
  }
  events() {
    for (const e of this.game.events.splice(0)) {
      if (e.type === 'paid' && e.amount && !e.train.owner) { const c = this.game.centre(e.station); this.ui.float(`+${money(e.amount)}`, c.x, this.view.y(c.x, c.z), c.z); }
      if (e.type === 'reversed') this.view.steamCloud(e.train);
      if (e.type === 'rival') this.ui.toast(`${e.company.name} now runs from ${e.a.name} to ${e.b.name}`);
      if (e.type === 'broken' && !e.train.owner) this.ui.toast(`Train ${e.train.number} has broken down`, true);
      if (e.type === 'opened') this.ui.toast(`${e.works.name} has opened`);
      if (e.type === 'invented' && e.company.id && e.tech.id.startsWith('engine:')) this.ui.toast(`${e.company.name} has built the ${e.tech.name}`);
      if (e.type === 'invented' && !e.company.id) picture(e.tech.id, url => this.ui.toast(`${e.tech.id.startsWith('engine:') ? 'Your institute has built the' : 'Your institute has finished:'} ${e.tech.name}`, false, url));
      if (e.type === 'news') this.ui.toast(e.text, e.bad);
      if (e.type === 'bankrupt') { this.setTool('look'); this.open(null); this.follow = null; this.stops = []; this.speed = 0; this.fallen = e; this.save(); }
      if (e.type === 'year') { const b = this.game.books.at(-2); if (b) this.ui.toast(`${e.year - 1}: earned ${money(b.income)}, spent ${money(b.running + b.maintenance + b.interest)} running the railway`); }
    }
  }
  moveCamera(dt) {
    const k = this.keys, s = 620 * dt, w = this.stage.want;
    const x = (k.has('ArrowLeft') ? s : 0) - (k.has('ArrowRight') ? s : 0), y = (k.has('ArrowUp') ? s : 0) - (k.has('ArrowDown') ? s : 0);
    if (x || y) { this.follow = null; this.stage.pan(x, y); }
    if (k.has('q')) w.yaw -= dt * 1.6;
    if (k.has('e')) w.yaw += dt * 1.6;
    if (k.has('=') || k.has('+')) w.dist *= 1 - dt * 1.4;
    if (k.has('-')) w.dist *= 1 + dt * 1.4;
    this.pushMap(dt);
    // The ground moves under a still mouse, so look again at what it points to.
    const now = this.stage.now, m = this.mouse;
    if (m?.map && this.tool !== 'look' && (!this.drag || this.drag.mode === 'build') && Math.abs(now.x - w.x) + Math.abs(now.z - w.z) + Math.abs(now.yaw - w.yaw) + Math.abs(now.dist - w.dist) > 0.01) {
      const { tile } = this.view.pick(m.x, m.y);
      if (tile !== this.hover) { this.hover = tile; this.preview(m.x, m.y); }
    }
  }
  // Hold the mouse near an edge and the map moves that way. It takes a moment to start,
  // so that crossing the edge on the way to a button does nothing.
  pushMap(dt) {
    const m = this.mouse, busy = !m?.free || !this.edges || this.shopping || this.labOpen || (this.drag && this.drag.mode !== 'build');
    const p = busy ? null : edgePush(m.x, m.y, innerWidth, innerHeight, $('hud').offsetHeight);
    if (!p || (!p.x && !p.y)) { this.pushed = 0; return; }
    if (m.gone !== undefined && (m.gone += dt) > 4) { this.mouse = null; return; } // it is busy elsewhere
    this.pushed = (this.pushed ?? 0) + dt;
    const v = 800 * dt * Math.min(1, Math.max(0, (this.pushed - 0.12) / 0.25));
    if (!v) return;
    this.follow = null;
    this.stage.pan(-p.x * v, -p.y * v);
  }

  // ---- Tools and panels ----
  setTool(tool) {
    if (tool !== this.tool) this.ui?.tip('');
    this.extending = null;
    this.tool = tool; this.anchor = -1; this.confirm = null;
    if (tool !== 'look') { if (this.panel?.kind === 'route' || innerWidth <= 720) this.panel = null; this.shopping = null; this.labOpen = false; }
    this.canvas.style.cursor = tool === 'look' ? 'grab' : 'crosshair';
    this.preview(); this.ui.refresh();
  }
  // Making a station bigger: choose where on the map, then build once no train is in the way.
  showExtend(id, kind, choice = 0) {
    const plans = this.game.planExtend(id, kind).filter(p => !p.error || p.error === 'Not enough money');
    if (!plans.length) { this.extending = null; return this.preview(); }
    choice %= plans.length;
    this.extending = { id, kind, choice, plan: plans[choice], places: plans.length, waiting: false };
    this.preview();
  }
  tryExtend() {
    const x = this.extending, r = this.game.extendStation(x.id, x.kind, x.choice);
    if (r.wait) { x.waiting = true; return; }
    this.extending = null;
    this.result(r, r.station && (x.kind === 'wider' ? `${r.station.name} has another track` : `${r.station.name} has longer platforms`));
    this.preview();
  }
  size(lanes, length) { // as big as your institute allows, with a word on how to go further
    const most = this.game.co.level.station, next = this.game.best('station') + 1;
    this.full = (lanes > most.lanes || length > most.length) && next < STATIONS.length ? `station:${next}` : null;
    this.lanes = Math.min(most.lanes, Math.max(1, lanes)); this.length = Math.min(most.length, Math.max(2, length));
    this.preview();
  }
  get laying() { return { lanes: this.tracks, join: this.joinTracks, signals: this.withSignals, cross: this.crossing }; }
  shop(spec) {
    const g = this.game, all = g.forSale();
    this.panel = null; this.labOpen = false;
    this.shopping = spec ?? { ...this.lastBuy, loco: all.at(-1), gen: g.best('wagon') };
  }
  open(panel) {
    this.shopping = null; this.labOpen = false;
    this.panel = panel; this.confirm = null; this.extending = null;
    $('panel').scrollTop = 0;
    this.preview();
  }
  result(r, good) { r.error ? this.ui.toast(r.error, true) : good && this.ui.toast(good); return !r.error; }

  act(name, v, el) {
    const g = this.game, n = Number(v), keep = this.confirm;
    this.confirm = null;
    const actions = {
      tool: () => {
        if (v === 'undo') { const r = g.undo(); this.anchor = -1; this.result(r, r.refund && `Undone, ${money(r.refund)} returned`); return this.preview(); }
        if (v === 'shop') { this.setTool('look'); return this.shop(); }
        if (v === 'research') { const was = this.labOpen; this.setTool('look'); this.open(null); this.labOpen = !was; return; }
        if (v === 'trains' || v === 'companies') { if (this.panel?.kind !== v) this.setTool('look'); return this.open(this.panel?.kind === v ? null : { kind: v }); }
        this.setTool(v);
      },
      speed: () => { this.speed = n; },
      turnMap: () => { if (!this.held) this.stage.want.yaw += n * Math.PI / 4; },
      zoom: () => { if (!this.held) this.stage.want.dist *= n > 0 ? 1.35 : 1 / 1.35; },
      money: () => this.open(this.panel?.kind === 'money' ? null : { kind: 'money' }),
      menu: () => this.open(this.panel?.kind === 'menu' ? null : { kind: 'menu' }),
      close: () => this.open(null),
      closeShop: () => { this.shopping = null; },
      closeLab: () => { this.labOpen = false; },
      budget: () => { const i = BUDGETS.indexOf(g.me.lab.budget) + n; g.setBudget(BUDGETS[Math.min(BUDGETS.length - 1, Math.max(0, i))]); },
      share: () => { const [id, d] = v.split('|'); g.setShare(id, g.shareOf(id) + Number(d)); },
      tracks: () => { this.tracks = Math.min(MAX_TRACKS, Math.max(1, this.tracks + n)); this.preview(); },
      joinTracks: () => { this.joinTracks = !this.joinTracks; this.preview(); },
      crossing: () => { this.crossing = v; this.preview(); },
      withSignals: () => { this.withSignals = !this.withSignals; this.preview(); },
      fare: () => { const [k, f] = v.split(':'); g.me.fares[k] = Number(f); },
      care: () => { const [c, id] = v.split(':'); g.setCare(c, Number(id)); },
      bridgeKind: () => { this.kind.bridge = n; this.preview(); },
      tunnelKind: () => { this.kind.tunnel = n; this.preview(); },
      lanes: () => { this.size(this.lanes + n, this.length); },
      join: () => { this.join = !this.join; this.preview(); },
      cancel: () => { this.anchor = -1; this.preview(); },
      length: () => { this.size(this.lanes, this.length + n); },
      turn: () => { this.axis ^= 1; this.preview(); },
      goto: () => { this.follow = null; this.stage.look(tx(n) + 0.5, tz(n) + 0.5, 24); },
      hideGuide: () => { this.hideGuide = true; this.savePrefs(); },
      showGuide: () => { this.hideGuide = false; this.savePrefs(); this.open(null); },
      openStation: () => (this.panel?.kind === 'route' ? this.addStop(n) : this.open({ kind: 'station', id: n })),
      openTrain: () => this.open({ kind: 'train', id: n }),
      follow: () => { this.follow = this.follow === n ? null : n; if (this.follow) this.stage.want.dist = Math.min(this.stage.want.dist, 15); },
      full: () => { g.train(n).fullLoad = el.checked; },
      sell: () => { if (keep !== `sell${n}`) { this.confirm = `sell${n}`; return; } const r = g.sellTrain(n); if (this.result(r, `Sold for ${money(r.price)}`)) this.open(null); },
      recall: () => { const r = g.recallTrain(n); this.result(r, r.later ? 'It will leave the line at its next stop' : ''); },
      editRoute: () => { this.setTool('look'); this.stops = [...(g.train(n).orders.length ? g.train(n).orders : g.train(n).lastOrders ?? [])].filter(id => g.station(id)); this.open({ kind: 'route', id: n }); },
      saveRoute: () => { const r = g.setRoute(n, this.stops); if (this.result(r, `Train ${g.train(n).number} is on its way`)) { this.open({ kind: 'train', id: n }); if (!this.speed) this.speed = 1; } },
      upgrade: () => { const t = g.train(n); this.shop({ loco: t.loco, cargo: t.cargo, wagons: t.wagons, gen: g.best('wagon'), refit: n }); },
      found: () => { const r = g.foundInstitute(); if (this.result(r, 'The institute is open')) { this.stage.look(tx(r.tile) + 0.5, tz(r.tile) + 0.5, 20); this.labOpen = true; } },
      study: () => { const r = g.research(v); this.result(r); if (r.added?.length > 1) this.ui.toast(`${r.added.length} projects added to the list`); },
      extend: () => { const [id, kind] = v.split('|'), c = g.centre(g.station(Number(id))); this.setTool('look'); this.follow = null; this.stage.look(c.x, c.z, Math.min(this.stage.want.dist, 22)); this.showExtend(Number(id), kind); },
      nextExtend: () => { const x = this.extending; this.showExtend(x.id, x.kind, x.choice + 1); },
      doExtend: () => this.tryExtend(),
      stopExtend: () => { this.extending = null; this.preview(); },
      seeTech: () => { this.setTool('look'); this.shopping = null; this.open(null); this.wantTech = v; this.labOpen = true; },
      pickTech: () => this.ui.labs.pick(v || null),
      showTech: () => this.ui.labs.pick(v, true),
      treeZoom: () => this.ui.labs.setZoom(this.ui.labs.zoom + n),
      startYear: () => { this.fresh.year = n; },
      startRivals: () => { this.fresh.rivals = n; },
      addStop: () => this.addStop(n),
      dropStop: () => { this.stops.splice(n, 1); this.stops = this.stops.filter((s, i, a) => s !== a[i - 1]); this.preview(); },
      pickCargo: () => { this.shopping.cargo = v; },
      pickEngine: () => { this.shopping.loco = v; },
      pickGen: () => { this.shopping.gen = n; },
      wagons: () => { this.shopping.wagons = Math.min(10, Math.max(1, this.shopping.wagons + n)); },
      purchase: () => {
        const { refit, ...spec } = this.shopping;
        if (refit) {
          const r = g.refitTrain(refit, spec);
          if (this.result(r, r.later ? 'It will be upgraded at its next stop' : 'Upgraded')) this.open({ kind: 'train', id: refit });
          return;
        }
        const r = g.buyTrain(spec);
        if (!this.result(r)) return;
        this.lastBuy = { cargo: spec.cargo, wagons: spec.wagons };
        this.stops = [];
        this.open({ kind: g.stationsOf().length > 1 ? 'route' : 'train', id: r.train.id });
        this.ui.toast(`Train ${r.train.number} is in the yard`);
      },
      borrow: () => this.result(g.borrow()),
      repay: () => this.result(g.repay()),
      newMap: () => { if (keep !== 'newMap') { this.confirm = 'newMap'; return; } this.hideGuide = false; this.start(new Game((Math.random() * 1e9) | 0, this.fresh)); this.save(); },
      carryOn: () => { this.fallen = null; this.hideGuide = false; this.savePrefs(); },
      freshMap: () => { this.confirm = 'newMap'; this.fallen = null; this.act('newMap'); },
      cycle: () => { this.cycle = el.checked; this.time = 0; this.savePrefs(); },
      names: () => { this.names = el.checked; this.savePrefs(); },
      edges: () => { this.edges = el.checked; this.savePrefs(); },
    };
    actions[name]?.();
    this.ui.refresh();
  }
  addStop(id) {
    const s = this.stops;
    if (this.game.station(id).owner) this.ui.toast('That station belongs to another company', true);
    else if (s.at(-1) !== id) s.push(id);
    this.preview();
    this.ui.refresh();
  }

  // ---- What the pointer would do ----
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
      for (const s of g.structures) if (s.kind === 'tunnel') marks.push({ tiles: s.tiles.map(u => u % 4096), colour: '#26282e', opacity: 0.35 });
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
  }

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
  }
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
  }

  // ---- Input ----
  listen() {
    const c = this.canvas, ps = this.pointers;
    const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pickAt = (x, y) => { const p = this.view.pick(x, y); this.hover = p.tile; return p; };

    c.addEventListener('pointerdown', e => {
      c.setPointerCapture(e.pointerId);
      document.activeElement?.blur?.();
      const [x, y] = pos(e);
      ps.set(e.pointerId, { x, y });
      if (ps.size === 2) { this.drag = { mode: 'pinch' }; this.preview(); return; }
      if (ps.size > 2) return;
      let mode = 'build';
      if (e.button === 2) mode = 'orbit';
      else if (e.button === 1 || e.shiftKey || this.tool === 'look') mode = 'pan';
      this.drag = { mode, x, y, moved: false, touch: e.pointerType === 'touch', button: e.button };
      if (mode === 'build') {
        const { tile } = pickAt(x, y);
        if (['track', 'bridge', 'tunnel', 'signal'].includes(this.tool) && this.anchor < 0 && tile >= 0) {
          const no = this.tool === 'track' && this.game.planTrack(tile, tile, this.kind.bridge).blocked;
          if (no) { this.ui.toast('Start the line on open ground or at a station', true); this.drag = null; this.preview(x, y); return; }
          this.anchor = tile; this.drag.fresh = true;
        }
        if (this.tool === 'clear') this.wipe(tile, true);
        this.preview(x, y);
      }
    });
    c.addEventListener('pointermove', e => {
      const [x, y] = pos(e), p = ps.get(e.pointerId), d = this.drag;
      if (!p) { if (this.tool !== 'look' && e.pointerType !== 'touch') { const before = this.hover; pickAt(x, y); if (before !== this.hover) this.preview(x, y); else if (!$('tip').hidden) this.ui.tip($('tip').textContent, x, y, $('tip').className === 'bad'); } return; }
      const dx = x - p.x, dy = y - p.y;
      if (d.mode === 'pinch' && ps.size >= 2) {
        const [a, b] = [...ps.values()], was = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(a.y - b.y, a.x - b.x);
        p.x = x; p.y = y;
        const w = this.stage.want;
        w.dist *= was / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
        let turn = Math.atan2(a.y - b.y, a.x - b.x) - ang;
        if (Math.abs(turn) > Math.PI) turn = 0;
        w.yaw += turn;
        this.follow = null;
        this.stage.pan(dx / 2, dy / 2);
        return;
      }
      p.x = x; p.y = y;
      if (Math.hypot(x - d.x, y - d.y) > 5) d.moved = true;
      if (!d.moved) return;
      if (d.mode === 'pan') { this.follow = null; c.style.cursor = 'grabbing'; this.stage.pan(dx, dy); }
      if (d.mode === 'orbit') { this.stage.want.yaw -= dx * 0.006; this.stage.want.pitch += dy * 0.005; }
      if (d.mode === 'build') {
        const before = this.hover;
        pickAt(x, y);
        if (this.tool === 'clear' && before !== this.hover) this.wipe(this.hover);
        if (before !== this.hover) this.preview(x, y);
      }
    });
    const end = (e, cancelled) => {
      if (!ps.delete(e.pointerId)) return;
      const d = this.drag, [x, y] = pos(e);
      if (d?.mode === 'pinch') { if (!ps.size) { this.drag = null; } return; }
      this.drag = null;
      c.style.cursor = this.tool === 'look' ? 'grab' : 'crosshair';
      if (cancelled || !d) return;
      if (d.mode === 'orbit' && !d.moved) { this.anchor >= 0 ? this.anchor = -1 : this.setTool('look'); this.preview(); }
      if (d.mode === 'pan' && !d.moved && d.button === 0) this.select(pickAt(x, y));
      if (d.mode === 'build' && this.hover >= 0) {
        if (['track', 'bridge', 'tunnel'].includes(this.tool) && this.anchor === this.hover && !d.fresh) this.anchor = -1;
        else if (this.tool !== 'clear') this.apply(this.hover);
        this.preview(x, y);
        if (d.touch) setTimeout(() => this.ui.tip(''), 1500);
      }
    };
    c.addEventListener('pointerup', e => end(e));
    c.addEventListener('pointercancel', e => end(e, true));
    // free: over the map, an empty part of the top bar, or right at the rim, but not over a button or a panel.
    addEventListener('pointermove', e => {
      const map = e.target === c, bar = e.target.closest?.('#hud') && !e.target.closest('button');
      const { clientX: x, clientY: y } = e, rim = Math.min(x, y, innerWidth - 1 - x, innerHeight - 1 - y) < 8;
      this.mouse = e.pointerType === 'mouse' ? { x, y, map, free: map || !!bar || rim } : null;
    }, true);
    document.documentElement.addEventListener('pointerleave', e => { this.mouse = e.pointerType === 'mouse' ? { ...leftBy(e.clientX, e.clientY, innerWidth, innerHeight), map: false, free: true, gone: 0 } : null; });
    addEventListener('blur', () => { this.mouse = null; });
    c.addEventListener('pointerleave', () => { if (!ps.size) { this.hover = -1; this.preview(); this.ui.tip(''); } });
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('wheel', e => {
      e.preventDefault();
      const w = this.stage.want, k = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0035));
      const next = Math.min(130, Math.max(6, w.dist * k)), [x, y] = pos(e);
      if (!this.follow && next < w.dist) { // zoom towards the pointer
        const f = 1 - next / w.dist, p = this.stage.ray(x, y).ray, t = -(p.origin.y - this.stage.now.y) / p.direction.y;
        if (t > 0) { w.x += (p.origin.x + p.direction.x * t - this.stage.now.x) * f; w.z += (p.origin.z + p.direction.z * t - this.stage.now.z) * f; }
      }
      w.dist = next;
    }, { passive: false });

    // Hold a turn or zoom button to keep going; a quick press moves one step.
    let wait = 0, key = null;
    const letGo = () => { clearTimeout(wait); if (key) this.keys.delete(key); key = null; };
    $('compass').addEventListener('pointerdown', e => {
      const b = e.target.closest('button');
      if (!b) return;
      this.held = false;
      wait = setTimeout(() => { this.held = true; key = { 'turnMap-1': 'q', turnMap1: 'e', 'zoom-1': '+', zoom1: '-' }[b.dataset.act + b.dataset.v]; this.keys.add(key); }, 260);
    });
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { letGo(); setTimeout(() => { this.held = false; }); });
    addEventListener('blur', letGo);
    addEventListener('keydown', e => {
      if (this.fallen || e.target.matches?.('input')) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (e.metaKey || e.ctrlKey) { if (k === 'z') { e.preventDefault(); this.act('tool', 'undo'); } return; }
      if (k === ' ') { if (e.target.closest?.('button')) return; e.preventDefault(); this.act('speed', this.speed ? 0 : this.lastSpeed ?? 1); return; }
      if (k.startsWith('Arrow') || 'qe=+-'.includes(k)) { this.keys.add(k); if (k.startsWith('Arrow')) e.preventDefault(); return; }
      if (e.repeat) return;
      const map = { t: 'track', p: 'station', g: 'bridge', u: 'tunnel', s: 'signal', b: 'clear', z: 'undo', n: 'shop', l: 'trains', i: 'research', c: 'companies' };
      if (map[k]) this.act('tool', map[k]);
      if (k === 'r') this.act('turn');
      if (k in { 1: 1, 2: 1, 3: 1, 4: 1 }) { this.lastSpeed = [1, 2, 5, 10][k - 1]; this.act('speed', this.lastSpeed); }
      if (k === 'Escape') { if (this.shopping) this.act('closeShop'); else if (this.labOpen) this.act('closeLab'); else if (this.extending) this.act('stopExtend'); else if (this.anchor >= 0) this.act('cancel'); else if (this.tool !== 'look') this.setTool('look'); else this.act('close'); }
    });
    addEventListener('keyup', e => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
  }
  wipe(t, first) {
    if (t < 0) return;
    const r = this.game.bulldoze(t);
    if (r.error && first) this.ui.toast(r.error, true);
    this.ui.refresh();
  }
}

function boot(data) {
  try {
    const app = window.branchLine = new App(data?.save);
    window.claude?.hot?.snapshot?.(() => ({ save: app.game.save() }));
    app.ui.refresh();
    $('splash').remove();
  } catch (e) {
    console.error(e);
    $('splashText').textContent = 'The 3D view could not start. This game needs a browser with WebGL turned on.';
  }
}
const hot = window.claude?.hot;
hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});

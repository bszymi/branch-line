// Every button in the interface names one of these.
import { $, money } from '../ui/format.js';
import { BUDGETS, MAX_TRACKS, mapSettings } from '../sim/data/index.js';
import { tx, tz } from '../sim/map/grid.js';

export const actions = {
  shop(spec) {
    const g = this.game, all = g.forSale();
    this.panel = null; this.labOpen = false;
    this.shopping = spec ?? { ...this.lastBuy, loco: all.at(-1), gen: g.best('wagon') };
  },
  open(panel) {
    this.shopping = null; this.labOpen = false;
    this.panel = panel; this.confirm = null; this.extending = null;
    $('panel').scrollTop = 0;
    this.preview();
  },
  result(r, good) { r.error ? this.ui.toast(r.error, true) : good && this.ui.toast(good); return !r.error; },
  act(name, v, el) {
    const g = this.game, n = Number(v), keep = this.confirm;
    this.confirm = null;
    const table = {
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
      play: () => this.play(),
      choose: () => { this.save(); this.open(null); this.fallen = null; this.fromTitle = this.screen === 'title'; this.screen = 'new'; },
      back: () => { this.screen = this.fromTitle ? 'title' : null; },
      begin: () => { if (this.fresh.map.size < 192) return this.begin(); $('waiting').hidden = false; setTimeout(() => { this.begin(); $('waiting').hidden = true; }, 60); }, // the large ones take a second or two
      reroll: () => { this.fresh.seed = (Math.random() * 1e9) | 0; },
      mapChoice: () => { const [key, to] = v.split(':'); this.fresh.map = mapSettings({ ...this.fresh.map, [key]: to }); },
      toTitle: () => { this.save(); this.open(null); this.setTool('look'); this.screen = 'title'; },
      quality: () => { this.stage.setQuality(v); this.savePrefs(); },
      smallMap: () => { this.smallMap = el.checked; this.savePrefs(); },
      seasons: () => { this.seasons = el.checked; this.savePrefs(); },
      carryOn: () => { this.fallen = null; this.hideGuide = false; this.savePrefs(); },
      freshMap: () => this.act('choose'),
      cycle: () => { this.cycle = el.checked; this.time = 0; this.savePrefs(); },
      names: () => { this.names = el.checked; this.savePrefs(); },
      edges: () => { this.edges = el.checked; this.savePrefs(); },
    };
    if (Object.hasOwn(table, name)) table[name]();
    this.ui.refresh();
  },
  addStop(id) {
    const s = this.stops;
    if (this.game.station(id).owner) this.ui.toast('That station belongs to another company', true);
    else if (s.at(-1) !== id) s.push(id);
    this.preview();
    this.ui.refresh();
  },
};

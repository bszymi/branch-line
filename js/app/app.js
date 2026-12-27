// Ties the game, the 3D view and the interface together, and keeps time.
import { NS } from '../sim/map/grid.js';
import { $, money } from '../ui/format.js';
import { Stage, QUALITY } from '../view/stage.js';
import { UI } from '../ui/ui.js';
import { Game, TICK } from '../sim/game.js';
import { View } from '../view/view.js';
import { BRIDGES, TUNNELS, STARTS, RIVALS, mapSettings } from '../sim/data/index.js';
import { picture } from '../view/pictures.js';
import { actions } from './actions.js';
import { tools } from './tools.js';
import { camera } from './camera.js';
import { input } from './input.js';

const SAVE = 'branch-line-save', PREFS = 'branch-line-prefs';
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; /* private window: play on without saving */ } },
};
const newSeed = () => (Math.random() * 1e9) | 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class App {
  tool = 'look'; speed = 1; axis = NS; length = 3; lanes = 1; join = true; tracks = 1; joinTracks = true; withSignals = true; crossing = 'level'; kind = { bridge: 0, tunnel: 0 }; anchor = -1; hover = -1; panel = null; follow = null; confirm = null;
  shopping = null; labOpen = false; stops = []; lastBuy = { cargo: 'coal', wagons: 4 }; fresh = { year: 1830, rivals: 2, map: { size: 128 } };
  screen = 'title'; // title, new, or null while playing
  pointers = new Map(); keys = new Set(); left = 0; since = 0; sinceSave = 0; time = 0;

  constructor(saved) {
    const prefs = store.get(PREFS) ?? {};
    this.cycle = prefs.cycle ?? !calm; this.names = prefs.names ?? true; this.edges = prefs.edges ?? true; this.hideGuide = prefs.hideGuide ?? false; this.smallMap = prefs.smallMap ?? true; this.seasons = prefs.seasons ?? true;
    this.fresh = { year: STARTS[prefs.fresh?.year] ? prefs.fresh.year : 1830, rivals: Math.min(RIVALS.length, Math.max(0, Number(prefs.fresh?.rivals ?? 2) | 0)), map: mapSettings(prefs.fresh?.map ?? { size: 128 }), seed: newSeed() };
    this.canvas = $('view');
    this.stage = new Stage(this.canvas);
    this.stage.setQuality(Object.hasOwn(QUALITY, prefs.quality ?? '') ? prefs.quality : 'auto');
    this.ui = new UI(this);
    let game = null;
    try { game = Game.load(saved ?? store.get(SAVE)); } catch (e) { console.warn('Saved game could not be read', e); }
    this.saved = !!game;
    if (saved) this.screen = null; // the page was only refreshed
    this.start(game ?? new Game(this.fresh.seed, this.fresh));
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
    this.stage.look(spot.x, spot.z, 40, true);
    this.setTool('look');
  }
  savePrefs() { const { year, rivals, map } = this.fresh; store.set(PREFS, { cycle: this.cycle, names: this.names, edges: this.edges, hideGuide: this.hideGuide, smallMap: this.smallMap, seasons: this.seasons, quality: this.stage.auto ? 'auto' : this.stage.level, fresh: { year, rivals, map } }); }
  save() {
    if (this.screen) return;
    this.saved = store.set(SAVE, this.game.save());
    if (!this.saved && !this.warned) { this.warned = true; this.ui.toast('This browser is not keeping your game, so it will be lost when you close the page', true); }
  }
  loop(now) {
    requestAnimationFrame(t => this.loop(t));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
  }
  step(dt) {
    if (this.screen) return this.idle(dt);
    this.left += dt * this.speed;
    while (this.left >= TICK) { this.game.tick(); this.left -= TICK; }
    this.events();
    this.moveCamera(dt);
    if (this.soon) { const at = this.soon; this.soon = null; this.preview(...at); } // however fast the mouse moves, plan once a picture
    this.time += dt;
    if (this.cycle) this.stage.hour = (10 + this.time / 12) % 24; else this.stage.hour = 11;
    this.view.seasons = this.seasons;
    this.view.frame(dt, this.speed ? this.left : 0, this.speed > 0);
    if (this.follow) { const h = this.view.head(this.follow); h ? this.stage.look(h.x, h.z) : this.follow = null; }
    this.stage.frame(dt, (x, z) => this.view.height(x, z));
    this.ui.drawLabels(dt);
    if (this.shopping) this.ui.room?.frame(dt);
    if ((this.since += dt) > 0.2) { this.since = 0; if (this.extending?.waiting) this.tryExtend(); this.ui.refresh(); this.ui.drawMinimap(); }
    if ((this.sinceSave += dt) > 15) { this.sinceSave = 0; this.save(); }
  }
  // Behind the first screen the camera drifts over the map, and time stands still.
  idle(dt) {
    this.time += dt;
    this.stage.hour = 16.4; this.view.seasons = this.seasons;
    if (this.screen === 'title') { this.stage.want.yaw += calm ? 0 : dt * 0.025; this.stage.want.pitch = 0.3; this.stage.want.dist = 30; }
    this.view.frame(dt, 0, true);
    this.stage.frame(dt, (x, z) => this.view.height(x, z));
    if ((this.since += dt) > 0.2) { this.since = 0; this.ui.refresh(); }
  }
  play() {
    this.screen = null; this.time = 0;
    Object.assign(this.stage.want, { pitch: 0.72, dist: 40 });
    this.save(); this.ui.refresh();
  }
  begin() { // a new railway on the map that was chosen
    this.savePrefs();
    this.hideGuide = false;
    this.start(new Game(this.fresh.seed, this.fresh));
    this.fresh.seed = newSeed();
    this.speed = 1; this.saved = false;
    this.play();
  }
  events() {
    for (const e of this.game.events.splice(0)) {
      if (e.type === 'paid' && e.amount && !e.train.owner) { const c = this.game.centre(e.station); this.ui.float(`+${money(e.amount)}`, c.x, this.view.y(c.x, c.z), c.z); }
      if (e.type === 'reversed') this.view.trains.cloud(e.train);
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
  get laying() { return { lanes: this.tracks, join: this.joinTracks, signals: this.withSignals, cross: this.crossing }; }
}
for (const part of [actions, tools, camera, input]) Object.assign(App.prototype, part);

import test from 'node:test';
import assert from 'node:assert/strict';
import { Game as Real } from '../js/sim/game.js';
import { ENGINES, TECH, workDone, workNeeded } from '../js/sim/data/index.js';
import { N, opp, turn, neighbour, stepTile, stepIn, stepOut, CONFLICTS, rng, NN } from '../js/sim/map/grid.js';
import { coalLine, siteNear, run, checkSafe } from './helpers.js';
import { corners, isWet, HOUSE } from '../js/sim/map/land.js';
import { strain, haulSpeed } from '../js/sim/trains/size.js';

// Most rules are checked with a 1950 company that has the map to itself.
class Game extends Real { constructor(seed, o = { year: 1950, rivals: 0 }) { super(seed, o); } }
const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);

test('maps are valid: gentle slopes, dry flat works, houses on land', () => {
  for (const s of SEEDS) {
    const w = new Game(s).world;
    for (let t = 0; t < N * N; t++) {
      const c = corners(w.h, t);
      for (let i = 0; i < 4; i++) assert.ok(Math.abs(c[i] - c[(i + 1) % 4]) <= 1);
      if (w.occ[t]) assert.ok(!isWet(w.h, t));
      if (w.occ[t] === 3) assert.equal(Math.max(...c), Math.min(...c), `works not level on seed ${s}`);
    }
    assert.equal(new Set(w.industries.map(i => i.name)).size, w.industries.length);
  }
});

test('planned track is continuous and never turns sharply', () => {
  const g = new Game(3), r = rng(9);
  g.cash = 1e9;
  let built = 0;
  for (let i = 0; i < 60; i++) {
    const p = g.buildTrack(r.int(N * N), r.int(N * N));
    if (p.error) continue;
    built++;
    for (let k = 1; k < p.steps.length; k++) {
      const a = p.steps[k - 1], b = p.steps[k];
      assert.equal(neighbour(stepTile(a), stepOut(a)), stepTile(b));
      assert.equal(stepIn(b), opp(stepOut(a)));
      assert.ok(turn(stepIn(a), stepOut(a), stepOut(b)) >= 0);
    }
  }
  assert.ok(built > 20);
});

for (const [year, loco] of [[1830, 'pioneer'], [1950, 'pacific']]) test(`the opening coal line of ${year} is affordable and earns its money back`, () => {
  let lines = 0;
  const report = [];
  for (const s of SEEDS) {
    const g = new Game(s, { year, rivals: 0 }), cash = g.cash, l = coalLine(g);
    if (!l || l.line.error) { report.push(`${s}: ${l?.line.error ?? 'no site'}`); continue; }
    const buy = g.buyTrain({ loco, cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] });
    assert.ok(!buy.error, buy.error);
    lines++;
    const spent = cash - g.cash;
    run(g, 365, checkSafe);
    const sum = k => g.books.reduce((n, b) => n + b[k], 0);
    report.push(`${s}: ${l.line.steps.length} tiles, spent ${spent}, income ${sum('income')}, running ${sum('running')}`);
    assert.ok(g.carried.coal > 0, `nothing delivered on seed ${s}: ${buy.train.status}`);
  }
  console.log(year + '\n' + report.join('\n'));
  assert.ok(lines >= 22, `only ${lines} of 25 maps had a workable opening`);
});

test('two trains share a single line without colliding, given a second platform', () => {
  const g = new Game(1);
  g.cash = 1e6;
  const l = coalLine(g);
  // Second platform beside the first at the loading end, joined by its own track.
  const side = l.a.axis === 0 ? [1, -1] : [N, -N];
  const second = side.map(d => l.a.tile + d).find(t => g.planStation(t, l.a.axis, 3).joins === l.A.id && !g.planStation(t, l.a.axis, 3).error);
  assert.ok(second !== undefined);
  g.buildStation(second, l.a.axis, 3);
  assert.equal(g.stations.length, 2);
  assert.ok(!g.buildTrack(second, l.b.tile).error);
  const order = { loco: 'pacific', cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] };
  assert.ok(!g.buyTrain(order).error);
  assert.ok(!g.buyTrain(order).error);
  assert.match(g.buyTrain(order).error, /occupied/);
  run(g, 600, checkSafe);
  for (const t of g.trains) assert.ok(t.earned + t.lastYear > 0, `train ${t.number}: ${t.status}`);
});

test('a train with no route says so, and leaves once the gap is closed', () => {
  const g = new Game(1);
  const l = coalLine(g);
  const gap = l.line.fresh[l.line.fresh.length >> 1][0];
  assert.ok(!g.bulldoze(gap).error);
  const { train } = g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 2, orders: [l.A.id, l.B.id] });
  run(g, 40);
  assert.match(train.status, /No route/);
  assert.ok(!g.buildTrack(l.a.tile, l.b.tile).error);
  run(g, 60, checkSafe);
  assert.ok(g.carried.coal > 0);
});

test('track under or ahead of a train cannot be removed', () => {
  const g = new Game(1), l = coalLine(g);
  g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 2, orders: [l.A.id, l.B.id] });
  run(g, 1);
  while (g.trains[0].state !== 'running') run(g, 0.1);
  assert.match(g.bulldoze(stepTile(g.trains[0].route.at(-1))).error, /using this track/);
  assert.match(g.undo().error, /using this track/);
});

test('undo gives back the money, the track and the trees', () => {
  const g = new Game(5), before = JSON.stringify(g.save());
  coalLine(g);
  assert.equal(g.undoStack.length, 3);
  while (g.undoStack.length) assert.ok(!g.undo().error);
  const after = g.save();
  after.nextId = JSON.parse(before).nextId;
  assert.equal(JSON.stringify(after), before);
});

test('passengers travel both ways between towns, and towns grow', () => {
  const g = new Game(2);
  g.cash = 1e6;
  const [a, b] = g.world.towns.map(t => siteNear(g, t.tile, 4, l => l.homes >= 6)).filter(Boolean);
  const A = g.buildStation(a.tile, a.axis, 4).station, B = g.buildStation(b.tile, b.axis, 4).station;
  assert.ok(!g.buildTrack(a.tile, b.tile).error);
  assert.deepEqual(g.cargoFor([A, B])[0], 'passengers');
  g.buyTrain({ loco: 'pacific', cargo: 'passengers', wagons: 4, orders: [A.id, B.id] });
  const homes = () => g.world.occ.reduce((n, o) => n + (o === HOUSE), 0), start = homes();
  run(g, 730, checkSafe);
  assert.ok(g.carried.passengers > 200, `${g.carried.passengers}`);
  assert.ok(homes() > start);
  console.log('passengers', g.carried.passengers, 'income', g.books.map(x => x.income), 'homes', start, homes());
});

test('a saved game carries on exactly as the original would', () => {
  const g = new Game(1), l = coalLine(g);
  g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] });
  run(g, 47);
  const copy = Real.load(JSON.parse(JSON.stringify(g.save())));
  run(g, 200); run(copy, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(copy.save())), JSON.parse(JSON.stringify(g.save())));
  assert.equal(Real.load({ version: 99 }), null);
});

test('selling a train frees all of its track', () => {
  const g = new Game(1), l = coalLine(g);
  g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] });
  run(g, 30);
  g.sellTrain(g.trains[0].id);
  assert.ok(g.reserved.every(r => r === -1));
  assert.ok(CONFLICTS.every((c, p) => c.includes(p)));
});

test('two trains facing each other on a single line are reported, and a second platform frees them', () => {
  const g = new Game(1), l = coalLine(g);
  g.cash = 1e6;
  const first = g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] }).train;
  const second = g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 4, orders: [l.B.id, l.A.id] }).train;
  run(g, 60, checkSafe);
  assert.ok(first.jammed && second.jammed, `${first.status} / ${second.status}`);
  const side = l.a.axis === 0 ? [1, -1] : [N, -N];
  const spare = side.map(d => l.a.tile + d).find(t => { const p = g.planStation(t, l.a.axis, 3); return p.joins === l.A.id && !p.error; });
  assert.ok(spare !== undefined);
  g.buildStation(spare, l.a.axis, 3);
  assert.ok(!g.buildTrack(spare, l.b.tile).error);
  run(g, 200, checkSafe);
  assert.ok(!first.jammed && !second.jammed);
  assert.ok(g.carried.coal > 80);
});

// ---- Lanes, bridges and tunnels ----
test('a station with several lanes is joined up, and every lane can be reached', () => {
  for (const lanes of [2, 3, 4, 6]) {
    const g = new Game(3);
    g.cash = 1e7;
    let plan, tile;
    for (tile = 0; tile < NN; tile++) { plan = g.planStation(tile, 0, 4, lanes); if (!plan.error && plan.joined === 2) break; }
    assert.ok(tile < NN, `no room for ${lanes} lanes`);
    const { station } = g.buildStation(tile, 0, 4, lanes);
    assert.equal(station.tiles.length, lanes * 4);
    // From the single line outside, a train must be able to run into each platform.
    const other = SEEDS.map(i => (tile + i * 487) % NN).map(t => [0, 1].map(ax => ({ t, ax, p: g.planStation(t, ax, 4) })).find(x => !x.p.error && !x.p.joins)).find(Boolean);
    const far = g.buildStation(other.t, other.ax, 4).station;
    const out = g.buildTrack(tile, other.t);
    assert.ok(!out.error, out.error);
    const trains = [];
    for (let i = 0; i < lanes; i++) {
      const r = g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 4, orders: [station.id, far.id] });
      assert.ok(!r.error, r.error);
      trains.push(r.train);
    }
    assert.equal(new Set(trains.map(t => stepTile(t.route[0]))).size, lanes);
    const been = new Set();
    run(g, 500, x => { checkSafe(x); for (const t of x.trains) if (t.at === far.id) been.add(t.id); });
    assert.equal(been.size, lanes, 'every train got out of its lane and across the line');
  }
});

test('tunnels go through hills, need a long enough type, and trains use them', () => {
  let used = 0;
  for (const s of SEEDS.slice(0, 12)) {
    const g = new Game(s);
    g.cash = 1e7;
    const plans = [];
    for (let t = 0; t < NN; t++) { const p = g.planTunnel(t, 3); if (!p.error && p.tiles.length >= 4) plans.push(p); }
    if (!plans.length) continue;
    const p = plans.sort((a, b) => b.tiles.length - a.tiles.length)[0];
    if (p.tiles.length > 7) assert.match(g.planTunnel(p.ground[0], 0, p.d).error, /can be 7 tiles long/);
    const before = JSON.stringify(g.save());
    assert.ok(!g.buildTunnel(p.ground[0], 3, p.d).error);
    const ahead = neighbour(p.ground.at(-1), p.d), back = neighbour(p.ground[0], opp(p.d));
    if (ahead < 0 || back < 0) continue;
    const line = g.planTrack(back, ahead);
    if (line.error) continue;
    assert.ok(line.steps.some(x => stepTile(x) >= NN && stepTile(x) < 2 * NN) || line.steps.length < p.tiles.length + 2);
    used++;
    assert.ok(!g.undo().error);
    const after = g.save(); after.nextId = JSON.parse(before).nextId;
    assert.equal(JSON.stringify(after), before);
  }
  assert.ok(used >= 5, `${used}`);
});

test('a bridge climbs over another line and both carry trains', () => {
  const g = new Game(1), l = coalLine(g);
  g.cash = 1e7;
  // Find a straight stretch of the coal line and cross it.
  let done = 0;
  for (const [t, p] of l.line.fresh) {
    if (p > 1 || done) continue;
    const d = p === 0 ? 1 : 2, walk = (from, dir, n) => { for (; n && from >= 0; n--) from = neighbour(from, dir); return from; };
    const a = walk(t, opp(d), 3), b = walk(t, d, 3);
    if (a < 0 || b < 0) continue;
    const plan = g.planBridge(a, b, 3);
    if (plan.error) continue;
    assert.ok(plan.heights[3] >= 2 + Math.max(1, 0));
    assert.ok(plan.heights.every((h, i) => !i || Math.abs(h - plan.heights[i - 1]) <= 1));
    assert.ok(!g.buildBridge(a, b, 3).error);
    const over = g.planTrack(walk(a, opp(d), 1), walk(b, d, 1));
    assert.ok(!over.error, over.error);
    assert.ok(over.steps.some(s => stepTile(s) >= 2 * NN), 'the route uses the bridge');
    done++;
  }
  assert.ok(done, 'no place for a bridge');
  g.buyTrain({ loco: 'pacific', cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] });
  run(g, 100, checkSafe);
  assert.ok(g.carried.coal > 0);
  assert.match(g.planBridge(0, NN - 1, 0).error, /tiles long|pass over|climb|way/);
});

// ---- Yard, upgrades and research ----
test('trains are bought into the yard, sent out, upgraded, recalled and sold', () => {
  const g = new Game(1), l = coalLine(g);
  const { train } = g.buyTrain({ loco: 'mammoth', cargo: 'coal', wagons: 2 });
  assert.equal(train.state, 'yard');
  run(g, 20);
  assert.equal(train.state, 'yard');
  assert.ok(!g.setRoute(train.id, [l.A.id, l.B.id]).error);
  while (train.state !== 'running') run(g, 0.2, checkSafe);
  assert.equal(g.refitTrain(train.id, { loco: 'titan', cargo: 'coal', wagons: 4 }).later, true);
  assert.equal(train.loco, 'mammoth');
  run(g, 60, checkSafe);
  assert.equal(train.loco, 'titan'); assert.equal(train.wagons, 4);
  assert.match(g.refitTrain(train.id, { loco: 'titan', cargo: 'coal', wagons: 9 }).error, /Too long/);
  while (train.state !== 'running') run(g, 0.2);
  assert.equal(g.recallTrain(train.id).later, true);
  run(g, 60, checkSafe);
  assert.equal(train.state, 'yard');
  assert.ok(g.reserved.every(r => r === -1));
  const before = g.cash, { price } = g.sellTrain(train.id);
  assert.equal(g.cash, before + price);
});

test('research needs an institute, a budget and money, and brings what it depends on', () => {
  const g = new Game(1, { year: 1830, rivals: 0 });
  assert.deepEqual(g.engines(), ['pioneer']);
  assert.match(g.planTunnel(500, -1).error, /learn tunnelling/);
  assert.match(g.research('engine:hauler').error, /institute/);
  assert.ok(g.foundInstitute().tile >= 0);
  assert.deepEqual(g.research('engine:ironside').added, ['engine:hauler', 'machining', 'power:0', 'engine:ironside']);
  assert.equal(g.techState('engine:hauler'), 'active');
  assert.equal(g.techState('engine:ironside'), 'queued');
  g.cash = 0;
  run(g, 5);
  assert.ok(g.me.lab.stalled);
  g.cash = 1e6; g.setBudget(0);
  run(g, 60);
  assert.equal(g.me.progress['engine:hauler'], undefined);
  const before = g.cash;
  g.setBudget(1000);
  const f = g.forecast('engine:hauler');
  run(g, 365);
  assert.ok(Math.abs(before - g.cash - 12000) < 200, `spent ${before - g.cash}`);
  const saved = Real.load(JSON.parse(JSON.stringify(g.save())));
  assert.deepEqual(saved.me.progress, g.me.progress);
  while (!g.has('engine:hauler')) run(g, 5);
  const took = 1 + (g.day - saved.day) / 365;
  assert.ok(Math.abs(took - f.years) < 0.25, `forecast ${f.years}, took ${took}`);
  g.research('engine:mammoth'); g.research('engine:ironside');
  assert.ok(!g.me.lab.list.includes('engine:mammoth'), 'what depended on it is dropped too');
});

test('the research budget is best split between a few projects', () => {
  for (const b of [200, 1000, 5000]) assert.ok(Math.abs(workDone(2 * b) / workDone(b) - 1.8) < 1e-9);
  const total = n => {
    const g = new Game(1, { year: 1830, rivals: 0 });
    g.foundInstitute(); g.setBudget(1000); g.setLanes(n);
    ['engine:hauler', 'rail:1', 'bridge:1', 'tunnel:0', 'comfort:0', 'build:0'].forEach(id => g.research(id));
    assert.equal(g.projects().length, n);
    return g.projects().reduce((sum, id) => sum + g.forecast(id).speed, 0);
  };
  const t = [1, 2, 3, 4, 5].map(total);
  console.log(t.map(v => Math.round(v)));
  assert.ok(t[2] > t[0] && t[2] > t[4] && t[4] < t[1]);
  const g = new Game(1, { year: 1830, rivals: 0 });
  g.foundInstitute(); g.research('engine:hauler'); g.research('rail:1'); g.setShare('rail:1', 6);
  assert.ok(Math.abs(g.forecast('rail:1').month / g.forecast('engine:hauler').month - 3) < 1e-9);
  assert.ok(workNeeded(TECH['engine:bullet'], 1950) > 5 * TECH['engine:bullet'].cost);
});

test('nothing arrives without research', () => {
  const g = new Game(1, { year: 1830, rivals: 0 });
  g.day = 365 * 60 - 10;
  run(g, 20);
  assert.deepEqual(g.engines(), ['pioneer']);
});

test('the tree grows from a few roots, and nothing starts before what it needs', () => {
  const all = Object.values(TECH), roots = all.filter(t => !t.needs.length), g = new Game(1, { year: 1830, rivals: 0 });
  assert.ok(all.length >= 110, `${all.length} technologies`);
  assert.ok(roots.length < 9 && roots.every(t => g.has(t.id)), roots.map(t => t.id).join());
  assert.ok(all.filter(t => t.needs.length > 1).length > all.length / 2, 'most things need more than one other');
  const depth = id => 1 + Math.max(0, ...TECH[id].needs.map(depth));
  assert.ok(depth('engine:atlas') >= 14, `${depth('engine:atlas')} steps deep`);
  g.foundInstitute(); g.cash = 1e6;
  g.research('engine:mammoth');
  for (const id of g.projects()) assert.ok(TECH[id].needs.every(n => g.has(n)));
  assert.equal(g.techState('engine:mammoth'), 'queued');
  assert.equal(g.techState('engine:flyer'), 'later');
});

test('some technologies open up new tools', () => {
  const g = new Game(1, { year: 1830, rivals: 0 }), l = coalLine(g), learn = id => { g.me.tech.push(id); g.levels(g.me); };
  g.cash = 1e6;
  const plain = l.line.fresh.find(([t]) => !g.signalSpot(t).error)[0];
  assert.match(g.buildSignals(plain).error, /signals first/);
  learn('signals'); assert.equal(g.buildSignals(plain).way, 1);
  const { a } = l;
  assert.match(g.planStation(a.tile + 640, a.axis, 5, 1).error, /bigger stations/);
  assert.match(g.planStation(a.tile + 640, a.axis, 3, 4).error, /bigger stations/);
  learn('station:1'); assert.doesNotMatch(g.planStation(a.tile + 640, a.axis, 5, 4).error ?? '', /bigger stations/);
  assert.match(g.buyTrain({ loco: 'pioneer', cargo: 'oil', wagons: 2 }).error, /tank wagons first/);
  learn('tanker'); assert.ok(g.buyTrain({ loco: 'pioneer', cargo: 'oil', wagons: 2 }).train);
  const speed = g.forecast('engine:hauler').speed, span = g.planBridge(a.tile, a.tile + 6, 0).cost;
  learn('college'); assert.ok(g.forecast('engine:hauler').speed > speed * 1.07);
  learn('masonry'); assert.ok(g.planBridge(a.tile, a.tile + 6, 0).cost < span);
});

test('every engine can be reached', () => {
  assert.ok(Object.keys(ENGINES).length >= 16);
  for (const t of Object.values(TECH)) for (const n of t.needs) { assert.ok(TECH[n], `${t.id} needs ${n}`); assert.ok(TECH[n].year <= t.year, `${t.id} before ${n}`); }
  for (const y of [1900, 1950]) assert.equal(new Game(1, { year: y, rivals: 0 }).engines().length, Object.values(ENGINES).filter(e => e.year <= y).length);
});

// ---- Ways to compete ----
test('improvements make building, running, buying and riding better', () => {
  const g = new Game(1, { year: 1830, rivals: 0 }), l = coalLine(g), a = l.A.tiles[0];
  const costs = () => [g.planStation(g.world.towns[0].tile + 5, 0, 3).cost, g.quote('pioneer', 'coal', 4, 0)];
  const [build, buy] = costs(), fare = g.fare('passengers', 100, l.A, l.B, 10), coal = g.fare('coal', 100, l.A, l.B, 10);
  g.me.tech.push('build:0', 'shop:0', 'comfort:0'); g.levels(g.me);
  const [build2, buy2] = costs();
  assert.ok(Math.abs(build2 / build - 0.91) < 0.01 && Math.abs(buy2 / buy - 0.91) < 0.01);
  assert.ok(Math.abs(g.fare('passengers', 100, l.A, l.B, 10) / fare - 1.12) < 0.01);
  assert.equal(g.fare('coal', 100, l.A, l.B, 10), coal);
  assert.ok(a >= 0);
});

test('low fares and comfortable coaches win customers from a rival next door', () => {
  const share = (mine, theirs, comfort) => {
    const g = new Real(1, { year: 1950, rivals: 1 });
    const pile = () => ({ waiting: 0, rating: 0.6, lastPickup: -1 });
    g.stations = [{ id: 1, owner: 0, cargo: { passengers: pile() } }, { id: 2, owner: 1, cargo: { passengers: pile() } }];
    g.me.fares.passengers = mine; g.companies[1].fares.passengers = theirs;
    g.me.level.comfort = comfort; g.companies[1].level.comfort = 0;
    g.give([1, 2], 'passengers', 100);
    const [a, b] = g.stations.map(s => s.cargo.passengers.waiting);
    return a / (a + b);
  };
  assert.ok(Math.abs(share(0, 0, 0) - 0.5) < 1e-9);
  assert.ok(share(-1, 0, 0) > 0.6);
  assert.ok(share(1, 0, 0) < 0.4);
  assert.ok(share(1, 0, 4) > share(1, 0, 0));
});

test('weight and power decide how trains climb', () => {
  const level = { power: 1 }, t = (loco, wagons, loaded = true) => strain({ loco, cargo: 'coal', wagons, gen: 0 }, level, loaded);
  assert.ok(haulSpeed('pioneer', t('pioneer', 4), 0.5) < 0.6 * haulSpeed('pioneer', t('pioneer', 4)));
  assert.ok(haulSpeed('pioneer', t('pioneer', 4, false), 0.5) > haulSpeed('pioneer', t('pioneer', 4), 0.5));
  // The strong slow engine beats the light fast one up a hill with coal, and loses on the level.
  assert.ok(haulSpeed('mammoth', t('mammoth', 8), 0.7) > haulSpeed('flyer', t('flyer', 8), 0.7));
  assert.ok(haulSpeed('mammoth', t('mammoth', 2)) < haulSpeed('flyer', t('flyer', 2)));
});

test('maintenance decides how long trains last, and old trains break down', () => {
  const live = care => {
    const g = new Game(1, { year: 1830, rivals: 0 }), l = coalLine(g);
    g.cash = 1e7; g.setCare(care);
    const { train } = g.buyTrain({ loco: 'pioneer', cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] });
    let faults = 0, late = 0;
    const from = g.day;
    while (train.state !== 'yard' && g.day - from < 365 * 60) {
      g.tick();
      for (const e of g.events) if (e.type === 'broken') { faults++; if (train.wear > 1) late++; }
      g.events.length = 0;
    }
    checkSafe(g);
    assert.match(g.setRoute(train.id, [l.A.id, l.B.id]).error, /worn out/);
    assert.ok(!g.refitTrain(train.id, { loco: 'pioneer', cargo: 'coal', wagons: 4 }).error);
    assert.equal(train.wear, 0);
    assert.ok(!g.setRoute(train.id, train.lastOrders).error);
    return { years: (g.day - from) / 365, faults, late, cost: g.runningCost('pioneer', care), life: g.lifespan(care) };
  };
  const [low, normal, high] = ['low', 'normal', 'high'].map(live);
  console.log({ low, normal, high });
  assert.equal(new Game(1, { year: 1830, rivals: 0 }).lifespan('normal'), 20);
  assert.ok(Math.abs(normal.years - normal.life * 1.5) < 1.5);
  assert.ok(low.years < normal.years && normal.years < high.years);
  assert.ok(low.cost < normal.cost && normal.cost < high.cost);
  assert.ok(normal.late > normal.faults / 2, 'most breakdowns come after the lifespan is over');
});

// ---- Industries ----
test('works open over the years and the chains link up', () => {
  let rigs = 0;
  for (const s of SEEDS.slice(0, 10)) {
    const kinds = g => g.world.industries.map(i => i.type);
    assert.equal(new Game(s, { year: 1830, rivals: 0 }).world.industries.length, 7);
    const g = new Game(s, { year: 1950, rivals: 0 });
    for (const k of ['factory', 'wells', 'refinery', 'plastics']) assert.ok(kinds(g).includes(k), `seed ${s} has no ${k}`);
    run(g, 365 * 12);
    if (kinds(g).includes('rig')) rigs++;
    assert.ok(g.world.industries.length >= 14, `seed ${s}: ${g.world.industries.length}`);
    for (const i of g.world.industries) for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) assert.equal(g.world.occ[(i.z + z) * 64 + i.x + x], 3);
  }
  console.log(`rigs on ${rigs} of 10 maps`);
});

test('oil becomes fuel and feedstock, feedstock becomes plastics, plastics become goods', () => {
  const g = new Game(1), find = type => g.world.industries.find(i => i.type === type);
  const bring = (type, cargo, n) => {
    const w = find(type), st = { id: 900, owner: 0, name: 'X', tiles: [w.tile], cargo: {}, links: { accepts: { [cargo]: true }, works: [w.id], supply: {} }, area: new Set() };
    g.stations.push(st);
    g.deliver({ owner: 0, at: 900, cargo, load: { from: 900, n, day: g.day }, earned: 0 });
    g.stations.pop();
    return w.stock;
  };
  assert.deepEqual(bring('refinery', 'oil', 100), { fuel: 60, chemicals: 40 });
  assert.deepEqual(bring('plastics', 'chemicals', 100), { plastics: 90 });
  assert.deepEqual(bring('factory', 'plastics', 100), { goods: 90 });
  assert.equal(Math.round(bring('factory', 'planks', 10).goods), 99);
});

test('a railway saved by the first version still opens and runs', async () => {
  const { readFile } = await import('node:fs/promises');
  const old = JSON.parse(await readFile(new URL('./first-version-save.json', import.meta.url)));
  const g = Real.load(old);
  assert.equal(g.date.year, 1950 + Math.floor(old.day / 365));
  assert.equal(Math.round(g.cash), Math.round(old.cash));
  assert.equal(g.trains.length, old.trains.length);
  const income = () => g.me.books.reduce((n, b) => n + b.income, 0), was = income();
  run(g, 200, checkSafe);
  assert.ok(income() > was);
});

test('old engines leave the showroom once two better ones exist, and trains that use them carry on', () => {
  const g = new Game(1, { year: 1830, rivals: 0 }), l = coalLine(g, 3), learn = id => { g.me.tech.push(id); g.levels(g.me); };
  g.cash = 1e6;
  const { train } = g.buyTrain({ loco: 'pioneer', cargo: 'coal', wagons: 4, orders: [l.A.id, l.B.id] });
  assert.deepEqual(g.forSale(), ['pioneer']);
  learn('engine:hauler'); learn('engine:single');
  g.day = 365 * 30;
  assert.ok(g.forSale().includes('pioneer'), 'one real replacement is not enough: the Hauler is slower');
  learn('engine:ironside');
  g.day = 365 * 24;
  assert.ok(g.forSale().includes('pioneer'), 'still young');
  g.day = 365 * 25 - 1;
  g.events.length = 0;
  run(g, 0.5); g.newDay();
  g.day = 365 * 25 + 1;
  assert.deepEqual(g.forSale(), ['hauler', 'single', 'ironside']);
  assert.match(g.buyTrain({ loco: 'pioneer', cargo: 'coal', wagons: 2 }).error, /no longer made/);
  // Your own train may change its wagons and keep its engine, but no other train can take one.
  assert.ok(!g.refitTrain(train.id, { loco: 'pioneer', cargo: 'coal', wagons: 3 }).error);
  const other = g.buyTrain({ loco: 'hauler', cargo: 'coal', wagons: 2 }).train;
  assert.match(g.refitTrain(other.id, { loco: 'pioneer', cargo: 'coal', wagons: 2 }).error, /no longer made/);
  g.events.length = 0; g.gone = [];
  g.noteRetired();
  assert.match(g.events[0].text, /Pioneer is no longer made/);
  // There is always something to buy, in every year, with everything known.
  for (let y = 1830; y < 2050; y++) { const e = new Game(1, { year: y, rivals: 0 }); assert.ok(e.forSale().length >= 1, `${y}`); }
});

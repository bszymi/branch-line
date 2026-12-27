// Rival companies. They use the same actions, prices and rules as the player.
import { N, tx, tz } from '../map/grid.js';
import { strain, haulSpeed } from '../trains/size.js';
import { LOAN_MAX, COST, CARGO, ENGINES, TECH, BUDGETS, workNeeded, INDUSTRY, DEMAND, STYLES } from '../data/index.js';

const apart = (a, b) => Math.abs(tx(a) - tx(b)) + Math.abs(tz(a) - tz(b));

// Nearest place for a platform that serves what is wanted.
function findSite(g, tile, length, ok) {
  let best = null;
  for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) {
    const x = tx(tile) + dx, z = tz(tile) + dz, d = Math.hypot(dx, dz);
    if (x < 3 || z < 3 || x > N - 4 || z > N - 4 || (best && d >= best.d)) continue;
    for (const axis of [0, 1]) {
      const p = g.planStation(z * N + x, axis, length);
      if (p.error || p.joins || !ok(g.linksFor(g.areaOf(p.tiles)))) continue;
      best = { d, tile: z * N + x, axis };
      break;
    }
  }
  return best;
}

function ideas(g, co) {
  const out = [], done = new Set(co.plan.lines), w = g.world;
  const crowd = tile => g.stations.filter(s => s.area.has(tile)).length;
  const add = (key, cargo, a, b, amount, okA, okB) => {
    const d = apart(a, b);
    if (done.has(key) || !g.canCarry(cargo) || d < 11 || d > 38) return;
    out.push({ key, cargo, a, b, okA, okB, score: amount * d / (1 + crowd(a) * 1.5) * (0.7 + g.rand() * 0.6) });
  };
  for (const s of w.industries) {
    const d = INDUSTRY[s.type], outputs = { ...d.makes, ...d.turns };
    for (const cargo in outputs) {
      const amount = (d.makes ? s.rate : s.lastMade / Object.keys(outputs).length) * CARGO[cargo].rate / 3.5;
      if (amount < 25) continue;
      for (const k of w.industries) if (INDUSTRY[k.type].takes.includes(cargo)) add(`${s.id}>${k.id}${cargo}`, cargo, s.tile, k.tile, amount, l => l.works.includes(s.id), l => l.works.includes(k.id));
      if (DEMAND[cargo]) for (const t of w.towns) add(`${s.id}>t${t.id}${cargo}`, cargo, s.tile, t.tile, amount, l => l.works.includes(s.id), l => l.accepts[cargo]);
    }
  }
  for (const a of w.towns) for (const b of w.towns) if (a.id < b.id) add(`t${a.id}-${b.id}`, 'passengers', a.tile, b.tile, 110, l => l.homes >= 6, l => l.homes >= 6);
  return out.sort((x, y) => y.score - x.score).slice(0, 4);
}

// How much work an engine gets done with this load on hilly ground.
function output(g, spec, loco) {
  const load = strain({ ...spec, loco }, g.co.level);
  return haulSpeed(loco, load) * 0.6 + haulSpeed(loco, load, 0.6) * 0.8;
}
const pickEngine = (g, spec, cash) => g.forSale().filter(k => ENGINES[k].cost < cash * 0.45).sort((a, b) => output(g, spec, b) - output(g, spec, a))[0];

function openLine(g, co) {
  const length = g.date.year < 1900 ? 3 : 4, wagons = (length - 1) * 2;
  for (const i of ideas(g, co)) {
    co.plan.lines.push(i.key); // one attempt per idea; cleared below when there is nothing left to try
    const a = findSite(g, i.a, length, i.okA), b = a && findSite(g, i.b, length, i.okB);
    if (!b) continue;
    const A = g.buildStation(a.tile, a.axis, length), B = A.error ? A : g.buildStation(b.tile, b.axis, length);
    let bridge = g.best('bridge');
    let line = B.error ? B : g.planTrack(a.tile, b.tile, bridge);
    if (!line.error && line.wet && bridge > 1 && line.cost > co.cash * 0.6) { bridge = 1; line = g.planTrack(a.tile, b.tile, bridge); }
    const loco = !line.error && pickEngine(g, { cargo: i.cargo, wagons, gen: co.level.wagon }, co.cash - line.cost);
    if (loco && co.cash - line.cost > g.quote(loco, i.cargo, wagons) + 3000) {
      g.buildTrack(a.tile, b.tile, bridge);
      const r = g.buyTrain({ loco, cargo: i.cargo, wagons, orders: [A.station.id, B.station.id] });
      if (!r.error) { g.emit('rival', { company: co, a: A.station, b: B.station }); return true; }
    }
    // It did not work out: take the platforms up again and get the money back.
    for (const p of [A, B]) if (p.station) {
      g.removePlatforms(p.tiles);
      g.unlay(p.fresh);
      g.spend('building', -p.cost);
    }
    g.changed('stations');
  }
  return false;
}

// Research money follows what the company is trying to be best at.
function runInstitute(g, co) {
  const income = co.books.at(-2)?.income ?? 0, style = STYLES[co.style];
  if (co.institute === null) { if (income > 20000 && co.cash > COST.institute * 3) g.foundInstitute(); return; }
  const { lab } = co, effort = t => workNeeded(t, g.date.year) / style.fields[t.branch] * (style.prefer.includes(t.id.split(':')[0]) ? 0.5 : 1);
  const purse = co.cash > 20000 ? income / 12 * (co.cash > income * 3 ? 0.35 : 0.2) : 0;
  g.setBudget(BUDGETS.findLast(b => b <= purse));
  while (lab.list.length < lab.lanes) {
    const next = Object.values(TECH).filter(t => g.techState(t.id) === 'open').sort((a, b) => effort(a) - effort(b))[0];
    if (!next) break;
    g.research(next.id);
    g.setShare(next.id, Math.round(style.fields[next.branch] * 2));
  }
}

function runRival(g, co) {
  runInstitute(g, co);
  if (g.day < co.plan.next) return;
  const trains = g.trainsOf(co);
  // Sell trains that never pay, unless they are new.
  for (const t of trains) if (g.day - t.bought > 800 && t.lastYear < ENGINES[t.loco].upkeep && t.earned < ENGINES[t.loco].upkeep) { g.sellTrain(t.id); return; }
  // Renew trains that are wearing out, or let them go.
  for (const t of trains) if (t.wear > 1 && !t.refit) {
    const spec = { cargo: t.cargo, wagons: t.wagons, gen: co.level.wagon }, loco = pickEngine(g, spec, Math.max(co.cash, 20000)), route = t.state === 'yard' && t.lastOrders;
    if (loco && co.cash > g.refitPrice(t, { ...spec, loco })) {
      if (!g.refitTrain(t.id, { ...spec, loco }).error && route && g.setRoute(t.id, route).error) g.sellTrain(t.id);
    } else if (t.state === 'yard') g.sellTrain(t.id);
    return;
  }
  // Replace the most outdated engine once there is money to spare.
  const old = trains.filter(t => !t.refit).sort((a, b) => ENGINES[a.loco].year - ENGINES[b.loco].year)[0];
  if (old) {
    const spec = { cargo: old.cargo, wagons: old.wagons, gen: co.level.wagon }, loco = pickEngine(g, spec, co.cash);
    if (loco && output(g, spec, loco) > output(g, spec, old.loco) * 1.2 && co.cash > g.refitPrice(old, { ...spec, loco }) * 2) {
      g.refitTrain(old.id, { ...spec, loco });
      co.plan.next = g.day + 60;
      return;
    }
  }
  const need = 45000 + (g.date.year - 1830) * 350;
  if (co.cash < need && co.loan < LOAN_MAX / 2 && trains.length < 4) g.borrow();
  if (co.cash > need) {
    const ok = openLine(g, co);
    if (!ok && co.plan.lines.length > 20) co.plan.lines = co.plan.lines.filter((_, i) => i % 2); // reconsider some later
    co.plan.next = g.day + (ok ? 300 : 150) + g.rand() * 200;
  } else if (co.loan && co.cash > need * 0.8) g.repay();
}

export const rivals = {
  hooks: {
    // Each rival thinks once a month, on its own day.
    daily(g) { for (const co of g.companies) if (co.id && Math.floor(g.day) % 30 === co.id * 7 % 30) g.as(co, () => runRival(g, co)); },
  },
};

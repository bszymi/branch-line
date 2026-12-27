// The showroom: choosing an engine and its wagons.
import { $, mph, esc, money, cargoTag, plural } from './format.js';
import { thumbnails, Showroom } from '../view/showroom.js';
import { ENGINES, WAGONS, RAILS, CARGO, NEEDED_FOR, TECH, wagonPrice, wagonCarries } from '../sim/data/index.js';
import { strain, haulSpeed, lengthOf } from '../sim/trains/size.js';

export const shop = {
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
      <div class="row"><span class="stepper"><button data-act="wagons" data-v="-1" aria-label="Fewer wagons" ${b.wagons < 2 ? 'disabled' : ''}>-</button><b>${b.wagons}</b><button data-act="wagons" data-v="1" aria-label="More wagons" ${b.wagons >= 10 ? 'disabled' : ''}>+</button></span><span class="grow">${plural(b.wagons, CARGO[b.cargo].wagon).replace(/^\d+ /, '')} at ${money(wagonPrice(b.cargo, b.gen))}<br><small>Carries ${b.wagons * wagonCarries(b.cargo, b.gen)}${CARGO[b.cargo].unit}. Needs platforms ${Math.ceil(lengthOf(b))} tiles long.</small></span></div>
      ${gens.length > 1 ? `<div class="tabs" role="group" aria-label="Wagon type">${gens.map(i => `<button data-act="pickGen" data-v="${i}" aria-pressed="${i === b.gen}">${WAGONS[i].name.replace(' wagons', '')}</button>`).join('')}</div>` : ''}
      <div class="row pay"><span class="total grow">${money(price)}${tr ? `<small>after ${money(g.worth(tr))} for the old train</small>` : ''}</span><button class="main" data-act="purchase" ${price > g.cash ? 'disabled' : ''}>${tr ? 'Upgrade' : 'Buy train'}</button></div>${price > g.cash ? '<p class="warn">Not enough money.</p>' : ''}</div>`);
  },
};

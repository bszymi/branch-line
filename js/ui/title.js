// The first screen, and choosing a new map.
import { MAP_CHOICES, STARTS, RIVALS, mapSettings } from '../sim/data/index.js';
import { generate } from '../sim/map/generate.js';
import { N, setSize } from '../sim/map/grid.js';
import { $, money, plural } from './format.js';
import { paintLand, paintPlaces } from './mapimage.js';

const HINTS = { size: { 64: 'A few towns', 128: 'Room for a real network', 192: 'A whole region', 256: 'For very long games' } };

export const title = {
  screens() {
    const { app, g } = this, now = app.screen;
    $('game').dataset.screen = now ?? 'play';
    $('title').hidden = now !== 'title'; $('fresh').hidden = now !== 'new';
    if (now === 'title') this.put($('title'), `<h1>Branch Line</h1><p>Build a railway, from the first steam engine to high speed.</p><div>
      ${app.saved ? `<button class="main" data-act="play">Continue<small>${g.date.text}, ${money(g.cash)}</small></button><button class="ghost" data-act="choose">New game</button>`
        : '<button class="main" data-act="play">Play<small>Start in 1830 on this map</small></button><button class="ghost" data-act="choose">Choose a map</button>'}</div>`);
    if (now === 'new') this.fresh();
  },
  fresh() {
    const { app } = this, f = app.fresh, m = f.map = mapSettings(f.map);
    const tabs = (act, options, on) => `<div class="tabs" role="group">${options.map(([v, name]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${String(on) === String(v).split(':').pop()}">${name}</button>`).join('')}</div>`;
    this.put($('freshOptions'), `<h2>New game</h2>
      ${MAP_CHOICES.map(([key, name, options]) => `<div class="pick"><h3>${name}</h3>${tabs('mapChoice', Object.entries(options).map(([v, o]) => [`${key}:${v}`, o.name]), m[key])}${HINTS[key] ? `<small>${HINTS[key][m[key]]}, ${m[key]} by ${m[key]} tiles</small>` : ''}</div>`).join('')}
      <div class="pick"><h3>Start in</h3>${tabs('startYear', Object.keys(STARTS).map(y => [y, y]), f.year)}</div>
      <div class="pick"><h3>Rivals</h3>${tabs('startRivals', Array.from({ length: RIVALS.length + 1 }, (_, n) => [n, n || 'None']), f.rivals)}</div>
      <footer>${app.saved ? '<p class="note">Your saved railway is replaced when you start.</p>' : ''}<button class="main" data-act="begin">Start with ${money(STARTS[f.year])}</button><button class="plain" data-act="back">Back</button></footer>`);
    const key = JSON.stringify([f.seed, m]);
    if (key === this.sketched) return;
    this.sketched = key;
    const w = sketch(f.seed, m), c = $('freshView'), px = w.size > 128 ? 3 : w.size > 64 ? 5 : 9;
    paintPlaces(paintLand(w, c, px), w, px, w.size > 128 ? 1.15 : 1.5);
    const sea = Math.round(w.h.reduce((n, v) => n + (v === 0), 0) / w.h.length * 100);
    this.put($('freshFacts'), `<p><span class="town">${plural(w.towns.length, 'town')}</span><span class="works">${plural(w.industries.length, 'industry', 'industries')}</span><span class="sea">${sea}% water</span></p><button class="plain" data-act="reroll">Another map</button>`);
  },
};
// Draw up a map without disturbing the one in play.
function sketch(seed, settings) { const was = N; try { return generate(seed, settings); } finally { setSize(was); } }

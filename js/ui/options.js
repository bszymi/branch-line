// The bar above the tools: what the chosen tool can do.
import { short, money, mph, esc, $, plural } from './format.js';
import { TECH, BRIDGES, TUNNELS } from '../sim/data/index.js';

export const options = {
  kinds(key, list) { // choice of bridge or tunnel
    const { g, app } = this, n = app.kind[key], t = list[n];
    if (n < 0) return this.wants('tunnel:0', 'Your institute has to learn tunnelling first');
    return `<span class="kinds">${list.map((k, i) => (g.has(`${key}:${i}`) ? `<button data-act="${key}Kind" data-v="${i}" aria-pressed="${i === n}">${short(k.name)}</button>` : '')).join('')}</span><span>${money(t.cost)} a tile, up to ${t.span} tiles, ${mph(t.limit)}</span>`;
  },
  wants(id, why) { return `${why ? `<span>${why}</span>` : ''}<button data-act="seeTech" data-v="${id}">See ${esc(TECH[id].name.toLowerCase())}</button>`; },
  options() {
    const { app } = this, el = $('options'), stop = '<button data-act="cancel">Stop here</button>';
    el.hidden = app.tool === 'look' && app.panel?.kind !== 'route' && !app.extending;
    if (el.hidden) return;
    const stepper = (act, value, less, more) => `<span class="stepper"><button data-act="${act}" data-v="-1" aria-label="${less}">-</button><b>${value}</b><button data-act="${act}" data-v="1" aria-label="${more}">+</button></span>`;
    this.put(el, {
      signal: () => !this.g.co.level.signals ? this.wants('signals', 'Your institute has to develop signals first') : '<span>Click your track to add a signal, again to turn it round, and again to remove it.</span><span class="break"></span><span>Or drag along a line, the way trains should run, to set a row of them.</span>',
      track: () => `${stepper('tracks', plural(app.tracks, 'track'), 'Fewer tracks', 'More tracks')}${app.tracks > 1 ? `<button data-act="joinTracks" aria-pressed="${app.joinTracks}">Join at both ends</button>${this.g.co.level.signals ? `<button data-act="withSignals" aria-pressed="${app.withSignals}">With signals</button>` : this.wants('signals', '')}` : `<span>${app.anchor >= 0 ? 'Choose where the line goes' : 'Click or drag to lay track'}</span>`}${app.anchor >= 0 ? stop : ''}<span class="break"></span><span>At other lines:</span><span class="kinds">${[['level', 'Cross'], ['over', 'Go over'], ['under', 'Go under']].map(([k, name]) => `<button data-act="${k === 'under' && this.g.best('tunnel') < 0 ? 'seeTech' : 'crossing'}" data-v="${k === 'under' && this.g.best('tunnel') < 0 ? 'tunnel:0' : k}" ${k === 'under' && this.g.best('tunnel') < 0 ? 'class="shy" title="Needs a hand-dug tunnel"' : ''} aria-pressed="${app.crossing === k}">${name}</button>`).join('')}</span><span>Bridges:</span>${this.kinds('bridge', BRIDGES)}`,
      bridge: () => `<span>${app.anchor >= 0 ? 'Choose the far end' : 'Drag straight across water, a valley or another line'}</span>${app.anchor >= 0 ? stop : ''}<span class="break"></span>${this.kinds('bridge', BRIDGES)}`,
      tunnel: () => `<span>${app.anchor >= 0 ? 'Choose where it comes out' : 'Point at the foot of a hill, or drag under a line, a town or water'}</span>${app.anchor >= 0 ? stop : ''}<span class="break"></span>${this.kinds('tunnel', TUNNELS)}`,
      clear: () => '<span>Click or drag over track, stations, bridges, tunnel mouths or trees</span>',
      station: () => `${stepper('lanes', plural(app.lanes, 'track'), 'Fewer tracks', 'More tracks')}${stepper('length', `${app.length} tiles`, 'Shorter', 'Longer')}<button data-act="turn">Turn (R)</button>${app.lanes > 1 ? `<button data-act="join" aria-pressed="${app.join}">Join the tracks at each end</button>` : ''}${app.full ? `<span class="break"></span>${this.wants(app.full, app.full === 'station:1' ? 'Longer and wider stations need research' : 'Bigger stations need research')}` : ''}`,
      look: () => {
        if (!app.extending) return '<span>Click stations on the map in the order the train should call</span>';
        const { plan: p, places, choice, waiting } = app.extending;
        if (waiting) return `<span>${app.speed ? 'Building starts as soon as the trains have cleared the points' : 'A train is in the way. Start the clock to let it leave'}</span><button data-act="stopExtend">Cancel</button>`;
        return `<span>${p.kind === 'wider' ? 'One more track' : 'Platforms one tile longer'}${p.earth.length ? ', with the ground levelled' : ''}</span><button data-act="doExtend" class="go">Build for ${money(p.cost)}</button>${places > 1 ? `<button data-act="nextExtend">Other place (${choice + 1} of ${places})</button>` : ''}<button data-act="stopExtend">Cancel</button>`;
      },
    }[app.tool]());
  },
};

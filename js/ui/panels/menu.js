// Settings and help.
import { QUALITY } from '../../view/stage.js';

export const menuPanels = {
  menuPanel() {
    const { app } = this, { stage } = app;
    return ['Menu', `<section><div class="row"><button class="main" data-act="choose">New game</button><button class="plain" data-act="toTitle">Title screen</button></div><p class="note">The game saves itself in this browser.</p></section>
      <section><h3>Graphics</h3><div class="tabs" role="group" aria-label="Graphics">${[['auto', 'Automatic'], ...Object.entries(QUALITY).map(([k, q]) => [k, q.name])].map(([k, name]) => `<button data-act="quality" data-v="${k}" aria-pressed="${k === (stage.auto ? 'auto' : stage.level)}">${name}</button>`).join('')}</div>${stage.auto ? `<p class="note">Now on ${QUALITY[stage.level].name.toLowerCase()}. It steps down if your computer cannot keep up.</p>` : ''}
      <label class="tick"><input type="checkbox" id="cycle" data-act="cycle" ${app.cycle ? 'checked' : ''}>Day and night</label><label class="tick"><input type="checkbox" id="seasons" data-act="seasons" ${app.seasons ? 'checked' : ''}>Seasons</label><label class="tick"><input type="checkbox" id="smallMap" data-act="smallMap" ${app.smallMap ? 'checked' : ''}>Show the small map</label><label class="tick"><input type="checkbox" id="names" data-act="names" ${app.names ? 'checked' : ''}>Show names</label><label class="tick"><input type="checkbox" id="edges" data-act="edges" ${app.edges ? 'checked' : ''}>Move the map at the edges of the screen</label><button class="plain" data-act="showGuide">Show first steps</button></section>
      <section><h3>Controls</h3><dl class="pairs"><dt>Move</dt><dd>Mouse to an edge, drag, or arrow keys</dd><dt>Move while building</dt><dd>Shift and drag</dd><dt>Zoom</dt><dd>Scroll or pinch</dd><dt>Turn the map</dt><dd>Right-drag, or Q and E</dd><dt>Pause</dt><dd>Space</dd><dt>Speed</dt><dd>1 to 4</dd><dt>Undo</dt><dd>Z</dd></dl></section>`];
  },
};

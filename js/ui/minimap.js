// The small map in the corner: the land, everyone's lines, the trains, and what you are looking at.
import * as THREE from '../../vendor/three/three.module.js';
import { N, NN, tx, tz } from '../sim/map/grid.js';
import { $ } from './format.js';
import { paintLand, paintPlaces } from './mapimage.js';

const land = document.createElement('canvas'), ray = new THREE.Raycaster(), corner = new THREE.Vector2(), hit = new THREE.Vector3();

export const minimap = {
  listenMinimap() {
    const c = $('small'), go = e => { const r = c.getBoundingClientRect(); this.app.follow = null; this.app.stage.look((e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N); };
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); go(e); });
    c.addEventListener('pointermove', e => { if (e.buttons) go(e); });
  },
  drawMinimap() {
    const { app, g } = this, box = $('minimap');
    box.hidden = !app.smallMap || !!app.shopping || app.labOpen;
    if (box.hidden || app.screen || innerWidth <= 900) return;
    const c = $('small'), ctx = c.getContext('2d'), size = c.width, k = size / N;
    if (this.mapOf !== g.world || (this.mapVersion !== g.version && performance.now() - this.mapAt > 3000)) {
      this.mapOf = g.world; this.mapVersion = g.version; this.mapAt = performance.now();
      const at = paintLand(g.world, land, N > 192 ? 1 : N > 64 ? 2 : 4), s = land.width / N;
      for (const layer of [0, 1, 2]) for (let t = 0; t < NN; t++) {
        if (!g.track[t + layer * NN]) continue;
        const co = g.ownerOf(t + layer * NN);
        at.fillStyle = co ? g.companies[co].color : '#8c1d33';
        at.fillRect(tx(t) * s - s * 0.15, tz(t) * s - s * 0.15, s * 1.3, s * 1.3);
      }
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(land, 0, 0, size, size);
    paintPlaces(ctx, g.world, k, N > 192 ? 0.5 : N > 128 ? 0.65 : 0.9);
    for (const st of g.stations) { const p = g.centre(st); ctx.fillStyle = '#fff'; ctx.fillRect(p.x * k - 3, p.z * k - 3, 6, 6); ctx.fillStyle = st.owner ? g.companies[st.owner].color : '#8c1d33'; ctx.fillRect(p.x * k - 2, p.z * k - 2, 4, 4); }
    for (const [id, v] of app.view.trains.views) { ctx.fillStyle = g.train(id)?.owner ? '#fff' : '#ffd65c'; ctx.beginPath(); ctx.arc(v.head.x * k, v.head.z * k, 2.4, 0, 7); ctx.fill(); }
    // The part of the map on the screen.
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath();
    [[-1, -1], [1, -1], [1, 0.72], [-1, 0.72]].forEach(([x, y], i) => {
      ray.setFromCamera(corner.set(x, y), app.stage.camera);
      const { origin: o, direction: d } = ray.ray, s = d.y < -0.02 ? -o.y / d.y : 400;
      hit.copy(o).addScaledVector(d, Math.min(s, 400));
      ctx[i ? 'lineTo' : 'moveTo'](hit.x * k, hit.z * k);
    });
    ctx.closePath(); ctx.stroke();
  },
};

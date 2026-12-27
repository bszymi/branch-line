// Moving the map: keys, buttons, the edges of the screen, and following a train.
import { edgePush } from './edges.js';

export const camera = {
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
      const tile = this.view.tileAt(m.x, m.y);
      if (tile !== this.hover) { this.hover = tile; this.preview(m.x, m.y); }
    }
  },
  // Hold the mouse near an edge and the map moves that way. It takes a moment to start,
  // so that crossing the edge on the way to a button does nothing.
  pushMap(dt) {
    const m = this.mouse, busy = !m?.free || !this.edges || this.shopping || this.labOpen || (this.drag && this.drag.mode !== 'build');
    const p = busy ? null : edgePush(m.x, m.y, innerWidth, innerHeight, 0);
    if (!p || (!p.x && !p.y)) { this.pushed = 0; return; }
    if (m.gone !== undefined && (m.gone += dt) > 4) { this.mouse = null; return; } // it is busy elsewhere
    this.pushed = (this.pushed ?? 0) + dt;
    const v = 800 * dt * Math.min(1, Math.max(0, (this.pushed - 0.12) / 0.25));
    if (!v) return;
    this.follow = null;
    this.stage.pan(-p.x * v, -p.y * v);
  },
};

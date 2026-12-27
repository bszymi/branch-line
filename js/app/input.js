// Mouse, touch and keyboard.
import { $ } from '../ui/format.js';
import { leftBy } from './edges.js';

export const input = {
  listen() {
    const c = this.canvas, ps = this.pointers;
    const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pickAt = (x, y) => { const p = this.view.pick(x, y); this.hover = p.tile; return p; };

    c.addEventListener('pointerdown', e => {
      if (this.screen) return;
      c.setPointerCapture(e.pointerId);
      document.activeElement?.blur?.();
      const [x, y] = pos(e);
      ps.set(e.pointerId, { x, y });
      if (ps.size === 2) { this.drag = { mode: 'pinch' }; this.preview(); return; }
      if (ps.size > 2) return;
      let mode = 'build';
      if (e.button === 2) mode = 'orbit';
      else if (e.button === 1 || e.shiftKey || this.tool === 'look') mode = 'pan';
      this.drag = { mode, x, y, moved: false, touch: e.pointerType === 'touch', button: e.button };
      if (mode === 'build') {
        const { tile } = pickAt(x, y);
        if (['track', 'bridge', 'tunnel', 'signal'].includes(this.tool) && this.anchor < 0 && tile >= 0) {
          const no = this.tool === 'track' && this.game.planTrack(tile, tile, this.kind.bridge).blocked;
          if (no) { this.ui.toast('Start the line on open ground or at a station', true); this.drag = null; this.preview(x, y); return; }
          this.anchor = tile; this.drag.fresh = true;
        }
        if (this.tool === 'clear') this.wipe(tile, true);
        this.preview(x, y);
      }
    });
    c.addEventListener('pointermove', e => {
      const [x, y] = pos(e), p = ps.get(e.pointerId), d = this.drag;
      if (!p) { if (this.tool !== 'look' && e.pointerType !== 'touch') { const before = this.hover; this.hover = this.view.tileAt(x, y); if (before !== this.hover) this.soon = [x, y]; else if (!$('tip').hidden) this.ui.tip($('tip').textContent, x, y, $('tip').className === 'bad'); } return; }
      const dx = x - p.x, dy = y - p.y;
      if (d.mode === 'pinch' && ps.size >= 2) {
        const [a, b] = [...ps.values()], was = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(a.y - b.y, a.x - b.x);
        p.x = x; p.y = y;
        const w = this.stage.want;
        w.dist *= was / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
        let turn = Math.atan2(a.y - b.y, a.x - b.x) - ang;
        if (Math.abs(turn) > Math.PI) turn = 0;
        w.yaw += turn;
        this.follow = null;
        this.stage.pan(dx / 2, dy / 2);
        return;
      }
      p.x = x; p.y = y;
      if (Math.hypot(x - d.x, y - d.y) > 5) d.moved = true;
      if (!d.moved) return;
      if (d.mode === 'pan') { this.follow = null; c.style.cursor = 'grabbing'; this.stage.pan(dx, dy); }
      if (d.mode === 'orbit') { this.stage.want.yaw -= dx * 0.006; this.stage.want.pitch += dy * 0.005; }
      if (d.mode === 'build') {
        const before = this.hover;
        this.hover = this.view.tileAt(x, y);
        if (this.tool === 'clear' && before !== this.hover) this.wipe(this.hover);
        if (before !== this.hover) this.soon = [x, y];
      }
    });
    const end = (e, cancelled) => {
      if (!ps.delete(e.pointerId)) return;
      const d = this.drag, [x, y] = pos(e);
      if (d?.mode === 'pinch') { if (!ps.size) { this.drag = null; } return; }
      this.drag = null;
      c.style.cursor = this.tool === 'look' ? 'grab' : 'crosshair';
      if (cancelled || !d) return;
      if (d.mode === 'orbit' && !d.moved) { this.anchor >= 0 ? this.anchor = -1 : this.setTool('look'); this.preview(); }
      if (d.mode === 'pan' && !d.moved && d.button === 0) this.select(pickAt(x, y));
      if (d.mode === 'build' && this.hover >= 0) {
        if (['track', 'bridge', 'tunnel'].includes(this.tool) && this.anchor === this.hover && !d.fresh) this.anchor = -1;
        else if (this.tool !== 'clear') this.apply(this.hover);
        this.preview(x, y);
        if (d.touch) setTimeout(() => this.ui.tip(''), 1500);
      }
    };
    c.addEventListener('pointerup', e => end(e));
    c.addEventListener('pointercancel', e => end(e, true));
    // free: over the map, or right at the rim, but not over a button or a panel.
    addEventListener('pointermove', e => {
      const map = e.target === c;
      const { clientX: x, clientY: y } = e, rim = Math.min(x, y, innerWidth - 1 - x, innerHeight - 1 - y) < 8;
      this.mouse = e.pointerType === 'mouse' ? { x, y, map, free: map || rim } : null;
    }, true);
    document.documentElement.addEventListener('pointerleave', e => { this.mouse = e.pointerType === 'mouse' ? { ...leftBy(e.clientX, e.clientY, innerWidth, innerHeight), map: false, free: true, gone: 0 } : null; });
    addEventListener('blur', () => { this.mouse = null; });
    c.addEventListener('pointerleave', () => { if (!ps.size) { this.hover = -1; this.preview(); this.ui.tip(''); } });
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('wheel', e => {
      e.preventDefault();
      if (this.screen) return;
      const w = this.stage.want, k = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0035));
      const next = Math.min(this.stage.farthest, Math.max(4, w.dist * k)), [x, y] = pos(e);
      if (!this.follow && next < w.dist) { // zoom towards the pointer
        const f = 1 - next / w.dist, p = this.stage.ray(x, y), t = -(p.origin.y - this.stage.now.y) / p.direction.y;
        if (t > 0) { w.x += (p.origin.x + p.direction.x * t - this.stage.now.x) * f; w.z += (p.origin.z + p.direction.z * t - this.stage.now.z) * f; }
      }
      w.dist = next;
    }, { passive: false });

    // Hold a turn or zoom button to keep going; a quick press moves one step.
    let wait = 0, key = null;
    const letGo = () => { clearTimeout(wait); if (key) this.keys.delete(key); key = null; };
    $('compass').addEventListener('pointerdown', e => {
      const b = e.target.closest('button');
      if (!b) return;
      this.held = false;
      wait = setTimeout(() => { this.held = true; key = { 'turnMap-1': 'q', turnMap1: 'e', 'zoom-1': '+', zoom1: '-' }[b.dataset.act + b.dataset.v]; this.keys.add(key); }, 260);
    });
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { letGo(); setTimeout(() => { this.held = false; }); });
    addEventListener('blur', letGo);
    addEventListener('keydown', e => {
      if (this.fallen || this.screen || e.target.matches?.('input')) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (e.metaKey || e.ctrlKey) { if (k === 'z') { e.preventDefault(); this.act('tool', 'undo'); } return; }
      if (k === ' ') { if (e.target.closest?.('button')) return; e.preventDefault(); this.act('speed', this.speed ? 0 : this.lastSpeed ?? 1); return; }
      if (k.startsWith('Arrow') || 'qe=+-'.includes(k)) { this.keys.add(k); if (k.startsWith('Arrow')) e.preventDefault(); return; }
      if (e.repeat) return;
      const map = { t: 'track', p: 'station', g: 'bridge', u: 'tunnel', s: 'signal', b: 'clear', z: 'undo', n: 'shop', l: 'trains', i: 'research', c: 'companies' };
      if (map[k]) this.act('tool', map[k]);
      if (k === 'r') this.act('turn');
      if (k in { 1: 1, 2: 1, 3: 1, 4: 1 }) { this.lastSpeed = [1, 2, 5, 10][k - 1]; this.act('speed', this.lastSpeed); }
      if (k === 'Escape') { if (this.shopping) this.act('closeShop'); else if (this.labOpen) this.act('closeLab'); else if (this.extending) this.act('stopExtend'); else if (this.anchor >= 0) this.act('cancel'); else if (this.tool !== 'look') this.setTool('look'); else this.act('close'); }
    });
    addEventListener('keyup', e => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
  },
  wipe(t, first) {
    if (t < 0) return;
    const r = this.game.bulldoze(t);
    if (r.error && first) this.ui.toast(r.error, true);
    this.ui.refresh();
  },
};

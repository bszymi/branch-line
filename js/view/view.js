// Turns the game state into the scene. Reads the game, never changes it.
// Each layer draws one kind of thing. To show something new, such as road vehicles, write a layer and add it here.
//   refresh(): the map has changed.   frame(...): called for every picture.   dispose(): the map is closed.
import * as THREE from '../../vendor/three/three.module.js';
import { tx, tz } from '../sim/map/grid.js';
import { Soup } from './kit.js';
import { groundAt, heightAt, drape, tileUnder } from './ground.js';
import { season } from './materials.js';
import { Shape, trackSoup } from './rails.js';
import { Land } from './layers/land.js';
import { Lines } from './layers/lines.js';
import { Plants } from './layers/plants.js';
import { Smoke } from './layers/smoke.js';
import { Town } from './layers/town.js';
import { Trains } from './layers/trains.js';

const overlay = (hex, opacity) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

// Things close to the eye are drawn in full, the rest as something simpler.
const nearOrFar = (pairs, eye, reach) => { for (const p of pairs) { const close = Math.hypot(p.x - eye.x, eye.y, p.z - eye.z) < reach; p.near.visible = close; p.far.visible = !close; } };

export class View {
  constructor(stage, game) {
    this.stage = stage; this.game = game;
    this.root = new THREE.Group();
    this.land = new Land(game.world);
    this.plants = new Plants(game, this.land);
    this.town = new Town(game);
    this.lines = new Lines(game);
    this.smoke = new Smoke();
    this.trains = new Trains(game, this.smoke);
    this.marks = new THREE.Group(); this.ghost = new THREE.Group();
    this.root.add(this.land.group, this.plants.group, this.town.group, this.lines.group, this.trains.group, this.smoke.mesh, this.marks, this.ghost);
    stage.scene.add(this.root);
    this.version = -1;
  }
  dispose() {
    this.stage.scene.remove(this.root);
    this.clear(this.marks); this.clear(this.ghost);
    for (const l of [this.land, this.plants, this.town, this.lines, this.smoke, this.trains]) l.dispose();
  }
  clear(group) { for (const c of [...group.children]) { group.remove(c); c.geometry.dispose(); c.material.dispose(); } }
  y(x, z) { return groundAt(this.game.world.h, x, z); }
  height(x, z) { return heightAt(this.game.world, x, z); }
  head(id) { return this.trains.views.get(id)?.head; }

  refresh() {
    const g = this.game;
    this.version = g.version;
    this.land.refresh(g.track, g.shade);
    this.lines.refresh(); this.town.refresh(); this.plants.refresh();
  }
  frame(dt, ahead, running) {
    if (this.version !== this.game.version) this.refresh();
    const eye = this.stage.camera.position;
    if (this.seasons !== false) season(this.game.day % 365); else season(150);
    const { detail } = this.stage.quality;
    nearOrFar(this.plants.pairs, eye, 42 * detail); nearOrFar(this.town.pairs, eye, 84 * detail);
    this.lines.frame();
    this.trains.frame(running ? dt : 0, ahead, this.lines.shape, eye);
    for (const v of this.town.vents) {
      if ((v.wait -= dt) > 0) continue;
      v.wait = v.steam ? 0.22 : 0.26;
      if ((v.x - eye.x) ** 2 + (v.z - eye.z) ** 2 < 130 * 130) this.smoke.add(v.x, v.y, v.z, v.size * (v.steam ? 0.3 : 0.17), v.steam ? 5 : 4.2, v.dark ? 0.55 : 1, v.steam ? 0.42 : 0.36);
    }
    this.smoke.frame(dt);
  }

  // ---- Pointing and previews ----
  tileAt(px, py) { return tileUnder(this.game.world, this.stage.ray(px, py)); }
  pick(px, py) {
    const ray = this.stage.ray(px, py), tile = tileUnder(this.game.world, ray), train = this.trains.pick(ray);
    const x = tx(tile) + 0.5, z = tz(tile) + 0.5, far = tile < 0 ? Infinity : ray.origin.distanceTo(new THREE.Vector3(x, this.y(x, z), z));
    return { tile, train: train && train.distance < far + 1 ? train.id : undefined };
  }
  mark(groups) { // [{ tiles, colour, opacity, lift }]
    this.clear(this.marks);
    for (const { tiles, colour, opacity = 0.35, lift = 0.035 } of groups) {
      if (!tiles.length) continue;
      const s = new Soup();
      for (const t of tiles) drape(s, this.game.world.h, t, '#fff', lift);
      const g = s.geometry(); g.deleteAttribute('color');
      const m = new THREE.Mesh(g, overlay(colour, opacity));
      m.renderOrder = 2;
      this.marks.add(m);
    }
  }
  preview(pieces, bad, options) { // options: rises and look, for bridges and tunnels
    this.clear(this.ghost);
    if (!pieces?.length) return;
    const g = trackSoup(new Shape(this.game, pieces), pieces, { tint: '#fff', ...options }).geometry(); g.deleteAttribute('color');
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: bad ? '#e5383b' : '#ffffff', transparent: true, opacity: 0.82 }));
    m.position.y = 0.015; m.renderOrder = 3;
    this.ghost.add(m);
  }
}

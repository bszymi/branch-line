// Drawing a large map in squares, so that a change redraws only the squares it touches
// and squares out of sight cost nothing.
import { N } from '../sim/map/grid.js';

export class Chunks {
  // stamp(t): a number that says what is on tile t. build(x0, z0, x1, z1): the meshes for one square.
  // rim: how many tiles beyond its own a square depends on.
  constructor(group, { size = 32, rim = 0, stamp, build }) { Object.assign(this, { group, size, rim, stamp, build }); this.list = []; }
  refresh() {
    const { size, rim } = this, across = Math.ceil(N / size), stamps = new Uint32Array(N * N);
    for (let t = 0; t < N * N; t++) stamps[t] = this.stamp(t);
    for (let k = 0; k < across * across; k++) {
      const x0 = k % across * size, z0 = Math.floor(k / across) * size, x1 = Math.min(N, x0 + size), z1 = Math.min(N, z0 + size);
      let sum = 17;
      for (let z = Math.max(0, z0 - rim); z < Math.min(N, z1 + rim); z++) for (let x = Math.max(0, x0 - rim); x < Math.min(N, x1 + rim); x++) sum = Math.imul(sum ^ stamps[z * N + x], 0x01000193) + x | 0;
      const was = this.list[k];
      if (was?.sum === sum) continue;
      was?.meshes.forEach(m => this.drop(m));
      const meshes = this.build(x0, z0, x1, z1).filter(Boolean);
      for (const m of meshes) this.group.add(m);
      this.list[k] = { sum, meshes, x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    }
  }
  drop(m) { this.group.remove(m); if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }
  dispose() { for (const c of this.list) c?.meshes.forEach(m => this.drop(m)); this.list = []; }
}

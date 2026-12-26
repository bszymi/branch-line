// How hard the mouse pushes the map when it is close to an edge of the view: -1 to 1 each way.
// top is where the map begins, below the bar along the top of the screen.
export const EDGE = 48; // pixels
export function edgePush(x, y, w, h, top = 0) {
  const zone = Math.min(EDGE, w * 0.08, (h - top) * 0.08), near = d => Math.min(1, Math.max(0, 1 - d / zone)) ** 1.4;
  return { x: near(w - 1 - x) - near(x), y: near(h - 1 - y) - near(y - top) };
}

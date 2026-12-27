// How hard the mouse pushes the map when it is close to an edge of the view: -1 to 1 each way.
// top is where the map begins, below the bar along the top of the screen.
export const EDGE = 48; // pixels
export function edgePush(x, y, w, h, top = 0) {
  const zone = Math.min(EDGE, w * 0.08, (h - top) * 0.08), near = d => Math.min(1, Math.max(0, 1 - d / zone)) ** 1.4;
  return { x: near(w - 1 - x) - near(x), y: near(h - 1 - y) - near(y - top) };
}
// Where to hold the mouse once it has slipped out of the view: at the edge it left by. The game is often
// shown inside a larger window, where the mouse does not stop at the edge.
export function leftBy(x, y, w, h) {
  if (x > 0 && y > 0 && x < w - 1 && y < h - 1) { // reported from just inside: take the nearest edge
    const gap = Math.min(x, y, w - 1 - x, h - 1 - y);
    if (gap === x) x = 0; else if (gap === y) y = 0; else if (gap === w - 1 - x) x = w - 1; else y = h - 1;
  }
  return { x: Math.min(w - 1, Math.max(0, x)), y: Math.min(h - 1, Math.max(0, y)) };
}

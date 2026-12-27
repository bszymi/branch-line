# How Branch Line is put together

Plain JavaScript modules, with no build step. Four parts, and each may only use the ones above it in this list:

| Folder | What it does | May use |
|---|---|---|
| `js/sim` | The rules: map, track, trains, money, research, rivals | nothing else |
| `js/view` | The 3D world | `sim`, reading only |
| `js/ui` | Screens, panels and names on the map | `sim`, `view` |
| `js/app` | Input, tools, time, saving | all of them |

Because the rules know nothing about the screen, they can be tested without a browser, and could one day run on a server for multiplayer.

## The rules (`js/sim`)

`game.js` holds the state and the clock. Everything else is a **part**: an object of methods that become part of the game, with optional hooks called as time passes.

```js
export const roads = {
  buildRoad(a, b) { /* this is the game */ },
  hooks: { tick(g, seconds, days) {}, daily(g) {}, monthly(g) {}, yearly(g) {}, evening(g) {} },
};
```

Add it to `PARTS` in `game.js` and it runs. The order of that list is the order of each day.

- `data/`: every number and list you would tune, one file for each subject.
- `map/`: tiles, heights, the map generator, towns and industries. The size of the map can change, so always import `N` and `NN` from `grid.js` and never write 64.
- `lines/`: planning (`plan-*.js`, which change nothing) and building (`construction.js`, which carries plans out). The preview under the mouse and the real thing use the same plan, so they always agree.
- `trains/`: finding a path and holding the track along it, who goes next, movement, and buying and selling.
- `economy/`: supply and demand, money, companies, research, growth and rivals.
- `save.js`: saving, loading and checking. A saved game is treated as something a stranger may have edited.

Companies act through `g.as(company, () => ...)`. Rivals call the same methods as the player, so they obey the same rules and prices.

## The world (`js/view`)

`view.js` owns the **layers** in `layers/`: land, plants, town, lines, trains, smoke. A layer has `refresh()` for when the map changes and `frame()` for every picture. `chunks.js` splits the map into squares and redraws only those where something changed. It finds out by comparing a number for each tile, so the rules never have to say what changed.

- `materials.js`: one set of materials that share the season, night, wind and passing clouds. Buildings, track and trains carry their polish and lit windows in the fourth number of each colour.
- `sky.js`: the sun, the sky and the light they give.
- `post.js`: shading in corners, haze, glow, shallow focus and the final colours.
- `stage.js`: the camera and the graphics quality settings. On automatic, quality steps down if frames take too long.
- `models/`: everything is built from boxes, cylinders and strips with the small kit in `kit.js`.

## Adding buses and lorries

A worked example of where things go:

1. **Data:** `sim/data/road.js` with the vehicles, their speed, load, price and year. Add their technologies to `tech.js` and their cost to `money.js`.
2. **Roads:** `sim/lines/plan-road.js` to plan and price a road, and a `roads` part to build and remove it. Towns already mark their streets as `ROAD` in `world.occ`.
3. **Vehicles:** a `roadFleet` part with buying, routes and movement. Give it a `tick` hook. Vehicles do not need to reserve the way ahead as trains do.
4. **Stops:** a stop is a small station. `trade.js` works out supply and demand from any list of tiles, so it can be used as it is.
5. **Drawing:** a `RoadVehicles` layer. `layers/trains.js` shows how to draw many vehicles of one kind together.
6. **Interface:** a tool in `ui/ui.js`, its behaviour in `app/tools.js`, and a panel in `ui/panels`.
7. **Saving:** new lists go into `save()`, `restore()` and `check()` in `save.js`. If old saves need changing, raise `SAVE_VERSION` and convert them there.
8. **Tests:** play it on a few maps in `test/`.

## Speed

Measured on an M3 Pro at 2400 by 1500 dots, on the largest map: 11 to 16 ms for a picture, and about 0.03 ms for a step of the rules with five rivals in business. If you add something, these are the usual traps:

- Do not look at every tile while the mouse moves or on every step. Once a day is fine.
- Do not make arrays in code that runs for every tile. See `map/land.js`.
- Draw many copies of one thing as one `InstancedMesh`, or bake them into one mesh.

## Security

- Nothing is loaded from other servers. The 3D library and the typeface are in `vendor`.
- Text that could come from a saved game goes through `esc()` in `ui/format.js` before it becomes HTML.
- `serve.mjs` listens on this computer only, hands out nothing but the game's own files, and tells the browser to refuse scripts and connections from anywhere else.

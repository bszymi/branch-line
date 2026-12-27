# Branch Line

A 3D railway building game that runs in the browser, in the spirit of the classic transport tycoon games. The name is a working title.

You start in 1830 with the simplest track and one steam engine. Lay track, open stations, carry coal, timber, oil, goods and passengers, and stay ahead of rival companies for nearly two centuries.

## Play

You need [Node.js](https://nodejs.org). There is nothing to install or build, and nothing is loaded from the internet.

```
npm start
```

Then open http://localhost:5199. The game saves itself in your browser.

## What is in it

- **Maps:** four sizes, from 64 to 256 tiles along a side. Choose how hilly, wet and wooded the land is and how many towns and industries it has, and see the map before you start.
- **A living landscape:** seasons, day and night, water, drifting steam, and country that carries on to the horizon.
- **Building:** track that finds its own way, one to four tracks side by side, one-way signals, stations that can be widened and lengthened later, up to six tracks, five kinds of bridge and four kinds of tunnel. Track can cross other lines, or go over or under them by itself.
- **Trains:** nineteen engines from 1830 to 2012. Old ones leave the showroom once two better replacements exist. Buy a train, then give it a route. Trains have power as well as speed, so heavy loads slow down on hills. They wear out, sooner or later depending on your maintenance budget.
- **Research:** a tree of 127 technologies in eight eras, each with its own picture. Nothing can start before what it needs is known. A monthly budget is split between the projects you add, up to five at a time, with diminishing returns.
- **Trade:** coal, timber, planks, oil, fuel, feedstock, plastics, goods and passengers. New industries open as the years pass.
- **Rivals:** up to five companies, each with its own way of competing. Any company that is £100,000 in the red goes bankrupt and loses everything it built, yours included.

## Controls

| | |
|---|---|
| Move the map | Hold the mouse near an edge, drag, use the arrow keys, or click the small map |
| Turn the map | Right-drag, Q and E, or the buttons at the bottom left |
| Zoom | Scroll, + and - |
| Tools | T track, P station, S signals, G bridge, U tunnel, B clear, Z undo |
| Screens | N buy a train, L trains, I research, C rivals |
| Time | Space to pause, 1 to 4 for speed |

## How it is put together

[docs/architecture.md](docs/architecture.md) explains the parts and how to add to them. In short:

- `js/sim` holds the rules and knows nothing about graphics. Everything you would tune is in `js/sim/data`; if money comes too easily or too slowly, start with `FARE_LEVEL` in `money.js`.
- `js/view` draws the world, one layer for each kind of thing. All models and textures are made in code; there are no image files.
- `js/ui` is the interface, `js/app` ties everything together.
- `npm test` plays the rules on many maps and checks, among other things, that trains never collide.

It uses [Three.js](https://threejs.org) (MIT licence) and the [Cabin](https://github.com/impallari/Cabin) typeface (SIL Open Font License), both kept in `vendor`.

## Ideas for later

- Buses, lorries, ships and aircraft
- Multiplayer
- Saving and loading several named games, and moving a saved game to another computer
- A better name

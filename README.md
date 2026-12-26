# Branch Line

A 3D railway building game that runs in the browser, in the spirit of the classic transport tycoon games. The name is a working title.

You start in 1830 with the simplest track and one steam engine. Lay track, open stations, carry coal, timber, oil, goods and passengers, and stay ahead of rival companies for nearly two centuries.

## Play

You need [Node.js](https://nodejs.org) and an internet connection, because the 3D library and the font load from public servers.

```
npm start
```

Then open http://localhost:5199. There is nothing to install or build. The game saves itself in your browser.

## What is in it

- **Building:** track that finds its own way, one to four tracks side by side, one-way signals, stations that can be widened and lengthened later, up to six tracks, five kinds of bridge and four kinds of tunnel. Track can cross other lines, or go over or under them by itself.
- **Trains:** nineteen engines from 1830 to 2012. Old ones leave the showroom once two better replacements exist. Buy a train, then give it a route. Trains have power as well as speed, so heavy loads slow down on hills. They wear out, sooner or later depending on your maintenance budget.
- **Research:** a tree of 127 technologies in eight eras, each with its own picture. Nothing can start before what it needs is known. A monthly budget is split between the projects you add, up to five at a time, with diminishing returns.
- **Trade:** coal, timber, planks, oil, fuel, feedstock, plastics, goods and passengers. New industries open as the years pass.
- **Rivals:** up to three companies, each with its own way of competing. Any company that is £100,000 in the red goes bankrupt and loses everything it built, yours included.

## Controls

| | |
|---|---|
| Move the map | Hold the mouse near an edge, drag, or use the arrow keys |
| Turn the map | Right-drag, Q and E, or the buttons at the bottom left |
| Zoom | Scroll, + and - |
| Tools | T track, P station, S signals, G bridge, U tunnel, B clear, Z undo |
| Screens | N buy a train, L trains, I research, C rivals |
| Time | Space to pause, 1 to 4 for speed |

## How it is put together

- `js/sim` holds the rules and knows nothing about graphics. Everything you would tune is in `js/sim/data.js`; if money comes too easily or too slowly, start with `FARE_LEVEL`.
- `js/tree.js` places the technologies, `js/lab.js` draws the research screen.
- `js/view` draws the world with [Three.js](https://threejs.org). All models are made in code; there are no image files.
- `npm test` plays the rules on 25 maps and checks, among other things, that trains never collide.

## Ideas for later

- Multiplayer
- Saving and loading several named games, and moving a saved game to another computer
- A better name
- Road vehicles, ships and aircraft

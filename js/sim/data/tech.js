// The tree of technologies. Nothing can be started before everything it needs is known.
import { RAILS, BRIDGES, TUNNELS, STATIONS } from './structures.js';
import { ENGINES, WAGONS } from './trains.js';

// ---- Improvements: each one makes your whole company better at something. ----
const I = (list, note) => list.map(([name, year]) => ({ name, year, note }));
export const IMPROVE = {
  power: I([['Stronger boilers', 1843], ['Superheated steam', 1906], ['Turbocharging', 1956]], 'All your engines pull 15% harder'),
  comfort: I([['Sprung seats', 1842], ['Quiet wheels', 1884], ['Heated corridor coaches', 1908], ['Silent coaches', 1964]], 'Passengers pay 12% more and prefer your trains'),
  load: I([['Loading cranes', 1850], ['Conveyors', 1912], ['Container cranes', 1966]], 'Trains load much faster'),
  reach: I([['Horse carts', 1850], ['Motor lorries', 1921], ['Container lorries', 1967]], 'Your stations serve one tile further in every direction'),
  build: I([['Steam cranes', 1845], ['Steam shovels', 1880], ['Bulldozers', 1930], ['Track-laying machines', 1968]], 'All building costs 9% less'),
  run: I([['Coal-saving fireboxes', 1853], ['Water troughs', 1894], ['Fuel-saving driving', 1934], ['Computer timetables', 1978]], 'Crew, fuel and track cost 12% less'),
  care: I([['Inspection pits', 1865], ['Central workshops', 1902], ['Planned maintenance', 1958]], 'Maintenance costs 18% less'),
  life: I([['Tougher steel', 1860], ['Roller bearings', 1924], ['Self-diagnosis', 1984]], 'Trains last 20% longer and break down a third less'),
  shop: I([['Standard parts', 1858], ['Assembly line', 1914], ['Modular building', 1970]], 'New trains cost 9% less'),
};

// ---- Research. One tree, in five fields and eight eras. Nothing can be started before everything it needs is known. ----
export const FIELDS = {
  engines: { name: 'Engines', aim: 'Faster, stronger trains' },
  lines: { name: 'Track and structures', aim: 'Faster lines, longer bridges and tunnels' },
  stations: { name: 'Stations and signals', aim: 'Busier stations and more trains on each line' },
  wagons: { name: 'Coaches and wagons', aim: 'Bigger loads and happier passengers' },
  savings: { name: 'Works and business', aim: 'Build, buy, run and maintain for less' },
};
export const ERAS = [['Pioneers', 1830], ['Railway mania', 1844], ['Age of steel', 1862], ['The electric spark', 1884], ['Golden age', 1912], ['Diesel and wires', 1946], ['Computer age', 1970], ['High speed', 1988]];

// The foundations. gives multiplies what your company does; study speeds up research, in one field or in all.
const F = (id, branch, name, year, needs, note, gives = {}) => ({ id, branch, name, year, needs, note, gives });
const FOUNDATIONS = [
  F('steam', 'engines', 'Steam power', 1830, [], 'Fire, water and a piston. Every engine starts here'),
  F('machining', 'engines', 'Precision machining', 1837, ['steam', 'iron'], 'New trains cost 4% less', { shop: 0.96 }),
  F('valves', 'engines', 'Valve gear', 1848, ['machining'], 'Uses steam sparingly. Crew, fuel and track cost 3% less', { run: 0.97 }),
  F('thermo', 'engines', 'Thermodynamics', 1851, ['power:0'], 'Research on engines goes 15% faster', { study: { engines: 1.15 } }),
  F('compound', 'engines', 'Compound cylinders', 1878, ['thermo', 'valves'], 'Uses the same steam twice. Crew, fuel and track cost 5% less', { run: 0.95 }),
  F('motor', 'engines', 'Electric motors', 1890, ['lighting', 'machining'], 'Trains load 10% faster', { load: 1.1 }),
  F('combustion', 'engines', 'Internal combustion', 1912, ['tanker', 'compound'], 'All building costs 3% less', { build: 0.97 }),
  F('stoker', 'engines', 'Mechanical stokers', 1926, ['power:1', 'motor'], 'All your engines pull 8% harder', { power: 1.08 }),
  F('aero', 'engines', 'Wind tunnel', 1931, ['laboratory', 'engine:pacific'], 'Research on engines goes 15% faster', { study: { engines: 1.15 } }),
  F('inverter', 'engines', 'Power electronics', 1972, ['transistor', 'motor'], 'Crew, fuel and track cost 5% less', { run: 0.95 }),
  F('battery', 'engines', 'Battery packs', 2004, ['inverter', 'simulation'], 'Crew, fuel and track cost 5% less', { run: 0.95 }),

  F('iron', 'lines', 'Ironworking', 1830, [], 'Rails, wheels and rivets'),
  F('survey', 'lines', 'Surveying', 1830, [], 'Finds the best way through the hills'),
  F('masonry', 'lines', 'Stone arches', 1835, ['survey'], 'Bridges cost 8% less', { bridge: 0.92 }),
  F('sleepers', 'lines', 'Treated sleepers', 1842, ['rail:1', 'joinery'], 'Looking after track costs a quarter less', { track: 0.75 }),
  F('hydraulics', 'lines', 'Hydraulics', 1852, ['masonry', 'machining'], 'All building costs 3% less', { build: 0.97 }),
  F('bessemer', 'lines', 'Cheap steel', 1857, ['rail:1', 'machining'], 'New trains cost 4% less', { shop: 0.96 }),
  F('dynamite', 'lines', 'Dynamite', 1867, ['tunnel:1', 'college'], 'Tunnels cost 20% less', { tunnel: 0.8 }),
  F('statics', 'lines', 'Theory of structures', 1873, ['bridge:2', 'college'], 'Bridges cost 15% less', { bridge: 0.85 }),
  F('concrete', 'lines', 'Reinforced concrete', 1908, ['statics', 'bessemer'], 'All building costs 3% less', { build: 0.97 }),
  F('prestress', 'lines', 'Prestressed concrete', 1946, ['concrete', 'bridge:3'], 'Bridges cost 15% less', { bridge: 0.85 }),
  F('slab', 'lines', 'Slab track', 1975, ['rail:4', 'concrete'], 'Looking after track costs a third less', { track: 0.67 }),
  F('laser', 'lines', 'Laser surveying', 1981, ['computer', 'tunnel:3'], 'Tunnels cost 20% less', { tunnel: 0.8 }),

  F('signals', 'stations', 'Semaphore signals', 1834, ['station:0'], 'Lets you place signals, so several trains can share a line'),
  F('telegraph', 'stations', 'Electric telegraph', 1841, ['signals'], 'Broken-down trains are mended a third sooner', { fix: 0.67 }),
  F('interlock', 'stations', 'Interlocking levers', 1860, ['telegraph', 'station:1'], 'Trains break down 10% less', { faults: 0.9 }),
  F('telephone', 'stations', 'Telephone', 1881, ['telegraph', 'college'], 'Broken-down trains are mended a quarter sooner', { fix: 0.75 }),
  F('lighting', 'stations', 'Electric light', 1884, ['telegraph', 'station:2'], 'Bright stations draw 10% more passengers', { draw: 1.1 }),
  F('colour', 'stations', 'Colour-light signals', 1924, ['interlock', 'lighting'], 'Trains break down 10% less', { faults: 0.9 }),
  F('control', 'stations', 'Centralised control', 1937, ['colour', 'telephone'], 'Crew, fuel and track cost 5% less', { run: 0.95 }),
  F('radio', 'stations', 'Train radio', 1965, ['control', 'transistor'], 'Broken-down trains are mended a third sooner', { fix: 0.67 }),
  F('tickets', 'stations', 'Ticket machines', 1971, ['computer', 'station:2'], 'Draws 10% more passengers', { draw: 1.1 }),
  F('autopilot', 'stations', 'Automatic train control', 1992, ['radio', 'computer'], 'Crew, fuel and track cost 6% less', { run: 0.94 }),
  F('online', 'stations', 'Online booking', 1999, ['tickets', 'simulation'], 'Passengers pay 6% more', { pay: { passengers: 1.06 } }),

  F('joinery', 'wagons', 'Carpentry', 1830, [], 'Frames, floors and trestles'),
  F('tanker', 'wagons', 'Tank wagons', 1858, ['wagon:0', 'bessemer'], 'Lets your trains carry oil, fuel and feedstock'),
  F('brake', 'wagons', 'Air brakes', 1876, ['wagon:1'], 'Trains break down 15% less', { faults: 0.85 }),
  F('dining', 'wagons', 'Dining cars', 1879, ['wagon:1', 'comfort:0'], 'Passengers pay 6% more', { pay: { passengers: 1.06 } }),
  F('cold', 'wagons', 'Refrigerated vans', 1893, ['wagon:1', 'thermo'], 'Goods pay 12% more', { pay: { goods: 1.12 } }),
  F('sleeper', 'wagons', 'Sleeping cars', 1896, ['dining', 'comfort:1'], 'Passengers pay 5% more', { pay: { passengers: 1.05 } }),
  F('hopper', 'wagons', 'Hopper wagons', 1932, ['wagon:2'], 'Lets your trains carry plastics'),
  F('aircon', 'wagons', 'Air conditioning', 1957, ['comfort:2', 'cold'], 'Draws 10% more passengers', { draw: 1.1 }),
  F('composite', 'wagons', 'Light alloys', 1983, ['wagon:3', 'computer'], 'Crew, fuel and track cost 4% less', { run: 0.96 }),
  F('tilt', 'wagons', 'Tilting coaches', 1990, ['composite', 'comfort:3'], 'Passengers pay 6% more', { pay: { passengers: 1.06 } }),

  F('ledger', 'savings', 'Bookkeeping', 1830, [], 'Every penny in its column'),
  F('shares', 'savings', 'Railway shares', 1844, ['ledger'], 'Interest on your loan falls by 40%', { interest: 0.6 }),
  F('college', 'savings', 'Engineering college', 1848, ['ledger', 'survey'], 'All research goes 8% faster', { study: 1.08 }),
  F('posters', 'savings', 'Posters and excursions', 1869, ['shares', 'comfort:0'], 'Draws 10% more passengers', { draw: 1.1 }),
  F('laboratory', 'savings', 'Industrial laboratory', 1901, ['college', 'thermo'], 'All research goes 8% faster', { study: 1.08 }),
  F('grid', 'savings', 'Power grid', 1926, ['motor', 'run:1'], 'Crew, fuel and track cost 3% less', { run: 0.97 }),
  F('transistor', 'savings', 'Transistors', 1955, ['laboratory', 'grid'], 'All research goes 6% faster', { study: 1.06 }),
  F('computer', 'savings', 'Computers', 1962, ['transistor'], 'All research goes 8% faster', { study: 1.08 }),
  F('simulation', 'savings', 'Computer design', 1987, ['computer', 'shop:2'], 'All research goes 10% faster', { study: 1.1 }),
  F('solar', 'savings', 'Renewable power', 2008, ['grid', 'inverter'], 'Crew, fuel and track cost 6% less', { run: 0.94 }),
];
// What each thing in a series needs, besides the one before it.
const ALSO = {
  'engine:pioneer': ['steam'], 'engine:single': ['machining'], 'engine:ironside': ['power:0'], 'engine:meteor': ['power:0', 'rail:2'], 'engine:tank': ['shop:0'],
  'engine:mammoth': ['compound', 'life:0'], 'engine:flyer': ['compound', 'brake'], 'engine:allrounder': ['power:1'], 'engine:pacific': ['power:1', 'rail:3'], 'engine:streamliner': ['aero'],
  'engine:titan': ['stoker', 'life:1'], 'engine:diesel': ['combustion', 'motor'], 'engine:electric': ['wires', 'motor'], 'engine:twin': ['power:2'], 'engine:intercity': ['aero', 'wagon:3'],
  'engine:regent': ['inverter'], 'engine:bullet': ['rail:5', 'simulation'], 'engine:atlas': ['battery'],
  'wagon:0': ['joinery'], 'wagon:1': ['bessemer'], 'wagon:2': ['brake'], 'wagon:3': ['life:1'], 'wagon:4': ['composite'],
  'rail:0': ['iron'], 'rail:2': ['bessemer'], 'rail:3': ['build:1'], 'rail:4': ['motor'], 'rail:5': ['slab', 'computer'],
  'bridge:0': ['joinery'], 'bridge:1': ['masonry'], 'bridge:2': ['iron', 'machining'], 'bridge:3': ['statics', 'bessemer'], 'bridge:4': ['prestress'],
  'tunnel:0': ['survey'], 'tunnel:1': ['masonry'], 'tunnel:2': ['hydraulics', 'dynamite'], 'tunnel:3': ['concrete', 'motor'],
  'station:1': ['signals'], 'station:2': ['bridge:2'],
  'power:0': ['machining'], 'power:1': ['compound'], 'power:2': ['engine:diesel'], 'life:0': ['bessemer'], 'life:1': ['machining', 'laboratory'], 'life:2': ['computer'],
  'comfort:0': ['wagon:0'], 'comfort:1': ['wagon:1'], 'comfort:2': ['lighting', 'dining'], 'comfort:3': ['wagon:2'],
  'load:0': ['station:1', 'machining'], 'load:1': ['motor'], 'load:2': ['wagon:2', 'station:2'],
  'reach:0': ['station:1', 'joinery'], 'reach:1': ['combustion'], 'reach:2': ['build:2', 'load:2'],
  'build:0': ['steam', 'ledger'], 'build:1': ['hydraulics'], 'build:2': ['combustion'], 'build:3': ['rail:4'],
  'run:0': ['ledger', 'power:0'], 'run:1': ['compound'], 'run:2': ['grid'], 'run:3': ['computer', 'control'],
  'care:0': ['shop:0'], 'care:1': ['lighting'], 'care:2': ['shop:1'], 'shop:0': ['machining', 'ledger'], 'shop:1': ['motor'], 'shop:2': ['computer'],
};
export const TECH = {};
const add = ({ id, branch, name, note, year, needs, gives }, cost) => {
  TECH[id] = { id, branch, name, note, year, gives, cost: Math.round(cost / 500) * 500, needs: [...new Set([...needs, ...(ALSO[id] ?? [])])].filter(Boolean) };
};
for (const f of FOUNDATIONS) add(f, 3000 * 1.018 ** (f.year - 1835));
for (const [k, e] of Object.entries(ENGINES)) add({ ...e, id: `engine:${k}`, branch: 'engines', needs: [e.after && `engine:${e.after}`] }, e.cost * 0.95);
const series = (key, branch, list, base, grow) => list.forEach((v, i) => add({ ...v, id: `${key}:${i}`, branch, needs: [i && `${key}:${i - 1}`] }, base ? base * grow ** i : 5000 * 1.02 ** (v.year - 1840)));
series('wagon', 'wagons', WAGONS, 4500, 1.85);
series('rail', 'lines', RAILS, 4000, 1.75);
series('bridge', 'lines', BRIDGES, 4000, 1.75);
series('tunnel', 'lines', TUNNELS, 5500, 1.85);
series('station', 'stations', STATIONS, 4000, 1.9);
series('reach', 'stations', IMPROVE.reach, 9000, 2.2);
add({ id: 'wires', branch: 'lines', name: 'Overhead wires', year: 1950, note: 'Puts wires over all your track, for electric engines', needs: ['rail:3', 'grid'] }, 40000);
for (const [key, field] of [['power', 'engines'], ['life', 'engines'], ['care', 'savings'], ['comfort', 'wagons'], ['load', 'stations'], ['build', 'savings'], ['run', 'savings'], ['shop', 'savings']]) series(key, field, IMPROVE[key]);
// Wagons that have to be invented before their cargo can be carried.
export const NEEDED_FOR = { oil: 'tanker', fuel: 'tanker', chemicals: 'tanker', plastics: 'hopper' };

export const BUDGETS = [0, 100, 250, 500, 750, 1000, 1500, 2500, 4000, 6000, 10000, 15000, 25000]; // a month
export const MAX_PROJECTS = 5;
// Work done in a year by one project for so much a month. Doubling the money gives 80% more, not twice as much.
export const workDone = month => 5000 * (month * 12 / 5000) ** Math.log2(1.8);
// Running several projects at once shares out the same staff, so each goes a little slower.
export const TEAMWORK = [1, 1, 0.97, 0.92, 0.85, 0.76];
// Work needed. Being far ahead of the times is hard; catching up with what others know is easier.
export function workNeeded(t, year) {
  const ahead = t.year - year;
  return t.cost * (ahead > 0 ? 2 ** (ahead / 5) : Math.max(0.4, 1 + ahead / 40));
}

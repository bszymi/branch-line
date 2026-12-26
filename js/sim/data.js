// Everything you would tune to change the balance of the game lives here.
// Speeds are in tiles per second at normal game speed.

export const FIRST_YEAR = 1830;
export const STARTS = { 1830: 90000, 1900: 135000, 1950: 200000 }; // starting year -> cash
export const BANKRUPT = -100000; // a company this deep in the red is closed down
export const LOAN_STEP = 20000;
export const LOAN_MAX = 160000;
export const LOAN_RATE = 0.08; // per year

export const DAYS_PER_SECOND = 1; // at normal speed
export const CATCHMENT = 3; // tiles around each platform tile, before anything is invented
export const MAX_WAIT_DAYS = 30; // longest a train waits for a full load
export const MAX_TRACKS = 4; // side by side in one go
export const SIGNAL_GAP = 5; // tiles between signals placed in a row

export const LOAD_RATE = 16; // units loaded in a day, before improvements

export const COST = {
  track: 650, // per tile of track
  slope: 400, // per level climbed
  trees: 100, // clearing a wooded tile
  platform: 2000, // per platform tile
  upkeep: 12, // per track piece per month
  staff: 20, // per platform tile per month
  earth: 400, // moving one corner of the ground by one level
  signal: 300,
  institute: 20000,
};
export const FARE_LEVEL = 0.72; // scales everything customers pay: the first thing to change if money comes too easily
// Wages and materials get dearer over the years, and with them everything you pay each month.
export const wages = year => 1 + (year - FIRST_YEAR) / 45;

// weight is how heavy a full wagon is to pull. look picks the wagon body.
const K = (name, unit, rate, patience, perWagon, weight, wagon, wagonCost, look, color) => ({ name, unit, rate, patience, perWagon, weight, wagon, wagonCost, look, color });
export const CARGO = {
  passengers: K('Passengers', '', 3.2, 30, 30, 0.12, 'Coach', 1500, 'coach', '#e9b44c'),
  coal: K('Coal', ' t', 3.7, 70, 20, 0.2, 'Coal wagon', 1000, 'coal', '#2d2f36'),
  timber: K('Timber', ' t', 3.5, 80, 20, 0.18, 'Log wagon', 1000, 'timber', '#8a5a34'),
  planks: K('Planks', ' t', 4.4, 70, 20, 0.16, 'Flat wagon', 1000, 'planks', '#cfae7a'),
  goods: K('Goods', ' crates', 6.4, 45, 18, 0.13, 'Goods van', 1300, 'goods', '#3f7f9c'),
  oil: K('Oil', ' kl', 3.9, 80, 20, 0.2, 'Tank wagon', 1500, 'tank', '#5b3a68'),
  fuel: K('Fuel', ' kl', 5, 55, 20, 0.19, 'Tank wagon', 1500, 'tank', '#c23b3b'),
  chemicals: K('Feedstock', ' t', 4.4, 60, 20, 0.19, 'Tank wagon', 1700, 'tank', '#6a9a3b'),
  plastics: K('Plastics', ' t', 5.4, 60, 18, 0.12, 'Hopper wagon', 1600, 'hopper', '#d0659b'),
};

// pull is how well an engine accelerates and climbs with a load.
const E = (name, year, kind, speed, pull, cost, upkeep, note, after) => ({
  name, year, kind, speed, pull, note, after,
  cost: Math.round(cost * (1.5 + (year - FIRST_YEAR) / 90) / 500) * 500, // the list below is in old money
  upkeep: upkeep * 7, // a year, at the wages of 1830
});
export const ENGINES = {
  pioneer: E('Pioneer', 1830, 'steam', 0.95, 0.75, 4000, 500, 'Where it all began'),
  hauler: E('Colliery Hauler', 1838, 'steam', 0.85, 1.15, 5000, 600, 'Slow, but it pulls', 'pioneer'),
  single: E('Swift Single', 1847, 'steam', 1.35, 0.8, 6500, 800, 'One huge pair of wheels, made for speed', 'pioneer'),
  ironside: E('Ironside', 1855, 'steam', 1.15, 1.35, 7500, 850, 'Six coupled wheels for heavy goods', 'hauler'),
  meteor: E('Meteor', 1866, 'steam', 1.65, 1.05, 9500, 1100, 'The first true express', 'single'),
  tank: E('Branch Tank', 1875, 'steam', 1.4, 1.2, 8000, 800, 'Cheap to run on short lines', 'ironside'),
  mammoth: E('Mammoth', 1889, 'steam', 1.35, 2.0, 12500, 1500, 'Eight wheels, for hills and coal', 'ironside'),
  flyer: E('Atlantic Flyer', 1898, 'steam', 2.1, 1.35, 15500, 1900, 'Light and very fast', 'meteor'),
  allrounder: E('Ten Wheeler', 1908, 'steam', 1.95, 1.75, 17000, 2000, 'Good at everything', 'mammoth'),
  pacific: E('Royal Pacific', 1922, 'steam', 2.5, 1.8, 23000, 2600, 'Pride of the main line', 'flyer'),
  streamliner: E('Silver Arrow', 1935, 'steam', 3.0, 1.9, 31000, 3200, 'Streamlined record breaker', 'pacific'),
  titan: E('Titan', 1948, 'steam', 2.2, 2.9, 30000, 3300, 'The strongest steam engine', 'allrounder'),
  diesel: E('Pathfinder Diesel', 1952, 'diesel', 2.4, 2.4, 33000, 2600, 'Clean, and cheaper to run', 'allrounder'),
  electric: E('Overhead Electric', 1958, 'electric', 3.1, 2.8, 45000, 2500, 'Quick off the mark'),
  twin: E('Twin Diesel', 1963, 'diesel', 2.9, 3.1, 44000, 3300, 'Two engines in one body', 'diesel'),
  intercity: E('Intercity 200', 1976, 'diesel', 3.6, 2.9, 62000, 4000, 'High speed without wires', 'twin'),
  regent: E('Regent Electric', 1988, 'electric', 4.1, 3.5, 80000, 4000, 'Fast express for busy lines', 'electric'),
  bullet: E('Kingfisher', 1999, 'electric', 5.0, 3.5, 115000, 5200, 'The fastest train on the map', 'regent'),
  atlas: E('Atlas Hybrid', 2012, 'diesel', 3.5, 4.8, 98000, 4200, 'Moves anything, anywhere', 'intercity'),
};

// An engine goes out of production once it is this old and you know two newer ones at least as fast and as strong.
export const RETIRE_AGE = 25;
export const RETIRE_AFTER = 2;

// ---- Maintenance. Half of an engine's upkeep is crew and fuel, the other half is looking after it. ----
export const LIFESPAN = 20; // years on the normal budget
export const CARE = {
  low: { name: 'Low', cost: 0.5, wear: 1.7 },
  normal: { name: 'Normal', cost: 1, wear: 1 },
  high: { name: 'High', cost: 1.8, wear: 0.65 },
};
export const WORN_OUT = 1.5; // lifespans after which a train is taken out of service
// Chance of breaking down on any day. It rises slowly, then steeply once the lifespan is over.
export const breakdownRisk = wear => 0.0004 * (0.5 + wear) + 0.012 * Math.max(0, wear - 1);
export const REPAIR_DAYS = [4, 10];

export const WAGONS = [
  { name: 'Timber-framed wagons', year: 1830, carry: 0.75, limit: 1.45, price: 0.7, note: 'Four wheels and hand brakes' },
  { name: 'Iron-framed wagons', year: 1872, carry: 1, limit: 2.2, price: 1, note: 'Carry a third more' },
  { name: 'Bogie wagons', year: 1922, carry: 1.3, limit: 3.2, price: 1.7, note: 'Smoother, bigger and faster' },
  { name: 'Air-braked wagons', year: 1968, carry: 1.7, limit: 4.2, price: 2.8, note: 'Safe at high speed' },
  { name: 'Lightweight wagons', year: 1994, carry: 2, limit: 5.2, price: 4, note: 'Aluminium bodies' },
];
export const RAILS = [
  { name: 'Plateway', year: 1830, limit: 1.0 },
  { name: 'Iron rails', year: 1836, limit: 1.5, note: 'Raises the speed limit on all your track' },
  { name: 'Steel rails', year: 1862, limit: 2.2, note: 'Raises the speed limit on all your track' },
  { name: 'Heavy rails', year: 1912, limit: 3.1, note: 'Raises the speed limit on all your track' },
  { name: 'Welded rails', year: 1960, limit: 4.1, note: 'Raises the speed limit on all your track' },
  { name: 'High-speed track', year: 1986, limit: 5.2, note: 'Raises the speed limit on all your track' },
];
// cost is per tile, on top of the track. span is the longest one you can build.
export const BRIDGES = [
  { name: 'Timber trestle', year: 1830, cost: 1500, limit: 0.6, span: 8, look: 'timber', note: 'Cheap, but trains must crawl' },
  { name: 'Brick viaduct', year: 1840, cost: 3000, limit: 2.2, span: 14, look: 'brick', note: 'Solid and handsome' },
  { name: 'Iron girder', year: 1866, cost: 4000, limit: 2.6, span: 24, look: 'iron', note: 'Longer reach' },
  { name: 'Steel truss', year: 1902, cost: 5500, limit: 3.4, span: 40, look: 'steel', note: 'Express trains need not slow down' },
  { name: 'Concrete span', year: 1965, cost: 8500, limit: 5.2, span: 64, look: 'concrete', note: 'Any length, any speed' },
];
export const TUNNELS = [
  { name: 'Hand-dug tunnel', year: 1832, cost: 4500, limit: 0.7, span: 7, look: 'timber', note: 'Short and slow' },
  { name: 'Brick-lined tunnel', year: 1848, cost: 6500, limit: 2.2, span: 14, look: 'brick', note: 'Goes through most hills' },
  { name: 'Shield-bored tunnel', year: 1894, cost: 9500, limit: 3.4, span: 28, look: 'iron', note: 'Long, with room for expresses' },
  { name: 'Machine-bored tunnel', year: 1962, cost: 14000, limit: 5.2, span: 64, look: 'concrete', note: 'Any length, any speed' },
];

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

export const STATIONS = [ // longest platform, and most tracks side by side
  { name: 'Country halts', year: 1830, length: 4, lanes: 2, note: 'Platforms up to 4 tiles long, with 2 tracks' },
  { name: 'Junction stations', year: 1846, length: 5, lanes: 4, note: 'Platforms up to 5 tiles long, with 4 tracks' },
  { name: 'Great termini', year: 1868, length: 6, lanes: 6, note: 'Platforms up to 6 tiles long, with 6 tracks' },
];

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

// Fares: what you charge against how many customers choose you.
export const FARES = { '-1': { name: 'Low', pay: 0.8, draw: 1.7, rating: 0.1 }, 0: { name: 'Normal', pay: 1, draw: 1, rating: 0 }, 1: { name: 'High', pay: 1.2, draw: 0.6, rating: -0.12 } };

// ---- Industries. makes: a month from the ground. turns: made from each unit brought in. ----
export const INDUSTRY = {
  mine: { name: 'Coal Mine', short: 'Colliery', takes: [], makes: { coal: 230 } },
  power: { name: 'Power Station', short: 'Power Station', takes: ['coal'] },
  forest: { name: 'Forest', short: 'Woods', takes: [], makes: { timber: 190 } },
  sawmill: { name: 'Sawmill', short: 'Sawmill', takes: ['timber'], turns: { planks: 0.8 } },
  factory: { name: 'Goods Factory', short: 'Factory', takes: ['planks', 'plastics'], turns: { goods: 0.9 } },
  wells: { name: 'Oil Wells', short: 'Oilfield', takes: [], makes: { oil: 210 } },
  rig: { name: 'Oil Rig', short: 'Quay', takes: [], makes: { oil: 340 } },
  refinery: { name: 'Petrochemical Plant', short: 'Refinery', takes: ['oil'], turns: { fuel: 0.6, chemicals: 0.4 } },
  plastics: { name: 'Plastics Plant', short: 'Plastics', takes: ['chemicals'], turns: { plastics: 0.9 } },
};
// New works open around these years, a little earlier or later on each map.
export const OPENINGS = [['factory', 1842], ['wells', 1861], ['refinery', 1863], ['mine', 1880], ['wells', 1905], ['factory', 1926], ['plastics', 1937], ['rig', 1956], ['refinery', 1960], ['rig', 1979]];
// What towns buy: homes in reach needed before they want it, and how much a delivery helps the town grow.
export const DEMAND = { passengers: { homes: 4, grow: 1 }, planks: { homes: 10, grow: 1 }, goods: { homes: 10, grow: 2 }, fuel: { homes: 8, grow: 1.5 } };

// style is how each rival tries to beat you: where its research money and its fares go.
export const STYLES = {
  speed: { about: 'Spends on fast, strong engines', fields: { engines: 4, lines: 3, stations: 1, wagons: 1, savings: 1 }, prefer: ['engine', 'rail', 'power'], care: 'normal', fares: { passengers: 0, freight: 0 } },
  thrift: { about: 'Runs cheaply and undercuts your tickets', fields: { engines: 1.5, lines: 1.5, stations: 2, wagons: 1.5, savings: 4 }, prefer: ['run', 'build', 'shop', 'care', 'load'], care: 'low', fares: { passengers: -1, freight: 0 } },
  comfort: { about: 'Quiet, comfortable coaches at higher fares', fields: { engines: 2, lines: 2, stations: 2, wagons: 4, savings: 1 }, prefer: ['comfort', 'wagon', 'life'], care: 'high', fares: { passengers: 1, freight: 0 } },
};
export const RIVALS = [
  { name: 'Northern Counties Railway', color: '#1f5f8b', style: 'speed' },
  { name: 'Marlow & Eastern', color: '#c2620e', style: 'thrift' },
  { name: 'Great Vale Company', color: '#4b7a2b', style: 'comfort' },
];

export const LOCO_LEN = 1;
export const WAGON_LEN = 0.5;
export const trainLength = wagons => LOCO_LEN + wagons * WAGON_LEN;
export const maxWagons = platformLen => Math.max(0, Math.floor((platformLen - LOCO_LEN) / WAGON_LEN));
export const wagonCarries = (cargo, gen) => Math.round(CARGO[cargo].perWagon * WAGONS[gen].carry);
export const wagonPrice = (cargo, gen) => Math.round(CARGO[cargo].wagonCost * 1.4 * WAGONS[gen].price / 10) * 10;

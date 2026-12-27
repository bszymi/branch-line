// Rails, bridges, tunnels and stations, from the simplest to the best.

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

export const STATIONS = [ // longest platform, and most tracks side by side
  { name: 'Country halts', year: 1830, length: 4, lanes: 2, note: 'Platforms up to 4 tiles long, with 2 tracks' },
  { name: 'Junction stations', year: 1846, length: 5, lanes: 4, note: 'Platforms up to 5 tiles long, with 4 tracks' },
  { name: 'Great termini', year: 1868, length: 6, lanes: 6, note: 'Platforms up to 6 tiles long, with 6 tracks' },
];

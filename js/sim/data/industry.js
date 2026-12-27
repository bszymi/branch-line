// Industries, when they open, and what towns buy.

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

// Engines, wagons, and how both of them age.
import { CARGO } from './cargo.js';
import { FIRST_YEAR } from './rules.js';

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

export const LOCO_LEN = 1;
export const WAGON_LEN = 0.5;
export const trainLength = wagons => LOCO_LEN + wagons * WAGON_LEN;
export const maxWagons = platformLen => Math.max(0, Math.floor((platformLen - LOCO_LEN) / WAGON_LEN));
export const wagonCarries = (cargo, gen) => Math.round(CARGO[cargo].perWagon * WAGONS[gen].carry);
export const wagonPrice = (cargo, gen) => Math.round(CARGO[cargo].wagonCost * 1.4 * WAGONS[gen].price / 10) * 10;

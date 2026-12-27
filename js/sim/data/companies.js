// Rival companies and their ways of competing.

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
  { name: 'Highland Union', color: '#6a4c93', style: 'speed' },
  { name: 'Southport Joint', color: '#17786c', style: 'thrift' },
];

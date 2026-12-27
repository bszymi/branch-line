// Everything that can be carried.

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

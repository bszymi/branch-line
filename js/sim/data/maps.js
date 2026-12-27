// The choices offered when a new map is made, and what each one means to the generator.
export const SIZES = { 64: 'Small', 128: 'Medium', 192: 'Large', 256: 'Huge' }; // tiles along one side

// low: noise below this is water. river: how wide rivers are. cut and steep: where hills begin and how fast they rise.
// top: the highest level. wide: how far apart the hills are. wet: the share of water a map may have.
export const TERRAIN = {
  flat: { name: 'Flat', cut: 0.52, steep: 9, top: 3, wide: 20 },
  gentle: { name: 'Rolling', cut: 0.42, steep: 13, top: 7, wide: 17 },
  hilly: { name: 'Hilly', cut: 0.38, steep: 21, top: 10, wide: 20 },
  alpine: { name: 'Mountains', cut: 0.4, steep: 38, top: 16, wide: 30 },
};
export const WATERS = {
  dry: { name: 'Little', low: 0.12, river: 0.009, wet: [0, 0.14] },
  normal: { name: 'Some', low: 0.24, river: 0.018, wet: [0.02, 0.28] },
  lakes: { name: 'Lakes', low: 0.33, river: 0.03, wet: [0.08, 0.42] },
  islands: { name: 'Islands', low: 0.43, river: 0.034, wet: [0.25, 0.62] },
};
export const AMOUNTS = { few: { name: 'Few', by: 0.55 }, normal: { name: 'Normal', by: 1 }, many: { name: 'Many', by: 1.7 } };
export const WOODS = { few: { name: 'Open', at: 0.68, lone: 0.02 }, normal: { name: 'Normal', at: 0.6, lone: 0.05 }, many: { name: 'Forested', at: 0.49, lone: 0.12 } };

export const MAP_CHOICES = [ // in the order they are shown
  ['size', 'Size', Object.fromEntries(Object.entries(SIZES).map(([k, name]) => [k, { name }]))],
  ['terrain', 'Hills', TERRAIN], ['water', 'Water', WATERS], ['towns', 'Towns', AMOUNTS], ['industry', 'Industries', AMOUNTS], ['woods', 'Woodland', WOODS],
];
export const NORMAL_MAP = { size: 64, terrain: 'gentle', water: 'normal', towns: 'normal', industry: 'normal', woods: 'normal' };
// Unknown or missing choices fall back to the normal ones.
export function mapSettings(given = {}) {
  const out = { ...NORMAL_MAP };
  for (const [key, , options] of MAP_CHOICES) if (Object.hasOwn(options, given[key])) out[key] = key === 'size' ? Number(given[key]) : given[key];
  return out;
}

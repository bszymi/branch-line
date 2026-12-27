// Line drawings for the tools.
import { icon } from './format.js';

export const ICONS = {
  look: icon('<path d="M5 3l14 8-6 1.5L10 19z"/>'),
  track: icon('<path d="M8 3L5 21M16 3l3 18M7.4 7h9.2M6.7 12h10.6M5.9 17h12.2"/>'),
  station: icon('<path d="M3 9h18M5 9l2-4h10l2 4M6 9v8M18 9v8M2 17h20M2 20h20"/>'),
  bridge: icon('<path d="M2 9h20M2 13h20M5 13v7M19 13v7M8.500 20a3.500 4.500 0 017 0M2 9l3-3h14l3 3"/>'),
  tunnel: icon('<path d="M3 20v-8a9 9 0 0118 0v8zM8 20v-7a4 4 0 018 0v7M12 17v3"/>'),
  signal: icon('<path d="M9 21V8M6 21h6"/><rect x="5" y="2" width="8" height="6" rx="3"/><path d="M15 14h6M18.500 11l3 3-3 3"/>'),
  clear: icon('<path d="M3 17h11a2.500 2.500 0 010 4H4.500a2 2 0 01-1.500-4zM5 17v-5h5l2 5M14 15l3-6M17 9h4l-2 7c-2 0-4-1-5-3"/>'),
  undo: icon('<path d="M8 5L4 9l4 4M4 9h10a5.500 5.500 0 010 11H8"/>'),
  shop: icon('<path d="M4 16V9h7v7M11 11h6v5M4 9V7h7M15 11V7M2 16h18l1 2"/><circle cx="7" cy="18.500" r="2"/><circle cx="14" cy="18.500" r="2"/>'),
  trains: icon('<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1.300"/><circle cx="4" cy="12" r="1.300"/><circle cx="4" cy="18" r="1.300"/>'),
  research: icon('<path d="M9 3h6M10 3v6L4.500 18.500A1.700 1.700 0 006 21h12a1.700 1.700 0 001.500-2.500L14 9V3M7.500 14h9"/>'),
  companies: icon('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
};
for (const k in ICONS) ICONS[k] = ICONS[k].replace(/(\d)\.(\d)00/g, '$1.$2');

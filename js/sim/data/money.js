// Money: what you start with, what things cost, what customers pay.
import { FIRST_YEAR } from './rules.js';

export const STARTS = { 1830: 90000, 1900: 135000, 1950: 200000 }; // starting year -> cash
export const BANKRUPT = -100000; // a company this deep in the red is closed down
export const LOAN_STEP = 20000;
export const LOAN_MAX = 160000;
export const LOAN_RATE = 0.08; // per year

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

// Fares: what you charge against how many customers choose you.
export const FARES = { '-1': { name: 'Low', pay: 0.8, draw: 1.7, rating: 0.1 }, 0: { name: 'Normal', pay: 1, draw: 1, rating: 0 }, 1: { name: 'High', pay: 1.2, draw: 0.6, rating: -0.12 } };

/*
 * rng.js — a seeded random number generator (a small helper, not a layer).
 *
 * Math.random() gives different numbers on every page load, so the forest
 * would be laid out differently each time. A "seeded" generator starts from
 * a number you choose (the seed) and always produces the same sequence from
 * it. Same seed = same forest, every visit. Change the seed and you get a
 * different, but again repeatable, forest.
 *
 * This one is a well-known tiny algorithm called mulberry32. It returns
 * numbers from 0 (inclusive) to 1 (exclusive), just like Math.random().
 */

export function makeRng(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

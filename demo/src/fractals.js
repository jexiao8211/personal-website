/*
 * fractals.js — six of the pictures in cycle.js, each drawn by one small
 * rule applied over and over: ferns, flames, branching trees, Julia dust,
 * the chaos game and frost.
 *
 * In most of them every point has a fixed random "address": which way it
 * goes at each step of the rule. The rule's numbers drift slowly, so a
 * point slides to its new place and the figure keeps changing without
 * ever jumping.
 *
 * Lengths are in "bands": the picture's height is 1, and (0, 0) is its
 * middle. `wide` is how many bands wide the picture is. Like every
 * picture in cycle.js each gives { count, points, step }; points holds
 * x, y, dot size and darkness for each point.
 */

import { smooth } from './attractors.js';

const GROUND = -0.47; // where things that stand on the ground stand

// `depth` choices for each of `count` points, each made by pick().
function addresses(count, depth, pick) {
  const address = new Uint8Array(count * depth);
  for (let i = 0; i < address.length; i++) address[i] = pick();
  return address;
}

// Ferns: the Barnsley fern, four rules. The main rule's turn drifts, so the fronds curl and uncurl.
export function makeFerns(count, wide, random) {
  const DEPTH = 14;
  const address = addresses(count, DEPTH, () => {
    const r = random();
    return r < 0.02 ? 0 : r < 0.86 ? 1 : r < 0.93 ? 2 : 3; // stem, the next frond up, a left leaflet, a right leaflet
  });
  const many = Math.max(2, Math.min(6, Math.round(wide * 1.7))), ferns = [];
  for (let k = 0; k < many; k++) {
    const x = (-0.5 + (k + 0.5 + (random() - 0.5) * 0.6) / many) * wide * 0.9, lean = (random() - 0.5) * 0.5;
    ferns.push({
      x,
      scale: 0.085 * (0.7 + random() * 0.35),
      lean: k === 0 || k === many - 1 ? Math.sign(x) * Math.abs(lean) : lean, // the two end ferns lean inward, so they stay in the picture
      phase: random() * 6.283,
      flip: random() < 0.5 ? -1 : 1,
      near: 0.4 + random() * 0.6,
    });
  }
  const points = new Float32Array(count * 4);
  let time = 0;
  function step(dt) {
    time += dt;
    for (const fern of ferns) {
      const curl = 0.05 + 0.07 * Math.sin(time * 0.5 + fern.phase), lean = fern.lean + 0.1 * Math.sin(time * 0.3 + fern.phase);
      fern.cos = 0.85 * Math.cos(curl); fern.sin = 0.85 * Math.sin(curl);
      fern.cosLean = Math.cos(lean); fern.sinLean = Math.sin(lean);
    }
    for (let i = 0; i < count; i++) {
      const fern = ferns[i % many];
      let x = 0, y = 0;
      for (let q = DEPTH - 1, from = i * DEPTH; q >= 0; q--) {
        const rule = address[from + q];
        let nx, ny;
        if (rule === 0) { nx = 0; ny = 0.16 * y; }
        else if (rule === 1) { nx = fern.cos * x + fern.sin * y; ny = -fern.sin * x + fern.cos * y + 1.6; }
        else if (rule === 2) { nx = 0.2 * x - 0.26 * y; ny = 0.23 * x + 0.22 * y + 1.6; }
        else { nx = -0.15 * x + 0.28 * y; ny = 0.26 * x + 0.24 * y + 0.44; }
        x = nx; y = ny;
      }
      x *= fern.flip * fern.scale; y *= fern.scale;
      const at = i * 4;
      points[at] = fern.x + x * fern.cosLean - y * fern.sinLean;
      points[at + 1] = GROUND + x * fern.sinLean + y * fern.cosLean;
      points[at + 2] = 0.6 + 0.3 * fern.near;
      points[at + 3] = 0.35 + 0.55 * fern.near;
    }
  }
  return { count, points, step };
}

// Flames: every point starts somewhere at random and takes the same few steps of one bending rule
// (a de Jong map: each step is sines and cosines of the last place). The rule's four numbers drift,
// so the wisps of smoke it settles into keep folding into new ones.
export function makeFlames(count, wide, random) {
  const STEPS = 7;
  const REST_LEAST = 1.75, DRIFT = 0.4; // a number never comes nearer 0 than their difference: much nearer, and the smoke thins to a few lines
  const startX = new Float32Array(count), startY = new Float32Array(count), points = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { startX[i] = random() * 4 - 2; startY[i] = random() * 4 - 2; }
  // The four numbers: where each rests, where it is in its drift, and how fast it drifts.
  const numbers = [0, 1, 2, 3].map(() => ({ rest: (random() < 0.5 ? -1 : 1) * (REST_LEAST + random() * 0.9), phase: random() * 6.283, pace: 0.05 + random() * 0.07 }));
  const across = Math.min(wide * 0.2, 0.55); // the rule's own space runs -2 to 2 each way
  let time = random() * 50;
  function step(dt) {
    time += dt;
    const [a, b, c, d] = numbers.map(({ rest, phase, pace }) => rest + DRIFT * Math.sin(time * pace + phase));
    for (let i = 0; i < count; i++) {
      let x = startX[i], y = startY[i];
      for (let q = 0; q < STEPS; q++) {
        const nx = Math.sin(a * y) - Math.cos(b * x);
        y = Math.sin(c * x) - Math.cos(d * y);
        x = nx;
      }
      const at = i * 4;
      points[at] = x * across;
      points[at + 1] = y * 0.22;
      points[at + 2] = 0.8;
      points[at + 3] = 0.95;
    }
  }
  return { count, points, step };
}

// Branches: trees drawn by one rule (split in two, shorter each time). The split angle breathes, so each opens and closes.
export function makeBranches(count, wide, random) {
  const LEVELS = 9;
  const many = Math.max(1, Math.min(5, Math.round(wide * 1.1)));
  // Each point lies on one branch: how many splits up it is, which way it went at each (one bit a split), and how far along.
  const level = new Uint8Array(count), turns = new Uint16Array(count), along = new Float32Array(count), points = new Float32Array(count * 4);
  const weight = Array.from({ length: LEVELS }, (_, q) => 1.3 ** q), total = weight.reduce((sum, w) => sum + w, 0); // more points on the many small branches
  for (let i = 0; i < count; i++) {
    let r = random() * total, q = 0;
    while (q < LEVELS - 1 && r > weight[q]) r -= weight[q++];
    level[i] = q; turns[i] = (random() * 65536) | 0; along[i] = random();
  }
  const trees = [], room = (wide * 0.85) / many; // how wide a share of the picture each tree has: a crown is about 3.3 trunks across
  for (let k = 0; k < many; k++) {
    trees.push({ x: (-0.5 + (k + 0.5 + (random() - 0.5) * 0.3) / many) * wide * 0.85, trunk: Math.min(0.2 * (0.7 + random() * 0.4), room / 3.3), phase: random() * 6.283, near: 0.4 + random() * 0.6 });
  }
  let time = 0;
  function step(dt) {
    time += dt;
    for (let i = 0; i < count; i++) {
      const tree = trees[i % many], split = 0.4 + 0.17 * Math.sin(time * 0.4 + tree.phase), lean = 0.07 * Math.sin(time * 0.55 + tree.phase * 2);
      let x = tree.x, y = GROUND, heading = 1.5708 + lean, length = tree.trunk;
      for (let q = 0; q < level[i]; q++) {
        x += Math.cos(heading) * length; y += Math.sin(heading) * length;
        heading += ((turns[i] >> q) & 1 ? split : -split) + lean;
        length *= 0.74;
      }
      const at = i * 4;
      points[at] = x + Math.cos(heading) * length * along[i];
      points[at + 1] = y + Math.sin(heading) * length * along[i];
      points[at + 2] = 0.6 + 0.3 * tree.near;
      points[at + 3] = 0.35 + 0.55 * tree.near;
    }
  }
  return { count, points, step };
}

// Julia dust: points on the edge of a Julia set, found by running its rule (square, then add one fixed number)
// backwards. That number circles slowly, so spirals wind, break into dust and join again.
export function makeJulia(count, wide, random) {
  const DEPTH = 14;
  const signs = new Uint16Array(count), points = new Float32Array(count * 4); // going backwards there are two square roots at each step: one bit picks
  for (let i = 0; i < count; i++) signs[i] = (random() * 65536) | 0;
  const across = Math.min(wide * 0.26, 0.6);
  let time = random() * 40;
  function step(dt) {
    time += dt;
    const angle = time * 0.11, cx = 0.7885 * Math.cos(angle), cy = 0.7885 * Math.sin(angle);
    for (let i = 0; i < count; i++) {
      let x = 1, y = 0.3;
      for (let q = 0; q < DEPTH; q++) {
        const fromX = x - cx, fromY = y - cy, size = Math.sqrt(fromX * fromX + fromY * fromY), sign = (signs[i] >> q) & 1 ? -1 : 1;
        x = sign * Math.sqrt((size + fromX) / 2);
        y = sign * (fromY < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (size - fromX) / 2));
      }
      const at = i * 4;
      points[at] = x * across;
      points[at + 1] = y * 0.3;
      points[at + 2] = 0.9;
      points[at + 3] = 0.95;
    }
  }
  return { count, points, step };
}

// The chaos game: a point that keeps hopping part of the way to one of three corners draws triangles inside
// triangles. The corners and the length of the hop drift.
export function makeChaos(count, wide, random) {
  const DEPTH = 9;
  const address = addresses(count, DEPTH, () => (random() * 3) | 0), points = new Float32Array(count * 4);
  const drift = [0, 1, 2].map(() => [random() * 6.283, random() * 6.283]), corner = new Float32Array(6);
  const across = Math.min(wide * 0.4, 1.3);
  let time = random() * 30;
  function step(dt) {
    time += dt;
    const hop = 0.5 + 0.06 * Math.sin(time * 0.3);
    for (let j = 0; j < 3; j++) {
      const angle = j * 2.0944 + 1.5708 + time * 0.05;
      corner[j * 2] = Math.cos(angle) * across + 0.12 * Math.sin(time * 0.21 + drift[j][0]);
      corner[j * 2 + 1] = Math.sin(angle) * 0.42 + 0.05 * Math.sin(time * 0.27 + drift[j][1]);
    }
    // The dots fill the triangle, so the box round its corners is the box round the picture: its middle goes on the picture's middle.
    const midX = (Math.min(corner[0], corner[2], corner[4]) + Math.max(corner[0], corner[2], corner[4])) / 2;
    const midY = (Math.min(corner[1], corner[3], corner[5]) + Math.max(corner[1], corner[3], corner[5])) / 2;
    for (let i = 0; i < count; i++) {
      let x = 0, y = 0;
      for (let q = DEPTH - 1, from = i * DEPTH; q >= 0; q--) {
        const j = address[from + q] * 2;
        x = corner[j] + (x - corner[j]) * hop;
        y = corner[j + 1] + (y - corner[j + 1]) * hop;
      }
      const at = i * 4;
      points[at] = x - midX;
      points[at + 1] = y - midY;
      points[at + 2] = 0.8;
      points[at + 3] = 0.9;
    }
  }
  return { count, points, step };
}

// Frost: crystals grow outward from a few seeds, each new point budding from a tip or from a recent branch.
// (True frost growth, where drifting specks stick where they touch, is too slow to redo for every new frost:
// this is a cheaper rule that looks alike.)
// restart() begins a new frost, already a little grown. cycle.js calls it as the change to the frost begins,
// so the dots arrive at a small frost that goes on growing while it is shown, however long the wait was.
export function makeFrost(count, wide, random) {
  const GROWS_IN = 20, HEAD_START = 7; // seconds a frost takes to grow, and how far into that a new one starts
  const BUD = 0.0075; // how far a new point is from the one it buds from
  const x = new Float32Array(count), y = new Float32Array(count), heading = new Float32Array(count), points = new Float32Array(count * 4);
  const seeds = Math.max(3, Math.min(5, Math.round(wide * 1.3)));
  let age = 0; // seconds into its growth
  function grow() {
    age = HEAD_START;
    for (let i = 0; i < count; i++) {
      if (i < seeds * 6) { // the first few points start the seeds
        const k = i % seeds;
        x[i] = (-0.5 + (k + 0.5) / seeds) * wide * 0.8 + (random() - 0.5) * 0.1; y[i] = (random() - 0.5) * 0.3; heading[i] = random() * 6.283;
        continue;
      }
      // Mostly from the tip of its own arm; otherwise from one of the last few hundred points, which starts a side branch.
      let from = random() < 0.62 ? i - seeds : Math.max(0, i - 1 - ((random() * Math.min(i, 700)) | 0));
      for (let tries = 0; ; tries++) {
        heading[i] = heading[from] + (random() - 0.5) * 1.1;
        x[i] = x[from] + Math.cos(heading[i]) * BUD; y[i] = y[from] + Math.sin(heading[i]) * BUD;
        if ((Math.abs(y[i]) < 0.46 && Math.abs(x[i]) < wide * 0.48) || tries === 6) break;
        from = (random() * i) | 0; // it left the picture: bud from somewhere else
      }
    }
    // The grown frost moved so the middle of the box round it is the picture's middle.
    let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity;
    for (let i = 0; i < count; i++) {
      left = Math.min(left, x[i]); right = Math.max(right, x[i]); low = Math.min(low, y[i]); high = Math.max(high, y[i]);
    }
    const midX = (left + right) / 2, midY = (low + high) / 2;
    for (let i = 0; i < count; i++) { x[i] -= midX; y[i] -= midY; }
  }
  grow();
  function step(dt) {
    age += dt;
    const grown = smooth(age / GROWS_IN) * count;
    for (let i = 0, at = 0; i < count; i++, at += 4) {
      points[at] = x[i];
      points[at + 1] = y[i];
      points[at + 2] = 0.8;
      points[at + 3] = 0.95 * smooth((grown - i) / 150 + 0.02); // the points appear in the order they grew
    }
  }
  return { count, points, step, restart: grow };
}

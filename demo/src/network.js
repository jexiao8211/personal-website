/*
 * network.js — one of the pictures in cycle.js: a network that grows the
 * way slime mould does.
 *
 * Thousands of walkers move over a grid. Each leaves a trail that spreads
 * and fades, looks a little way ahead, and turns toward the strongest
 * trail it finds. That alone makes them gather into a web of paths.
 * A few food points wander about and give off the same scent, so the web
 * keeps re-routing to join them. The network drifts between three ways of
 * behaving: routes between the food points, strands whose reach breathes
 * in and out, and strands that lean one way and then the other.
 *
 * Only the walkers are drawn, one point each. The grid is in cells of
 * CELL CSS pixels; the points it gives are in "bands" like every picture
 * in cycle.js: the picture's height is 1, and (0, 0) is its middle.
 */

import { smooth, makeWanderer } from './attractors.js';

const CELL = 1.35; // CSS pixels across one grid cell
const DENSITY = 0.095; // walkers per cell of the patch they live in
const ROUNDS_A_SECOND = 180; // how many times the walkers move in a second, whatever the screen's frame rate
const ROUNDS_MOST = 6; // the most in one step: below 30 frames a second the network slows rather than make a slow device slower still
const EDGE = 2; // how strongly walkers are put off leaving the patch
const FOOD = 10; // food points
const SCENT = 0.22; // how much scent a food point adds to a cell each round
const CLEARING = 0.22; // a clearing's radius, as a share of the grid's height
const CLEAR_EVERY = 5; // seconds between clearings, more or less
const STAY = [12, 24]; // seconds the network keeps one way of behaving, least and most
const SHIFT = 7; // seconds it takes to change to another
const ROUTES = 0, BREATHE = 1; // the ways of behaving (the third is the tide)

// A soft-edged patch in the middle of the grid, 0 to 1 for each cell: the network
// lives inside it, so nothing has a frame.
function makePatch(across, down) {
  const patch = new Float32Array(across * down);
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      const u = (x / across - 0.5) / 0.45, v = (y / down - 0.5) / 0.46;
      patch[x + y * across] = 1 - smooth((Math.sqrt(u * u + v * v) + 0.08 * Math.sin(x * 0.09) * Math.cos(y * 0.13) - 0.74) / 0.26);
    }
  }
  return patch;
}

// Food points well inside the patch and apart from each other, each wandering round its own loop.
// place(time) writes where their scent is added into `scent`.
function makeFood(across, down, patch, random) {
  const scent = new Float32Array(across * down), food = [];
  for (let tries = 0; food.length < FOOD && tries < 5000; tries++) {
    const x = random() * across, y = random() * down;
    if (patch[(x | 0) + (y | 0) * across] > 0.95 && food.every((other) => Math.hypot(other.x - x, other.y - y) > down * 0.26)) {
      food.push({ x, y, pace: 0.12 + random() * 0.2, phase: random() * 6.283, reach: down * (0.12 + random() * 0.16) });
    }
  }
  function place(time) {
    scent.fill(0);
    for (const { x, y, pace, phase, reach } of food) {
      const cx = x + Math.cos(time * pace + phase) * reach * 1.6, cy = y + Math.sin(time * pace * 1.3 + phase) * reach * 0.7;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const px = (cx + dx) | 0, py = (cy + dy) | 0;
          if (dx * dx + dy * dy <= 5 && px > 0 && py > 0 && px < across - 1 && py < down - 1) scent[px + py * across] = SCENT;
        }
      }
    }
  }
  place(0);
  return { scent, place };
}

// The picture, for a canvas of this size in CSS pixels. It gives { count, points, step };
// points holds x, y, dot size and darkness for each walker.
export function makeNetwork(cssWidth, cssHeight, random) {
  const across = Math.max(60, Math.round(cssWidth / CELL)), down = Math.max(30, Math.round(cssHeight / CELL)), cells = across * down;
  const wide = cssWidth / cssHeight;
  const patch = makePatch(across, down), food = makeFood(across, down, patch, random);
  let trail = new Float32Array(cells), trailNext = new Float32Array(cells);
  let scent = new Float32Array(cells), scentNext = new Float32Array(cells); // the food's own scent: sensed like a trail
  const taken = new Uint8Array(cells); // two walkers never share a cell

  let inside = 0;
  for (let i = 0; i < cells; i++) if (patch[i] > 0.5) inside++;
  const count = Math.round(inside * DENSITY);
  const x = new Float32Array(count), y = new Float32Array(count), heading = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let tries = 0;
    do { x[i] = random() * across; y[i] = random() * down; } while (patch[(x[i] | 0) + (y[i] | 0) * across] < 0.5 && tries++ < 500);
    heading[i] = random() * 6.283;
  }
  const points = new Float32Array(count * 4);
  const mix = makeWanderer(random, 3, STAY, SHIFT);
  let time = 0, clearAt = CLEAR_EVERY;
  let owed = 0; // rounds the walkers are due: it carries the part of a round left over from the last step

  // How much a walker likes the cell at x, y: trail and scent, less outside the patch.
  function sense(atX, atY) {
    const px = atX | 0, py = atY | 0;
    if (px < 0 || py < 0 || px >= across || py >= down) return -9;
    const i = px + py * across;
    return Math.min(trail[i] + scent[i], 1.6) - (1 - patch[i]) * EDGE;
  }

  // A clearing: the trail in a round patch is wiped and the walkers there scatter, so that part has to regrow.
  function clear() {
    const cx = across * (0.25 + random() * 0.5), cy = down * (0.3 + random() * 0.4), r = down * CLEARING;
    for (let py = Math.max(1, (cy - r) | 0); py < Math.min(down - 1, cy + r); py++) {
      for (let px = Math.max(1, (cx - r) | 0); px < Math.min(across - 1, cx + r); px++) {
        if ((px - cx) ** 2 + (py - cy) ** 2 < r * r) trail[px + py * across] = 0;
      }
    }
    for (let i = 0; i < count; i++) {
      if ((x[i] - cx) ** 2 + (y[i] - cy) ** 2 < r * r) heading[i] = Math.atan2(y[i] - cy, x[i] - cx) + (random() - 0.5);
    }
  }

  // Every walker looks ahead, ahead-left and ahead-right, turns toward the strongest, and moves one cell.
  function walk(far, lean, fan, turn, drop) {
    for (let i = 0; i < count; i++) {
      const h = heading[i] + lean, fromX = x[i], fromY = y[i];
      const ahead = sense(fromX + Math.cos(h) * far, fromY + Math.sin(h) * far);
      const left = sense(fromX + Math.cos(h - fan) * far, fromY + Math.sin(h - fan) * far);
      const right = sense(fromX + Math.cos(h + fan) * far, fromY + Math.sin(h + fan) * far);
      let to = h;
      if (ahead >= left && ahead >= right) to += (random() - 0.5) * 0.1;
      else if (left > right) to -= turn;
      else if (right > left) to += turn;
      else to += (random() - 0.5) * 0.8;
      const toX = fromX + Math.cos(to), toY = fromY + Math.sin(to);
      const fromCell = (fromX | 0) + (fromY | 0) * across, toCell = (toX | 0) + (toY | 0) * across;
      if (toX < 1 || toY < 1 || toX >= across - 1 || toY >= down - 1 || (toCell !== fromCell && taken[toCell])) {
        heading[i] = random() * 6.283; // blocked: try another way next time
        continue;
      }
      taken[fromCell] = 0; taken[toCell] = 1;
      x[i] = toX; y[i] = toY; heading[i] = to;
      trail[toCell] += drop;
    }
  }

  // Trail and scent spread to the cells around them and fade; the food adds its scent.
  function spread(keep, feed) {
    for (let py = 1; py < down - 1; py++) {
      for (let px = 1; px < across - 1; px++) {
        const i = px + py * across, up = i - across, below = i + across;
        trailNext[i] = ((trail[up - 1] + trail[up] + trail[up + 1] + trail[i - 1] + trail[i] + trail[i + 1] + trail[below - 1] + trail[below] + trail[below + 1]) / 9) * keep;
        scentNext[i] = ((scent[up - 1] + scent[up] + scent[up + 1] + scent[i - 1] + scent[i] + scent[i + 1] + scent[below - 1] + scent[below] + scent[below + 1]) / 9) * keep + food.scent[i] * feed;
      }
    }
    [trail, trailNext] = [trailNext, trail];
    [scent, scentNext] = [scentNext, scent];
  }

  function step(dt) {
    time += dt;
    // How the walkers behave right now: a blend of routes, breathing strands and tide strands.
    const share = mix(time), routes = share[ROUTES], strands = 1 - routes, tide = 1 - routes - share[BREATHE];
    const far = 9 * routes + (12 + 9 * Math.sin(time * 0.45)) * share[BREATHE] + 15 * tide; // how far ahead they look
    const lean = 0.075 * Math.sin(time * 0.4) * tide; // the tide: every walker leans one way, then the other
    const fan = 0.5 * routes + 0.32 * strands, turn = 0.45 * routes + 0.24 * strands;
    const keep = 0.8 * routes + 0.87 * strands, drop = 0.32 * routes + 0.5 * strands;
    food.place(time);
    if (time > clearAt) {
      // Clearings are for the strands; while the routes lead, look again in a couple of seconds.
      if (routes < 0.5) { clear(); clearAt = time + CLEAR_EVERY * (0.6 + random() * 0.8); } else clearAt = time + 2;
    }
    owed = Math.min(ROUNDS_MOST, owed + dt * ROUNDS_A_SECOND);
    for (; owed >= 1; owed--) {
      walk(far, lean, fan, turn, drop);
      spread(keep, routes); // the food is only scented while the routes lead
    }
    for (let i = 0, at = 0; i < count; i++, at += 4) {
      points[at] = (x[i] / across - 0.5) * wide;
      points[at + 1] = 0.5 - y[i] / down;
      points[at + 2] = 0.75;
      points[at + 3] = 0.92;
    }
  }

  return { count, points, step };
}

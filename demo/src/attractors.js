/*
 * attractors.js — strange attractors: small sets of equations whose path
 * never repeats but always draws the same figure.
 *
 * cycle.js uses them twice: as one of its pictures (a cloud of points that
 * holds one figure for a while, then flows into another), and as places
 * the points pass through on the way from one picture to the next.
 *
 * Lengths are in "bands": the picture's height is 1, and (0, 0) is its
 * middle. Every figure is fitted to about 0.4 of a band, so a point can
 * pass from one to another.
 */

// For each: the equations (f writes the velocity at x, y, z into out), and
// what fits it to the picture: scale, the point to centre on, and pace.
// The point to centre on is the middle of the box round the figure as the picture draws it (measured on the
// picture's own cloud of points, leaving out the outermost one in a hundred each way), so the figure turns about
// its own middle and sits in the frame.
// A figure with a `start` does not pull stray points onto itself, so it
// also keeps a sample of points that lie on it (sampleOf).
const ATTRACTORS = [
  { // Thomas
    scale: 0.1, centre: [0, 0, 0], pace: 1.5,
    f: (x, y, z, out) => { out[0] = Math.sin(y) - 0.19 * x; out[1] = Math.sin(z) - 0.19 * y; out[2] = Math.sin(x) - 0.19 * z; },
  },
  { // Aizawa
    scale: 0.26, centre: [0, 0, 0.45], pace: 0.55,
    f: (x, y, z, out) => {
      out[0] = (z - 0.7) * x - 3.5 * y;
      out[1] = 3.5 * x + (z - 0.7) * y;
      out[2] = 0.6 + 0.95 * z - (z * z * z) / 3 - (x * x + y * y) * (1 + 0.25 * z) + 0.1 * z * x * x * x;
    },
  },
  { // Halvorsen
    scale: 0.03, centre: [-4.3, -4.3, -4.3], pace: 0.16,
    f: (x, y, z, out) => { out[0] = -1.4 * x - 4 * y - 4 * z - y * y; out[1] = -1.4 * y - 4 * z - 4 * x - z * z; out[2] = -1.4 * z - 4 * x - 4 * y - x * x; },
  },
  { // Rössler
    scale: 0.0274, centre: [0.94, -1.84, 8.93], pace: 0.74, start: [1, 1, 0],
    f: (x, y, z, out) => { out[0] = -y - z; out[1] = x + 0.2 * y; out[2] = 0.2 + z * (x - 5.7); },
  },
  { // Chua's double scroll
    scale: 0.095, centre: [0, 0, 0], pace: 0.406, start: [0.7, 0, 0],
    f: (x, y, z, out) => {
      const bend = -0.714 * x - 0.2145 * (Math.abs(x + 1) - Math.abs(x - 1));
      out[0] = 15.6 * (y - x - bend); out[1] = x - y + z; out[2] = -28 * y;
    },
  },
  { // Sprott
    scale: 0.348, centre: [0.62, 0, 0], pace: 0.557, start: [0.63, 0.47, -0.54],
    f: (x, y, z, out) => { out[0] = y + 2.07 * x * y + x * z; out[1] = 1 - 1.79 * x * x + y * z; out[2] = x - x * x - y * y; },
  },
  { // Nosé-Hoover
    scale: 0.147, centre: [0, 0, 0], pace: 0.618, start: [1, 0, 0],
    f: (x, y, z, out) => { out[0] = y; out[1] = -x + y * z; out[2] = 1.5 - y * y; },
  },
  { // Three-scroll
    scale: 0.00247, centre: [0, 0, 107], pace: 0.019, start: [-0.29, -0.25, -0.59],
    f: (x, y, z, out) => { out[0] = 32.48 * (y - x) + 0.13 * x * z; out[1] = 45.84 * x - x * z + 14.7 * y; out[2] = 1.18 * z + x * y - 0.57 * x * x; },
  },
];
const ROSSLER = 3;
// The figures that keep a sample: Rössler, Chua, Sprott, Nosé-Hoover, three-scroll.
export const SAMPLED = [ROSSLER, 4, 5, 6, 7];

const HOLD = [6, 13]; // seconds the cloud holds one figure, least and most
const FLOW = 6; // seconds it takes to flow into the next
const TURN = 0.12, TIP = 0.5; // how fast the cloud turns, and how far it is tipped toward the viewer

// An eased 0 to 1 as x goes from 0 to 1, flat outside that.
export function smooth(x) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

// A slow walk over `count` ways of behaving: stay with one for a while, pick a
// different one at random, cross-fade to it. Gives a function of time that
// returns how much of each way there is right now (they add up to 1).
export function makeWanderer(random, count, [least, most], blend) {
  let now = (random() * count) | 0, next = now, leaveAt = least + random() * (most - least);
  const share = new Float32Array(count);
  return (time) => {
    if (time > leaveAt + blend) { now = next; leaveAt = time + least + random() * (most - least); }
    if (time > leaveAt && next === now) next = (now + 1 + ((random() * (count - 1)) | 0)) % count;
    const across = next === now ? 0 : smooth((time - leaveAt) / blend);
    share.fill(0);
    share[now] += 1 - across;
    share[next] += across;
    return share;
  };
}

// The velocity of figure k at a point given in the picture's own units.
function flow(k, x, y, z, out) {
  const figure = ATTRACTORS[k], rate = figure.scale * figure.pace;
  figure.f(figure.centre[0] + x / figure.scale, figure.centre[1] + y / figure.scale, figure.centre[2] + z / figure.scale, out);
  out[0] *= rate; out[1] *= rate; out[2] *= rate;
}

// Points that lie on figure k, in the picture's units, as x, y, z after x, y, z:
// one path followed in steps of even length, after a run-in. Worked out once,
// on first use, so ask for it before the picture starts moving.
// Nothing for a figure without a `start`.
export function sampleOf(k) {
  const figure = ATTRACTORS[k];
  if (figure.sample || !figure.start) return figure.sample;
  const RUN_IN = 12000, STEPS = 44000, EVERY = 8;
  const p = figure.start.slice(), v = [0, 0, 0], mid = [0, 0, 0];
  const sample = new Float32Array(Math.floor((STEPS - RUN_IN - 1) / EVERY) * 3);
  for (let i = 0, at = 0; i < STEPS; i++) {
    figure.f(p[0], p[1], p[2], v);
    const h = (0.004 * (1 + Math.hypot(p[0], p[1], p[2]))) / (Math.hypot(v[0], v[1], v[2]) || 1e-9);
    figure.f(p[0] + (v[0] * h) / 2, p[1] + (v[1] * h) / 2, p[2] + (v[2] * h) / 2, mid);
    p[0] += mid[0] * h; p[1] += mid[1] * h; p[2] += mid[2] * h;
    if (i > RUN_IN && i % EVERY === 0 && at < sample.length) {
      sample[at++] = (p[0] - figure.centre[0]) * figure.scale;
      sample[at++] = (p[1] - figure.centre[1]) * figure.scale;
      sample[at++] = (p[2] - figure.centre[2]) * figure.scale;
    }
  }
  return (figure.sample = sample);
}

// The picture: `count` points that hold one figure, then flow into another, turning slowly.
// Like every picture in cycle.js it gives { count, points, step }; points holds x, y, dot size and darkness for each.
// The picture wanders far: on a band narrower than this many times its height it is drawn smaller, to stay in.
const WANDERS = 1.2;

// wide: how many times as wide as it is tall the band is.
export function makeAttractor(count, random, wide) {
  const fit = Math.min(1, wide / WANDERS);
  const place = new Float32Array(count * 3); // where each point is on the figure, before it is turned to be drawn
  for (let i = 0; i < count * 3; i++) place[i] = (random() - 0.5) * 0.5;
  const points = new Float32Array(count * 4);
  const mix = makeWanderer(random, ATTRACTORS.length, HOLD, FLOW);
  const one = [0, 0, 0];
  const cosTip = Math.cos(TIP), sinTip = Math.sin(TIP);
  let time = 0;

  function step(dt) {
    time += dt;
    const share = mix(time), h = dt / 2;
    let sample = null; // of the figure the cloud is mostly on, if it keeps one
    for (let k = 0; k < share.length; k++) if (share[k] > 0.6) sample = sampleOf(k);
    for (let half = 0; half < 2; half++) {
      for (let i = 0; i < count * 3; i += 3) {
        let vx = 0, vy = 0, vz = 0;
        for (let k = 0; k < share.length; k++) {
          if (share[k] <= 0) continue;
          flow(k, place[i], place[i + 1], place[i + 2], one);
          vx += one[0] * share[k]; vy += one[1] * share[k]; vz += one[2] * share[k];
        }
        place[i] += vx * h; place[i + 1] += vy * h; place[i + 2] += vz * h;
        if (sample && random() < h * 0.5) { // now and then, onto a point known to lie on the figure
          const from = ((random() * sample.length) / 3 | 0) * 3;
          place[i] = sample[from]; place[i + 1] = sample[from + 1]; place[i + 2] = sample[from + 2];
        }
        // A point that strays starts again near the middle: a pull back would trap it.
        if (!(Math.abs(place[i]) < 2 && Math.abs(place[i + 1]) < 2 && Math.abs(place[i + 2]) < 2)) {
          place[i] = (random() - 0.5) * 0.3; place[i + 1] = (random() - 0.5) * 0.3; place[i + 2] = (random() - 0.5) * 0.3;
        }
      }
    }
    const angle = time * TURN, cosTurn = Math.cos(angle), sinTurn = Math.sin(angle);
    for (let i = 0, at = 0; i < count * 3; i += 3, at += 4) {
      const x = place[i] * cosTurn + place[i + 2] * sinTurn, back = -place[i] * sinTurn + place[i + 2] * cosTurn;
      const y = place[i + 1] * cosTip - back * sinTip, z = place[i + 1] * sinTip + back * cosTip;
      const near = 1 / (1 - z * 0.3);
      points[at] = x * near * fit;
      points[at + 1] = y * near * fit;
      points[at + 2] = 0.6;
      points[at + 3] = z < -0.05 ? 0.3 : z < 0.05 ? 0.5 : 0.75; // nearer points are drawn stronger
    }
  }

  return { count, points, step };
}

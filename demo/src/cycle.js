/*
 * cycle.js — the picture on the simple page: one picture made of small
 * square dots, and every ten seconds or so all the dots travel to form
 * the next one.
 *
 * Twelve pictures: a colony of jellyfish (jelly.js), the forest's fawn, a
 * growing network (network.js), the crow, a wandering strange attractor
 * (attractors.js), a stand of pines, and six fractals (fractals.js). The
 * fawn, crow and pine are the forest's own models as points (shapes.js).
 *
 * Each picture is { count, points, step(dt) }: step moves it on, and
 * points holds x, y, dot size and darkness for each of its dots. The show
 * (makeShow) decides which picture is up and draws it, or the change from
 * it to the next. The picture coming next is moved on unseen, so it has
 * formed by its turn.
 *
 * Lengths are in "bands": the band's height is 1, and (0, 0) is its
 * middle. The band is the whole picture when the canvas is at least as
 * wide as it is tall; on a taller canvas it is a square across the middle
 * (see LEAST_WIDE).
 */

import { FIT, fitShape, loadShapes } from './shapes.js';
import { ROSSLER, SAMPLED, sampleOf, smooth, makeAttractor } from './attractors.js';
import { makeJellies } from './jelly.js';
import { makeNetwork } from './network.js';
import { makeFerns, makeFlames, makeBranches, makeJulia, makeChaos, makeFrost } from './fractals.js';

// The settings. The order is always random (never the same picture twice running), so every visit differs.
const HOLD = 10; // seconds a picture is held, on average
const CHANGE = 2; // seconds a change to the next picture takes, on average
const VARY = 0.5; // how much each hold and change differs from that average: 0 is not at all
const CHANGE_LEAST = 2, CHANGE_MOST = 6; // no change is shorter or longer than this, in seconds
const ROUTES = ['straight', 'attractor', 'attractor', 'scatter']; // the ways dots travel in a change, one picked at random each time (through an attractor is twice as likely)

const LEAST_WIDE = 1; // the band is never taller than it is wide: on a square canvas it fills it
const DOTS_PER_PIXEL = 0.05, DOTS_LEAST = 3200, DOTS_MOST = 6400; // dots in a picture, for each square CSS pixel of a square as tall as the band
const OPENS_WITHIN = 8; // the page opens on a picture that takes no longer than this to form, in seconds
const SETTLE = 1.5; // seconds: how slowly a picture's middle is followed (see centre)
const KEEP_IN = 0.35; // seconds: how slowly a picture is brought back when its dots go off the band (see centre)
const OUTLIERS = 0.01; // the share of dots at each edge left out when finding a picture's middle
const STRAYS = 0.002; // the share of dots at each edge that may go off the band without moving the picture
const GLIDE = 0.25; // seconds: how slowly the drawn middle follows where the picture is headed, so it speeds up and slows down gently (see centre)
const PER_PINE = 1100; // dots in one pine
const PINE_METRES = 42; // how tall the pine model is

// How many pines a band `wide` times as wide as it is tall holds.
const pineCount = (wide) => Math.max(3, Math.min(8, Math.round(wide * 2.4)));

// How far each dot sits from its exact spot, across and up, so a shape is soft, not a shell.
function softness(count, random) {
  const offset = new Float32Array(count * 2);
  for (let i = 0; i < count * 2; i++) offset[i] = (random() + random() - 1) * (random() < 0.2 ? 0.03 : 0.011);
  return offset;
}

// The fawn: head ahead, then it looks round at you, lowers to graze, and lifts again.
// `shape` holds the fitted shapes, `have` points each; a picture of more dots goes round them again.
function makeFawn(shape, have, count, random) {
  const { ahead, look, graze } = shape, offset = softness(count, random), points = new Float32Array(count * 4);
  const deep = 0.26; // the fawn's depth, front to back
  let time = 2;
  function step(dt) {
    time += dt;
    const u = time % 13;
    const looking = smooth((u - 2.8) / 1.3) * (1 - smooth((u - 6.2) / 1.2));
    const grazing = smooth((u - 6.6) / 1.6) * (1 - smooth((u - 10.2) / 1.5));
    const facing = 1 - looking - grazing;
    for (let i = 0; i < count; i++) {
      const j = (i % have) * 3, at = i * 4;
      const z = ahead[j + 2] * facing + look[j + 2] * looking + graze[j + 2] * grazing;
      points[at] = ahead[j] * facing + look[j] * looking + graze[j] * grazing + offset[i * 2];
      points[at + 1] = ahead[j + 1] * facing + look[j + 1] * looking + graze[j + 1] * grazing - 0.5 + offset[i * 2 + 1];
      points[at + 2] = 0.85;
      points[at + 3] = 0.65 + 0.35 * Math.max(0, Math.min(1, 0.5 + z / deep)); // the near side is darker
    }
  }
  return { count, points, step };
}

// The crow: a slow wingbeat between its two wing poses, bobbing and gliding from side to side.
function makeCrow(shape, have, count, random) {
  const { wingsUp, wingsDown } = shape, offset = softness(count, random), points = new Float32Array(count * 4);
  const deep = 0.6;
  let time = 0;
  function step(dt) {
    time += dt;
    const beat = 0.5 - 0.5 * Math.cos(time * 3.4), bob = Math.sin(time * 0.9) * 0.02, glide = Math.sin(time * 0.23) * 0.25;
    for (let i = 0; i < count; i++) {
      const j = (i % have) * 3, at = i * 4;
      const z = wingsUp[j + 2] + (wingsDown[j + 2] - wingsUp[j + 2]) * beat;
      points[at] = wingsUp[j] + (wingsDown[j] - wingsUp[j]) * beat + glide + offset[i * 2];
      points[at + 1] = wingsUp[j + 1] + (wingsDown[j + 1] - wingsUp[j + 1]) * beat - 0.5 + bob + offset[i * 2 + 1];
      points[at + 2] = 0.85;
      points[at + 3] = 0.65 + 0.35 * Math.max(0, Math.min(1, 0.5 + z / deep));
    }
  }
  return { count, points, step };
}

// A stand of pines, made from the one pine (in metres): each tree takes its own share of the
// points, its own turn, height and distance. Near trees are taller, lower and darker.
function makePines(pine, have, wide, random) {
  const many = pineCount(wide), count = many * PER_PINE;
  const offset = softness(count, random), points = new Float32Array(count * 4);
  const order = Array.from({ length: many }, (_, k) => k); // which tree is nearest, next nearest and so on: shuffled
  for (let k = many - 1; k > 0; k--) {
    const other = (random() * (k + 1)) | 0;
    [order[k], order[other]] = [order[other], order[k]];
  }
  const trees = [];
  for (let k = 0; k < many; k++) {
    const near = order[k] / (many - 1), angle = random() * 6.283;
    trees.push({
      x: (-0.5 + (k + 0.5 + (random() - 0.5) * 0.7) / many) * wide * 0.92,
      near,
      scale: ((0.5 + 0.42 * near) * (0.88 + random() * 0.2)) / PINE_METRES, // bands per metre
      foot: -0.46 + (1 - near) * 0.13,
      cos: Math.cos(angle), sin: Math.sin(angle),
      phase: random() * 6.283,
    });
  }
  let time = 0;
  function step(dt) {
    time += dt;
    for (let i = 0; i < count; i++) {
      const k = i % many, tree = trees[k], j = ((((i / many) | 0) * 6 + k * 131) % have) * 3, at = i * 4;
      const up = pine[j + 1] / PINE_METRES, sway = Math.sin(time * 0.6 + tree.phase) * 0.012 * up * up; // the tops sway most
      points[at] = tree.x + (pine[j] * tree.cos + pine[j + 2] * tree.sin) * tree.scale + sway + offset[i * 2] * 0.6;
      points[at + 1] = tree.foot + pine[j + 1] * tree.scale + offset[i * 2 + 1] * 0.6;
      points[at + 2] = 0.6 + 0.35 * tree.near;
      points[at + 3] = 0.42 + 0.55 * tree.near;
    }
  }
  return { count, points, step };
}

// For centre() in makeShow: counts of a picture's drawn dots in strips across and up, to find the box round them.
const BINS = 128, acrossBins = new Uint16Array(BINS), upBins = new Uint16Array(BINS);
const bin = (v, half) => Math.min(BINS - 1, Math.max(0, Math.floor((v / half + 1) * 0.5 * BINS))); // -half..half to 0..BINS-1
const edge = (from, half) => (from / BINS * 2 - 1) * half;
// The box's two sides, leaving out `skip` dots at each end.
function sides(bins, skip, half) {
  let low = 0, high = BINS - 1;
  for (let seen = 0; low < BINS - 1 && seen + bins[low] <= skip; low++) seen += bins[low];
  for (let seen = 0; high > 0 && seen + bins[high] <= skip; high--) seen += bins[high];
  return [edge(low, half), edge(high + 1, half)];
}
// A shift toward `wanted`, but only as far as keeps the box `least`..`most` inside -half..half.
// A box wider than that cannot be kept in, so `wanted` stands: a few stray dots do not pull the picture after them.
const within = (wanted, least, most, half) => (most - least <= 2 * half ? Math.min(least + half, Math.max(most - half, wanted)) : wanted);

// The show, for a band this wide and tall in CSS pixels: all twelve pictures, which of them is up, and the change between two.

// `shape` holds the fawn and crow fitted to the band and the pine in metres, `count` points each.
// It gives step(dt), and paint(put) where put(x, y, dot size, darkness) draws one dot.
export function makeShow(shape, cssWidth, cssBand, random) {
  const wide = cssWidth / cssBand;
  const dots = Math.max(DOTS_LEAST, Math.min(DOTS_MOST, Math.round(cssBand * cssBand * DOTS_PER_PIXEL)));
  // Each picture, and the seconds it has to run before it has formed.
  const pictures = [
    [makeJellies(wide, random), 2],
    [makeFawn(shape, shape.count, dots, random), 0],
    [makeNetwork(cssWidth, cssBand, random), 9],
    [makeCrow(shape, shape.count, dots, random), 0],
    [makeAttractor(dots, random, wide), 6],
    [makePines(shape.pine, shape.count, wide, random), 0],
    [makeFerns(dots, wide, random), 0],
    [makeFlames(dots, wide, random), 0],
    [makeBranches(dots, wide, random), 0],
    [makeJulia(dots, wide, random), 0],
    [makeChaos(dots, wide, random), 0],
    [makeFrost(dots, wide, random), 0],
  ].map(([picture, formsIn]) => ({ ...picture, formsIn, ran: 0, due: false, cx: 0, cy: 0, gx: 0, gy: 0, placed: false })); // ran: seconds it has run. due: it moves on this step. cx, cy: where its middle is drawn. gx, gy: where that is headed (see centre)
  const most = Math.max(...pictures.map((picture) => picture.count));
  // Each dot's own two fixed numbers, 0 to 1. `late`: how late it sets off in a change, and where it passes on the way. `side`: which way its path bows.
  const late = new Float64Array(most), side = new Float64Array(most); // whole-precision, so a number just under 1 is never stored as 1
  for (let i = 0; i < most; i++) { late[i] = random(); side[i] = random(); }

  // A hold or change is its average times this: most a little shorter, a few much longer (a log-normal spread whose mean is 1).
  function spread() {
    const g = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(6.2832 * random()); // a draw from the bell curve
    return Math.exp(VARY * g - (VARY * VARY) / 2);
  }

  // One of `list`, at random.
  const pick = (list) => list[(random() * list.length) | 0];

  const quick = pictures.filter((picture) => picture.formsIn <= OPENS_WITHIN);
  let now = pick(quick), next = now; // the picture that is up, and the one after it
  let time = 0, along = 0; // time: seconds into this turn. along: 0 while held, then 0 to 1 through the change
  let holdFor = 0, changeFor = 0, route = '', via = 0; // this turn's hold and change in seconds, the way the dots will travel, and the attractor to pass through if that is the way
  // Plan the turn of the picture that is now up: what comes next, and how and when.
  function plan() {
    next = pick(pictures.filter((picture) => picture !== now));
    time = along = 0;
    holdFor = HOLD * spread();
    changeFor = Math.min(CHANGE_MOST, Math.max(CHANGE_LEAST, CHANGE * spread()));
    route = pick(ROUTES);
    via = pick(SAMPLED);
  }
  plan();
  // The first picture runs unseen until it has formed, so the page opens on a formed picture.
  for (; now.ran < now.formsIn; now.ran += 1 / 30) now.step(1 / 30);
  now.step(0); // a picture that needs no time to form still has to place its dots once, or the first drawing is empty
  centre(now, 0);

  function step(dt) {
    time += dt;
    const held = along <= 0;
    along = time < holdFor ? 0 : (time - holdFor) / changeFor;
    if (held && along > 0 && next.restart) { next.restart(); next.placed = false; } // the change begins: a picture that starts afresh each time does so now, and is centred afresh
    if (along >= 1) { // the change is done: the next picture is up
      now = next;
      plan();
    }
    for (const picture of pictures) picture.due = picture === now || picture === next; // the one coming next runs unseen, so it has formed by its turn
    // The rest form unseen, two at a time.
    for (let i = 0, cold = 0; i < pictures.length && cold < 2; i++) {
      if (!pictures[i].due && pictures[i].ran < pictures[i].formsIn) { pictures[i].due = true; cold++; }
    }
    for (const picture of pictures) {
      if (!picture.due) continue;
      picture.step(dt);
      picture.ran += dt;
      centre(picture, dt);
    }
  }

  // Where a picture's middle is: the middle of the box round its drawn dots, leaving out the outermost one in a hundred
  // on each side so a few strays do not count, followed slowly, so the picture is drawn in the middle of the frame however
  // it sits or drifts, without lurching.
  function centre(picture, dt) {
    const p = picture.points, acrossHalf = wide, upHalf = 1; // the box is looked for within twice the frame each way
    acrossBins.fill(0); upBins.fill(0);
    let drawn = 0;
    for (let at = 0; at < picture.count * 4; at += 4) {
      if (p[at + 3] <= 0.05) continue;
      acrossBins[bin(p[at], acrossHalf)]++; upBins[bin(p[at + 1], upHalf)]++; drawn++;
    }
    if (!drawn) return; // nothing drawn yet
    const skip = Math.floor(drawn * OUTLIERS);
    const [left, right] = sides(acrossBins, skip, acrossHalf), [low, high] = sides(upBins, skip, upHalf); // most of it
    const strays = Math.floor(drawn * STRAYS);
    const [leftmost, rightmost] = sides(acrossBins, strays, acrossHalf), [lowest, highest] = sides(upBins, strays, upHalf); // nearly all of it
    // The middle it heads for is never so far over that dots go off the band (bar the STRAYS), so a picture that nearly fills the frame settles in it.
    const follow = picture.placed ? Math.min(1, dt / SETTLE) : 1;
    picture.gx += (within((left + right) / 2, leftmost, rightmost, wide / 2) - picture.gx) * follow;
    picture.gy += (within((low + high) / 2, lowest, highest, 0.5) - picture.gy) * follow;
    // Dots still off the band bring the picture over to them, sooner than SETTLE. The outermost few dots do not count (STRAYS):
    // dots that fly out and back would start and stop the picture.
    const keep = picture.placed ? Math.min(1, dt / KEEP_IN) : 1;
    picture.gx += (within(picture.gx, leftmost, rightmost, wide / 2) - picture.gx) * keep;
    picture.gy += (within(picture.gy, lowest, highest, 0.5) - picture.gy) * keep;
    // The drawn middle eases after that: where it is headed can jump (a dot crosses the STRAYS cut, the box outgrows the band),
    // and following it directly would start and stop the picture; following it through a second ease, it speeds up and slows down gently.
    const glide = picture.placed ? Math.min(1, dt / GLIDE) : 1;
    picture.cx += (picture.gx - picture.cx) * glide;
    picture.cy += (picture.gy - picture.cy) * glide;
    picture.placed = true;
  }

  // Draw the picture that is up, or part-way through the change, every dot of it on its way to a place in the next.
  function paint(put) {
    const a = now.points, b = next.points, ax = now.cx, ay = now.cy, bx = next.cx, by = next.cy; // each picture is drawn with its middle in the middle
    if (along <= 0) {
      for (let i = 0, at = 0; i < now.count; i++, at += 4) put(a[at] - ax, a[at + 1] - ay, a[at + 2], a[at + 3]);
      return;
    }
    const sample = route === 'attractor' ? sampleOf(via) : null, lower = via === ROSSLER ? 0.12 : 0; // Rössler sits high, so it is lowered
    const straight = route === 'straight', dotsNow = Math.max(now.count, next.count);
    for (let i = 0; i < dotsNow; i++) {
      // The picture with fewer dots lends each of its places to several: the spare ones fade in or out on the way.
      const ia = (i % now.count) * 4, ib = (i % next.count) * 4;
      const darkA = i < now.count ? a[ia + 3] : 0, darkB = i < next.count ? b[ib + 3] : 0;
      const e = smooth(along * 1.5 - late[i] * 0.5), u = 1 - e;
      const size = a[ia + 2] + (b[ib + 2] - a[ia + 2]) * e, darkness = darkA + (darkB - darkA) * e;
      if (straight) { // straight across, with a small bow to one side
        const bow = Math.sin(e * 3.1416) * 0.22 * (side[i] - 0.5), dx = b[ib] - bx - a[ia] + ax, dy = b[ib + 1] - by - a[ia + 1] + ay;
        put(a[ia] - ax + dx * e - dy * bow, a[ia + 1] - ay + dy * e + dx * bow, size, darkness);
        continue;
      }
      // Past a place on the way: a point on a strange attractor (drawn with its z upright), or anywhere at all (scatter).
      let viaX, viaY;
      if (sample) {
        const s = (((late[i] * sample.length) / 3) | 0) * 3;
        viaX = sample[s] * 0.9; viaY = sample[s + 2] * 0.9 - lower;
      } else {
        viaX = (late[i] - 0.5) * wide * 0.96; viaY = (side[i] - 0.5) * 0.9;
      }
      // The path bends toward that place and carries on, never stopping there, so the shape is hinted at and is not a picture of its own.
      put(u * u * (a[ia] - ax) + 2 * u * e * viaX + e * e * (b[ib] - bx), u * u * (a[ia + 1] - ay) + 2 * u * e * viaY + e * e * (b[ib + 1] - by), size, darkness);
    }
  }

  return { step, paint };
}

export async function mountCycle(canvas) {
  const metres = await loadShapes();
  if (!metres) return;
  const shape = { count: metres.count, pine: metres.pine };
  for (const name of ['ahead', 'look', 'graze', 'wingsUp', 'wingsDown']) shape[name] = fitShape(metres[name], FIT[name]);
  for (const k of SAMPLED) sampleOf(k); // worked out now, so there is no hitch in the middle of a change
  const ctx = canvas.getContext('2d');
  // A new show on every visit.
  let seed = (Math.random() * 4294967296) >>> 0;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  // In canvas pixels: the canvas, and the band the pictures are laid out in. sharp: canvas pixels to a CSS pixel.
  let width = 0, height = 0, band = 0, sharp = 1, colour = '17,17,17';
  let show = null, builtFor = '';

  function measure() {
    const box = canvas.getBoundingClientRect();
    sharp = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.width = Math.max(2, Math.round(box.width * sharp));
    height = canvas.height = Math.max(2, Math.round(box.height * sharp));
    band = Math.min(height, width / LEAST_WIDE);
    colour = getComputedStyle(canvas).getPropertyValue('--grain').trim() || '17,17,17';
  }
  // The show is laid out for one size of band. This names that size, coarsely: when it changes, the show is built again.
  const sizeNow = () => `${Math.round(width / sharp / 40)} ${Math.round(band / sharp / 40)}`;
  function build() {
    builtFor = sizeNow();
    show = makeShow(shape, width / sharp, band / sharp, random);
  }

  function put(x, y, size, darkness) {
    if (darkness <= 0.01) return;
    ctx.globalAlpha = darkness > 1 ? 1 : darkness;
    const dot = Math.max(1, Math.round(sharp * size));
    ctx.fillRect((width / 2 + x * band) | 0, (height / 2 - y * band) | 0, dot, dot);
  }
  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = `rgb(${colour})`;
    show.paint(put);
    ctx.globalAlpha = 1;
  }

  measure();
  build();
  draw();

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let last = 0, next = 0, visible = true; // next: the frame that is booked, 0 while it is at rest
  function frame(now) {
    show.step(Math.min(0.05, (now - last) / 1000));
    last = now;
    draw();
    next = requestAnimationFrame(frame);
  }
  // It moves only while it is on screen, and never for someone who has asked for less motion.
  function update() {
    const should = visible && !still.matches;
    if (should && !next) {
      next = requestAnimationFrame((now) => {
        last = now;
        next = requestAnimationFrame(frame);
      });
    } else if (!should) {
      cancelAnimationFrame(next);
      next = 0;
    }
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(canvas);
  still.addEventListener('change', update);
  new ResizeObserver(() => {
    measure();
    if (sizeNow() !== builtFor) build();
    draw();
  }).observe(canvas);
}

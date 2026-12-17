/*
 * grain.js — the picture on the simple page: one cloud of fine grains.
 *
 * The grains loosely hold the shape of the forest's fawn, let go into a
 * slowly twisting ribbon, and gather again as a pine, then the crow.
 * Nothing is ever quite still, and there is no frame around it.
 *
 * public/grains.bin holds where the grains go: 6,000 points picked at
 * random on the surface of the forest's own 3D models (the fawn head up,
 * looking round and grazing; one pine; the crow with wings up and down).
 * It was made once by a throwaway page that posed each model and wrote
 * the points out; to change the shapes, that has to be done again.
 * Layout: grain count, shape count (two whole numbers), then for each
 * shape its lowest and highest x, y, z in metres (six decimals), then
 * each shape's points, one byte per axis between those two.
 *
 * Lengths here are in "bands": the picture's height is 1, and x = 0 is
 * its middle.
 */

const SHAPES = ['ahead', 'look', 'graze', 'pine', 'wingsUp', 'wingsDown'];
// How each shape sits in the picture: [scale, x to centre on (metres), lift, turn, tip].
const FAWN = [0.7 / 3.3, 0.2, 0.13, 0, 0];
const CROW = [0.52, 0, 0.42, 1.05, 0.5];
const FIT = { ahead: FAWN, look: FAWN, graze: FAWN, pine: [0.9 / 42, 0, 0.05, 0, 0], wingsUp: CROW, wingsDown: CROW };
// What the grains form, in order: [shape, seconds held, seconds adrift afterwards].
const ORDER = [['fawn', 13, 4.5], ['pine', 8, 4.5], ['crow', 9, 4.5]];
const LOOP = ORDER.reduce((sum, [, hold, drift]) => sum + hold + drift, 0);
const GATHER = 2.6; // seconds a shape takes to form
const START = GATHER; // so the page opens on a fully formed fawn
const REACH = 0.16; // how far from the mouse grains are pushed aside
const LOOSE = 0.13; // share of grains that never join a shape
// An eased 0 to 1 as x goes from 0 to 1, flat outside that.
function smooth(x) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

function readShapes(buffer) {
  const [count, shapes] = new Uint32Array(buffer, 0, 2);
  if (shapes !== SHAPES.length) throw new Error('grains.bin does not hold the shapes grain.js expects');
  const ranges = new Float32Array(buffer, 8, shapes * 6);
  const bytes = new Uint8Array(buffer, 8 + shapes * 24);
  const out = { count };
  SHAPES.forEach((name, s) => {
    const [scale, centre, lift, turn, tip] = FIT[name];
    const [ct, st, cp, sp] = [Math.cos(turn), Math.sin(turn), Math.cos(tip), Math.sin(tip)];
    const points = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i += 3) {
      const at = (axis) => ranges[s * 6 + axis] + (bytes[s * count * 3 + i + axis] / 255) * (ranges[s * 6 + 3 + axis] - ranges[s * 6 + axis]);
      const x = at(0) - centre, y = at(1), z = at(2);
      const x1 = x * ct + z * st, z1 = -x * st + z * ct; // turn about the upright axis
      points[i] = x1 * scale;
      points[i + 1] = (y * cp - z1 * sp) * scale + lift; // then tip toward the viewer
      points[i + 2] = (y * sp + z1 * cp) * scale;
    }
    out[name] = points;
  });
  return out;
}

export async function mountGrain(canvas) {
  const response = await fetch(`${import.meta.env.BASE_URL}grains.bin`);
  if (!response.ok) return;
  const shape = readShapes(await response.arrayBuffer());
  const most = shape.count;
  const ctx = canvas.getContext('2d');

  // Each grain's own fixed numbers. A small seeded generator, so the cloud is the same on every visit.
  // (Not rng.js: the forest's generator would give a different cloud from the one that was chosen.)
  let seed = 5;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const order = new Float32Array(most); // when it joins and leaves a shape
  const phase = new Float32Array(most);
  const loose = new Uint8Array(most);
  const along = new Float32Array(most); // its place along the ribbon, and across it
  const across = new Float32Array(most);
  const offset = new Float32Array(most * 3); // how far it sits from its exact spot, so a shape is soft, not a shell
  for (let i = 0; i < most; i++) {
    order[i] = random();
    phase[i] = random();
    loose[i] = random() < LOOSE ? 1 : 0;
    along[i] = (random() + random() + random()) / 1.5 - 1;
    across[i] = random() * 2 - 1;
    for (let k = 0; k < 3; k++) offset[i * 3 + k] = (random() + random() - 1) * (random() < 0.2 ? 0.03 : 0.011);
  }
  const position = new Float32Array(most * 3);
  const speed = new Float32Array(most * 3);
  const goal = new Float32Array(most * 3);
  const spot = [0, 0, 0];

  let width = 0, height = 0, wide = 3, count = most, dot = 1, colour = '0,0,0';
  let time = START;
  let pointer = null;

  // Which shape is up, how far into it, and how firmly it is held (0 adrift, 1 formed).
  function stage() {
    let u = time % LOOP;
    for (const [name, hold, drift] of ORDER) {
      if (u < hold + drift) return { name, u, held: u < hold ? smooth(u / GATHER) * smooth((hold - u) / 1.6) : 0 };
      u -= hold + drift;
    }
    return { name: 'fawn', u: 0, held: 0 };
  }

  // Where each grain belongs in the shape that is up.
  function setGoals({ name, u }) {
    const n = count * 3;
    if (name === 'fawn') {
      // Head ahead, then it looks round at you, lowers to graze, and lifts again.
      const look = smooth((u - 2.8) / 1.3) * (1 - smooth((u - 6.2) / 1.2));
      const graze = smooth((u - 6.6) / 1.6) * (1 - smooth((u - 10.2) / 1.5));
      const ahead = 1 - look - graze;
      for (let i = 0; i < n; i++) goal[i] = shape.ahead[i] * ahead + shape.look[i] * look + shape.graze[i] * graze;
    } else if (name === 'pine') {
      goal.set(shape.pine.subarray(0, n));
    } else {
      const beat = 0.5 - 0.5 * Math.cos(time * 3.4); // a slow wingbeat
      const bob = Math.sin(time * 0.9) * 0.02;
      for (let i = 0; i < n; i++) goal[i] = shape.wingsUp[i] + (shape.wingsDown[i] - shape.wingsUp[i]) * beat + (i % 3 === 1 ? bob : 0);
    }
  }

  // A loose grain's place on the ribbon, which twists and waves slowly.
  function ribbon(i, centre, half) {
    const s = along[i], twist = s * 2.6 + time * 0.21, w = across[i] * (0.1 + 0.05 * Math.sin(s * 3.1 - time * 0.17)), n = i * 3;
    spot[0] = centre + s * half + offset[n] * 3;
    spot[1] = 0.5 + 0.17 * Math.sin(s * 2.3 + time * 0.19) + w * Math.cos(twist) + offset[n + 1] * 2.5;
    spot[2] = 0.14 * Math.cos(s * 1.9 - time * 0.15) + w * Math.sin(twist) + offset[n + 2] * 2.5;
  }
  const halfRibbon = () => Math.min(0.78, wide * 0.42);

  function place() {
    setGoals(stage());
    const half = halfRibbon();
    for (let i = 0; i < count; i++) {
      const j = i * 3;
      if (loose[i]) {
        ribbon(i, 0, half);
        position.set(spot, j);
      } else {
        for (let k = 0; k < 3; k++) position[j + k] = goal[j + k] + offset[j + k];
      }
    }
    speed.fill(0);
  }

  function step(dt) {
    time += dt;
    const now = stage();
    setGoals(now);
    const centre = 0.2 * Math.sin(time * 0.13) * (1 - now.held), half = halfRibbon();
    const a1 = time * 0.17, a2 = time * 0.13, a3 = time * 0.21, a4 = time * 0.11;
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < count; i++) {
      const x = goal[i * 3];
      if (x < low) low = x;
      if (x > high) high = x;
    }
    const span = high - low || 1;
    for (let i = 0; i < count; i++) {
      const j = i * 3, x = position[j], y = position[j + 1], z = position[j + 2];
      // How firmly this grain is held. Grains join and leave in turn across the shape, as if blown, and a few are always shedding.
      let hold = 0;
      if (!loose[i]) {
        hold = Math.min(1, Math.max(0, now.held * 2 - (0.55 * order[i] + (0.45 * (goal[j] - low)) / span)));
        if ((time * 0.045 + phase[i]) % 1 < 0.05) hold *= 0.12;
      }
      // A slow swirl of air. It turns without squeezing, so grains never pile into lines.
      const q = Math.cos(x * 4.3 - y * 2.7 + a3 + z * 2);
      const windX = -3.3 * Math.sin(x * 2.1 + a1) * Math.sin(y * 3.3 - a2) + 1.35 * q;
      const windY = -2.1 * Math.cos(x * 2.1 + a1) * Math.cos(y * 3.3 - a2) + 2.15 * q;
      const windZ = Math.sin(x * 1.7 + y * 2.3 + a4);
      const wind = 0.03 * (1 - 0.6 * hold), free = 1.2 * (1 - hold), shimmer = time * 1.3 + phase[i] * 40;
      ribbon(i, centre, half);
      let pushX = (goal[j] + offset[j] + 0.005 * Math.sin(shimmer) - x) * 11 * hold + windX * wind + (spot[0] - x) * free;
      let pushY = (goal[j + 1] + offset[j + 1] + 0.005 * Math.sin(shimmer * 1.3) - y) * 11 * hold + windY * wind + (spot[1] - y) * free;
      const pushZ = (goal[j + 2] + offset[j + 2] - z) * 11 * hold + windZ * wind + (spot[2] - z) * free;
      if (pointer) {
        // The mouse gently parts the grains near it.
        const dx = x - pointer[0], dy = y - pointer[1], d2 = dx * dx + dy * dy;
        if (d2 < REACH * REACH) {
          const d = Math.sqrt(d2) + 1e-4, k = (1 - d / REACH) ** 2 * 1.5;
          pushX += (dx / d) * k;
          pushY += (dy / d) * k;
        }
      }
      const drag = Math.exp(-(2.4 + 3.4 * hold) * dt);
      speed[j] = (speed[j] + pushX * dt) * drag;
      speed[j + 1] = (speed[j + 1] + pushY * dt) * drag;
      speed[j + 2] = (speed[j + 2] + pushZ * dt) * drag;
      position[j] = x + speed[j] * dt;
      position[j + 1] = y + speed[j + 1] * dt;
      position[j + 2] = z + speed[j + 2] * dt;
    }
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const sway = Math.sin(time * 0.22) * 0.34, c = Math.cos(sway), s = Math.sin(sway);
    // Three passes, far to near: nearer grains are drawn stronger.
    [0.34, 0.56, 0.8].forEach((strength, pass) => {
      ctx.fillStyle = `rgba(${colour},${strength})`;
      for (let i = 0; i < count; i++) {
        const j = i * 3, x = position[j] * c + position[j + 2] * s, z = -position[j] * s + position[j + 2] * c;
        if ((z < -0.035 ? 0 : z < 0.035 ? 1 : 2) !== pass) continue;
        const near = 1 / (1 - z * 0.22);
        const px = (wide / 2 + x * near) * height, py = (0.5 - (position[j + 1] - 0.5) * near) * height;
        // Grains thin out toward the edges, so nothing is cut off by a border.
        const edge = Math.min(px / (width * 0.07), (width - px) / (width * 0.07), py / (height * 0.08), (height - py) / (height * 0.08));
        if (edge <= 0 || (edge < 1 && order[i] > edge)) continue;
        ctx.fillRect(px | 0, py | 0, dot, dot);
      }
    });
  }

  function measure() {
    const box = canvas.getBoundingClientRect();
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.width = Math.max(2, Math.round(box.width * sharp));
    height = canvas.height = Math.max(2, Math.round(box.height * sharp));
    wide = width / height;
    const small = box.width < 520; // a phone: fewer, slightly larger grains
    count = small ? Math.round(most * 0.6) : most;
    dot = Math.max(1, Math.round(sharp * (small ? 0.75 : 0.6)));
    colour = getComputedStyle(canvas).getPropertyValue('--grain').trim() || '22,48,39';
  }

  measure();
  place();
  draw();

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let last = 0, next = 0, visible = true; // next: the frame that is booked, 0 while it is at rest
  function frame(now) {
    step(Math.min(0.05, (now - last) / 1000));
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
    const before = count;
    measure();
    if (count !== before) place();
    draw();
  }).observe(canvas);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    measure();
    draw();
  });

  // Only a mouse parts the grains: a finger on a phone is scrolling.
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const box = canvas.getBoundingClientRect();
    pointer = [(event.clientX - box.left) / box.height - box.width / box.height / 2, 1 - (event.clientY - box.top) / box.height];
  });
  canvas.addEventListener('pointerleave', () => (pointer = null));
}

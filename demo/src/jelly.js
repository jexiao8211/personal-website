/*
 * jelly.js — one of the pictures in cycle.js: a tank of moon jellyfish
 * drawn in fine points.
 *
 * Each jelly swims its own way through a 3D tank, so near ones are larger
 * and darker. Nothing here is stored or loaded: every position is worked
 * out.
 *
 * Lengths are in "bands": the picture's height is 1, and (0, 0) is its
 * middle. z runs away from the viewer.
 */

import { smooth } from './attractors.js';

const PER = 800; // points in one jelly
const FAR = -1.3, NEAR = 0.5, CAMERA = 1.7; // the tank's back and front, and where the viewer is
const WALL = 0.7; // how close to a wall (1 is the wall) a jelly turns away
const HOLD = 8; // how hard a jelly's points are held to its shape
const RIM = 0, SKIN = 1, CANAL = 2, RING = 3, FRINGE = 4, FRILL = 5; // what each point of a jelly is
const OPEN = 1.35, SIN_OPEN = Math.sin(OPEN), COS_OPEN = Math.cos(OPEN); // how far round the bell reaches from its top

// How much bigger something at depth z is drawn.
const nearness = (z) => CAMERA / (CAMERA - z);
// The bell's squeeze through one beat: a quick squeeze, a slower release, then a glide.
const squeeze = (beat) => (beat < 0.22 ? smooth(beat / 0.22) : beat < 0.58 ? 1 - smooth((beat - 0.22) / 0.36) : 0);

// How many jellies a picture `wide` times as wide as it is tall holds.
const jellyCount = (wide) => Math.max(3, Math.min(9, Math.round(wide * 3.6 * 0.7)));

// The picture. Like every picture in cycle.js it gives { count, points, step };
// points holds x, y, dot size and darkness for each point.
export function makeJellies(wide, random) {
  const way = [0, 0, 0], where = [0, 0, 0]; // scratch: a direction, and a jelly's place in the tank
  const anyWay = () => { // a direction, any on the sphere
    const y = random() * 2 - 1, angle = random() * 6.283, flat = Math.sqrt(1 - y * y);
    way[0] = flat * Math.cos(angle); way[1] = y; way[2] = flat * Math.sin(angle);
  };

  const many = jellyCount(wide), count = many * PER;
  const jellies = [];
  for (let j = 0; j < many; j++) {
    anyWay();
    const z = FAR + random() * (NEAR - FAR), size = nearness(z);
    jellies.push({
      x: ((random() - 0.5) * wide * 0.95) / size, y: ((random() - 0.5) * 0.8) / size, z,
      radius: 0.135 + random() * 0.07,
      vx: 0, vy: 0, vz: 0,
      ax: way[0], ay: way[1], az: way[2], // the way it points
      tx: way[0], ty: way[1], tz: way[2], // the way it is turning to
      beat: random(), period: 3 + random() * 1.8, spin: random() * 6.283,
    });
  }
  // Per point: where it is in the tank, what it is, and its fixed place on the jelly.
  const place = new Float32Array(count * 3), kind = new Uint8Array(count);
  const along = new Float32Array(count), around = new Float32Array(count), pick = new Float32Array(count);
  const points = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const share = (i % PER) / PER, jelly = jellies[(i / PER) | 0];
    kind[i] = share < 0.16 ? RIM : share < 0.56 ? SKIN : share < 0.66 ? CANAL : share < 0.8 ? RING : share < 0.92 ? FRINGE : FRILL;
    along[i] = kind[i] === SKIN ? Math.sqrt(random()) : random();
    around[i] = kind[i] === CANAL ? ((random() * 16) | 0) * 0.3927 : random() * 6.283; // sixteen canals
    pick[i] = random();
    place[i * 3] = jelly.x; place[i * 3 + 1] = jelly.y; place[i * 3 + 2] = jelly.z; // every point starts at its jelly's middle
  }
  let time = 0;

  function steer(jelly, dt) {
    // Where it is in the tank, -1 to 1 on each axis. Sideways and up are measured as drawn,
    // so a near jelly has less room than a far one.
    const size = nearness(jelly.z);
    where[0] = (jelly.x * size) / (wide * 0.5); where[1] = (jelly.y * size) / 0.42; where[2] = (jelly.z - (FAR + NEAR) / 2) / ((NEAR - FAR) / 2);
    const intoWall = (where[0] * jelly.tx > 0 && Math.abs(where[0]) > WALL) || (where[1] * jelly.ty > 0 && Math.abs(where[1]) > WALL) || (where[2] * jelly.tz > 0 && Math.abs(where[2]) > WALL);
    // A new heading now and then; at once if it is heading into a wall, and then away from that wall.
    if (random() < dt * (intoWall ? 2.5 : 0.22)) {
      anyWay();
      for (let axis = 0; axis < 3; axis++) if (Math.abs(where[axis]) > WALL) way[axis] = -Math.sign(where[axis]) * Math.max(Math.abs(way[axis]), 0.5);
      const length = Math.hypot(way[0], way[1], way[2]) || 1;
      jelly.tx = way[0] / length; jelly.ty = way[1] / length; jelly.tz = way[2] / length;
    }
    jelly.ax += (jelly.tx - jelly.ax) * dt * 0.7; jelly.ay += (jelly.ty - jelly.ay) * dt * 0.7; jelly.az += (jelly.tz - jelly.az) * dt * 0.7;
    const length = Math.hypot(jelly.ax, jelly.ay, jelly.az) || 1;
    jelly.ax /= length; jelly.ay /= length; jelly.az /= length;
  }

  function swim(jelly, dt) {
    jelly.beat = (jelly.beat + dt / jelly.period) % 1;
    jelly.bell = squeeze(jelly.beat);
    jelly.rim = squeeze((jelly.beat + 0.93) % 1); // the soft rim follows the bell a beat late
    steer(jelly, dt);
    jelly.spin += dt * 0.2;
    // It is pushed along the way it points while the bell squeezes, and sinks a little.
    const push = jelly.beat < 0.22 ? 0.42 : 0, slow = 1 - 0.9 * dt;
    jelly.vx = (jelly.vx + jelly.ax * push * dt) * slow;
    jelly.vy = (jelly.vy + jelly.ay * push * dt - 0.012 * dt) * slow;
    jelly.vz = (jelly.vz + jelly.az * push * dt) * slow;
    jelly.x += jelly.vx * dt; jelly.y += jelly.vy * dt; jelly.z += jelly.vz * dt;
    // Two directions across the bell's rim, at right angles to the way it points.
    let ux = -jelly.az, uy = 0, uz = jelly.ax;
    if (Math.hypot(ux, uz) < 0.2) { ux = 0; uy = -jelly.az; uz = jelly.ay; } // pointing straight up or down
    const length = Math.hypot(ux, uy, uz);
    jelly.ux = ux / length; jelly.uy = uy / length; jelly.uz = uz / length;
    jelly.wx = jelly.uy * jelly.az - jelly.uz * jelly.ay; jelly.wy = jelly.uz * jelly.ax - jelly.ux * jelly.az; jelly.wz = jelly.ux * jelly.ay - jelly.uy * jelly.ax;
  }

  // Move point i toward its place on its jelly. A place is worked out on the bell
  // (across, up the way the jelly points, deep), then turned to face the jelly's way.
  function hold(jelly, i, at, dt) {
    const what = kind[i], angle = around[i] + jelly.spin, radius = jelly.radius;
    let out = what === RIM || what === FRINGE ? 1 : along[i]; // 0 at the top of the bell, 1 at its rim
    let across, up, deep, ringX = 0, ringZ = 0;
    if (what === RING) { // one of the four rings seen through the bell
      const which = ((pick[i] * 4) | 0) * 1.5708 + 0.785 + jelly.spin;
      ringX = 0.3 * Math.cos(which) + 0.15 * Math.cos(around[i]); ringZ = 0.3 * Math.sin(which) + 0.15 * Math.sin(around[i]);
      out = Math.asin(Math.min(1, Math.hypot(ringX, ringZ) * SIN_OPEN)) / OPEN;
    }
    const tight = out > 0.7 ? jelly.bell + ((jelly.rim - jelly.bell) * (out - 0.7)) / 0.3 : jelly.bell;
    const arc = out * OPEN, narrow = 1 - 0.3 * tight * out * out;
    const reach = (Math.sin(arc) / SIN_OPEN) * narrow, lift = (Math.cos(arc) - COS_OPEN) * (0.58 + 0.4 * tight) - 0.2;
    if (what === RING) {
      across = ringX * narrow; deep = ringZ * narrow; up = lift - 0.03;
    } else if (what === FRINGE) { // short threads hanging from the rim
      const down = along[i], far = reach * (1 + 0.1 * down * (tight - 0.5)) + 0.03 * down * Math.sin(time * 3 + around[i] * 5);
      across = far * Math.cos(angle); deep = far * Math.sin(angle); up = lift - down * 0.16;
    } else if (what === FRILL) { // the four frilled arms under the middle
      const down = along[i], arm = ((pick[i] * 4) | 0) * 1.5708 + jelly.spin;
      const far = 0.06 + 0.16 * down + 0.06 * Math.sin(down * 6 - time * 2 + arm * 2) + ((pick[i] * 4) % 1) * 0.06;
      across = far * Math.cos(arm + down * 0.8); deep = far * Math.sin(arm + down * 0.8); up = (1 - COS_OPEN) * 0.4 - 0.2 - down * 0.5 * (1 - 0.2 * tight);
    } else {
      across = reach * Math.cos(angle); deep = reach * Math.sin(angle); up = lift;
    }
    const pull = Math.min(1, HOLD * dt);
    place[at] += (jelly.x + radius * (jelly.ux * across + jelly.ax * up + jelly.wx * deep) - place[at]) * pull;
    place[at + 1] += (jelly.y + radius * (jelly.uy * across + jelly.ay * up + jelly.wy * deep) - place[at + 1]) * pull;
    place[at + 2] += (jelly.z + radius * (jelly.uz * across + jelly.az * up + jelly.wz * deep) - place[at + 2]) * pull;
  }

  function step(dt) {
    time += dt;
    for (let j = 0; j < many; j++) swim(jellies[j], dt);
    for (let i = 0; i < count; i++) {
      const at = i * 3, to = i * 4;
      hold(jellies[(i / PER) | 0], i, at, dt);
      const size = nearness(Math.min(place[at + 2], CAMERA - 0.4));
      const x = place[at] * size, y = place[at + 1] * size;
      const edge = smooth((0.5 - Math.abs(y)) / 0.06) * smooth((wide / 2 - Math.abs(x)) / 0.06); // fades out at the picture's edges
      const near = (place[at + 2] - FAR) / (NEAR - FAR);
      points[to] = x;
      points[to + 1] = y;
      points[to + 2] = 0.95 * size;
      points[to + 3] = edge <= 0.01 ? 0 : Math.max(0.2, Math.min(1, 0.3 + 0.7 * near)) * edge * (kind[i] === RIM || kind[i] === RING ? 1 : 0.8);
    }
  }

  return { count, points, step };
}

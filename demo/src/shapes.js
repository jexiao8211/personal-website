/*
 * shapes.js — the forest's own shapes as points, for the pictures on the
 * simple page (grain.js and cycle.js).
 *
 * public/grains.bin holds 6,000 points picked at random on the surface of
 * the forest's 3D models (the fawn head up, looking round and grazing; one
 * pine; the crow with wings up and down). It was made once by a throwaway
 * page that posed each model and wrote the points out; to change the
 * shapes, that has to be done again.
 * Layout: point count, shape count (two whole numbers), then for each
 * shape its lowest and highest x, y, z in metres (six decimals), then
 * each shape's points, one byte per axis between those two.
 */

export const SHAPES = ['ahead', 'look', 'graze', 'pine', 'wingsUp', 'wingsDown'];
// How each shape sits in a picture whose height is 1: [scale, x to centre on (metres), lift, turn, tip].
const FAWN = [0.7 / 3.3, 0.2, 0.13, 0, 0];
const CROW = [0.52, 0, 0.42, 1.05, 0.5];
export const FIT = { ahead: FAWN, look: FAWN, graze: FAWN, pine: [0.9 / 42, 0, 0.05, 0, 0], wingsUp: CROW, wingsDown: CROW };

// Every shape's points in metres, as x, y, z after x, y, z, plus `count`, how many points each has.
function readShapes(buffer) {
  const [count, shapes] = new Uint32Array(buffer, 0, 2);
  if (shapes !== SHAPES.length) throw new Error('grains.bin does not hold the shapes shapes.js expects');
  const ranges = new Float32Array(buffer, 8, shapes * 6);
  const bytes = new Uint8Array(buffer, 8 + shapes * 24);
  const out = { count };
  SHAPES.forEach((name, s) => {
    const points = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) {
      const low = ranges[s * 6 + (i % 3)], high = ranges[s * 6 + 3 + (i % 3)];
      points[i] = low + (bytes[s * count * 3 + i] / 255) * (high - low);
    }
    out[name] = points;
  });
  return out;
}

// A shape's points placed in the picture: x = 0 is its middle, y runs from 0 at the bottom to 1 at the top.
export function fitShape(metres, [scale, centre, lift, turn, tip]) {
  const [ct, st, cp, sp] = [Math.cos(turn), Math.sin(turn), Math.cos(tip), Math.sin(tip)];
  const points = new Float32Array(metres.length);
  for (let i = 0; i < metres.length; i += 3) {
    const x = metres[i] - centre, y = metres[i + 1], z = metres[i + 2];
    const x1 = x * ct + z * st, z1 = -x * st + z * ct; // turn about the upright axis
    points[i] = x1 * scale;
    points[i + 1] = (y * cp - z1 * sp) * scale + lift; // then tip toward the viewer
    points[i + 2] = (y * sp + z1 * cp) * scale;
  }
  return points;
}

// Fetches grains.bin. Gives the shapes in metres, or nothing if the file cannot be had.
export async function loadShapes() {
  const response = await fetch(`${import.meta.env.BASE_URL}grains.bin`);
  return response.ok ? readShapes(await response.arrayBuffer()) : null;
}

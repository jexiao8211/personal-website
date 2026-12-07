/*
 * textures.js — small pictures made in code (a helper, not a layer).
 *
 * A "texture" is a picture wrapped over a 3D shape. Games of the mid-2000s
 * had little memory for them, so environment textures were small (around
 * 256 pixels across), "tiling" (made to repeat edge to edge), and painted
 * sharp and contrasty because the console smoothed them when they were
 * enlarged. Small sharp pictures, repeated and smoothed, are a big part of
 * that look.
 *
 * Nothing here is loaded from a file. Each texture is painted pixel by
 * pixel onto an ordinary 2D canvas with a seeded random generator, then
 * handed to three.js as a CanvasTexture.
 *
 * Every texture uses the same settings, so every surface in the scene has
 * the same grain:
 * - "bilinear" filtering (LinearFilter): when enlarged, neighbouring pixels
 *   are blended, giving the soft, slightly smeared detail of that era.
 * - "mipmaps": smaller copies of the picture used when it is far away, so
 *   it does not sparkle.
 * - Some textures have see-through pixels. Materials use them with
 *   "alphaTest": pixels below a set opacity are simply not drawn. That is
 *   how one flat rectangle can look like a fern, a branch or ivy.
 */

import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { makeRng } from './rng.js';

function finish(canvas, repeat) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace; // the canvas holds ordinary screen colours
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

const rgb = (r, g, b) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;

// PHOTOGRAPHIC-LOOKING SURFACES
// Textures of that era were cut from photographs: dark, grey, mottled,
// with no drawn outlines. We cannot use photographs here, so we imitate
// the mottling with "fractal noise": a blurry random pattern, plus the
// same pattern at twice the detail and half the strength, and so on.
// Each layer wraps round at the edges, so the texture tiles with no seam.
function noiseField(width, height, seed, cellsX, cellsY, octaves = 5) {
  const random = makeRng(seed);
  const field = new Float32Array(width * height);
  let strength = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const cx = cellsX << o;
    const cy = cellsY << o;
    const lattice = new Float32Array(cx * cy);
    for (let i = 0; i < lattice.length; i++) lattice[i] = random();
    for (let y = 0; y < height; y++) {
      const fy = (y / height) * cy;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty); // ease, so the blur has no creases
      for (let x = 0; x < width; x++) {
        const fx = (x / width) * cx;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % cx;
        const y1 = (y0 + 1) % cy;
        const top = lattice[y0 * cx + x0] * (1 - sx) + lattice[y0 * cx + x1] * sx;
        const bottom = lattice[y1 * cx + x0] * (1 - sx) + lattice[y1 * cx + x1] * sx;
        field[y * width + x] += (top * (1 - sy) + bottom * sy) * strength;
      }
    }
    total += strength;
    strength *= 0.55;
  }
  for (let i = 0; i < field.length; i++) field[i] /= total;
  return field;
}

// Paint a canvas from a noise field: shade(value 0..1, x, y) returns [r, g, b].
function paint(width, height, field, shade) {
  const { canvas, ctx } = makeCanvas(width, height);
  const image = ctx.createImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    const [r, g, b] = shade(field[i], i % width, Math.floor(i / width));
    image.data.set([r, g, b, 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// Push a 0..1 value away from the middle: harder contrast, like a photo.
const contrast = (v, amount) => Math.min(Math.max((v - 0.5) * amount + 0.5, 0), 1);

// Bark: the noise is stretched tall, so the mottling runs up the trunk.
export function barkTexture() {
  const field = noiseField(64, 128, 3301, 8, 2, 4);
  const grit = makeRng(3302);
  const canvas = paint(64, 128, field, (v) => {
    const t = contrast(v, 2.6) * 0.8 + grit() * 0.2;
    return [70 + t * 120, 66 + t * 112, 58 + t * 98];
  });
  return finish(canvas, true);
}

// Stone: grey and blotchy. With joints, faint darker courses run through
// it, the way weathered masonry shows in a photograph: no drawn lines.
export function stoneTexture(joints = true) {
  const field = noiseField(128, 128, joints ? 2207 : 2208, 3, 3, 5);
  const streak = noiseField(128, 128, 2209, 12, 2, 3); // downward stains
  const grit = makeRng(2210);
  const canvas = paint(128, 128, field, (v, x, y) => {
    let t = contrast(v, 2.4) * 0.6 + streak[y * 128 + x] * 0.25 + grit() * 0.15;
    if (joints) {
      const row = Math.floor(y / 32);
      const inCourse = y % 32;
      const inBlock = (x + (row % 2) * 32) % 64;
      const gap = Math.min(inCourse, 31 - inCourse, inBlock, 63 - inBlock);
      if (gap < 2) t *= 0.55 + gap * 0.15 + field[y * 128 + x] * 0.2;
    }
    return [112 + t * 140, 114 + t * 138, 108 + t * 128];
  });
  return finish(canvas, true);
}

// Ground: one tiling picture of dry earth and short dead grass. The
// repeat count is set by ground.js.
export function groundTexture() {
  const field = noiseField(256, 256, 4409, 4, 4, 6);
  const fine = noiseField(256, 256, 4410, 48, 48, 2);
  const grit = makeRng(4411);
  const canvas = paint(256, 256, field, (v, x, y) => {
    const t = contrast(v, 1.8) * 0.55 + fine[y * 256 + x] * 0.3 + grit() * 0.15;
    return [58 + t * 112, 62 + t * 104, 44 + t * 70];
  });
  return finish(canvas, true);
}

// A skirt of drooping conifer branches, see-through between them. The
// branches hang from the top centre (the trunk) out and down to both sides.
export function boughTexture() {
  const random = makeRng(1543);
  const { canvas, ctx } = makeCanvas(128, 64);
  for (let side = -1; side <= 1; side += 2) {
    for (let branch = 0; branch < 6; branch++) {
      const reach = 18 + branch * 9 + random() * 5;
      const sag = 12 + branch * 7 + random() * 6;
      for (let step = 0; step <= reach; step++) {
        const t = step / reach;
        const x = Math.round(64 + side * step);
        const y = Math.round(2 + t * t * sag + branch * 3);
        const tone = 0.55 + random() * 0.45;
        ctx.fillStyle = rgb(150 * tone, 176 * tone, 128 * tone);
        ctx.fillRect(x, y, 2, 2);
        const hang = 3 + Math.floor(random() * (5 + t * 11));
        for (let n = 2; n <= hang; n++) {
          if (random() > 0.3) ctx.fillRect(x, y + n, 2, 1);
        }
      }
    }
  }
  return finish(canvas, false);
}

// One fern frond: a stem with many leaflets that shorten towards the tip.
// Each leaflet leans towards the tip, has a toothed edge and its own
// shade of green, and some are missing, so no two stretches look alike.
// At 448 lines this much fine detail blurs into a soft feathery edge.
export function frondTexture() {
  const random = makeRng(2087);
  const W = 128;
  const H = 64;
  const { canvas, ctx } = makeCanvas(W, H);
  const mid = H / 2;
  for (let x = 4; x < W - 2; x += 3) {
    const t = x / (W - 1); // 0 at the root, 1 at the tip
    if (random() < 0.07) continue; // a leaflet has been eaten or torn off
    const reach = (1 - t) * 27 * Math.min(1, t * 5 + 0.25) * (0.8 + random() * 0.3);
    for (const side of [-1, 1]) {
      const tone = 0.5 + random() * 0.5;
      const yellow = random() * 26; // some leaflets are older and yellower
      for (let step = 0; step < reach; step++) {
        const along = step / Math.max(reach, 1);
        const px = Math.round(x + step * 0.35); // lean towards the tip
        const py = Math.round(mid + side * (1.5 + step));
        // Toothed edge: the leaflet is wider on every other step.
        const wide = along > 0.85 ? 1 : step % 2 === 0 ? 3 : 2;
        const light = tone * (0.75 + along * 0.4);
        ctx.fillStyle = rgb((150 + yellow) * light, 205 * light, (120 - yellow) * light);
        ctx.fillRect(px - 1, py, wide, 1);
      }
    }
  }
  // The stem, darker, drawn last so it runs unbroken through the leaflets.
  for (let x = 0; x < W; x++) {
    const v = 0.55 + random() * 0.2;
    ctx.fillStyle = rgb(120 * v, 150 * v, 90 * v);
    ctx.fillRect(x, mid - 1, 1, x < W * 0.6 ? 2 : 1);
  }
  return finish(canvas, false);
}

// Ivy and moss hanging down a wall: stems with leaf blobs, see-through.
export function ivyTexture() {
  const random = makeRng(829);
  const { canvas, ctx } = makeCanvas(64, 128);
  for (let i = 0; i < 9; i++) {
    let x = 4 + random() * 56;
    const length = 40 + random() * 86;
    for (let y = 0; y < length; y += 2) {
      x += (random() - 0.5) * 3;
      ctx.fillStyle = rgb(70, 78, 50);
      ctx.fillRect(Math.round(x), y, 1, 2);
      if (random() > 0.35) {
        const tone = 0.55 + random() * 0.45;
        const size = 2 + Math.floor(random() * 4) * (1 - y / 160);
        ctx.fillStyle = rgb(150 * tone, 184 * tone, 110 * tone);
        ctx.fillRect(Math.round(x + (random() - 0.5) * 6), y, size, size);
      }
    }
  }
  // Thick at the top where it spills over the edge.
  for (let i = 0; i < 160; i++) {
    const tone = 0.5 + random() * 0.5;
    ctx.fillStyle = rgb(140 * tone, 172 * tone, 104 * tone);
    ctx.fillRect(Math.floor(random() * 62), Math.floor(random() * random() * 22), 3, 3);
  }
  return finish(canvas, false);
}

// A soft beam: bright along the middle, fading to nothing at the edges
// and towards the bottom. Used by shafts.js.
export function beamTexture() {
  const { canvas, ctx } = makeCanvas(32, 64);
  const image = ctx.createImageData(32, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 32; x++) {
      const across = 1 - Math.abs(x - 15.5) / 15.5;
      const down = 1 - y / 63;
      const value = Math.pow(across, 1.6) * (0.25 + down * 0.75) * 255;
      const i = (y * 32 + x) * 4;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return finish(canvas, false);
}

// ENGRAVED SIGNS.
//
// Each link stone carries a column of signs instead of a word: one large
// sign that stands for the link, and three small ones under it from a
// made-up script. The caption that appears when you point at a stone
// gives the plain word.
//
// A sign is a list of pen moves on a 128 x 128 square: straight lines
// ('L'), curves ('Q', bent towards a control point) and rings ('O').
const SIGNS = {
  // a mallet standing on a block
  work: [['L', 64, 40, 64, 100], ['L', 34, 22, 94, 22, 94, 40, 34, 40, 34, 22], ['L', 38, 108, 90, 108]],
  // a stem with cut marks either side
  projects: [['L', 64, 14, 64, 114], ['L', 64, 34, 98, 34], ['L', 30, 62, 64, 62], ['L', 64, 90, 98, 90]],
  // an eye with a slit for a pupil
  about: [['Q', 12, 64, 64, 14, 116, 64], ['Q', 12, 64, 64, 114, 116, 64], ['L', 64, 44, 64, 84]],
  // a bird in flight
  contact: [['Q', 10, 56, 38, 24, 64, 58], ['Q', 118, 56, 90, 24, 64, 58], ['L', 64, 58, 64, 98], ['L', 52, 114, 64, 98, 76, 114]],
};

export function engravedTexture(word) {
  const SIZE = 128;
  const { canvas, ctx } = makeCanvas(SIZE, SIZE * 3);
  const random = makeRng(word.length * 131 + word.charCodeAt(0));

  // Three small signs: each joins a few points of a 3 x 3 grid.
  const small = [];
  for (let i = 0; i < 3; i++) {
    const cy = SIZE + 36 + i * 76;
    const at = () => [46 + Math.floor(random() * 3) * 18, cy - 18 + Math.floor(random() * 3) * 18];
    const strokes = 2 + Math.floor(random() * 2);
    for (let k = 0; k < strokes; k++) small.push(['L', ...at(), ...at(), ...(random() > 0.5 ? at() : [])]);
    if (random() > 0.6) small.push(['O', 64, cy, 5]);
  }

  function drawAll(dx, dy, style) {
    ctx.strokeStyle = style;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    const run = (moves, width) => {
      ctx.lineWidth = width;
      for (const [kind, ...n] of moves) {
        ctx.beginPath();
        if (kind === 'L') {
          ctx.moveTo(n[0] + dx, n[1] + dy);
          for (let i = 2; i < n.length; i += 2) ctx.lineTo(n[i] + dx, n[i + 1] + dy);
        } else if (kind === 'Q') {
          ctx.moveTo(n[0] + dx, n[1] + dy);
          ctx.quadraticCurveTo(n[2] + dx, n[3] + dy, n[4] + dx, n[5] + dy);
        } else {
          ctx.arc(n[0] + dx, n[1] + dy, n[2], 0, Math.PI * 2);
        }
        ctx.stroke();
      }
    };
    run(SIGNS[word.toLowerCase()] || [], 9);
    run(small, 6);
  }
  // A dark copy up and to the left (the shadowed side of the cut), then
  // the pale sign itself: fresh-cut stone is paler than its weathered face.
  drawAll(-3, -3, 'rgba(8, 9, 6, 0.9)');
  drawAll(0, 0, 'rgba(206, 209, 190, 0.95)');
  return finish(canvas, false);
}

/*
 * fawn.js — a fawn that wanders round the ruin, over its platform and among the trees.
 *
 * THE MODEL
 * The same low-polygon mesh as the model sheet (style-sheets/deer.html),
 * about 310 triangles, every one a flat facet with its own colour:
 *   torso — five five-cornered sections: a spine ridge, slab flanks, a deep
 *           narrow chest and a belly that rises to the groin;
 *   neck  — grows out of the whole front of the chest and narrows to the head;
 *   head  — flat forehead, cheek planes, boxy muzzle;
 *   legs  — shoulder and haunch are part of the body's surface: each starts
 *           on four corners of the torso and narrows to the elbow or stifle;
 *           below that a knee or hock, a thin cannon bone, a flat-soled hoof;
 *   ears, tail, eyes, spots — a few triangles each.
 * The neck, the head and every leg joint hang from an invisible "pivot",
 * so turning a pivot bends the animal there; so do the ears and the tail. The neck, shoulders and
 * haunches are skin stretched from the torso to the moving part, redrawn
 * every frame, so no gap opens when a joint turns.
 *
 * Model units are the sheet's: x forward, y up, z to the animal's right.
 * They are turned into scene axes (forward = +z) when the mesh is built.
 *
 * THE BEHAVIOUR (no AI model, just rules, as in games)
 * The fawn is always in one of three states:
 *   walk  — head for a spot it picked; steer round stones and trunks;
 *   graze — stand with its head down for a few seconds;
 *   look  — stand with its head up, turned towards you.
 * When a walk ends it grazes, sometimes looks up after, then picks a new spot.
 * It only picks spots the camera can see, and it steps up onto the ruin's
 * platform and down again.
 *
 * THE WALK
 * Hooves land in the order left hind, left front, right hind, right front.
 * Each stays down for 0.78 of the stride and travels straight back under
 * the body at exactly the speed the body moves forward, so it does not
 * slide; then it lifts, the knee or hock folds, and it swings forward.
 * The head is held steady.
 *
 * STEERING
 * Each frame it works out the direction it would like to go: straight to
 * its spot, plus a push away from anything close (each obstacle is a
 * circle: x, z, radius). It then turns towards that direction at a
 * limited rate and steps forward, so it curves round things instead of
 * bumping into them. A circle it still touches moves it back out.
 */
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, LinearFilter, Mesh, MeshLambertMaterial, NearestFilter, SRGBColorSpace, Vector3,
} from 'three';
import { platformTop } from './ground.js';
import { makeRng } from './rng.js';

const SIZE = 2.61; // about 2.1 m at the shoulder: far larger than life, so it reads from the camera
const UNIT = 0.221; // one sheet unit, in metres before SIZE
// The walk, timed from footage of deer. One stride is one full cycle of all four legs.
const STANCE = 0.68; // share of the stride each hoof spends on the ground: three feet are down, and two for a moment while one leg lands as the next lifts
const SWEEP = 0.785; // how far a planted hoof travels each side of its resting place, in sheet units
const STRIDE = ((2 * SWEEP) / STANCE) * UNIT * SIZE; // ground covered in one stride, metres: set by the sweep, so planted hooves do not slide
const SHIFT_H = 0.1; // the hind legs' stride lies this far ahead of where they rest (sheet units): they reach under the belly more than they trail behind the rump
const CLEAR_F = 0.34; // how high a front hoof passes over the ground in mid swing (sheet units)
const CLEAR_H = 0.28; // and a hind hoof
const FOLD_F = 0.9; // most the knee folds in mid swing, the lower leg going back and up (radians)
const FOLD_H = 0.75; // and the hock
const STRIDES_PER_SECOND = 0.74; // a relaxed wander; a brisk walk is about 1
const WALK_SPEED = STRIDE * STRIDES_PER_SECOND; // metres per second
const TURN_SPEED = 0.6; // radians per second: a walking animal turns in an arc; a faster turn drags its planted hooves sideways
const VIEWER = [0, 18];
const BODY = 0.5; // kept clear between its centre and any obstacle, metres
const REACH = 0.9; // how near an obstacle it starts to steer away; spots it picks lie farther out than this

// What stands on and round the platform. These mirror ruins.js: if a piece
// moves there, move it here too. x, z, radius.
const RUIN = [
  [0, 0, 3.0], // tower stump, at the platform centre
  [-6.33, -2.98, 0.7], [-2.58, -6.51, 0.7], [2.58, -6.51, 0.7], [6.33, -2.98, 0.7], // pillars, on a radius-7 arc
  [4.3, -6.6, 1.5], [-5.2, -5.4, 1.2], // fallen drums of the tower
  [-5.8, -4.3, 1.0], [3.4, -6.6, 1.2], // not stones: these close the gaps between a pillar and the drum beside it, too narrow to walk through
];
// The platform's two steps (radius 6.3 and 7.8, from ground.js platformTop).
const STEPS = [6.3, 7.8];

// What the camera at (0, 9.5, 18) can see, with room to spare at the edges.
const visible = (px, pz, margin) => pz >= -12 + margin && pz <= 10 - margin && Math.abs(px) <= 0.5 * (19 - pz) - margin;

// ---- the sheet's mesh ----
const D2R = Math.PI / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// These are shades, not coat colours: each facet's shade is laid over the coat picture (see coatTexture).
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

const C = {
  coat: hex(0xf4f4f4), coat2: hex(0xe8e8e8), face: hex(0xececec), chest: hex(0xe2e2e2), belly: hex(0xdedede),
  legTop: hex(0xd8d8d8), legLow: hex(0xb4aca0), dark: hex(0x3a3531), earIn: hex(0xa08c80),
  hoof: hex(0x35302c), earOut: hex(0xe4e4e4), muzzle: hex(0xf4f4f4), under: hex(0xffffff),
};

const HS = 1.22; // head scale
const LIFT = 0.14;
const TINT = 0x9e9c9a; // every fawn colour is multiplied by this: lower is darker
// Torso sections, tail to chest: x, spine y, flank y, flank half width, belly y, belly half width
// (and, for the last, where its spine corner sits: back at the withers, so the neck starts there).
const TORSO = [
  [-1.55, 3.38, 3.10, 0.30, 2.74, 0.16],
  [-0.95, 3.62, 3.14, 0.60, 2.52, 0.30],
  [-0.15, 3.50, 3.06, 0.56, 2.34, 0.26],
  [0.60, 3.52, 3.00, 0.58, 2.00, 0.15],
  [1.28, 3.46, 3.00, 0.46, 2.34, 0.14, 1.02]];
// Head sections, skull to nose: along the nose axis, centre height, half height, half width, jaw width as a share of the brow's.
const HEAD = [
  [-0.12, 0.12, 0.21, 0.25, 0.70], [0.12, 0.15, 0.29, 0.38, 0.60], [0.56, 0.04, 0.165, 0.20, 0.75], [0.88, -0.01, 0.12, 0.135, 0.90]];
const HIP = [-1.18, 2.96 + LIFT];
const SHO = [0.98, 2.74 + LIFT];
const NECK0 = [1.12, 2.96 + LIFT];
const NECK_LEN = 1.28;
const NECK_R = [[0.55, 0.37, 0.30], [NECK_LEN, 0.27, 0.23]]; // two sections: how far up, half depth, half width
const EAR_LEN = 0.95;
const TAIL_LEN = 0.42;
const EYE_LEN = 0.2; // the eye's length, as a share of the head's
// The eye, painted by hand a few pixels at a time, nose to the right: d dark, b a brown glint low in it,
// r the paler lid line above, h the highlight (up and forward), . nothing.
const EYE = [
  '....rrrrrrr.....',
  '..rrdddddddrr...',
  '.rdddddddhhddr..',
  'rddddddddhhdddr.',
  'ddbbddddddddddd.',
  'dddbbdddddddddd.',
  '.dddddddddddddd.',
  '..dddddddddddd..',
  '....ddddddddd...',
  '......ddddd.....'];
const EYE_PAINT = { d: '#17110e', b: '#33231a', r: '#d8ccb6', h: '#f4efe4' };
// Legs. L: segment lengths, a: their angles from straight down, z: how far out the top and the hoof sit,
// r: the section at each joint that has one (half depth front to back, half width).
// r: the sections down the leg: where (1 elbow or stifle, 2 knee or hock, 3 fetlock, 4 sole; 0.5 is halfway
// down the first bone), half depth front to back, half width. The leg starts on the torso's own corners.
const LEG_F = { L: [0.55, 1.08, 1.05, 0.26], a: [-23, 6, 2, 30], z: [0.42, 0.26],
  r: [[0.5, 0.375, 0.20], [1, 0.25, 0.15], [2, 0.155, 0.13], [2.22, 0.105, 0.09], [3, 0.085, 0.078], [4, 0.12, 0.09]] };
const LEG_H = { L: [0.70, 1.10, 1.33, 0.26], a: [28, -37, 3, 30], z: [0.46, 0.28],
  r: [[0.5, 0.50, 0.20], [1, 0.31, 0.16], [2, 0.155, 0.11], [2.2, 0.105, 0.085], [3, 0.085, 0.078], [4, 0.12, 0.09]] };
// The coat picture. Across it (u) runs the body, rump to chest, then a plain strip for neck and head;
// up it (v) the way round the animal from the spine (top edge) down the flank to the belly and on down the legs.
// Both sides of the fawn use the same picture, so the spine stripe lies exactly on the ridge.
const COAT = {
  stripe: [104, 82, 68], // muted dark brown band along the spine
  chestnut: [168, 138, 116], // the back: darkest right beside the stripe
  flank: [188, 160, 136], // dusty tan at mid flank
  cream: [214, 204, 186], // pale low on the flank and on the belly
  leg: [176, 150, 128],
  spot: [232, 226, 212],
};
// How far round from the spine a point of the body lies, as the picture's v: 1 on the ridge.
const spineY = (x) => {
  if (x <= TORSO[0][0]) return TORSO[0][1];
  for (let i = 1; i < TORSO.length; i++) {
    if (x <= TORSO[i][0]) return TORSO[i - 1][1] + ((TORSO[i][1] - TORSO[i - 1][1]) * (x - TORSO[i - 1][0])) / (TORSO[i][0] - TORSO[i - 1][0]);
  }
  return TORSO[TORSO.length - 1][1];
};
const bodyUV = (q) => [
  Math.min(0.74, Math.max(0.01, 0.02 + (0.70 * (q[0] + 1.6)) / 3.0)),
  Math.min(1, Math.max(0.02, 1 - (spineY(q[0]) + LIFT - q[1] + 0.55 * Math.abs(q[2])) / 3.3)),
];
const neckUV = (q) => [0.80 + (0.06 * (q[1] - NECK0[1])) / NECK_LEN, 1 - (((q[0] - NECK0[0]) / 0.37 + 1) / 2) * 0.48]; // the stripe runs up the back of the neck; cream throat
const headUV = (q) => [0.84 + 0.14 * (q[0] / HS + 0.12), Math.min(0.9, Math.max(0.55, 0.55 + (0.35 * (q[1] / HS + 0.14)) / 0.58))];
const earUV = () => [0.9, 0.86];

// Short fur with no drawn lines: fine hair streaks running along the body, a dark feathered stripe on the spine,
// reddish chestnut beside it lightening gently to orange-tan on the flank and cream below, and many small
// off-white spots shaped like short dashes along the body, in a row on each edge of the stripe and scattered below.
function coatTexture() {
  const W = 128;
  const H = 64;
  const random = makeRng(41);
  // One layer of blurry noise, cx by cy cells.
  const layer = (cx, cy) => {
    const lattice = Array.from({ length: (cx + 1) * (cy + 1) }, random);
    return (u, v) => {
      const fx = u * cx;
      const fy = v * cy;
      const x0 = Math.min(cx - 1, Math.floor(fx));
      const y0 = Math.min(cy - 1, Math.floor(fy));
      const sx = (fx - x0) ** 2 * (3 - 2 * (fx - x0));
      const sy = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
      const row = (y) => lattice[y * (cx + 1) + x0] * (1 - sx) + lattice[y * (cx + 1) + x0 + 1] * sx;
      return row(y0) * (1 - sy) + row(y0 + 1) * sy;
    };
  };
  const hairs = [layer(9, 64), layer(20, 64)]; // long and thin: hair lines that run along the body
  // Spots: [u, v, half length and half height in picture dots]. A fairly even row on the stripe's edge,
  // a looser row below it, then a scatter that gets a little larger toward the flank.
  const spots = [];
  for (let i = 0; i < 11; i++) spots.push([0.045 + i * 0.062 + (random() - 0.5) * 0.02, 0.957 + (random() - 0.5) * 0.012, 2.3 + random() * 0.5, 0.6]);
  for (let i = 0; i < 8; i++) spots.push([0.07 + i * 0.083 + (random() - 0.5) * 0.04, 0.90 + (random() - 0.5) * 0.03, 2.5 + random() * 0.6, 0.65]);
  for (let i = 0; i < 12; i++) spots.push([0.04 + random() * 0.66, 0.70 + random() * 0.15, 2.8 + random() * 0.8, 0.8]);
  const step = (a, b, t) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const ease = (a, b, t) => { const k = step(a, b, t); return k * k * (3 - 2 * k); };
  const blend = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(W, H);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const u = (px + 0.5) / W;
      const v = 1 - (py + 0.5) / H;
      const hair = 0.55 * hairs[0](u, v) + 0.45 * hairs[1](u, v);
      // One gentle ramp out from the spine, no bands; then the legs.
      let c = blend(COAT.chestnut, COAT.flank, ease(0.95, 0.80, v));
      c = blend(c, COAT.cream, ease(0.76, 0.62, v));
      c = blend(c, COAT.leg, ease(0.52, 0.42, v));
      c = blend(c, COAT.stripe, ease(0.945, 0.985, v + (hair - 0.5) * 0.02)); // feathered by the hairs
      c = c.map((x) => x * (0.88 + 0.24 * hair));
      if (u < 0.76) {
        for (const [su, sv, long, high] of spots) {
          const d = Math.hypot(((u - su) * W) / long, ((v - sv) * H) / high) + (hair - 0.5) * 0.7; // ragged, as if a few pale hairs
          if (d < 1.25) c = blend(c, COAT.spot, step(1.25, 0.7, d));
        }
      }
      image.data.set([c[0], c[1], c[2], 255], (py * W + px) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

// Section outlines: corners as [sideways, up], `flip` picks each face's diagonal so left mirrors right,
// `sn` says how far each face looks up (1) or down (-1).
const DIAMOND = { pts: [[1, 0], [0, 1], [-1, 0], [0, -1]], flip: [0, 1, 1, 0], sn: [1, 1, -1, -1] };
const TORSO_FACES = { flip: [0, 0, 0, 1, 1], sn: [0.6, -0.3, -1, -0.3, 0.6] };
const HEAD_FACES = { flip: [0, 0, 1, 0], sn: [0, -1, 0, 1] };

// One flat polygon, wound so that it faces away from `inside`.
function addFace(faces, pts, inside, meta) {
  let n = [0, 0, 0];
  let c = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    c = add(c, a);
  }
  c = mul(c, 1 / pts.length);
  const l = len(n);
  if (l < 1e-9) return; // two corners in the same place: no triangle
  n = mul(n, 1 / l);
  if (dot(n, sub(c, inside)) < 0) { n = mul(n, -1); pts = pts.slice().reverse(); }
  faces.push({ p: pts, n, ...meta });
}

// A skin of triangles through a list of sections (centre c, corner points pts).
function loft(faces, rings, o) {
  const count = rings.length;
  const m = rings[0].pts.length;
  for (let i = 0; i < count - 1; i++) {
    const inside = mul(add(rings[i].c, rings[i + 1].c), 0.5);
    for (let j = 0; j < m; j++) {
      if (o.skip && o.skip(i, j)) continue;
      const j2 = (j + 1) % m;
      const [a, b, c, d] = [rings[i].pts[j], rings[i].pts[j2], rings[i + 1].pts[j2], rings[i + 1].pts[j]];
      const meta = { part: o.part, u: (i + 0.5) / (count - 1), sn: o.shape.sn[j], rkey: rings[i].key, k: (rings[i].k + rings[i + 1].k) / 2 };
      for (const tri of o.shape.flip[j] ? [[a, b, d], [b, c, d]] : [[a, b, c], [a, c, d]]) addFace(faces, tri, inside, meta);
    }
  }
  const cap = (ring, inside, which) => {
    for (let q = 1; q < m - 1; q++) addFace(faces, [ring.pts[0], ring.pts[q], ring.pts[q + 1]], inside, { part: o.part, cap: which, sn: 0, u: which, k: ring.k, rkey: ring.key });
  };
  if (o.cap0) cap(rings[0], rings[1].c, 0);
  if (o.cap1) cap(rings[count - 1], rings[count - 2].c, 1);
}

// A diamond section on a path in the side plane: centre c, direction d (forward, up),
// half depth rp, half width rl. `side` mirrors it for the left legs.
function diamond(r, side = 1) {
  const l = Math.hypot(r.d[0], r.d[1]) || 1;
  const L = [0, 0, r.rl * side];
  const U = [(-r.d[1] / l) * r.rp, (r.d[0] / l) * r.rp, 0];
  return { c: r.c, pts: DIAMOND.pts.map(([s, u]) => add(r.c, add(mul(L, s), mul(U, u)))), key: r.key, k: r.k };
}

// A way to place points just proud of the triangle p0 p1 p2 (at s, t on it): `a` along `axis`, `b` across it.
function lay(p0, p1, p2, s, t, axis, inside) {
  const centre = add(p0, add(mul(sub(p1, p0), s), mul(sub(p2, p1), t)));
  let n = nrm(cross(sub(p1, p0), sub(p2, p0)));
  if (dot(n, sub(centre, inside)) < 0) n = mul(n, -1);
  const tu = nrm(sub(axis, mul(n, dot(axis, n))));
  const tv = cross(n, tu);
  const at = (a, b) => add(add(centre, mul(n, 0.012)), add(mul(tu, a), mul(tv, b)));
  at.n = n;
  at.up = tv[1] >= 0 ? 1 : -1; // which way `b` runs: 1 if up
  return at;
}

// The colour of one facet, from where it sits on the animal.
function baseColour(f) {
  switch (f.part) {
    case 'torso': {
      if (f.cap === 0) return C.under;
      let c = f.sn > 0 ? C.coat : (f.sn < -0.6 ? C.belly : C.coat2);
      if (f.k > 0.7 && f.sn < 0) c = mix(c, C.chest, 0.6); // chest
      if (f.k < -1 && f.sn < 0) c = mix(c, C.under, 0.5); // under the tail
      return c;
    }
    case 'neck': return f.sn < 0 ? mix(C.coat2, C.chest, 0.7) : C.coat;
    case 'haunch': return C.coat2; // shoulder and haunch: the flank's own colour
    case 'head': {
      if (f.cap === 1) return C.dark; // nose
      const c = f.k > 0.5 ? mix(C.face, C.muzzle, 0.8) : C.face;
      return f.sn < -0.5 ? mix(c, C.belly, 0.6) : c;
    }
    case 'leg':
      if (f.rkey === 'hoof') return C.hoof;
      return f.k < 1 ? C.coat2 : (f.k < 2 ? mix(C.coat2, C.legTop, 0.7) : C.legLow);
    case 'tail': return f.sn > 0 ? C.under : C.coat;
    case 'ear': return f.inner ? C.earIn : C.earOut;
    default: return C.coat;
  }
}

// Polygons -> a three.js mesh shape. Corners are not shared, so every triangle
// keeps its own normal and colour: hard facets. `origin` becomes the shape's (0, 0, 0).
const tint = new Color();
function toGeometry(faces, origin, uvOf) {
  const pos = [];
  const nor = [];
  const col = [];
  const uv = [];
  for (const f of faces) {
    const c = baseColour(f);
    tint.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, SRGBColorSpace);
    for (let i = 1; i < f.p.length - 1; i++) {
      for (const q of [f.p[0], f.p[i], f.p[i + 1]]) {
        const p = sub(q, origin);
        pos.push(-p[2], p[1], p[0]); // sheet axes -> scene axes (forward = +z)
        nor.push(-f.n[2], f.n[1], f.n[0]);
        col.push(tint.r, tint.g, tint.b);
        uv.push(...(q.uv || uvOf(q))); // where on the coat picture this corner lies
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  return geometry;
}
const place3 = (group, p) => group.position.set(-p[2], p[1], p[0]); // a sheet point as a scene position

export function createFawn(obstacles) {
  // The coat picture, times each facet's own shade, times a tint that keeps the scene's strong light from washing it out to white.
  const coat = coatTexture();
  const skin = new MeshLambertMaterial({ map: coat, vertexColors: true, color: TINT, flatShading: true });
  // Leg tubes are open at the knee and the stretched skin turns as joints move: these show both faces, so no hole can appear.
  const open = new MeshLambertMaterial({ map: coat, vertexColors: true, color: TINT, flatShading: true, side: DoubleSide });
  const part = (faces, origin, material = skin, uvOf = bodyUV) => new Mesh(toGeometry(faces, origin, uvOf), material);

  const fawn = new Group();
  fawn.name = 'fawn';
  fawn.scale.setScalar(SIZE);
  const frame = new Group(); // everything that bobs as it walks
  fawn.add(frame);
  const model = new Group(); // sheet units -> metres
  model.scale.setScalar(UNIT);
  frame.add(model);
  const hipPoint = [HIP[0], HIP[1], 0];
  const body = new Group(); // tips forward about the hips when it grazes
  place3(body, hipPoint);
  model.add(body);

  // Torso: spine, flank, belly, belly, flank at each section. The lower flank is left open
  // at the rump and at the chest (the legs start there), and so is the front (the neck).
  const torsoFaces = [];
  const torso = TORSO.map(([tx, top, flankY, flankW, bellyY, bellyW, spineX = tx]) => ({
    c: [tx, (top + bellyY) / 2 + LIFT, 0], k: tx,
    pts: [[spineX, top + LIFT, 0], [tx, flankY + LIFT, flankW], [tx, bellyY + LIFT, bellyW], [tx, bellyY + LIFT, -bellyW], [tx, flankY + LIFT, -flankW]],
  }));
  loft(torsoFaces, torso, { part: 'torso', shape: TORSO_FACES, cap0: true, skip: (i, j) => (i === 0 || i === 3) && (j === 1 || j === 3) });
  // Tail: a four-sided wedge on its own pivot.
  const tailBase = [-1.50, 3.30 + LIFT, 0];
  const tailDir = [Math.sin(-22 * D2R), -Math.cos(-22 * D2R)];
  const tailFaces = [];
  loft(tailFaces, [
    diamond({ c: tailBase, d: tailDir, rp: 0.07, rl: 0.11, k: 0 }),
    diamond({ c: [tailBase[0] + tailDir[0] * TAIL_LEN, tailBase[1] + tailDir[1] * TAIL_LEN, 0], d: tailDir, rp: 0, rl: 0, k: 1 }),
  ], { part: 'tail', shape: DIAMOND });
  const tail = new Group();
  place3(tail, sub(tailBase, hipPoint));
  tail.add(part(tailFaces, tailBase));
  body.add(tail);

  // Skin that joins the torso to a moving part. A corner made with follow() rides on
  // that part's pivot; the others stay on the torso.
  const flexFaces = [];
  const follow = (q, pivot, origin) => Object.assign(q.slice(), { pivot, local: new Vector3(-(q[2] - origin[2]), q[1] - origin[1], q[0] - origin[0]) });

  // Neck: skin from the five corners of the chest's front section to a diamond a little way up,
  // then a wedge to the head. It is built pointing straight up from its pivot; the pose leans it forward.
  const neck = new Group();
  const neckPoint = [NECK0[0], NECK0[1], 0];
  place3(neck, sub(neckPoint, hipPoint));
  body.add(neck);
  {
    const sections = NECK_R.map(([up, rp, rl], k) => diamond({ c: [neckPoint[0], neckPoint[1] + up, 0], d: [0, 1], rp, rl, k }));
    const neckFaces = [];
    loft(neckFaces, sections, { part: 'neck', shape: DIAMOND });
    neck.add(part(neckFaces, neckPoint, open, neckUV));
    const [spine, flankR, bellyR, bellyL, flankL] = torso[4].pts;
    const [right, back, left, throat] = sections[0].pts.map((q) => Object.assign(follow(q, neck, neckPoint), { uv: neckUV(q) }));
    const inside = [neckPoint[0] + 0.1, neckPoint[1] + 0.2, 0];
    const mane = { part: 'neck', sn: 1 };
    const under = { part: 'neck', sn: -1 };
    for (const tri of [[spine, flankR, right], [spine, right, back], [flankL, spine, back], [flankL, back, left]]) addFace(flexFaces, tri, inside, mane);
    for (const tri of [[flankR, bellyR, throat], [flankR, throat, right], [bellyL, flankL, left], [bellyL, left, throat], [bellyR, bellyL, throat]]) addFace(flexFaces, tri, inside, under);
  }

  // Head: flat forehead, cheek planes, boxy muzzle, quad eyes, kite ears.
  const head = new Group();
  place3(head, [0, NECK_LEN, 0]);
  const headFaces = [];
  const eyeFaces = [];
  const ears = [];
  const skull = HEAD.map(([hx, cy, hh, hw, jaw]) => ({
    c: [hx * HS, cy * HS, 0], k: hx,
    pts: [[hx, cy + hh, hw], [hx, cy - hh, hw * jaw], [hx, cy - hh, -hw * jaw], [hx, cy + hh, -hw]].map((q) => mul(q, HS)),
  }));
  loft(headFaces, skull, { part: 'head', shape: HEAD_FACES, cap0: true, cap1: true });
  // Eyes: one flat quad a side, carrying the small painted picture. Its pixels are kept hard-edged.
  const picture = document.createElement('canvas');
  picture.width = EYE[0].length;
  picture.height = EYE.length;
  const brush = picture.getContext('2d');
  EYE.forEach((row, py) => [...row].forEach((mark, px) => {
    if (mark === '.') return;
    brush.fillStyle = EYE_PAINT[mark];
    brush.fillRect(px, py, 1, 1);
  }));
  const painted = new CanvasTexture(picture);
  painted.magFilter = NearestFilter;
  painted.minFilter = NearestFilter;
  painted.generateMipmaps = false;
  painted.colorSpace = SRGBColorSpace;
  const eyeSkin = new MeshLambertMaterial({ map: painted, color: TINT, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const headLength = (HEAD[HEAD.length - 1][0] - HEAD[0][0]) * HS;
  const eyeLong = (EYE_LEN * headLength) / 2;
  const eyeHigh = (eyeLong * EYE.length) / EYE[0].length;
  for (const [top, low] of [[0, 1], [3, 2]]) {
    const at = lay(skull[1].pts[top], skull[2].pts[low], skull[2].pts[top], 0.5, 0.25, [1, 0, 0], mul(add(skull[1].c, skull[2].c), 0.5));
    const pos = [];
    const nor = [];
    const uv = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      const q = at(a * eyeLong, b * eyeHigh);
      pos.push(-q[2], q[1], q[0]);
      nor.push(-at.n[2], at.n[1], at.n[0]);
      uv.push((a + 1) / 2, (b * at.up + 1) / 2);
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    shape.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
    shape.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    eyeFaces.push(new Mesh(shape, eyeSkin));
  }
  for (const s of [1, -1]) {
    const base = [0, 0.30, s * 0.28];
    const d = nrm([-0.10, 0.56, s * 0.82]); // out sideways and a little up
    let open = [0.95, 0.05, s * 0.25]; // the ear opens forwards
    open = nrm(sub(open, mul(d, dot(open, d))));
    const w = cross(d, open);
    const at = (t, hw, off) => mul(add(add(add(base, mul(d, EAR_LEN * t)), mul(w, hw)), mul(open, off)), HS);
    const root = at(0.05, 0, 0);
    const tip = at(1, 0, 0);
    const edges = [at(0.42, 0.21, 0.05), at(0.42, -0.21, 0.05)];
    const earFaces = [];
    for (const edge of edges) {
      addFace(earFaces, [root, edge, tip], at(0.45, 0, -0.4), { part: 'ear', inner: true }); // the side that opens forwards
      addFace(earFaces, [root, edge, tip], at(0.45, 0, 0.4), { part: 'ear' }); // its back
    }
    // Two pivots at the ear's root: one lifts it, one swivels it about its own length.
    const lift = new Group();
    place3(lift, root);
    const swivel = new Group();
    swivel.add(part(earFaces, root, skin, earUV));
    lift.add(swivel);
    head.add(lift);
    ears.push({ lift, swivel, axis: new Vector3(-d[2], d[1], d[0]), side: s, now: 0, want: 0, wait: 0 });
  }
  head.add(part(headFaces, [0, 0, 0], skin, headUV), ...eyeFaces);
  neck.add(head);
  neck.rotation.order = 'YXZ'; // lean first, then swing from side to side

  // Legs: hip pivot > upper leg + knee (or hock) pivot > cannon bone + hoof.
  // Front knees fold backwards, hocks fold forwards: `fold` is that direction.
  const legs = [];
  for (const [sideX, front] of [[-1, true], [1, true], [-1, false], [1, false]]) {
    const spec = front ? LEG_F : LEG_H;
    const root = front ? SHO : HIP;
    const side = -sideX; // sheet z (animal's right) is scene -x
    const L = spec.L.slice();
    const cosA = spec.a.map((a) => Math.cos(a * D2R));
    L[2] = (root[1] - 0.01 - L[0] * cosA[0] - L[1] * cosA[1] - L[3] * cosA[3]) / cosA[2]; // so the hoof meets the ground
    const joints = [[root[0], root[1]]];
    for (let k = 0; k < 4; k++) joints.push([joints[k][0] + L[k] * Math.sin(spec.a[k] * D2R), joints[k][1] - L[k] * cosA[k]]);
    const cum = [0];
    for (let k = 0; k < 4; k++) cum.push(cum[k] + L[k]);
    const rings = spec.r.map(([k, rp, rl]) => {
      const i = Math.min(Math.floor(k), 3);
      const t = k - i;
      const along = [joints[i + 1][0] - joints[i][0], joints[i + 1][1] - joints[i][1]];
      let d = along; // between joints: straight down the bone
      if (k === 4) d = [0, -1]; // the sole lies flat
      else if (t === 0) d = [joints[k + 1][0] - joints[k - 1][0], joints[k + 1][1] - joints[k - 1][1]]; // at a joint: halfway between the bones
      return diamond({
        c: [joints[i][0] + along[0] * t, joints[i][1] + along[1] * t, side * (spec.z[0] + ((spec.z[1] - spec.z[0]) * (cum[i] + L[i] * t)) / cum[4])],
        d, rp, rl, key: k >= 3 ? 'hoof' : 'leg', k,
      }, side);
    });
    const hipAt = [root[0], root[1], side * spec.z[0]];
    const kneeAt = rings.find((r) => r.k === 2).c;
    const upperFaces = [];
    loft(upperFaces, rings.filter((r) => r.k <= 2), { part: 'leg', shape: DIAMOND });
    const lowerFaces = [];
    loft(lowerFaces, rings.filter((r) => r.k >= 2), { part: 'leg', shape: DIAMOND });
    const hip = new Group();
    place3(hip, sub(hipAt, hipPoint));
    hip.add(part(upperFaces, hipAt, open));
    const knee = new Group();
    place3(knee, sub(kneeAt, hipAt));
    knee.add(part(lowerFaces, kneeAt, open));
    hip.add(knee);
    body.add(hip);
    // Shoulder or haunch: skin from four corners of the torso to the leg's first section.
    // The haunch takes the whole open lower flank; the shoulder its upper part, with a strip left below it.
    const [flank, belly] = side > 0 ? [1, 2] : [4, 3];
    let start;
    if (front) {
      const low = [mix(torso[3].pts[flank], torso[3].pts[belly], 0.55), mix(torso[4].pts[flank], torso[4].pts[belly], 0.55)];
      start = [torso[3].pts[flank], torso[4].pts[flank], low[1], low[0]];
      const strip = { part: 'torso', sn: -0.3, k: 0.94 };
      addFace(torsoFaces, [low[0], low[1], torso[4].pts[belly]], torso[3].c, strip);
      addFace(torsoFaces, [low[0], torso[4].pts[belly], torso[3].pts[belly]], torso[3].c, strip);
    } else start = [torso[1].pts[flank], torso[1].pts[belly], torso[0].pts[belly], torso[0].pts[flank]];
    const end = rings[0].pts.map((q) => follow(q, hip, hipAt));
    const inside = mix(mul(start.reduce(add), 0.25), rings[0].c, 0.5);
    for (let i = 0; i < 4; i++) {
      const i2 = (i + 1) % 4;
      addFace(flexFaces, [start[i], start[i2], end[i2]], inside, { part: 'haunch' });
      addFace(flexFaces, [start[i], end[i2], end[i]], inside, { part: 'haunch' });
    }
    // The hoof's corners, top and bottom: whichever is lowest is the one that stands on the ground.
    const soles = rings.filter((r) => r.k >= 3).flatMap((r) => r.pts).map((q) => new Vector3(-(q[2] - kneeAt[2]), q[1] - kneeAt[1], q[0] - kneeAt[0]));
    const sole = rings[rings.length - 1].c;
    legs.push({
      hip, knee, soles, front,
      restY: hip.position.y,
      length: Math.hypot(sole[0] - hipAt[0], hipAt[1] - sole[1]), // pivot to hoof
      ahead: sole[0] - hipAt[0], // how far ahead of its pivot the hoof rests
      land: (sideX > 0 ? 0 : 0.5) + (front ? 0.27 : 0), // when in the stride the walk sets it down: left hind 0, left front 0.27, right hind 0.5, right front 0.77
      shift: front ? 0 : SHIFT_H,
      clear: front ? CLEAR_F : CLEAR_H,
      fold: front ? FOLD_F : FOLD_H,
      middle: new Vector3(-(sole[2] - kneeAt[2]), sole[1] - kneeAt[1], sole[0] - kneeAt[0]), // the middle of the hoof, from the knee
    });
  }

  body.add(part(torsoFaces, hipPoint));
  // The stretched skin as one mesh whose corners are moved every frame.
  const flex = part(flexFaces, hipPoint, open);
  flex.frustumCulled = false;
  body.add(flex);
  const flexCorners = flexFaces.flatMap((f) => f.p);
  const spot = new Vector3();
  function stretchSkin() {
    const at = flex.geometry.attributes.position;
    flexCorners.forEach((q, i) => {
      if (q.pivot) { spot.copy(q.local).applyMatrix4(q.pivot.matrix); at.setXYZ(i, spot.x, spot.y, spot.z); }
    });
    at.needsUpdate = true;
  }

  // ---- behaviour ----
  const circles = [...RUIN, ...obstacles];
  const blocked = (px, pz, margin) => circles.some(([ox, oz, radius]) => Math.hypot(px - ox, pz - oz) < radius + BODY + margin);
  // Would something tall and wide (the tower stump, a link stone) stand between this spot and the camera?
  // Trunks are thin enough to see past, so only obstacles as wide as a link stone count.
  const tall = [[0, 0, 2.6], ...obstacles.filter((o) => o[2] >= 1.5).map(([ox, oz, radius]) => [ox, oz, radius - 0.5])]; // x, z, half width
  function hidden(px, pz) {
    const dx = VIEWER[0] - px;
    const dz = VIEWER[1] - pz;
    return tall.some(([ox, oz, half]) => {
      const along = ((ox - px) * dx + (oz - pz) * dz) / (dx * dx + dz * dz);
      return along > 0 && along < 1 && Math.hypot(px + dx * along - ox, pz + dz * along - oz) < half - 0.3; // its body is wider than the sight line, so only count what would hide most of it
    });
  }
  function goodSpot(px, pz) {
    const distance = Math.hypot(px, pz);
    return visible(px, pz, 1.2) && !blocked(px, pz, REACH + 0.1) && !hidden(px, pz)
      && (distance < STEPS[0] - 0.8 || distance > STEPS[1] + 1.6); // never stop astride a step
  }

  let [x, z] = [[1.2, 8.9], [-1.2, 8.9], [4, 3], [-4, 3]].find(([px, pz]) => !blocked(px, pz, 0)) || [0, 9];
  let ground = platformTop(Math.hypot(x, z)); // height of what it stands on, eased so it steps up and down
  let heading = -1.9; // radians; 0 faces +z (towards the viewer)
  let phase = 0.02; // ground covered, counted in strides; at each whole number the walk sets the left hind hoof down
  let state = 'look';
  let timeLeft = 3;
  let target = [x, z];
  let neckNow = 0.3; // current neck angle, eased towards what the state wants
  let headTurn = 0;
  let grazeNow = 0; // 0 standing, 1 fully down to graze
  let tipNow = 0; // the body's tip forward to graze, following grazeNow a moment later so it starts gently
  let walkNow = 0; // 0 standing, 1 walking, eased
  let lookNow = 0; // 1 while it stands with its head up
  let clock = 0; // seconds, for the muzzle's sweep
  let stepDue = false; // grazing: it is about to move one leg on, head down
  let pace = 0; // metres per second it means to cover
  let made = 0; // and what it really covered in the last frame of walking, a stone or the edge of the view having had their say
  let tempo = 0; // how fast a leg in the air swings, in strides per second
  let nextStep = 6; // grazing: seconds until that stride
  let tailNow = 0;
  let flick = 9; // seconds since the tail was last raised
  let nextFlick = 5;
  let checked = [x, z, 0]; // where it was when progress was last checked, and how long ago

  function pickTarget() {
    for (let i = 0; i < 80; i++) {
      let px;
      let pz;
      if (Math.random() < 0.55) {
        // on the platform or just beside it
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.sqrt(Math.random()) * 11.5;
        px = Math.cos(angle) * distance;
        pz = Math.sin(angle) * distance;
      } else {
        // anywhere the camera can see
        pz = -12 + Math.random() * 22;
        px = (Math.random() * 2 - 1) * 0.5 * (19 - pz);
      }
      if (!goodSpot(px, pz)) continue;
      target = [px, pz];
      return;
    }
  }

  // A leg on the ground, `since` strides after the walk set it down: where its hoof is, ahead of (+) or behind (-) where it rests.
  // The hoof goes straight back at the body's speed. Before 0 is a hoof set down early (the last step of a stop, reaching forward);
  // past STANCE is a hoof kept down after its turn to lift (while the fawn stops), trailing a little further.
  const stanceReach = (leg, since) => leg.shift + SWEEP * (1 - (2 * Math.min(since, STANCE + 0.17)) / STANCE);
  // 0 to 1, slow at both ends and fastest in the middle: it starts and ends with no speed and no push.
  const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
  // 0 up to 1 at the middle and back to 0, as gently at both ends.
  const arch = (t) => 64 * (t * (1 - t)) ** 3;
  // The hip angle that puts the hoof `reach` ahead of where it rests.
  const hipAngle = (leg, reach) => Math.asin(Math.max(-0.98, Math.min(0.98, (leg.ahead + reach) / leg.length))) - Math.asin(leg.ahead / leg.length);
  // How far the leg's pivot must move up (+) or down (-) for its lowest hoof corner to rest on the ground.
  function plant(leg) {
    leg.hip.position.y = leg.restY;
    leg.hip.updateMatrix();
    leg.knee.updateMatrix();
    let lowest = Infinity;
    for (const sole of leg.soles) {
      lowest = Math.min(lowest, spot.copy(sole).applyMatrix4(leg.knee.matrix).applyMatrix4(leg.hip.matrix).applyMatrix4(body.matrix).y);
    }
    return -lowest;
  }
  // Where the middle of the hoof is (x to the fawn's left, z ahead), with the leg's pivot turned to `angle` and the hoof set on the ground.
  function hoof(leg, angle) {
    leg.hip.rotation.x = angle;
    leg.hip.position.y = leg.restY + plant(leg) / Math.cos(body.rotation.x);
    leg.hip.updateMatrix();
    return spot.copy(leg.middle).applyMatrix4(leg.knee.matrix).applyMatrix4(leg.hip.matrix).applyMatrix4(body.matrix);
  }
  // Turn the leg at its pivot, between `low` and `high`, until the middle of its hoof is `ahead` of the body's middle. `from` is a first guess.
  function turnTo(leg, ahead, from, low, high) {
    let a1 = Math.max(low, Math.min(high, from));
    let z1 = hoof(leg, a1).z;
    let a2 = a1 + 0.05;
    let z2 = hoof(leg, a2).z;
    for (let pass = 0; pass < 4 && Math.abs(z2 - z1) > 1e-9; pass++) {
      const a3 = a2 + ((ahead - z2) * (a2 - a1)) / (z2 - z1);
      a1 = a2;
      z1 = z2;
      a2 = Math.max(low, Math.min(high, a3));
      z2 = hoof(leg, a2).z;
    }
    return a2;
  }
  const bodyRest = body.position.y;
  for (const leg of legs) {
    leg.rest = leg.middle.clone().add(leg.knee.position); // the hoof from the leg's pivot, leg straight
    leg.since = (((phase - leg.land) % 1) + 1) % 1; // strides of ground covered since the walk set this hoof down
    leg.held = null; // the spot on the ground (scene x, z) where the hoof stands
    leg.lean = 0; // how far the leg leans out sideways to keep the hoof there
    leg.turn = 0; // and how far its turn differs from the plain stride
    leg.swing = -1; // how far through its swing it is, 0 to 1; -1 while it is on the ground
    leg.left = [0, 0, 0]; // the spot it left (scene x, z), and how high the middle of the hoof was there
    leg.angle = 0; // its turn at the pivot
  }
  // The body covers `gone` metres; a leg in the air swings on at `tempo`.
  function travel(gone, delta) {
    phase += gone / STRIDE;
    for (const leg of legs) {
      leg.since += gone / STRIDE;
      if (leg.swing >= 0) leg.swing += (tempo * delta) / (1 - STANCE);
    }
  }
  const inAir = () => legs.filter((leg) => leg.swing >= 0);

  // walkWanted: 1 to walk. mayLift: a hoof whose turn has come may leave the ground. neckWanted: the neck's lean from upright (radians); grazing is anything past 1.
  function setPose(walkWanted, neckWanted, turnWanted, delta, mayLift) {
    const k = Math.min(delta * 3, 1);
    clock += delta;
    neckNow += (neckWanted - neckNow) * k;
    headTurn += (turnWanted - headTurn) * k;
    grazeNow += ((neckWanted > 1 ? 1 : 0) - grazeNow) * k;
    tipNow += (grazeNow - tipNow) * Math.min(delta * 6, 1);
    lookNow += ((neckWanted < 0.2 ? 1 : 0) - lookNow) * k;
    walkNow += (walkWanted - walkNow) * Math.min(delta * 5, 1); // comes to a stand in about 0.6 s
    // To reach the ground a fawn tips forward, rump above shoulders. Walking, withers and rump rise and sink a little, twice a stride.
    const beat = 4 * Math.PI * phase;
    const tip = 0.25 * tipNow + 0.012 * Math.sin(beat) * walkNow;
    const sweep = Math.sin(clock * 1.7) * grazeNow; // the muzzle sweeps from side to side at the ground
    neck.rotation.set(neckNow, 0.16 * sweep, 0);
    head.rotation.set(-neckNow - tip + 0.15 + 1.3 * grazeNow, headTurn + 0.35 * sweep, 0); // face level-ish and steady; nose down to graze
    neck.updateMatrix();
    body.position.y = bodyRest + 0.025 * Math.cos(beat) * walkNow;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    body.rotation.x = tip;
    body.updateMatrix();
    // One leg may lift at a time: the one longest past its turn, once the leg before it is well on its way down.
    const up = inAir();
    let next = null;
    if (mayLift && (up.length === 0 || (up.length === 1 && up[0].swing > 0.66))) {
      for (const leg of legs) if (leg.swing < 0 && leg.since >= STANCE && (!next || leg.since > next.since)) next = leg;
    }
    for (const leg of legs) {
      if (leg.swing >= 1) {
        leg.swing = -1; // landed
        leg.held = null;
        leg.turn = 0;
      }
      if (leg.swing < 0) {
        // On the ground: the hoof stays on the spot where it landed, however the body above it moves, tips or turns.
        leg.knee.rotation.x = 0;
        const level = -hipAngle(leg, stanceReach(leg, leg.since)) - tip; // a positive turn carries the hoof back
        if (!leg.held) {
          leg.hip.rotation.z = 0;
          const at = hoof(leg, level);
          leg.held = [x + (at.x * cos + at.z * sin) * SIZE * UNIT, z + (at.z * cos - at.x * sin) * SIZE * UNIT];
        }
        const side = ((leg.held[0] - x) * cos - (leg.held[1] - z) * sin) / (SIZE * UNIT);
        const ahead = ((leg.held[0] - x) * sin + (leg.held[1] - z) * cos) / (SIZE * UNIT);
        // Sideways: lean the leg out or in (it can only lean so far; past that the hoof gives).
        const span = Math.hypot(leg.rest.x, leg.rest.y);
        const lean = -Math.acos(Math.max(-1, Math.min(1, (side - leg.hip.position.x) / span))) - Math.atan2(leg.rest.y, leg.rest.x);
        leg.lean = Math.max(-0.15, Math.min(0.15, lean));
        leg.hip.rotation.z = leg.lean;
        // Fore and aft: turn the leg until the hoof is on its spot, and never thrown back past where a stop may leave it.
        const back = -hipAngle(leg, stanceReach(leg, 9)) - tip + 0.02;
        leg.angle = turnTo(leg, ahead, level + leg.turn, level - 0.3, Math.min(level + 0.3, back));
        leg.turn = leg.angle - level;
        if (leg === next) {
          // Its turn to swing forward. It leaves from exactly where the hoof stands, so nothing jumps.
          const at = hoof(leg, leg.angle);
          leg.left = [x + (at.x * cos + at.z * sin) * SIZE * UNIT, z + (at.z * cos - at.x * sin) * SIZE * UNIT, at.y];
          leg.swing = 0;
          // It comes down where the walk next wants this hoof. A leg that lifts late takes a shorter step, to be back in time.
          leg.since -= Math.max(1, Math.floor(leg.since + 0.4));
          stepDue = false;
        }
        continue;
      }
      // In the air. The hoof peels off slowly, travels fastest in the middle of the swing and settles slowly:
      // over the ground it eases from the spot it left to the spot where the walk sets it down, and that spot
      // lies on the track a planted hoof follows, so the leg's turn never changes speed at once, at lift-off or at touchdown.
      const along = ease(leg.swing);
      const lifted = arch(leg.swing * (1.15 - 0.15 * leg.swing)); // highest a little before the middle: the hoof takes longer to come down than to go up
      leg.knee.rotation.x = 0;
      leg.hip.rotation.z = 0;
      const landing = hoof(leg, -hipAngle(leg, leg.shift + SWEEP * (1 - (2 * Math.max(leg.since, -0.5)) / STANCE)) - tip);
      const landHigh = landing.y;
      const landAhead = landing.z;
      const leftAhead = ((leg.left[0] - x) * sin + (leg.left[1] - z) * cos) / (SIZE * UNIT);
      leg.hip.rotation.z = leg.lean * (1 - along); // straight under the body again by the time it lands
      leg.knee.rotation.x = leg.fold * lifted;
      leg.angle = turnTo(leg, leftAhead + (landAhead - leftAhead) * along, leg.angle, -1.4, 1.4);
      // Height: the middle of the hoof rises and comes down on one smooth arch, and no corner of it dips into the ground.
      const high = leg.left[2] + (landHigh - leg.left[2]) * along + leg.clear * lifted;
      leg.hip.position.y += Math.max(0, high - hoof(leg, leg.angle).y) / Math.cos(tip);
      leg.hip.updateMatrix();
    }
    // Ears: up and forward and still while it looks; swivelling on their own, every 0.3 to 1 s, while it grazes.
    for (const ear of ears) {
      ear.wait -= delta;
      if (ear.wait <= 0) {
        ear.want = (Math.random() * 2 - 1) * (0.1 + 0.6 * grazeNow) * (1 - lookNow);
        ear.wait = 0.3 + Math.random() * 0.7;
      }
      ear.now += (ear.want - ear.now) * Math.min(delta * 10, 1);
      ear.swivel.quaternion.setFromAxisAngle(ear.axis, ear.now);
      ear.lift.rotation.z = -ear.side * 0.3 * lookNow;
    }
    // Tail: a small lift as it steps, and now and then a raise and drop.
    flick += delta;
    if (flick > nextFlick) { flick = 0; nextFlick = 4 + Math.random() * 6; }
    const wanted = 0.15 * walkNow + (flick < 0.8 ? Math.sin((Math.PI * flick) / 0.8) * 0.9 : 0);
    tailNow += (wanted - tailNow) * Math.min(delta * 12, 1);
    tail.rotation.x = tailNow;
    stretchSkin();
  }

  function place() {
    fawn.position.set(x, ground, z);
    fawn.rotation.y = heading;
  }

  // Is there room for one more stride straight ahead?
  function clearAhead() {
    const px = x + Math.sin(heading) * STRIDE;
    const pz = z + Math.cos(heading) * STRIDE;
    const from = Math.hypot(x, z);
    const to = Math.hypot(px, pz);
    return visible(px, pz, 1) && !blocked(px, pz, 0.3) && STEPS.every((step) => (from - step) * (to - step) > 0 && Math.abs(to - step) > 0.8);
  }

  function update(delta) {
    if (state !== 'walk') {
      const toViewer = Math.atan2(VIEWER[0] - x, VIEWER[1] - z) - heading;
      const turn = Math.max(-1.3, Math.min(1.3, Math.atan2(Math.sin(toViewer), Math.cos(toViewer))));
      if (state === 'graze') {
        // Feet planted for several seconds, then a single step with the head still down, then graze again.
        nextStep -= delta;
        if (nextStep <= 0 && !stepDue) {
          nextStep = 5 + Math.random() * 3;
          stepDue = clearAhead();
        }
      }
      // Coming to a stop, a leg in the air finishes its swing and no other leg starts one; the body slows as the hoof
      // settles and glides to a halt, never stopping dead. A step while grazing moves one leg on the same way.
      const up = inAir();
      const stepping = stepDue || up.length > 0;
      const settle = up.length ? Math.max(0, (Math.min(...up.map((leg) => leg.swing)) - 0.5) / 0.5) : 0;
      const k = Math.min(1, delta * 8);
      pace += ((stepping ? 0.4 * WALK_SPEED * (1 - ease(Math.min(1, settle))) : 0) - pace) * k;
      tempo += (0.8 * STRIDES_PER_SECOND - tempo) * k;
      if (!stepping && pace < 0.02) pace = 0;
      if (pace > 0 || stepping) {
        x += Math.sin(heading) * pace * delta;
        z += Math.cos(heading) * pace * delta;
        travel(pace * delta, delta);
      } else timeLeft -= delta;
      // Grazing, head down; or head up: neck near vertical, only the head turning.
      if (state === 'graze') setPose(stepping ? 1 : 0, 2.3, 0, delta, stepDue);
      else setPose(0, 0.12, turn, delta, false);
      if (timeLeft <= 0 && state === 'graze' && Math.random() < 0.4) {
        state = 'look'; // now and then it lifts its head and freezes before moving on
        timeLeft = 5 + Math.random() * 3;
      } else if (timeLeft <= 0) {
        pickTarget();
        state = 'walk';
        timeLeft = 45; // give up on a spot it cannot reach
      }
      ground += (platformTop(Math.hypot(x, z)) - ground) * Math.min(1, delta * 5);
      place();
      return;
    }

    // Which way would it like to go?
    let wantX = target[0] - x;
    let wantZ = target[1] - z;
    const far = Math.hypot(wantX, wantZ);
    timeLeft -= delta;
    // Close by but behind it, on ground that is just as good: it stops here instead of doubling back in a circle.
    const behind = Math.atan2(wantX, wantZ) - heading;
    const passed = far < 2.5 && Math.abs(Math.atan2(Math.sin(behind), Math.cos(behind))) > 1.2 && goodSpot(x, z);
    if (far < 0.7 || passed || timeLeft <= 0) {
      state = 'graze'; // wherever it comes to a stop, it grazes
      timeLeft = 6 + Math.random() * 10;
      nextStep = 5 + Math.random() * 3;
      stepDue = false;
      pace = Math.min(pace, made); // held back by a stone, it does not lurch on as it stops
      update(delta); // and begins to stop in this same frame, so nothing freezes for a frame
      return;
    }
    wantX /= far;
    wantZ /= far;
    for (const [ox, oz, radius] of circles) {
      const dx = x - ox;
      const dz = z - oz;
      const d = Math.hypot(dx, dz) || 1;
      const gap = d - radius - BODY;
      if (gap > REACH) continue;
      const strength = ((REACH - Math.max(gap, 0)) / REACH) * 2;
      // Away from it, and sideways round it on whichever side its spot lies.
      let round = -dz * (target[0] - x) + dx * (target[1] - z) >= 0 ? 1 : -1;
      // Not round a side that is shut, by the edge of the view or by the next stone.
      const open = (way) => {
        const px = ox - ((dz * way) / d) * (radius + BODY + 0.2);
        const pz = oz + ((dx * way) / d) * (radius + BODY + 0.2);
        return visible(px, pz, 0.2) && !blocked(px, pz, 0);
      };
      if (!open(round) && open(-round)) round = -round;
      wantX += ((dx - dz * round * 0.7) / d) * strength;
      wantZ += ((dz + dx * round * 0.7) / d) * strength;
    }

    // The edge of the view pushes back like a wall, so a tree beside it cannot pin the fawn there.
    const slant = 9.5 - 0.5 * z;
    for (const [nx, nz, gap] of [[0, 1, z + 12], [0, -1, 10 - z], [-0.894, -0.447, (slant - x) * 0.894], [0.894, -0.447, (slant + x) * 0.894]]) {
      if (gap > REACH) continue;
      const strength = ((REACH - Math.max(gap, 0)) / REACH) * 2.5;
      wantX += nx * strength;
      wantZ += nz * strength;
    }

    const wanted = Math.atan2(wantX, wantZ);
    const off = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading));
    heading += Math.max(-TURN_SPEED * delta, Math.min(TURN_SPEED * delta, off));
    pace += (WALK_SPEED * Math.max(0.6, 1 - Math.abs(off) / 1.3) - pace) * Math.min(1, delta * 4); // it gathers speed over a step rather than at once; slower in a turn, but never turning on the spot: planted hooves could not follow
    const fromX = x;
    const fromZ = z;
    x += Math.sin(heading) * pace * delta;
    z += Math.cos(heading) * pace * delta;
    // Whatever the steering missed: step back out of any circle, and stay where the camera sees.
    const strayed = !visible(x, z, 0);
    for (let pass = 0; pass < 2; pass++) {
      for (const [ox, oz, radius] of circles) {
        const d = Math.hypot(x - ox, z - oz) || 1;
        if (d < radius + BODY) { x = ox + ((x - ox) / d) * (radius + BODY); z = oz + ((z - oz) / d) * (radius + BODY); }
      }
      z = Math.max(-12, Math.min(10, z));
      const half = 0.5 * (19 - z);
      x = Math.max(-half, Math.min(half, x));
    }
    // Wedged between two obstacles (hardly moved in four seconds, longer than any turn takes), or carried out of view: go somewhere else.
    checked[2] += delta;
    let wedged = false;
    if (checked[2] > 4) {
      wedged = Math.hypot(x - checked[0], z - checked[1]) < 0.3;
      checked = [x, z, 0];
    }
    if (strayed || wedged) pickTarget();
    ground += (platformTop(Math.hypot(x, z)) - ground) * Math.min(1, (pace * delta) / 0.6);
    // The legs keep step with the ground really covered, so a hoof on the ground does not slide when a stone holds the fawn back.
    // Held back altogether, no leg starts a swing, and one already in the air still comes down.
    const gone = Math.max(0, (x - fromX) * Math.sin(heading) + (z - fromZ) * Math.cos(heading));
    if (delta > 0) tempo += (Math.max(gone / STRIDE / delta, 0.3) - tempo) * Math.min(1, delta * 10); // eased: a nudge from a stone does not jerk the leg in the air
    if (delta > 0) made = gone / delta;
    travel(gone, delta);
    setPose(1, 0.6, 0, delta, gone > 0.3 * WALK_SPEED * delta);
    place();
  }

  setPose(0, 0.45, 0, 1, false);
  place();
  return { group: fawn, update };
}

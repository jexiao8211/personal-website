/*
 * crow.js — one crow that perches on the link stones.
 *
 * It sits on top of a stone and, whenever the pointer moves onto another
 * stone, flies there and stays (so it marks the stone you last pointed at).
 *
 * THE MODEL follows the crow model sheet (style-sheets/crow.html) but with
 * few polygons, each one flat and hard-edged: under two hundred
 * triangles in all. Measurements are the sheet's, in its units (about a
 * centimetre): r = out to the side, u = up, f = forwards.
 *   - body: four tapered sections with a six-cornered section, deepest
 *     at the chest;
 *   - head: a neck, a flat-topped block, a short face and a heavy wedge
 *     of a bill;
 *   - tail: a thin slab, ridged above and keeled below;
 *   - each wing: two flat panels, the inner hung from a "pivot" at the
 *     shoulder, the outer from a second pivot at the wrist, and five
 *     blunt finger feathers that each turn at the hand;
 *   - each leg: thigh, tarsus and a foot of four ridged toes, on pivots at
 *     hip, ankle and foot.
 *
 * ONE SET OF PARTS, MANY POSES. There is no separate "folded wing": a pose
 * is just a list of joint angles and stretches (see PERCH, READY, PUSH,
 * FLY, REACH below), and every frame shows a blend of two or three of
 * them. Folding a wing means drooping it at the shoulder, swinging the
 * hand back at the wrist, closing the fingers into one blade and squeezing
 * both panels narrower, so it ends up
 * as two plates lying along the body with the fingers pointing at the tail.
 *
 * THE FLIGHT has no physics. On the perch the crow crouches (body forward,
 * head down, tail up), then raises its opening wings as its legs
 * straighten, and leaves with the wings at the top. It follows an eased
 * line to the new perch with a hump in the middle, a slight sink after the
 * push-off and a small swoop up at the end. Each wingbeat is a flat, spread
 * downstroke and a folded upstroke (inner wing first, hand trailing with
 * its fingers closed); the body is highest as the downstroke ends. The
 * first beats are slower and deeper, with the tail fanned and the legs
 * hanging; then the tail closes and the legs tuck. Before landing the legs
 * come down early; in the flare the body rears nose-up, the wings spread
 * high, the tail fans wide and the feet reach forward. On touching down
 * it dips, flicks its wings once and folds them.
 */
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshLambertMaterial, Vector3,
} from 'three';

// How long the take-off and the landing last, in seconds.
const TAKEOFF = 0.3; // crouch and spring on the perch before leaving it
const LIFT = 0.2; // just after leaving: legs trail then tuck, body levels out
const FLARE = 0.28; // end of the flight: wings flare, nose up, tail fans, legs reach
const SETTLE = 0.37; // from touching down to fully folded

const SIZE = 2.3; // larger than life (a little over a metre long), so it reads from the camera
const VIEWER = new Vector3(0, 0, 18); // where the camera stands
const CM = 0.01; // sheet units to scene units

// ---- palette (sheet). The light only ever darkens a colour, so faces are
// painted in their sky-lit colour and the shading brings them down. ----
const mix = (a, b, t) => a.clone().lerp(b, t);
const BODY = new Color(0x1c2325);
const SKY = new Color(0x3b4749);
const TEAL = new Color(0x2c5a5b);
const BROWN = new Color(0x2b231c);
const BROWN_LIT = new Color(0x4a4138);
const BILL = new Color(0x1a1c1e);
const BILL_RIDGE = new Color(0x474c4e);
const LEG = mix(new Color(0x24201d), BILL_RIDGE, 0.6);
const EYE = new Color(0x2a1c12);
const BACK = SKY;
const BELLY = mix(BODY, SKY, 0.35);
const COVERT = mix(SKY, TEAL, 0.55); // front of the wing
const FLIGHT = mix(BROWN, BROWN_LIT, 0.45); // long wing and tail feathers

// ---- a small builder: every triangle gets its own three corners and one
// colour, so every polygon is flat and its edges show. Points are [r, u, f]. ----
function builder() {
  const positions = [];
  const colors = [];
  const api = {
    tri(a, b, c, color) {
      for (const p of [a, b, c]) {
        positions.push(p[0] * CM, p[1] * CM, p[2] * CM);
        colors.push(color.r, color.g, color.b);
      }
    },
    quad(a, b, c, d, color) { api.tri(a, b, c, color); api.tri(a, c, d, color); },
    // join two rings with the same number of corners; the listed faces get one colour, the rest another
    band(ringA, ringB, upper, lower, upperFaces = [0, 3]) {
      for (let i = 0; i < ringA.length; i++) {
        const j = (i + 1) % ringA.length;
        api.quad(ringA[i], ringA[j], ringB[j], ringB[i], upperFaces.includes(i) ? upper : lower);
      }
    },
    geometry() {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
      g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
      g.computeVertexNormals(); // corners are not shared, so this gives one flat normal per triangle
      return g;
    },
  };
  return api;
}

// ---- measurements (sheet) ----
const HIP = { f: 0.5, u: -2.8, r: 2.1 }; // the body is measured from the hips
const THIGH = 4.0;
const TARSUS = 5.8;
const TAIL_LENGTH = 17;
const SHOULDER = { f: 6.5, u: 2.9, r: 4.0 };

// Body: six-cornered rings (top, upper right, lower right, bottom, lower
// left, upper left) at rump, belly, chest, shoulders and neck. The chest is
// the deepest part.
function bodyGeometry() {
  const b = builder();
  const ring = (f, u, up, down, wide) => {
    const y = u - HIP.u;
    const z = f - HIP.f;
    return [[0, y + up, z], [wide * 0.9, y + up * 0.3, z], [wide * 0.8, y - down * 0.5, z], [0, y - down, z], [-wide * 0.8, y - down * 0.5, z], [-wide * 0.9, y + up * 0.3, z]];
  };
  const rings = [ring(-10, 1.0, 1.5, 1.4, 2.2), ring(-3, 0, 3.9, 4.4, 4.8), ring(4, 0.1, 4.3, 5.6, 5.3), ring(8.5, 1.0, 3.8, 4.6, 4.5), ring(11.5, 1.9, 3.0, 3.3, 3.3)];
  const flank = mix(BELLY, BACK, 0.5);
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < 6; i++) {
      const n = (i + 1) % 6;
      b.quad(rings[k][i], rings[k][n], rings[k + 1][n], rings[k + 1][i], i === 0 || i === 5 ? BACK : i === 1 || i === 4 ? flank : BELLY);
    }
  }
  const rump = rings[0];
  for (let i = 1; i < 5; i++) b.tri(rump[0], rump[i], rump[i + 1], BELLY);
  return b.geometry();
}

// Head, measured from where the skull meets the neck: flat crown, face
// sloping into a bill 5.4 long against a 7.0 head, deep at the base.
function headGeometry() {
  const b = builder();
  const block = (f, top, bottom, wideTop, wideBottom) => [[wideTop, top, f], [wideBottom, bottom, f], [-wideBottom, bottom, f], [-wideTop, top, f]];
  const nape = block(-2, 2.9, -2.9, 1.9, 2.7);
  const brow = block(3.2, 2.8, -2.2, 1.5, 2.2);
  const base = block(5, 1.4, -1.6, 0.8, 1.2);
  const crown = mix(BODY, SKY, 0.8);
  const collar = block(-5.5, 1.0, -3.9, 2.6, 3.2); // the neck, widening back into the shoulders
  b.band(collar, nape, crown, BELLY, [3]);
  b.band(nape, brow, crown, BELLY, [3]);
  b.band(brow, base, crown, BELLY, [3]);
  b.quad(...collar, BELLY);
  const tipTop = [0, -0.55, 10.4];
  const tipBottom = [0, -1.2, 10.4];
  b.tri(base[3], base[0], tipTop, BILL_RIDGE); // top edge, straight
  b.quad(base[0], base[1], tipBottom, tipTop, BILL);
  b.quad(base[2], base[3], tipTop, tipBottom, BILL);
  b.tri(base[1], base[2], tipBottom, BILL);
  for (const side of [-1, 1]) b.tri([side * 2.25, 1.3, 2.2], [side * 2.4, 0.3, 2.9], [side * 2.2, 1.2, 3.4], EYE); // one dark facet, no white
  return b.geometry();
}

// Tail: a thin slab, ridged above and keeled below, squared-off at the end
// (not a wedge). Built spread for flight and squeezed sideways when closed.
function tailGeometry() {
  const b = builder();
  const wide = 1.6 + TAIL_LENGTH * Math.tan((24 * Math.PI) / 180);
  const endTop = [0, 0.7, -TAIL_LENGTH];
  const endBottom = [0, -0.5, -TAIL_LENGTH];
  for (const side of [-1, 1]) {
    const rootEdge = [side * 1.6, 0, 0];
    const corner = [side * wide, 0, -TAIL_LENGTH * 0.92];
    b.quad([0, 1.7, 0], rootEdge, corner, endTop, mix(FLIGHT, BROWN, side > 0 ? 0 : 0.35));
    b.quad([0, -1.1, 0], rootEdge, corner, endBottom, mix(BROWN, BODY, side > 0 ? 0.3 : 0.5));
    b.tri(endTop, corner, endBottom, BROWN);
  }
  return b.geometry();
}

// Wing outline (sheet): [out along the wing, forwards].
const WING = {
  rootFront: [0, 2.6], rootRear: [0, -12.5], wristFront: [17, 3.8], wristRear: [17, -15],
  innerPrimaries: [31, -16], hand: [24, 1.2], wrist: [17, 2.4],
  fingerAngles: [4, -10, -24, -38, -52], // degrees from straight out, sweeping back
  fingerLengths: [20, 24.5, 26, 25, 22],
  fingerStart: 0.45, // the fingers separate this far along their length
  foldedAngle: -24, // closed, every finger lies along this one line
};
const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const RAD = Math.PI / 180;

// Inner panel, shoulder to wrist: a lighter, bluer strip in front, then two
// rows of long feathers behind.
function innerWingGeometry(side) {
  const b = builder();
  const at = (p) => [side * p[0], 0, p[1]];
  const row = (t) => [between(WING.rootFront, WING.rootRear, t), between(WING.wristFront, WING.wristRear, t)];
  const rows = [row(0), row(0.3), row(0.62), row(1)];
  const colors = [COVERT, mix(COVERT, FLIGHT, 0.6), FLIGHT];
  for (let k = 0; k < 3; k++) b.quad(at(rows[k][0]), at(rows[k][1]), at(rows[k + 1][1]), at(rows[k + 1][0]), colors[k]);
  return b.geometry();
}

// Outer panel, measured from the wrist hinge: the palm of the hand, a fan
// reaching to where the fingers separate.
function outerWingGeometry(side) {
  const b = builder();
  const at = (p) => [side * (p[0] - WING.wrist[0]), 0, p[1] - WING.wrist[1]];
  const count = WING.fingerAngles.length;
  const step = WING.fingerAngles[0] - WING.fingerAngles[1];
  const notches = []; // the gaps between fingers
  for (let k = 0; k <= count; k++) {
    const angle = (WING.fingerAngles[0] + step / 2 - k * step) * RAD;
    const reach = WING.fingerStart * WING.fingerLengths[Math.min(k, count - 1)];
    notches.push([WING.hand[0] + reach * Math.cos(angle), WING.hand[1] + reach * Math.sin(angle)]);
  }
  const edge = [...notches, WING.innerPrimaries, WING.wristRear];
  for (let i = 0; i < edge.length - 1; i++) b.tri(at(WING.wristFront), at(edge[i]), at(edge[i + 1]), i === 0 ? COVERT : mix(FLIGHT, BROWN, (i % 2) * 0.3));
  return b.geometry();
}

// One finger feather, pointing straight out from the hand: an even strip
// with a blunt, slightly slanted end. Each is its own part so the fingers
// can close into one blade when the wing folds.
function fingerGeometry(side, k) {
  const b = builder();
  const length = WING.fingerLengths[k];
  const start = WING.fingerStart * length;
  const half = start * Math.tan(((WING.fingerAngles[0] - WING.fingerAngles[1]) / 2) * RAD);
  b.quad([side * start * 0.9, 0, half * 1.15], [side * length, 0, half * 1.05], [side * (length - 1.6), 0, -half * 1.05], [side * start * 0.9, 0, -half * 1.15], mix(BROWN, FLIGHT, 0.35 + 0.2 * (k % 2)));
  return b.geometry();
}

// Leg parts, each hanging down from its own pivot.
function thighGeometry() { // feathered: a four-sided spike from hip to ankle
  const b = builder();
  const top = [[0, 0.6, 2.0], [1.8, 0.6, 0], [0, 0.6, -1.7], [-1.8, 0.6, 0]];
  for (let i = 0; i < 4; i++) b.tri(top[i], top[(i + 1) % 4], [0, -THIGH, 0], BELLY);
  return b.geometry();
}
function tarsusGeometry() { // bare: a three-sided prism from ankle to foot
  const b = builder();
  const ring = (u, s) => [[0, u, 0.95 * s], [0.85 * s, u, -0.5 * s], [-0.85 * s, u, -0.5 * s]];
  const top = ring(0.2, 1);
  const bottom = ring(-TARSUS, 0.85);
  for (let i = 0; i < 3; i++) b.quad(top[i], top[(i + 1) % 3], bottom[(i + 1) % 3], bottom[i], LEG);
  return b.geometry();
}
function footGeometry(side) { // three toes forward, one back, each a ridged blade (two facets)
  const b = builder();
  for (const [yaw, length] of [[-0.5, 3.6], [0, 4.3], [0.5, 3.6], [Math.PI, 3.0]]) {
    const tip = [Math.sin(yaw) * length * side, -0.5, Math.cos(yaw) * length];
    const across = [Math.cos(yaw) * 0.6, 0, -Math.sin(yaw) * 0.6 * side];
    const ridge = [0, 0.8, 0];
    b.tri(ridge, [across[0], -0.2, across[2]], tip, LEG);
    b.tri(ridge, tip, [-across[0], -0.2, -across[2]], mix(LEG, BODY, 0.35));
  }
  return b.geometry();
}

// ---- POSES: joint angles in radians, stretches as plain multipliers ----
//   pitch            nose-up tilt of the body
//   thigh, tarsus    thigh swung back / tarsus swung forwards from straight down
//   toes             foot tipped toes-down
//   grounded         1 = body height comes from the legs standing on the perch, 0 = airborne
//   rise             extra height while airborne (the bob against the wingbeat)
//   roll, sweep      wing lifted above level / swung back, at the shoulder
//   span             inner panel's width out from the shoulder (1 = open)
//   wrist, fold      outer panel lifted / swung back, at the wrist
//   reach, chord     outer panel's length and front-to-back depth (1 = open)
//   tailTilt, fan    tail lifted / spread
//   headF, headU     where the skull sits; nod = head tipped nose-down
const PERCH = { pitch: 0.44, thigh: 0.52, tarsus: 0.21, toes: 0, grounded: 1, rise: 0, roll: -1.3, sweep: 0, span: 0.3, wrist: 0, fold: 1.5, reach: 0.66, chord: 0.2, splay: 0, tailTilt: -0.1, fan: 0.42, headF: 12.4, headU: 3.6, nod: 0.44 };
// crouched to spring: body tipped forward, head down, tail up, legs bent, wings starting to open
const READY = { pitch: -0.3, thigh: 1.0, tarsus: 0.8, toes: 0, grounded: 1, rise: 0, roll: 0.1, sweep: 0.1, span: 0.7, wrist: 0.1, fold: 0.8, reach: 0.85, chord: 0.7, splay: 0.4, tailTilt: 0.3, fan: 0.6, headF: 13.0, headU: 1.6, nod: 0.05 };
// the moment the feet leave: legs straight, wings open at the top of the stroke (the same wing shape as the top of a flying beat)
const PUSH = { pitch: -0.3, thigh: 0.15, tarsus: 0.08, toes: 0.5, grounded: 1, rise: 0, roll: 1.0, sweep: 0, span: 1, wrist: 0.15, fold: 0, reach: 1, chord: 1, splay: 1, tailTilt: 0, fan: 1.2, headF: 13.2, headU: 1.8, nod: 0 };
// level flight, legs tucked back under the tail (wing angles are overwritten by the beat)
const FLY = { pitch: 0, thigh: 1.4, tarsus: -1.65, toes: 1.2, grounded: 0, rise: 0, roll: 0, sweep: 0, span: 1, wrist: 0, fold: 0, reach: 1, chord: 1, splay: 1, tailTilt: 0, fan: 0.5, headF: 13.2, headU: 1.8, nod: 0 };
// legs, a pose each: hanging loose just after take-off, lowered ahead of a landing, and bent to take the weight
const LEG_KEYS = ['thigh', 'tarsus', 'toes'];
const DANGLE = { thigh: 0.55, tarsus: -0.45, toes: 0.9 };
const LOWERED = { thigh: 0.1, tarsus: -0.15, toes: 0.6 };
const SQUAT = { pitch: 0.1, thigh: 1.0, tarsus: 0.8 };
// the instant of touching down: body reared nose-up, wings spread in a high V, tail fanned wide and pressed down, legs reaching forward
const REACH = { pitch: 0.9, thigh: -0.35, tarsus: 0.26, toes: 0, grounded: 1, rise: 0, roll: 0.9, sweep: 0.3, span: 1, wrist: 0.25, fold: 0.1, reach: 1, chord: 1, splay: 1, tailTilt: -0.45, fan: 1.7, headF: 13.0, headU: 2.6, nod: 0.55 };
const WING_KEYS = ['roll', 'sweep', 'span', 'wrist', 'fold', 'reach', 'chord', 'splay'];
const HIP_FLYING = 9; // airborne, the hips ride this far above the group's origin, about a standing leg's length

const BEATS = 3.3; // wingbeats a second in steady flight
const DOWNSTROKE = 0.45; // the share of each beat spent driving the wings down
const BOB = 3.5; // how far the body rides up and down with the beat, sheet units
const LEGS_TRAIL = 0.6; // seconds after leaving that the legs hang before they are tucked (about two beats)
const LAUNCH = 0.6; // seconds after leaving in which the beats are slower and deeper and the tail stays fanned

const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
function blend(a, b, t, keys = Object.keys(a), out = {}) {
  for (const key of keys) out[key] = a[key] + (b[key] - a[key]) * t;
  return out;
}
// Flight pose at one moment of the beat. `phase` counts beats: 0 is wings
// fully up, the downstroke runs to DOWNSTROKE, the rest is the upstroke.
// The two halves are not mirror images:
//   - down: the wing is one flat spread surface with the fingers open;
//   - up: the wrist folds, the inner wing rises first and the hand trails
//     behind it pointing back and down with its fingers closed, then
//     spreads again just before the top.
// `launch` (1 just after take-off, 0 in steady flight) makes the downstroke
// longer and deeper and keeps the tail fanned.
function flying(phase, launch = 0) {
  const p = phase - Math.floor(phase);
  const down = DOWNSTROKE + 0.12 * launch;
  const bottom = -0.75 - 0.2 * launch;
  const goingUp = p >= down;
  const stroke = goingUp ? (p - down) / (1 - down) : p / down; // 0 to 1 through this half
  const roll = goingUp ? bottom + (1.0 - bottom) * ease(clamp01(stroke / 0.8)) : 1.0 + (bottom - 1.0) * ease(stroke);
  const open = goingUp ? -0.2 + 0.35 * ease(stroke) : 0.15 - 0.35 * ease(stroke); // the hand's own small lift when the wing is spread
  const folded = goingUp ? ease(clamp01(stroke / 0.36)) * (1 - ease(clamp01((stroke - 0.6) / 0.4))) : 0; // how far the hand is tucked
  const bob = Math.cos((p - DOWNSTROKE) * Math.PI * 2); // highest as the downstroke ends, lowest as the upstroke ends
  return {
    ...FLY,
    roll,
    wrist: open + (-0.85 - open) * folded,
    fold: 0.7 * folded,
    sweep: 0.2 * folded,
    span: 1 - 0.25 * folded,
    reach: 1 - 0.08 * folded,
    splay: 1 - 0.85 * folded,
    rise: bob * BOB,
    pitch: -bob * 0.025, // all but level
    nod: -bob * 0.02, // the neck takes that back out; the head does not bob
    headU: FLY.headU - bob * BOB * 0.2, // and rides the bob a little less than the body
    fan: FLY.fan + (1.3 - FLY.fan) * launch, // closed and in line in steady flight
    tailTilt: -0.1 * launch,
  };
}
const turnBetween = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t; // the short way round

export function createCrow(stones) {
  const plumage = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  const part = (geometry) => new Mesh(geometry, plumage);

  const crow = new Group(); // stands at the perch point; turns left and right
  crow.name = 'crow';
  crow.scale.setScalar(SIZE);
  const bird = new Group(); // the body, pivoting at the hips; tips nose-up or nose-down
  crow.add(bird);
  bird.add(part(bodyGeometry()));

  const head = new Group(); // pivots where the skull meets the neck
  head.add(part(headGeometry()));
  bird.add(head);

  const tail = new Group(); // pivots at the rump
  tail.position.set(0, (1.0 - HIP.u) * CM, (-9 - HIP.f) * CM);
  tail.add(part(tailGeometry()));
  bird.add(tail);

  // Wings: shoulder pivot > inner panel + wrist pivot > outer panel.
  const wings = [-1, 1].map((side) => {
    const shoulder = new Group();
    shoulder.position.set(side * SHOULDER.r * CM, (SHOULDER.u - HIP.u) * CM, (SHOULDER.f - HIP.f) * CM);
    const inner = part(innerWingGeometry(side));
    const wrist = new Group();
    wrist.position.z = WING.wrist[1] * CM;
    const outer = part(outerWingGeometry(side));
    const fingers = WING.fingerAngles.map((angle, k) => {
      const finger = part(fingerGeometry(side, k));
      // each a hair above the last, so they overlap like feathers when closed
      finger.position.set(side * (WING.hand[0] - WING.wrist[0]) * CM, (0.1 + k * 0.1) * CM, (WING.hand[1] - WING.wrist[1]) * CM);
      outer.add(finger);
      return finger;
    });
    wrist.add(outer);
    shoulder.add(inner, wrist);
    bird.add(shoulder);
    return { shoulder, inner, wrist, outer, fingers, side };
  });

  // Legs: hip pivot > thigh + ankle pivot > tarsus + foot pivot > toes.
  const legs = [-1, 1].map((side) => {
    const hip = new Group();
    hip.position.x = side * HIP.r * CM;
    const ankle = new Group();
    ankle.position.y = -THIGH * CM;
    const foot = new Group();
    foot.position.y = -TARSUS * CM;
    foot.add(part(footGeometry(side)));
    ankle.add(part(tarsusGeometry()), foot);
    hip.add(part(thighGeometry()), ankle);
    bird.add(hip);
    return { hip, ankle, foot };
  });

  const shown = { ...PERCH }; // the pose on screen now; a take-off blends away from whatever this is
  function show(pose, glance = 0, extraNod = 0) {
    Object.assign(shown, pose);
    bird.rotation.x = -pose.pitch;
    // Standing: work up from the feet (at the group's origin) through tarsus and thigh to the hips.
    const standingUp = THIGH * Math.cos(pose.thigh) + TARSUS * Math.cos(pose.tarsus);
    const standingForward = THIGH * Math.sin(pose.thigh) - TARSUS * Math.sin(pose.tarsus);
    const g = pose.grounded;
    bird.position.set(0, (standingUp * g + (HIP_FLYING + pose.rise) * (1 - g)) * CM, standingForward * g * CM);
    for (const leg of legs) {
      leg.hip.rotation.x = pose.thigh + pose.pitch; // the body's tilt is taken back out, so the angles are measured from straight down
      leg.ankle.rotation.x = -pose.tarsus - pose.thigh;
      leg.foot.rotation.x = pose.tarsus + pose.toes;
    }
    for (const wing of wings) {
      wing.shoulder.rotation.set(0, wing.side * pose.sweep, wing.side * pose.roll);
      wing.inner.scale.x = pose.span;
      wing.wrist.position.x = wing.side * WING.wrist[0] * pose.span * CM;
      wing.wrist.rotation.set(0, wing.side * pose.fold, wing.side * pose.wrist);
      wing.outer.scale.set(pose.reach, 1, pose.chord);
      wing.fingers.forEach((finger, k) => {
        const angle = WING.foldedAngle + (WING.fingerAngles[k] - WING.foldedAngle) * pose.splay;
        finger.rotation.y = -wing.side * angle * RAD;
      });
    }
    tail.rotation.x = pose.tailTilt;
    tail.scale.x = pose.fan;
    head.position.set(0, (pose.headU - HIP.u) * CM, (pose.headF - HIP.f) * CM);
    head.rotation.set(pose.nod + extraNod, glance, 0);
  }
  // Perched, the head flicks to a new look every couple of seconds (a flick, on purpose: birds do).
  function lookAbout(timeSeconds) {
    const look = Math.floor(timeSeconds / 2.3);
    return { glance: Math.sin(look * 12.9898) * 0.9, nod: Math.sin(look * 4.1) * 0.12 };
  }
  let headTurn = { glance: 0, nod: 0 }; // where the head is turned now
  function showPerched(timeSeconds) {
    headTurn = lookAbout(timeSeconds);
    show(PERCH, headTurn.glance, headTurn.nod);
  }

  // PERCHES: the highest point of each stone.
  const perches = new Map();
  const point = new Vector3();
  for (const stone of stones) {
    stone.updateWorldMatrix(true, false);
    const p = stone.geometry.attributes.position;
    const top = new Vector3(0, -Infinity, 0);
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(stone.matrixWorld);
      if (point.y > top.y) top.copy(point);
    }
    top.y -= 0.03;
    perches.set(stone, top);
  }

  // Perched, it stands a quarter turn from the viewer, so it is seen from the side.
  const facingViewer = (at) => Math.atan2(VIEWER.x - at.x, VIEWER.z - at.z) + 1.1;

  let perchedOn = stones[1];
  crow.position.copy(perches.get(perchedOn));
  crow.rotation.y = facingViewer(crow.position);

  const from = new Vector3();
  const to = new Vector3();
  const next = new Vector3();
  // stage: 'perched' > 'takeoff' (still on the perch) > 'air' > 'settle' (on the new perch) > 'perched'
  let stage = 'perched';
  let clock = 0; // seconds into the take-off or the settle
  let airTime = 0; // seconds since leaving the perch
  let beat = 0; // wingbeats since leaving the perch (it left with its wings up)
  let flight = null; // { progress, seconds, hump } for the line through the air
  let startPose = { ...PERCH };
  let startTurn = 0;
  let startHead = headTurn;

  function planFlight() {
    from.copy(crow.position);
    const distance = from.distanceTo(to);
    flight = { progress: 0, seconds: 0.9 + distance * 0.1, hump: 0.8 + distance * 0.12 };
  }

  function flyTo(stone, instantly = false) {
    if (!stone || stone === perchedOn) return;
    perchedOn = stone;
    to.copy(perches.get(stone));
    if (instantly) {
      stage = 'perched';
      crow.position.copy(to);
      crow.rotation.y = facingViewer(to);
      return;
    }
    if (stage === 'air') { planFlight(); return; } // already flying: bend the line towards the new perch
    if (stage === 'takeoff') return; // still on the old perch: just aim somewhere else
    stage = 'takeoff';
    clock = 0;
    startPose = { ...shown };
    startTurn = crow.rotation.y;
    startHead = headTurn;
  }

  // The line through the air: an eased run from perch to perch with a hump,
  // a slight sink just after pushing off and a small swoop up onto the perch.
  const hollow = (e, centre, width) => (Math.abs(e - centre) < width ? Math.cos(((e - centre) / width) * Math.PI / 2) ** 2 : 0);
  function along(t, out) {
    const eased = ease(t);
    out.lerpVectors(from, to, eased);
    out.y += Math.sin(eased * Math.PI) ** 2.5 * flight.hump - 0.28 * hollow(eased, 0.13, 0.13) - 0.12 * hollow(eased, 0.9, 0.1);
    return out;
  }

  function update(timeSeconds, delta) {
    if (stage === 'perched') return showPerched(timeSeconds);

    if (stage === 'takeoff') {
      clock += delta;
      const t = clamp01(clock / TAKEOFF);
      // first crouch (body forward, head down, tail up), then the wings rise as the legs straighten
      const pose = t < 0.5 ? blend(startPose, READY, ease(t / 0.5)) : blend(READY, PUSH, ease((t - 0.5) / 0.5));
      crow.rotation.y = turnBetween(startTurn, Math.atan2(to.x - crow.position.x, to.z - crow.position.z), ease(t));
      const facingFront = 1 - ease(t); // the head comes round to face the way it will fly
      show(pose, startHead.glance * facingFront, startHead.nod * facingFront);
      if (t >= 1) {
        stage = 'air';
        airTime = 0;
        beat = 0;
        planFlight();
      }
      return undefined;
    }

    if (stage === 'air') {
      airTime += delta;
      flight.progress = Math.min(flight.progress + delta / flight.seconds, 1);
      const t = flight.progress;
      along(t, crow.position);
      along(Math.min(t + 0.03, 1), next);
      next.sub(crow.position);
      if (Math.hypot(next.x, next.z) > 1e-4) crow.rotation.y = Math.atan2(next.x, next.z); // nose along the path (kept as it was once there is no path left)
      // It left with its wings up, so the first thing is a downstroke: slower and deeper at first.
      const launch = 1 - ease(clamp01(airTime / LAUNCH));
      beat += delta * BEATS * (1 - 0.25 * launch);
      let pose = flying(beat, launch);
      blend(DANGLE, pose, ease(clamp01((airTime - LEGS_TRAIL * 0.4) / (LEGS_TRAIL * 0.6))), LEG_KEYS, pose); // legs hang, then tuck
      const leaving = ease(clamp01(airTime / LIFT)); // the push-off pose lets go; body levels out
      if (leaving < 1) pose = blend(PUSH, pose, leaving);
      const flare = Math.min(FLARE, flight.seconds * 0.45);
      const left = (1 - t) * flight.seconds; // seconds still to fly
      const lowering = ease(clamp01(1 - (left - flare) / (flare * 1.5))); // the legs come down early, before the flare
      if (lowering > 0) blend(pose, LOWERED, lowering, LEG_KEYS, pose);
      const braking = ease(clamp01(1 - left / flare)); // the last part of the flight
      if (braking > 0) pose = blend(pose, REACH, braking);
      show(pose);
      if (t >= 1) {
        stage = 'settle';
        clock = 0;
        startPose = { ...shown };
        startTurn = crow.rotation.y;
      }
      return undefined;
    }

    // settle: a dip as the legs take the weight, a turn to stand side-on, then the wings fold
    clock += delta;
    const pose = blend(startPose, PERCH, ease(clamp01(clock / (SETTLE * 0.82))));
    const dip = 0.4 * Math.sin(Math.PI * clamp01(clock / (SETTLE * 0.55)));
    blend(pose, SQUAT, dip, Object.keys(SQUAT), pose);
    blend(startPose, PERCH, ease(clamp01((clock - SETTLE * 0.27) / (SETTLE * 0.64))), WING_KEYS, pose);
    pose.roll += 0.3 * Math.sin(Math.PI * clamp01((clock - SETTLE * 0.5) / (SETTLE * 0.35))) ** 2; // one small rebalancing flick as they close
    crow.rotation.y = turnBetween(startTurn, facingViewer(crow.position), ease(clamp01(clock / (SETTLE * 0.73))));
    const looking = ease(clamp01(clock / SETTLE)); // the head eases round to where it will be looking
    headTurn = lookAbout(timeSeconds);
    show(pose, headTurn.glance * looking, headTurn.nod * looking);
    if (clock >= SETTLE) stage = 'perched';
    return undefined;
  }

  // For the element sheet: hold one pose.
  function pose(kind, beat = 0) {
    if (kind === 'flying') show(flying((beat - Math.PI / 2) / (Math.PI * 2))); // beat in radians, a quarter turn = wings up
    else showPerched(0);
  }

  showPerched(0);
  // Which wingbeat it is on since leaving the perch (0, 1, 2 ...), or -1
  // when it is not in the air. Each new number is the start of a downstroke.
  const wingbeat = () => (stage === 'air' ? Math.floor(beat) : -1);

  return { group: crow, flyTo, update, pose, wingbeat };
}

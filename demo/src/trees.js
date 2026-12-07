/*
 * trees.js — tall, straight conifers closing in around the clearing.
 *
 * THE PROBLEM
 * Each separate mesh costs the graphics card one "draw call": a message
 * saying "draw this object now". Hundreds of trees drawn one by one would
 * be slow.
 *
 * THE ANSWER: INSTANCING
 * "Instancing" means: send the shape once, plus a list of places to put it,
 * and let the graphics card stamp out all the copies in a single draw call.
 * In three.js that is an InstancedMesh. Each copy ("instance") gets its own
 * "matrix": a block of 16 numbers that packs together a position, a
 * rotation and a scale.
 *
 * The whole forest is two draw calls:
 *   - trunks: one tapered cylinder wrapped in a small bark texture,
 *     stretched to each tree's height;
 *   - boughs: flat rectangles ("cards") crossing through the trunk in
 *     tiers, each showing a picture of drooping branches with see-through
 *     gaps (textures.js). From a distance, a stack of crossed cards reads
 *     as a fir tree. This is how games of that time drew foliage: a real
 *     branch would need thousands of triangles, a card needs two.
 *
 * PLACEMENT
 * A seeded random generator (rng.js) picks each spot, so the forest is the
 * same on every visit. Nothing grows inside the clearing. A few giant
 * trunks are placed by hand near the camera, because dark shapes close to
 * the eye, framing a brighter middle, are what make a wood feel deep.
 */

import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from './rng.js';
import { heightAt, CLEARING_RADIUS } from './ground.js';
import { barkTexture, boughTexture } from './textures.js';

const TREE_COUNT = 95;
const THIN = 0.6; // every trunk is this share of its old thickness
const FOREST_REACH = 105; // metres from the centre; beyond this the fog hides everything
const SEED = 1870;

// Hand-placed giants: [x, z, height, girth]. The camera stands near
// (0, 18) looking at (0, 0), so these sit just outside the picture's
// left and right edges and a few behind the ruins.
const GIANTS = [
  [-12.5, 15.5, 46, 1.25],
  [13.6, 13.2, 50, 1.4],
  [-13, 3, 44, 1.1],
  [14.5, 1.5, 42, 1.0],
  [-11, -14, 48, 1.3],
  [9, -17, 52, 1.5],
  [1.5, -24, 46, 1.2],
  // Trees standing close round the ruin itself, just off the platform
  // (its edge is 8 metres out), clear of the link stones at the front.
  [-11.2, -1.5, 38, 0.9],
  [10.6, -4.2, 44, 1.1],
  [-8.6, -8.4, 30, 0.6],
  [6.8, -10.6, 36, 0.8],
  [-0.8, -11.8, 42, 1.0],
  [12.4, 5.8, 32, 0.7],
  [-12.8, 6.4, 40, 0.9],
];

// One trunk shape: 1 unit tall with its base at y = 0, so that scaling it
// in y sets the tree's height and the base stays on the ground. The "uv"
// numbers say which part of the texture goes where; multiplying v by 10
// repeats the bark ten times up the trunk instead of stretching it once.
function makeTrunkGeometry() {
  const geometry = new CylinderGeometry(0.5, 1, 1, 7, 6, true);
  geometry.translate(0, 0.5, 0);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 10);
  // Baked colour, as on the ruins: dark and mossy at the foot, fading to
  // plain bark higher up.
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const foot = new Color(0x2c3424);
  const bark = new Color(0x6a6352);
  const mixed = new Color();
  for (let i = 0; i < position.count; i++) {
    mixed.lerpColors(foot, bark, Math.min(position.getY(i) * 5, 1));
    colors.set([mixed.r, mixed.g, mixed.b], i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

// Tiers of crossed cards, in a unit tree: height 1, widest radius 1. The
// lowest tier starts well up the trunk, like an old conifer.
function makeBoughGeometry(random) {
  const cards = [];
  const TIERS = 9;
  for (let tier = 0; tier < TIERS; tier++) {
    const up = tier / (TIERS - 1); // 0 at the lowest tier, 1 at the top
    const y = 0.34 + up * 0.64;
    const radius = 1 - up * 0.82;
    for (let c = 0; c < 3; c++) {
      const card = new PlaneGeometry(2 * radius, 0.15);
      card.translate(0, y - 0.05, 0);
      card.rotateY((c / 3) * Math.PI + tier * 0.7 + random() * 0.4);
      cards.push(card);
    }
  }
  return mergeGeometries(cards);
}

export function createTrees() {
  const random = makeRng(SEED);
  const total = TREE_COUNT + GIANTS.length;

  // Lambert is the cheapest material that reacts to light: matte, no shine.
  const trunkMaterial = new MeshLambertMaterial({ map: barkTexture(), vertexColors: true });
  // alphaTest: pixels of the texture that are less than half opaque are
  // not drawn at all. DoubleSide: draw both faces of each flat card.
  const boughMaterial = new MeshLambertMaterial({
    map: boughTexture(),
    alphaTest: 0.4,
    side: DoubleSide,
    color: 0x4f5c40,
  });

  const trunks = new InstancedMesh(makeTrunkGeometry(), trunkMaterial, total);
  const boughs = new InstancedMesh(makeBoughGeometry(random), boughMaterial, total);
  trunks.name = 'trunks';
  boughs.name = 'boughs';

  // A throwaway Object3D is the easy way to build a matrix: set position,
  // rotation and scale in plain terms, then ask it for the matrix.
  const helper = new Object3D();
  let placed = 0;
  const spots = []; // [x, z, girth] of every trunk, for anything that must walk round them

  function plant(x, z, height, girth) {
    const y = heightAt(x, z) - 0.4; // sink the base slightly into the ground
    const turn = random() * Math.PI * 2;
    helper.position.set(x, y, z);
    helper.rotation.set((random() - 0.5) * 0.04, turn, (random() - 0.5) * 0.04);
    helper.scale.set(girth * THIN, height, girth * THIN);
    helper.updateMatrix();
    trunks.setMatrixAt(placed, helper.matrix);

    const crown = height * (0.13 + random() * 0.05); // how far the lowest branches reach
    helper.rotation.set(0, turn, 0);
    helper.scale.set(crown, height, crown);
    helper.updateMatrix();
    boughs.setMatrixAt(placed, helper.matrix);
    spots.push([x, z, girth * THIN]);
    placed++;
  }

  for (const [x, z, height, girth] of GIANTS) plant(x, z, height, girth);

  let attempts = 0;
  while (placed < total && attempts < total * 30) {
    attempts++;
    const angle = random() * Math.PI * 2;
    // Squaring-ish the random number puts more trees near the clearing,
    // where they are seen, and fewer far out in the fog.
    const distance = CLEARING_RADIUS + 2 + Math.pow(random(), 1.5) * (FOREST_REACH - CLEARING_RADIUS);
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    // Keep clear of the hand-placed giants.
    if (GIANTS.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 4)) continue;
    // Keep the line from the camera to the ruins open.
    if (z > 8 && Math.abs(x) < 9) continue;

    const old = random() > 0.8;
    const height = old ? 36 + random() * 16 : 20 + random() * 16;
    const girth = old ? 0.8 + random() * 0.5 : 0.28 + random() * 0.35;
    plant(x, z, height, girth);
  }

  trunks.count = placed;
  boughs.count = placed;
  // Tell three.js the instance data changed and must be sent to the
  // graphics card.
  trunks.instanceMatrix.needsUpdate = true;
  boughs.instanceMatrix.needsUpdate = true;

  const group = new Group();
  group.name = 'trees';
  group.add(trunks, boughs);
  return { group, count: placed, spots };
}

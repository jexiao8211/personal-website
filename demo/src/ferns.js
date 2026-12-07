/*
 * ferns.js — the undergrowth.
 *
 * WHAT IT IS
 * Sword ferns: a rosette of long arching fronds growing from one point.
 * They crowd the edge of the clearing and the forest floor beyond it, and
 * the nearest ones are dark shapes at the bottom of the picture.
 *
 * HOW IT WORKS
 * - One frond is a strip of two bent rectangles that rises from the
 *   ground and droops at the tip, showing the frond picture from
 *   textures.js with see-through gaps between the leaflets.
 * - One fern is five fronds turned around a centre.
 * - Instancing again (see trees.js): that one fern is stamped a few
 *   thousand times in a single draw call, each copy with its own place,
 *   turn, size and tint.
 * - The fronds are not lit. A lit, two-sided card goes black on its far
 *   side, which made half of each plant disappear. Their colours are chosen
 *   to sit with the lit ground instead.
 */

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
} from 'three';
import { makeRng } from './rng.js';
import { heightAt, platformTop, CLEARING_RADIUS } from './ground.js';
import { frondTexture } from './textures.js';

const FERN_COUNT = 300;
const FRONDS = 5;
const SEGMENTS = 2;

function makeFernGeometry(random) {
  const positions = [];
  const uvs = [];
  const index = [];
  for (let f = 0; f < FRONDS; f++) {
    const turn = (f / FRONDS) * Math.PI * 2 + random() * 0.5;
    const length = 0.85 + random() * 0.35;
    const lift = 0.5 + random() * 0.3;
    const dx = Math.cos(turn);
    const dz = Math.sin(turn);
    const start = positions.length / 3;
    for (let s = 0; s <= SEGMENTS; s++) {
      const t = s / SEGMENTS;
      const out = t * length;
      const y = Math.sin(t * Math.PI * 0.85) * lift; // up, then over
      const half = 0.32;
      // Two points per step, one each side of the stem.
      positions.push(dx * out - dz * half, y, dz * out + dx * half);
      positions.push(dx * out + dz * half, y, dz * out - dx * half);
      uvs.push(t, 0, t, 1);
    }
    for (let s = 0; s < SEGMENTS; s++) {
      const a = start + s * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(index);
  return geometry;
}

export function createFerns() {
  const random = makeRng(5521);
  const material = new MeshBasicMaterial({ map: frondTexture(), alphaTest: 0.4, side: DoubleSide });
  const ferns = new InstancedMesh(makeFernGeometry(random), material, FERN_COUNT);
  ferns.name = 'ferns';

  const helper = new Object3D();
  const tint = new Color();
  const dark = new Color(0x2f3b27);
  const bright = new Color(0x7f8f66);

  let placed = 0;
  while (placed < FERN_COUNT) {
    const angle = random() * Math.PI * 2;
    // Most ferns ring the clearing; a few stray inside among the ruins.
    const inside = random() < 0.12;
    // (some of those grow out of the broken paving)
    const distance = inside
      ? (random() < 0.12 ? 1.5 + random() * 6 : 7.9 + random() * (CLEARING_RADIUS - 7.9))
      : CLEARING_RADIUS - 3 + Math.pow(random(), 2.6) * 55;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;

    const size = 0.8 + random() * 1.1;
    helper.position.set(x, heightAt(x, z) + platformTop(distance) - 0.03, z);
    helper.rotation.set(0, random() * Math.PI * 2, 0);
    helper.scale.set(size, size * (0.8 + random() * 0.5), size);
    helper.updateMatrix();
    ferns.setMatrixAt(placed, helper.matrix);
    // Ferns in the clearing catch the light; under the trees they are dark.
    const lit = Math.max(0, 1 - Math.max(0, distance - CLEARING_RADIUS + 4) / 14);
    tint.lerpColors(dark, bright, lit * (0.5 + random() * 0.5));
    ferns.setColorAt(placed, tint);
    placed++;
  }
  ferns.instanceMatrix.needsUpdate = true;
  ferns.instanceColor.needsUpdate = true;
  return ferns;
}

/*
 * shafts.js — beams of light falling into the clearing.
 *
 * WHAT IT IS
 * Real light shafts are sunlight scattering off mist. Calculating that is
 * expensive. The old trick, used here, is to fake it: a few tall, tilted,
 * see-through rectangles showing a soft gradient that is bright along the
 * middle and fades at the edges.
 *
 * HOW IT WORKS
 * - "Additive blending": instead of covering what is behind it, each beam's
 *   colour is ADDED to it. Light adds, so this is what makes the beams glow
 *   and never look like grey sheets.
 * - depthWrite off: the beams do not hide each other or anything behind.
 * - fog off: the beams are the fog being lit, so fog must not fade them.
 * - Each beam is turned to face the camera's side of the clearing and its
 *   strength drifts slowly up and down, as if the mist were moving.
 */

import { AdditiveBlending, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { makeRng } from './rng.js';
import { beamTexture } from './textures.js';

const BEAMS = 7;

export function createShafts() {
  const random = makeRng(88);
  const texture = beamTexture();
  const group = new Group();
  group.name = 'shafts';
  const beams = [];

  for (let i = 0; i < BEAMS; i++) {
    const material = new MeshBasicMaterial({
      map: texture,
      color: 0xfffbe6,
      transparent: true,
      opacity: 0.2,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: DoubleSide,
    });
    const width = 4 + random() * 5;
    const beam = new Mesh(new PlaneGeometry(width, 46), material);
    // Spread across the clearing, a little behind the ruins, all leaning
    // the same way because they come from one sun.
    beam.position.set(-11 + i * 3.6 + random() * 2, 19, -7 + random() * 9);
    beam.rotation.z = -0.36 + (random() - 0.5) * 0.06;
    beam.rotation.y = (random() - 0.5) * 0.3;
    group.add(beam);
    beams.push({ material, base: 0.34 + random() * 0.2, speed: 0.1 + random() * 0.15, phase: random() * 6 });
  }

  function update(timeSeconds) {
    for (const beam of beams) {
      beam.material.opacity = beam.base * (0.7 + 0.3 * Math.sin(timeSeconds * beam.speed + beam.phase));
    }
  }

  return { group, update };
}

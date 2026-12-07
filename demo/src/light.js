/*
 * light.js — the sun and the sky glow.
 *
 * WHAT IT IS
 * Without lights, a Lambert material is black. This layer adds two lights:
 *
 * - A DirectionalLight is the sun. It has a direction but no position that
 *   matters: every surface in the world is lit from the same angle, as if
 *   the light were infinitely far away. A surface facing the sun is bright,
 *   one facing away gets nothing from it.
 *
 * - A HemisphereLight is the sky glow. It lights everything from all
 *   around: surfaces facing up get the "sky" colour, surfaces facing down
 *   get the "ground" colour, and sides get a blend. This is what stops the
 *   shaded side of things going pure black, and it is most of the "milky"
 *   feel: soft light with no clear direction.
 *
 * HOW THE MILKY, OVEREXPOSED FEEL IS MADE
 * The hemisphere light is strong and the sun is only a little stronger, so
 * there is not much contrast between lit and shaded sides. Both are brighter
 * than a "correct" exposure would be. The final brightening and the glow
 * around bright areas happen in retro.js.
 *
 * There are no shadows in this demo. Real shadows need the scene drawn a
 * second time from the sun's point of view, which is a topic of its own.
 */

import { DirectionalLight, HemisphereLight } from 'three';

export function addLights(scene) {
  // Pale warm sun, high and a little behind-left of the starting view.
  // High, to one side and a little in front of the ruins, so the faces
  // towards you catch some light and the engraving shows.
  const sun = new DirectionalLight(0xfff4dc, 2.0);
  sun.position.set(-34, 70, 30); // the light shines from here towards 0,0,0
  scene.add(sun);

  // Sky glow from above (pale green-white), bounce from below (moss).
  const sky = new HemisphereLight(0xc9d6c4, 0x3a4430, 1.4);
  scene.add(sky);

  return { sun, sky };
}

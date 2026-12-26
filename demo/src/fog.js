/*
 * fog.js — the haze that swallows the distance.
 *
 * WHAT IT IS
 * "Fog" in real-time 3D is a simple trick, not a simulation of mist. For
 * every pixel, the graphics card knows how far away that bit of surface is
 * from the camera. Fog blends the pixel's colour towards one fixed fog
 * colour: a little for near things, completely for far things.
 *
 * HOW IT WORKS
 * - FogExp2 is "exponential" fog: it thickens smoothly with distance, the
 *   way real haze does. Its one number, the density, sets how fast. With
 *   0.018, a tree 45 m away is about half faded and one 110 m away is all but
 *   gone.
 * - The key trick: the scene background (what you see where there is
 *   nothing at all) is set to exactly the same colour as the fog. A fully
 *   fogged tree and the empty sky are then the same colour, so far trees
 *   dissolve into the sky with no visible edge. If the two colours differ
 *   even slightly, you see a hard horizon line and cut-out tree shapes.
 * - A useful side effect: fog hides the edge of the world. The ground is
 *   only 260 m wide, but you can never see that far.
 *
 * The colour here is a mid grey-green. The near-white, overexposed look of
 * the sky is added later, in post.js, which brightens the whole picture.
 */

import { Color, FogExp2 } from 'three';

export const SKY_COLOR = 0xb1bdb9; // the same grey-green haze, a step darker
export const FOG_DENSITY = 0.018;

export function addFog(scene) {
  scene.background = new Color(SKY_COLOR);
  scene.fog = new FogExp2(SKY_COLOR, FOG_DENSITY);
}

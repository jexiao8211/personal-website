/*
 * ground.js — the forest floor.
 *
 * WHAT IT IS
 * A "mesh" is a 3D object the graphics card can draw: a "geometry" (points
 * joined into triangles) plus a "material" (the recipe for its colour).
 *
 * HOW IT WORKS
 * The floor is the simplest mesh there is: one flat square, two triangles,
 * with a single small picture ("texture") repeated across it many times.
 * Consoles of the early 2000s had very little memory for pictures, so one
 * small tiling texture on flat ground was the normal way to do it. Depth
 * comes from the fog and from what stands on the ground, not from bumps.
 *
 * heightAt() is kept so trees and ferns can still ask "how high is
 * the ground here?". On flat ground the answer is always 0.
 */

import { Mesh, MeshLambertMaterial, PlaneGeometry } from 'three';
import { groundTexture } from './textures.js';

// The ground is a square this many metres from centre to edge. The fog
// hides the edge long before you could see it.
export const GROUND_HALF_SIZE = 130;

// Radius of the open clearing in the middle, in metres.
export const CLEARING_RADIUS = 16;

const TILE_METRES = 9; // one copy of the texture covers this much ground

export function heightAt() {
  return 0;
}

// Height of whatever you would stand on at this distance from the centre:
// the two steps of the ruin's platform, or 0 for plain ground.
export function platformTop(distance) {
  if (distance < 6.3) return 0.85;
  if (distance < 7.8) return 0.42;
  return 0;
}

export function createGround() {
  const size = GROUND_HALF_SIZE * 2;
  const geometry = new PlaneGeometry(size, size);
  geometry.rotateX(-Math.PI / 2); // a plane starts upright; lay it down

  const map = groundTexture();
  map.repeat.set(size / TILE_METRES, size / TILE_METRES);

  const ground = new Mesh(geometry, new MeshLambertMaterial({ map, color: 0x8d9474 }));
  ground.name = 'ground';
  return ground;
}

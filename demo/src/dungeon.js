/*
 * dungeon.js — what lies behind the gate.
 *
 * WHAT IT IS
 * Four stone rooms in a row, one for each page, joined by doorways:
 *   Work     a sword of legend sunk in a stone, under a shaft of light
 *   Writing  a wall cut with signs that light up in slow waves
 *   About    four sleeping giants of stone, lit only by the marks on them
 *   Contact  a broken floor, and a portal turning in the pit beneath it
 * Choosing another page walks the camera through the doorways to its room.
 *
 * HOW IT WORKS
 * - It is a second, separate scene. main.js draws this one instead of the
 *   forest while a page is open, through the same soft 448-line picture.
 * - Everything is built from a few dozen boxes and six-sided columns
 *   ("low-poly"), flat-shaded so every face shows, and wrapped in the same
 *   small stone texture as the ruin outside.
 * - All the fixed stone is merged into ONE mesh, so the graphics card
 *   draws it in a single go.
 * - Each room has one lamp (a PointLight). Dark fog hides the far walls.
 */

import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  FogExp2,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from './rng.js';
import { stoneTexture } from './textures.js';

const ROOMS = ['work', 'writing', 'about', 'contact'];
const SPACING = 16; // from the middle of one room to the middle of the next
const HALF = 7; // a room reaches this far left and right of its middle
const BACK = -9; // the far wall
const FRONT = 8; // the wall behind the camera
const TALL = 8; // floor to ceiling
const TILE = 4; // one copy of the stone texture covers this many units
const EYE = new Vector3(0, 2.6, 5.2); // where the camera stands in a room
const GLOW = 0x9fe6d2; // the gate's pale green light
const DARK = 0x070a08;
const GIANT = 0.8; // the giants' size: 1 would put their heads through the roof

// A box at (x, y, z), its texture repeated by its size and not stretched,
// and tinted by "shade" (1 = the stone's own colour, lower = darker).
function box(wide, high, deep, x, y, z, shade = 1, turn = 0, lean = 0) {
  const geometry = new BoxGeometry(wide, high, deep);
  const uv = geometry.attributes.uv;
  // A box has six faces of four corners each, in this order:
  // right, left, top, bottom, front, back.
  const sizes = [[deep, high], [deep, high], [wide, deep], [wide, deep], [wide, high], [wide, high]];
  for (let i = 0; i < uv.count; i++) {
    const [across, up] = sizes[Math.floor(i / 4)];
    uv.setXY(i, (uv.getX(i) * across) / TILE, (uv.getY(i) * up) / TILE);
  }
  return finish(geometry, x, y, z, shade, turn, lean);
}
// A column with "sides" flat sides, narrower at the top if top < foot.
function column(top, foot, high, sides, x, y, z, shade = 1, turn = 0) {
  const geometry = new CylinderGeometry(top, foot, high, sides, 1);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, (uv.getY(i) * high) / TILE);
  return finish(geometry, x, y, z, shade, turn, 0);
}
function finish(geometry, x, y, z, shade, turn, lean) {
  geometry.rotateX(lean);
  geometry.rotateY(turn);
  geometry.translate(x, y, z);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3).fill(shade);
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

// A giant of stone, standing asleep, facing you: thick legs like the feet of
// a tower, a broad chest, long heavy arms, a small bowed head. Its parts are
// columns of 6 to 8 sides that narrow or widen along their length, so it
// reads as worn and rounded, not as a stack of boxes. Built round its own
// middle, then turned and moved to (x, z). shade: how dark the stone.
function giant(x, z, turn, shade, tall) {
  const flat = (geometry, depth) => geometry.scale(1, 1, depth); // squash front to back
  const parts = [
    flat(column(0.95, 0.8, 0.7, 8, 0, 3.55, 0, shade), 0.78), // hips
    flat(column(0.85, 0.98, 0.6, 8, 0, 4.15, 0, shade * 0.94), 0.74), // waist
    flat(column(1.5, 0.86, 1.6, 8, 0, 5.2, 0.05, shade), 0.66), // chest, widest at the shoulders
    flat(column(0.9, 1.5, 0.45, 8, 0, 6.2, 0.1, shade * 1.05), 0.66), // the slope up to the neck
    column(0.3, 0.42, 0.7, 7, 0, 6.5, 0.38, shade * 1.06), // the head, bowed forward
    box(0.62, 0.2, 0.3, 0, 6.72, 0.52, shade * 0.86, 0, 0.3), // a heavy brow of stone
    box(1.5, 2.1, 0.3, 0, 5.0, -0.82, shade * 0.8, 0, 0.1), // a slab of old wall still on its back
  ];
  for (const side of [-1, 1]) {
    parts.push(
      column(0.5, 0.72, 0.5, 7, side * 0.78, 0.25, 0.08, shade * 0.9), // foot
      column(0.4, 0.52, 1.5, 7, side * 0.78, 1.25, 0, shade), // shin
      column(0.5, 0.42, 0.34, 6, side * 0.78, 2.12, 0.06, shade * 1.08), // knee
      column(0.56, 0.42, 1.3, 7, side * 0.72, 2.9, 0, shade * 0.96), // thigh
      column(0.5, 0.66, 0.62, 6, side * 1.6, 5.75, 0, shade * 1.06), // shoulder
      box(0.9, 0.2, 1.0, side * 1.66, 6.12, 0, shade * 0.84, 0, 0), // a plate of stone on it
      column(0.36, 0.44, 1.5, 6, side * 1.74, 4.75, 0.05, shade), // upper arm
      column(0.52, 0.38, 1.7, 6, side * 1.8, 3.2, 0.2, shade * 0.95), // forearm, thicker at the wrist
      column(0.4, 0.5, 0.62, 6, side * 1.8, 2.08, 0.26, shade * 1.04), // fist
    );
  }
  for (const geometry of parts) {
    geometry.scale(GIANT, tall * GIANT, GIANT);
    geometry.rotateY(turn);
    geometry.translate(x, 0, z);
  }
  return parts;
}

// A picture of cut signs: pale strokes on nothing, each joining a few
// points of a 3 x 3 grid, like the signs on the stones outside.
function signsPicture(columns, rows, seed) {
  const cell = 32;
  const canvas = document.createElement('canvas');
  canvas.width = columns * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext('2d');
  const pick = makeRng(seed);
  ctx.strokeStyle = 'rgb(214, 218, 200)';
  ctx.lineWidth = 3;
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      const at = () => [c * cell + 8 + Math.floor(pick() * 3) * 8, r * cell + 8 + Math.floor(pick() * 3) * 8];
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(...at());
        ctx.lineTo(...at());
        if (pick() > 0.5) ctx.lineTo(...at());
        ctx.stroke();
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
// Signs that give off their own light. "emissive" is that light.
function signs(wide, high, columns, rows, seed, x, y, z, turn = 0, lean = 0) {
  const map = signsPicture(columns, rows, seed);
  const material = new MeshLambertMaterial({ map, transparent: true, alphaTest: 0.3, emissive: GLOW, emissiveMap: map, emissiveIntensity: 1 });
  const mesh = new Mesh(new PlaneGeometry(wide, high), material);
  mesh.rotation.set(lean, turn, 0, 'YXZ');
  mesh.position.set(x, y, z);
  return mesh;
}
// A flat sheet that only glows: a slit of light, a bright doorway.
function sheet(wide, high, color, x, y, z, foggy = true) {
  const mesh = new Mesh(new PlaneGeometry(wide, high), new MeshBasicMaterial({ color, fog: foggy }));
  mesh.position.set(x, y, z);
  return mesh;
}
function lamp(color, strength, x, y, z, reach = 24) {
  const light = new PointLight(color, strength, reach, 1.5);
  light.position.set(x, y, z);
  return light;
}

// The portal's face: a pale middle and curling arms, painted small.
function portalPicture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const core = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  core.addColorStop(0, 'rgba(230,255,246,1)');
  core.addColorStop(0.25, 'rgba(159,230,210,0.75)');
  core.addColorStop(0.7, 'rgba(60,120,105,0.3)');
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(214,255,242,0.7)';
  ctx.lineWidth = 2;
  for (let arm = 0; arm < 5; arm++) {
    ctx.beginPath();
    for (let step = 0; step <= 24; step++) {
      const far = 3 + step * 1.15;
      const angle = (arm / 5) * Math.PI * 2 + step * 0.16;
      ctx.lineTo(32 + Math.cos(angle) * far, 32 + Math.sin(angle) * far);
    }
    ctx.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createDungeon() {
  const scene = new Scene();
  scene.background = new Color(DARK);
  scene.fog = new FogExp2(DARK, 0.05);
  scene.add(new AmbientLight(0x54665c, 0.32));

  const random = makeRng(977);
  const stone = []; // every fixed piece of stone, merged at the end
  const pulsing = []; // sign materials whose light rises and falls
  const floating = []; // loose stones that hang in the air
  const turning = []; // the portal's discs
  const stoneMaterial = new MeshLambertMaterial({ map: stoneTexture(), vertexColors: true, flatShading: true });

  ROOMS.forEach((key, index) => {
    const cx = index * SPACING;
    const first = index === 0;
    const last = index === ROOMS.length - 1;

    // THE SHELL: floor, ceiling, far wall, and a wall on each side with a
    // doorway in it (a solid wall at either end of the row).
    if (key === 'contact') {
      // Four pieces of floor round a hole 7 across (the pit is built below).
      stone.push(box(4.5, 1, FRONT - BACK, cx - 5.75, -0.5, (FRONT + BACK) / 2, 0.62));
      stone.push(box(4.5, 1, FRONT - BACK, cx + 5.75, -0.5, (FRONT + BACK) / 2, 0.62));
      stone.push(box(7, 1, 2, cx, -0.5, -8, 0.62));
      stone.push(box(7, 1, 8, cx, -0.5, 4, 0.62));
    } else {
      stone.push(box(SPACING, 1, FRONT - BACK, cx, -0.5, (FRONT + BACK) / 2, 0.62));
    }
    stone.push(box(SPACING, 1, FRONT - BACK, cx, TALL + 0.5, (FRONT + BACK) / 2, 0.4));
    stone.push(box(SPACING, TALL, 1, cx, TALL / 2, BACK - 0.5, 0.7));
    for (const side of [-1, 1]) {
      const x = cx + side * (HALF + 0.5);
      if ((side < 0 && first) || (side > 0 && last)) {
        stone.push(box(1, TALL, FRONT - BACK, x, TALL / 2, (FRONT + BACK) / 2, 0.66));
        continue;
      }
      // The doorway is 4 across and 5 high, where the camera walks.
      stone.push(box(1, TALL, 3 - BACK, x, TALL / 2, (3 + BACK) / 2, 0.66));
      stone.push(box(1, TALL, FRONT - 7, x, TALL / 2, (FRONT + 7) / 2, 0.66));
      stone.push(box(1, TALL - 5, 4, x, 5 + (TALL - 5) / 2, 5, 0.6));
      stone.push(box(1.5, 5.2, 0.5, x, 2.6, 2.9, 0.82)); // the doorposts stand proud
      stone.push(box(1.5, 5.2, 0.5, x, 2.6, 7.1, 0.82));
      stone.push(box(1.6, 0.6, 4.9, x, 5.3, 5, 0.86));
    }
    // A few fallen blocks, so no two floors are alike.
    for (let i = 0; i < 3; i++) {
      const size = 0.4 + random() * 0.5;
      if (key !== 'contact' && key !== 'about') stone.push(box(size * 1.4, size, size, cx + (random() - 0.5) * 11, size / 2, BACK + 1 + random() * 7, 0.7 + random() * 0.2, random() * 3));
    }

    if (key === 'about') {
      // THE SLEEPING GIANTS: four great figures of stone stand against the
      // walls, heads near the roof. The marks on them are the only light.
      for (const [x, z, turn] of [[-4.5, -2.8, 0.5], [4.5, -2.8, -0.5], [-2.6, -7.1, 0.15], [2.6, -7.1, -0.15]]) {
        const tall = 0.96 + random() * 0.1;
        stone.push(...giant(cx + x, z, turn, 0.74 + random() * 0.14, tall));
        // Its marks: two eyes and a sign on the chest, placed to match the body.
        const front = (side, up, out) => [cx + x + (Math.cos(turn) * side + Math.sin(turn) * out) * GIANT, up * tall * GIANT, z + (Math.cos(turn) * out - Math.sin(turn) * side) * GIANT];
        for (const side of [-0.15, 0.15]) {
          const eye = sheet(0.16, 0.07, 0xc9fff0, ...front(side, 6.42, 0.74), false);
          eye.rotation.y = turn;
          scene.add(eye);
        }
        const mark = signs(0.85, 0.85, 2, 2, 7780 + Math.round(x * 10 + z), ...front(0, 5.15, 0.93), turn);
        scene.add(mark);
        pulsing.push([mark.material, x + z]);
        scene.add(lamp(GLOW, 13, ...front(0, 5.0, 2.0), 15));
      }
    }

    if (key === 'writing') {
      // A WALL OF SIGNS: the whole far wall is cut with them, and tablets
      // lean against it. The light moves through them (see update below).
      const wall = signs(11, 5.5, 12, 6, 7741, cx, 3.9, BACK + 0.06);
      scene.add(wall);
      pulsing.push([wall.material, 0]);
      stone.push(box(12, 0.5, 0.8, cx, 0.75, BACK + 0.4, 0.9));
      stone.push(box(12, 0.5, 0.8, cx, 7, BACK + 0.4, 0.8));
      [[-4.2, 0.24, 7751], [0.4, -0.16, 7752], [4.4, 0.3, 7753]].forEach(([x, turn, seed], i) => {
        stone.push(box(1.7, 3, 0.3, cx + x, 1.45, -4.2, 0.92, turn, -0.2));
        const tablet = signs(1.3, 2.4, 2, 4, seed, cx + x + Math.sin(turn) * 0.17, 1.5, -4.2 + Math.cos(turn) * 0.17 + 0.02, turn, -0.2);
        scene.add(tablet);
        pulsing.push([tablet.material, 1 + i]);
      });
      scene.add(lamp(0x9fd8e6, 36, cx, 4.2, -2.5));
    }

    if (key === 'work') {
      // A SWORD IN A STONE, on round steps, under a shaft of light that
      // falls from a hole in the roof.
      const sx = cx;
      const sz = -3.6;
      stone.push(column(3.4, 3.6, 0.35, 8, sx, 0.175, sz, 0.86));
      stone.push(column(2.4, 2.6, 0.35, 8, sx, 0.525, sz, 0.92));
      stone.push(column(0.75, 1.25, 1.0, 4, sx, 1.2, sz, 1, Math.PI / 4)); // the stone itself, one face towards you
      for (const [x, z] of [[-4.6, -6.6], [4.6, -6.6], [-5.2, -1.2], [5.2, -1.2]]) {
        stone.push(column(0.45, 0.6, 3 + random() * 2.6, 5, cx + x, 2, z, 0.8, random() * 3)); // broken posts round it
      }
      // THE SWORD: an old blade of legend, sunk point-first into the stone.
      // Every part is a column of 4 or 6 sides, squashed flat where it must
      // be thin. Its parts sit in one Group so they lean together.
      const sword = new Group();
      sword.position.set(sx, 1.7, sz); // the top of the stone
      sword.rotation.z = 0.05; // it does not stand quite straight
      const steel = new MeshLambertMaterial({ color: 0xc9d6d1, flatShading: true, emissive: 0x3d5a51 });
      const bronze = new MeshLambertMaterial({ color: 0x6f6a4e, flatShading: true, emissive: 0x15140d });
      const wrap = new MeshLambertMaterial({ color: 0x2c4640, flatShading: true });
      // part(top radius, foot radius, height, sides, material, x, y, flatness, tilt)
      const part = (top, foot, high, sides, material, x, y, flat = 1, tilt = 0) => {
        const mesh = new Mesh(new CylinderGeometry(top, foot, high, sides, 1), material);
        mesh.scale.z = flat;
        mesh.rotation.z = tilt;
        mesh.position.set(x, y, 0);
        sword.add(mesh);
        return mesh;
      };
      part(0.17, 0.13, 2.5, 4, steel, 0, 0.95, 0.22); // the blade, widest by the hilt
      part(0.27, 0.17, 0.32, 4, steel, 0, 2.36, 0.3); // where it flares to meet the guard
      part(0.13, 0.2, 0.2, 4, bronze, 0, 2.6, 0.75); // the heart of the guard
      for (const side of [-1, 1]) {
        part(0.02, 0.11, 0.78, 4, bronze, side * 0.44, 2.72, 0.5, -side * 1.2); // a wing, swept up and out
        part(0.015, 0.06, 0.4, 4, bronze, side * 0.2, 2.44, 0.5, -side * 2.2); // a spur below it
      }
      part(0.06, 0.07, 0.72, 6, wrap, 0, 3.06); // the grip
      for (const y of [2.86, 3.08, 3.3]) part(0.085, 0.085, 0.05, 6, bronze, 0, y); // bands round it
      part(0.11, 0.07, 0.1, 4, bronze, 0, 3.46); // the pommel: two points, base to base
      part(0.0, 0.11, 0.16, 4, bronze, 0, 3.59);
      // A stone set in the guard, and signs down the blade, that give off light.
      for (const z of [-0.09, 0.09]) {
        const gem = new Mesh(new CylinderGeometry(0.0, 0.07, 0.04, 4, 1), new MeshBasicMaterial({ color: 0xd6fff2 }));
        gem.rotation.set(Math.sign(z) * Math.PI / 2, 0, 0);
        gem.position.set(0, 2.6, z * 1.75);
        sword.add(gem);
        const runes = signs(0.16, 1.5, 1, 5, 7770, 0, 1.35, z * 0.45, z < 0 ? Math.PI : 0);
        sword.add(runes);
        pulsing.push([runes.material, 3]);
      }
      scene.add(sword);
      // Signs on the face of the stone, and a low glow at the blade's foot.
      const carved = signs(0.9, 0.6, 3, 2, 7771, sx, 1.22, sz + 0.74, 0, -0.34);
      scene.add(carved);
      pulsing.push([carved.material, 4]);
      scene.add(lamp(GLOW, 5, sx, 2.2, sz + 0.9, 7));
      // The shaft: a see-through tube that only adds light to what is behind it.
      const shaft = new Mesh(
        new CylinderGeometry(1.0, 1.9, TALL, 8, 1, true),
        new MeshBasicMaterial({ color: 0xdfeee6, transparent: true, opacity: 0.13, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }),
      );
      shaft.position.set(sx, TALL / 2, sz);
      scene.add(shaft);
      const hole = sheet(2, 2, 0xb9c8c1, sx, TALL - 0.02, sz, false);
      hole.rotation.x = Math.PI / 2;
      scene.add(hole);
      scene.add(lamp(0xdfeee6, 34, sx, 5.6, sz + 0.6, 20));
    }

    if (key === 'contact') {
      // A PORTAL UNDER THE FLOOR: the paving has cracked and fallen away,
      // and something turns slowly in the pit beneath it.
      const pz = -3.5; // the middle of the hole
      for (const [wide, deep, x, z] of [[7, 0.5, 0, -7.25], [7, 0.5, 0, 0.25], [0.5, 7.5, -3.75, 0], [0.5, 7.5, 3.75, 0]]) {
        stone.push(box(wide, 5, deep, cx + x, -3.5, deep > 1 ? pz : z, 0.34)); // the pit's sides
      }
      // Broken slabs round the rim, tipping in, so the hole's edge is ragged.
      for (let i = 0; i < 14; i++) {
        const round = (i / 14) * Math.PI * 2 + random() * 0.3;
        const reach = 3.0 + random() * 1.0;
        const x = cx + Math.max(-3.4, Math.min(3.4, Math.cos(round) * reach * 1.2));
        const z = pz + Math.max(-3.4, Math.min(3.4, Math.sin(round) * reach * 1.2));
        stone.push(box(1.2 + random() * 1.4, 0.4, 1.0 + random() * 1.2, x, -0.3 - random() * 0.5, z, 0.7 + random() * 0.2, random() * 3, (random() - 0.5) * 0.9));
      }
      // Pieces of the floor that never finished falling: they hang and turn.
      for (let i = 0; i < 6; i++) {
        const size = 0.35 + random() * 0.5;
        const piece = new Mesh(box(size * 1.5, size * 0.6, size, 0, 0, 0, 0.9), stoneMaterial);
        piece.position.set(cx + (random() - 0.5) * 4.6, 0.6 + random() * 2.4, pz + (random() - 0.5) * 4.6);
        piece.rotation.set(random() * 3, random() * 3, random() * 3);
        scene.add(piece);
        floating.push([piece, piece.position.y, random() * 6.28]);
      }
      // The portal: two flat discs of painted light, turning opposite ways.
      for (const [radius, y, speed, opacity] of [[4.6, -2.6, 0.22, 1], [3.6, -2.2, -0.35, 0.6]]) {
        const disc = new Mesh(
          new CircleGeometry(radius, 10),
          new MeshBasicMaterial({ map: portalPicture(), transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, fog: false }),
        );
        disc.rotation.x = -Math.PI / 2;
        disc.position.set(cx, y, pz);
        scene.add(disc);
        turning.push([disc, speed]);
      }
      // Its light climbs out of the pit as a faint column.
      const rise = new Mesh(
        new CylinderGeometry(2.0, 3.3, 7, 8, 1, true),
        new MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0.09, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }),
      );
      rise.position.set(cx, 1.2, pz);
      scene.add(rise);
      scene.add(lamp(GLOW, 70, cx, -1.0, pz, 22));
      const over = signs(9, 1.1, 14, 2, 7760, cx, 5.4, BACK + 0.06); // a band of signs on the far wall
      scene.add(over);
      pulsing.push([over.material, 5]);
    }
  });

  scene.add(new Mesh(mergeGeometries(stone), stoneMaterial));

  // DUST: specks that drift up through every room.
  const DUST = 160;
  const specks = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    specks[i * 3] = -HALF + random() * (SPACING * (ROOMS.length - 1) + HALF * 2);
    specks[i * 3 + 1] = random() * TALL;
    specks[i * 3 + 2] = BACK + random() * (FRONT - BACK);
  }
  const dustGeometry = new BufferGeometry();
  dustGeometry.setAttribute('position', new BufferAttribute(specks, 3));
  scene.add(new Points(dustGeometry, new PointsMaterial({ color: 0xcfeee4, size: 0.035, transparent: true, opacity: 0.5, depthWrite: false })));

  // THE CAMERA stands in one room and walks to another when asked.
  const camera = new PerspectiveCamera(58, 1, 0.1, 80);
  const look = new Vector3();
  let fromX = 0;
  let toX = 0;
  let walk = 1; // 0 = just set off, 1 = arrived
  let seconds = 1;
  let time = 0;
  let aside = 0; // on a wide screen the camera looks a little left, so the room's centrepiece sits right of the text

  // key: the room to go to. instantly: be there at once, no walk.
  function goTo(key, instantly = false) {
    const index = ROOMS.indexOf(key);
    if (index < 0) return;
    const there = index * SPACING;
    if (instantly) {
      fromX = toX = there;
      walk = 1;
      return;
    }
    if (there === toX) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return goTo(key, true);
    fromX = camera.position.x; // from wherever it is now, even mid-walk
    toX = there;
    walk = 0;
    seconds = 1.2 + (Math.abs(toX - fromX) / SPACING) * 0.7;
  }

  function update(delta, elapsed) {
    time = elapsed;
    walk = Math.min(1, walk + delta / seconds);
    const eased = walk * walk * (3 - 2 * walk);
    const x = fromX + (toX - fromX) * eased;
    const turn = Math.sin(Math.PI * eased); // 0 at rest, 1 half-way: look where you are going
    const way = Math.sign(toX - fromX);
    camera.position.set(x, EYE.y + Math.sin(eased * Math.PI * 4) * 0.04 * turn, EYE.z);
    look.set(x - aside * (1 - turn) + way * turn * 7 + Math.sin(time * 0.23) * 0.25, 2.9 + Math.sin(time * 0.31) * 0.1, -6 + turn * 8);
    camera.lookAt(look);

    // The signs' light rises and falls, each a little after the last.
    for (const [material, late] of pulsing) material.emissiveIntensity = 0.55 + 0.6 * Math.sin(time * 0.8 - late * 0.9) ** 2;
    for (const [piece, height, late] of floating) {
      piece.position.y = height + Math.sin(time * 0.5 + late) * 0.25;
      piece.rotation.y += delta * 0.15;
    }
    for (const [disc, speed] of turning) disc.rotation.z = time * speed;
    // The dust climbs slowly and starts again at the floor.
    const position = dustGeometry.attributes.position;
    for (let i = 0; i < DUST; i++) position.setY(i, (position.getY(i) + delta * 0.12) % TALL);
    position.needsUpdate = true;
  }

  function resize(width, height) {
    camera.aspect = width / height;
    // On a tall narrow screen, widen the view so the room still fits.
    camera.fov = camera.aspect < 1 ? 78 : 58;
    camera.updateProjectionMatrix();
    aside = camera.aspect > 1.3 ? 3.4 : 0;
  }

  goTo('work', true);
  update(0, 0);
  return { scene, camera, goTo, update, resize, has: (key) => ROOMS.includes(key) };
}

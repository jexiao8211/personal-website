/*
 * ruins.js — the crumbling ruin in the clearing, and the link stones.
 *
 * WHAT IT IS
 * What is left of a round shrine: a cracked paved platform with slabs
 * missing, the stump of a tower, a gateway whose lintel has fallen, a ring
 * of pillars (some standing, some snapped, some lying in pieces), rubble,
 * ivy, and four tall rough monoliths in front. Each standing stone is one link,
 * with its word engraved across it.
 *
 * HOW IT WORKS
 * - Everything is cut from two basic shapes, boxes and cylinders with few
 *   sides. Low side counts are what make the edges look hewn.
 * - WEATHERING: every piece is divided into a coarse grid and each grid
 *   point is nudged by a seeded random amount (weather), and the top
 *   points of broken pieces are pushed down by different amounts
 *   (breakTop). Straight edges become chipped ones.
 * - ONE MESH: after each piece is moved into place, all of them are merged
 *   into a single mesh. The graphics card then draws the whole ruin in one
 *   go instead of piece by piece.
 * - BAKED COLOUR: games of that era did not calculate soft shading live.
 *   They painted it into the model once ("baking"), as a colour stored on
 *   every vertex. bake() does the same: darker near the ground and in
 *   corners, cooler in shade, mossy green on anything that faces up. That
 *   colour is multiplied with the stone texture.
 * - Flat shading: each triangle has one brightness, so you can see the
 *   polygons.
 * - Ivy is flat see-through cards hung just in front of the stone.
 *
 * The links are placeholders: clicking one only sets the page address to
 * #work, #projects and so on.
 */

import {
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from './rng.js';
import { engravedTexture, ivyTexture, stoneTexture } from './textures.js';

// The four links. x, z: where the stone stands (the camera is at +z).
const LINKS = [
  // wide, tall, deep: size in metres. skew: how far the peak sits to one
  // side. base: height of the ground it stands on. lean, tip: tilt in radians.
  { word: 'Projects', x: -8.0, z: 3.4, wide: 1.9, tall: 6.2, deep: 1.5, skew: 0.3, base: 0, lean: -0.04, tip: 0.05 },
  { word: 'Work', x: -3.5, z: 6.6, wide: 2.1, tall: 7.2, deep: 1.6, skew: -0.25, base: 0.42, lean: -0.02, tip: -0.03 },
  { word: 'About', x: 3.5, z: 6.6, wide: 2.0, tall: 6.6, deep: 1.5, skew: 0.3, base: 0.42, lean: -0.05, tip: 0.04 },
  { word: 'Contact', x: 8.0, z: 3.4, wide: 2.0, tall: 6.9, deep: 1.6, skew: -0.3, base: 0, lean: -0.03, tip: -0.05 },
];

const STONE = new Color(0xd2d3c4);
const MOSS = new Color(0x66783f);
const SHADE = new Color(0x596070); // cool, slightly blue, like open-sky shadow

export function createRuins() {
  const random = makeRng(41);
  const group = new Group();
  group.name = 'ruins';

  // A position-keyed random number, so points that share a place get the
  // same value and the surface does not tear open.
  const noise = new Map();
  function keyed(x, y, z, slot) {
    const key = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
    if (!noise.has(key)) noise.set(key, [random(), random(), random(), random()]);
    return noise.get(key)[slot];
  }

  // Repeat the stone texture so blocks are about the same size everywhere.
  function scaleUv(geometry, u, v) {
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
    return geometry;
  }
  const block = (w, h, d) =>
    scaleUv(
      new BoxGeometry(w, h, d), // six plain faces: the fewest polygons a block can have
      Math.max(0.5, w / 2.6),
      Math.max(0.5, h / 2.6),
    );
  // A "round" piece is a prism with few flat sides: 8 for the platform, 6
  // for the tower, 5 for a pillar. The corners are meant to show.
  const drum = (top, bottom, tall, sides = 9) =>
    scaleUv(new CylinderGeometry(top, bottom, tall, sides > 12 ? 8 : sides > 8 ? 6 : 5, 1), Math.max(1, bottom * 1.3), Math.max(0.5, tall / 2.6));

  // Nudge every point a little.
  function weather(geometry, amount) {
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      p.setXYZ(
        i,
        x + (keyed(x, y, z, 0) - 0.5) * amount,
        y + (keyed(x, y, z, 1) - 0.5) * amount * 0.6,
        z + (keyed(x, y, z, 2) - 0.5) * amount,
      );
    }
    return geometry;
  }

  // Push the top points down by different amounts: a snapped-off top.
  function breakTop(geometry, tall, depth) {
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > tall / 2 - 0.01) p.setY(i, y - keyed(p.getX(i), y, p.getZ(i), 3) * depth);
    }
    return geometry;
  }

  // Paint shade and moss into a "color" value on every vertex. floor is
  // the height of the ground this piece stands on.
  function bake(geometry, floor = 0) {
    geometry.computeVertexNormals();
    const p = geometry.attributes.position;
    const n = geometry.attributes.normal;
    const colors = new Float32Array(p.count * 3);
    const c = new Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const up = n.getY(i);
      const grime = keyed(x, y, z, 3);
      const nearGround = 1 - Math.min(Math.max((y - floor) / 1.7, 0), 1); // 1 at the foot
      c.copy(STONE).multiplyScalar(0.78 + grime * 0.3);
      c.lerp(SHADE, (up < 0.2 ? 0.28 : 0.08) + nearGround * 0.12);
      const moss = Math.max(0, up) * 0.75 + nearGround * 0.45 + grime * 0.45 - 0.42;
      c.lerp(MOSS, Math.min(Math.max(moss, 0), 0.9));
      c.multiplyScalar(1 - nearGround * 0.3); // darker where it meets the ground
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    return geometry;
  }

  // Move a piece into place. Angles are in radians.
  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const one = new Vector3(1, 1, 1);
  function place(geometry, x, y, z, rx = 0, ry = 0, rz = 0) {
    quaternion.setFromEuler(new Euler(rx, ry, rz));
    matrix.compose(new Vector3(x, y, z), quaternion, one);
    return geometry.applyMatrix4(matrix);
  }

  const pieces = [];
  const ivy = [];
  const add = (geometry) => pieces.push(geometry);
  // A hanging ivy card, facing the direction "turn" (0 = towards +z).
  function hang(width, height, x, top, z, turn) {
    ivy.push(place(new PlaneGeometry(width, height), x, top - height / 2, z, 0, turn, 0));
  }

  // PLATFORM: a low drum, a second step, then paving slabs with gaps.
  add(place(weather(drum(7.7, 8.0, 0.45, 14), 0.25), 0, 0.2, 0));
  add(place(weather(drum(6.3, 6.5, 0.3, 14), 0.2), 0, 0.55, 0));
  for (const ring of [0.75, 2.2, 3.65, 5.1]) {
    const count = Math.max(3, Math.round((Math.PI * 2 * ring) / 2.7));
    for (let i = 0; i < count; i++) {
      if (random() < 0.16) continue; // a slab is missing
      const angle = (i / count) * Math.PI * 2 + ring;
      const heaved = random() < 0.2;
      const slab = weather(block(1.4, 0.22, ((Math.PI * 2 * ring) / count) * 0.93), 0.07);
      add(
        place(
          slab,
          Math.cos(angle) * ring,
          0.76 + (heaved ? 0.08 : -random() * 0.07),
          Math.sin(angle) * ring,
          heaved ? (random() - 0.5) * 0.3 : (random() - 0.5) * 0.05,
          -angle,
          heaved ? (random() - 0.5) * 0.3 : (random() - 0.5) * 0.05,
        ),
      );
    }
  }
  const FLOOR = 0.85;

  // TOWER STUMP: a wide drum, a flared ledge, and one tier snapped off
  // partway. Its upper tiers lie behind it.
  const towerZ = 0;
  add(place(weather(drum(1.9, 2.15, 3.4, 10), 0.12), 0, FLOOR + 1.7, towerZ));
  add(place(weather(drum(2.6, 1.9, 0.5, 10), 0.12), 0, FLOOR + 3.65, towerZ));
  add(place(breakTop(weather(drum(1.5, 1.65, 2.0, 10), 0.1), 2.0, 0.5), 0, FLOOR + 4.9, towerZ, 0, 0.4, 0.03));
  add(place(weather(drum(1.25, 1.35, 1.6, 9), 0.12), 4.3, 0.95, -6.6, Math.PI / 2, 0, 0.7));
  add(place(weather(drum(0.95, 1.05, 1.2, 9), 0.12), -5.2, 0.7, -5.4, 1.3, 0, -0.4));
  for (let i = 0; i < 3; i++) {
    const turn = (i / 3) * Math.PI * 2 + 1.2; // none hangs over the doorway
    hang(1.7, 2.6 + random() * 1.2, Math.sin(turn) * 2.0, FLOOR + 3.9, towerZ + Math.cos(turn) * 2.0, turn);
  }

  // PILLARS round the back and sides.
  for (let i = 0; i < 4; i++) {
    // The sweep stops short of the link stones, so nothing stands in front of them.
    const angle = Math.PI * (1.14 + (i / 3) * 0.72);
    const x = Math.cos(angle) * 7.0;
    const z = Math.sin(angle) * 7.0;
    const fate = random();
    if (fate < 0.5) {
      // standing, top broken
      const tall = 3.2 + random() * 3.0;
      add(place(breakTop(weather(drum(0.5, 0.6, tall, 7), 0.08), tall, 0.3), x, 0.4 + tall / 2, z, (random() - 0.5) * 0.14, random(), (random() - 0.5) * 0.14));
      hang(0.9, 1.6 + random() * 1.4, x + Math.sin(-angle + Math.PI / 2) * 0.6, 0.4 + tall, z + Math.cos(-angle + Math.PI / 2) * 0.6, -angle + Math.PI / 2);
    } else if (fate < 0.75) {
      // a stump
      const tall = 0.8 + random() * 1.0;
      add(place(breakTop(weather(drum(0.52, 0.6, tall, 7), 0.08), tall, 0.5), x, 0.4 + tall / 2, z));
    } else {
      // fallen outwards, in two pieces
      add(place(breakTop(weather(drum(0.54, 0.6, 0.7, 7), 0.08), 0.7, 0.4), x, 0.75, z));
      const out = 1.0 + random() * 0.4;
      add(place(weather(drum(0.5, 0.56, 2.2, 7), 0.08), x * (out + 0.22), 0.5, z * (out + 0.22), Math.PI / 2, 0, angle + Math.PI / 2 + 0.2));
      add(place(weather(drum(0.48, 0.5, 1.6, 7), 0.08), x * (out + 0.55), 0.45, z * (out + 0.55) + 0.6, Math.PI / 2, 0, angle + Math.PI / 2 - 0.3));
    }
  }

  // RUBBLE: loose blocks on and around the platform, kept out of the
  // open ground between the camera and the stones.
  for (let i = 0; i < 7; i++) {
    const angle = Math.PI * (0.8 + random() * 1.4);
    const onTop = random() < 0.3;
    const distance = onTop ? 1.5 + random() * 4.3 : 7.9 + random() * 3.6;
    const size = 0.3 + random() * 0.65;
    add(
      place(
        weather(block(size * 1.5, size, size * 1.1), 0.12),
        Math.cos(angle) * distance,
        (onTop ? FLOOR : 0) + size * 0.32,
        Math.sin(angle) * distance,
        random() * 0.6,
        random() * 3,
        random() * 0.6,
      ),
    );
  }

  const stoneMap = stoneTexture();
  // Lambert is the cheapest material that reacts to light: matte, no shine.
  const stone = new MeshLambertMaterial({ map: stoneMap, vertexColors: true, flatShading: true }); // flatShading: every polygon is lit as one flat plane, so its edges show
  const ruin = new Mesh(bake(mergeGeometries(pieces)), stone);
  ruin.name = 'ruin';
  group.add(ruin);

  const ivyMaterial = new MeshLambertMaterial({ map: ivyTexture(), alphaTest: 0.4, side: DoubleSide, color: 0x8f9d70 });
  const ivyMesh = new Mesh(mergeGeometries(ivy), ivyMaterial);
  ivyMesh.name = 'ivy';
  group.add(ivyMesh);

  // THE GATE: a doorway in the foot of the tower, facing the viewer. Two
  // jambs and a lintel stand proud of the tower, a stone door closes it,
  // and signs are cut into the lintel and the door. main.js makes the signs
  // glow and sinks the door into the floor when a link stone is chosen.
  // (Built without the random numbers above, so the rest of the ruin and
  // the link stones keep their shapes.)
  const GLOW = new Color(0x9fe6d2); // the pale green-blue of the old light
  const DOOR_WIDE = 1.9;
  const DOOR_TALL = 3.1;
  const gateGroup = new Group();
  gateGroup.name = 'gate';
  const gateStone = new MeshLambertMaterial({ map: stoneMap, color: 0xb9bcac, flatShading: true });
  const frame = new Mesh(
    mergeGeometries([
      place(block(0.6, DOOR_TALL, 1.8), -(DOOR_WIDE / 2 + 0.3), FLOOR + DOOR_TALL / 2, 1.95),
      place(block(0.6, DOOR_TALL, 1.8), DOOR_WIDE / 2 + 0.3, FLOOR + DOOR_TALL / 2, 1.95),
      place(block(DOOR_WIDE + 1.6, 0.7, 2.0), 0, FLOOR + DOOR_TALL + 0.35, 1.95),
    ]),
    gateStone,
  );
  gateGroup.add(frame);

  // What is behind the door: black until the door opens, then light.
  const DARK = new Color(0x0b0d0b);
  const beyond = new Mesh(new PlaneGeometry(DOOR_WIDE, DOOR_TALL), new MeshBasicMaterial({ color: DARK, fog: false }));
  beyond.position.set(0, FLOOR + DOOR_TALL / 2, 2.3);
  gateGroup.add(beyond);

  // A picture of cut signs: pale strokes on nothing, joined on a 3 x 3 grid
  // like the small signs on the link stones.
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
  // The strokes are see-through everywhere else. "emissive" is the light
  // they give off by themselves; it starts at nothing.
  const signs = (map) => new MeshLambertMaterial({ map, transparent: true, alphaTest: 0.3, emissive: GLOW, emissiveMap: map, emissiveIntensity: 0 });
  const lintelSigns = new Mesh(new PlaneGeometry(DOOR_WIDE + 1.0, 0.42), signs(signsPicture(7, 1, 7741)));
  lintelSigns.position.set(0, FLOOR + DOOR_TALL + 0.35, 2.96);
  gateGroup.add(lintelSigns);

  const door = new Group();
  const doorSlab = new Mesh(block(DOOR_WIDE, DOOR_TALL, 0.3), new MeshLambertMaterial({ map: stoneMap, color: 0x8f9387, flatShading: true }));
  const doorSigns = new Mesh(new PlaneGeometry(1.2, 2.4), signs(signsPicture(2, 4, 7742)));
  doorSigns.position.z = 0.16;
  door.add(doorSlab, doorSigns);
  door.position.set(0, FLOOR + DOOR_TALL / 2, 2.55);
  gateGroup.add(door);

  // The light that falls out of the doorway onto the paving.
  const spill = new PointLight(GLOW, 0, 16, 1.6);
  spill.position.set(0, FLOOR + 1.5, 3.8);
  gateGroup.add(spill);
  group.add(gateGroup);

  const lit = new Color();
  const gate = {
    // glow: 0 = dead stone, 1 = signs fully lit. open: 0 = shut, 1 = door sunk away.
    set(glow, open) {
      lintelSigns.material.emissiveIntensity = glow * 1.6;
      doorSigns.material.emissiveIntensity = glow * 1.6;
      door.position.y = FLOOR + DOOR_TALL / 2 - open * (DOOR_TALL + 0.1);
      beyond.material.color.copy(DARK).lerp(lit.copy(GLOW).multiplyScalar(1.5), open);
      spill.intensity = glow * 6 + open * 22;
    },
  };

  // THE LINK STONES: tall rough monoliths, each a single unworked rock.
  // Separate meshes with their own copy of the material, so that one stone
  // can glow when the pointer is over it (main.js).
  const links = [];
  const slabMap = stoneTexture(false);
  for (const link of LINKS) {
    const body = new Mesh(bake(makeMonolithGeometry(link), -link.tall / 2), stone.clone());
    body.material.map = slabMap; // one unbroken face, not brickwork
    body.position.set(link.x, link.base + link.tall / 2 - 0.5, link.z);
    // Turned towards the viewer, leaning a little.
    body.rotation.set(link.lean, Math.atan2(-link.x, 18 - link.z) * 0.7, link.tip, 'YXZ');
    group.add(body);

    // A column of signs runs down the front face.
    const LETTER = 1.0; // width of the column in metres
    const high = LETTER * 3; // the texture is three squares tall
    // The column's middle sits 7% of the stone's height below the stone's middle.
    const upFoot = 0.43 - high / link.tall / 2;
    const upTop = upFoot + high / link.tall;
    const upMid = (upFoot + upTop) / 2;
    // How far forward the front face is at a given height (it leans back
    // as it rises; the same sum as in makeMonolithGeometry).
    const frontZ = (up) => link.deep * 0.5 * (1 - Math.pow(up, 1.6) * 0.4);
    const labelMaterial = new MeshLambertMaterial({
      map: engravedTexture(link.word),
      transparent: true,
      depthWrite: false,
      polygonOffset: true, // draw it "slightly nearer", so it never flickers against the stone
      polygonOffsetFactor: -2,
    });
    const label = new Mesh(new PlaneGeometry(LETTER, high), labelMaterial);
    // Centred on the stone's own centre line at that height, sitting just
    // proud of the face and leaning back with it.
    label.position.set(upMid * upMid * link.skew * 0.6, (upMid - 0.5) * link.tall, frontZ(upMid) + 0.1);
    label.rotation.x = -Math.atan((frontZ(upFoot) - frontZ(upTop)) / high);
    body.add(label);

    body.userData.link = { word: link.word, href: `#${link.word.toLowerCase()}`, material: body.material, label: labelMaterial };
    links.push(body);
  }

  // A monolith is a box cut into a coarse grid and pushed out of true:
  // it narrows towards the top, its peak sits off to one side, its top is
  // a slanted break, and every grid point is nudged. Only the front face
  // is kept flat, so the engraving has somewhere to sit.
  function makeMonolithGeometry(link) {
    const geometry = scaleUv(new BoxGeometry(link.wide, link.tall, link.deep, 2, 3, 1), 0.7, 1.9);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x0 = p.getX(i);
      const y0 = p.getY(i);
      const z0 = p.getZ(i);
      const up = Math.min(Math.max(y0 / link.tall + 0.5, 0), 1); // 0 at the foot, 1 at the top
      const across = x0 / link.wide + 0.5; // 0 left, 1 right
      const front = z0 > link.deep / 2 - 0.01;
      let x = x0 * (1 - Math.pow(up, 1.6) * 0.42) + up * up * link.skew * 0.6;
      let y = y0;
      let z = z0 * (1 - Math.pow(up, 1.6) * 0.4);
      x += (keyed(x0, y0, z0, 0) - 0.5) * 0.2;
      if (up > 0.02 && up < 0.99) y += (keyed(x0, y0, z0, 1) - 0.5) * 0.3;
      z += (keyed(x0, y0, z0, 2) - 0.5) * (front ? 0.06 : 0.2);
      // The top is a slanted break, higher on one side.
      if (up > 0.99) y -= (link.skew > 0 ? 1 - across : across) * 0.4 + keyed(x0, y0, z0, 3) * 0.12;
      p.setXYZ(i, x, y, z);
    }
    return smoothNormals(geometry);
  }

  // Lights need a "normal" at every point: the direction the surface
  // faces there. Giving points that share a place the same averaged normal
  // makes light blend smoothly round the rock instead of stepping from
  // face to face. The outline stays angular; only the shading is soft.
  function smoothNormals(geometry) {
    geometry.computeVertexNormals();
    const p = geometry.attributes.position;
    const n = geometry.attributes.normal;
    const sums = new Map();
    const keyOf = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    for (let i = 0; i < p.count; i++) {
      const key = keyOf(i);
      const sum = sums.get(key) || [0, 0, 0];
      sum[0] += n.getX(i);
      sum[1] += n.getY(i);
      sum[2] += n.getZ(i);
      sums.set(key, sum);
    }
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = sums.get(keyOf(i));
      const length = Math.hypot(x, y, z) || 1;
      n.setXYZ(i, x / length, y / length, z / length);
    }
    return geometry;
  }

  return { group, links, gate };
}

/*
 * elements.js — the element sheet (elements.html).
 *
 * Builds the same pieces as the scene (same modules, same lights) and
 * photographs each one alone, so every element can be judged by itself.
 * One WebGL renderer takes each picture; the result is copied into a
 * plain 2D canvas per tile, because a page can only afford a few live
 * WebGL canvases.
 */
import { Box3, Color, Mesh, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { addFog, SKY_COLOR } from './fog.js';
import { addLights } from './light.js';
import { createGround } from './ground.js';
import { createFerns } from './ferns.js';
import { createTrees } from './trees.js';
import { createRuins } from './ruins.js';
import { createShafts } from './shafts.js';
import { createCrow } from './crow.js';
import { createFawn } from './fawn.js';
import {
  barkTexture, stoneTexture, groundTexture, boughTexture, frondTexture,
  ivyTexture, beamTexture, engravedTexture,
} from './textures.js';

const W = 640;
const H = 480;
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);

// THE WORLD: the real scene, whose parts are switched on and off per tile.
const world = new Scene();
addFog(world);
addLights(world);
const fog = world.fog;
const parts = {
  ground: createGround(),
  ferns: createFerns(),
  trees: createTrees().group,
  shafts: createShafts().group,
};
const ruins = createRuins();
parts.ruins = ruins.group;
for (const part of Object.values(parts)) world.add(part);

// THE STUDIO: an empty scene with the same lights, for single specimens.
const studio = new Scene();
studio.background = new Color(SKY_COLOR);
addLights(studio);

const camera = new PerspectiveCamera(42, W / H, 0.1, 400);

function tile(gridId, name, note, draw) {
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  figure.append(canvas);
  const caption = document.createElement('figcaption');
  caption.innerHTML = `<b>${name}</b><span>${note}</span>`;
  figure.append(caption);
  document.getElementById(gridId).append(figure);
  draw(canvas);
}

function snap(canvas, scene) {
  renderer.render(scene, camera);
  canvas.width = W;
  canvas.height = H;
  canvas.getContext('2d').drawImage(renderer.domElement, 0, 0);
}

// A picture of part of the real scene: which parts show, where the camera
// stands (eye) and what it looks at.
function view(gridId, name, note, show, eye, look, withFog = true) {
  tile(gridId, name, note, (canvas) => {
    for (const [key, part] of Object.entries(parts)) part.visible = show.includes(key);
    for (const link of ruins.links) link.visible = !show.includes('no-links');
    world.fog = withFog ? fog : null;
    camera.position.set(...eye);
    camera.lookAt(...look);
    snap(canvas, world);
  });
}

// A picture of one object alone, framed from its own size.
function specimen(gridId, name, note, object, from = [0.9, 0.35, 1], crop = null) {
  tile(gridId, name, note, (canvas) => {
    studio.add(object);
    const box = new Box3().setFromObject(object);
    const size = box.getSize(new Vector3());
    const centre = box.getCenter(new Vector3());
    // crop: look at a lower slice of a tall object instead of all of it.
    if (crop) { size.y *= crop; centre.y = box.min.y + size.y / 2; }
    const reach = Math.max(size.y, size.x * 1.1, size.z * 1.1) * 1.45;
    const direction = new Vector3(...from).normalize();
    camera.position.copy(centre).addScaledVector(direction, reach);
    camera.lookAt(centre);
    snap(canvas, studio);
    studio.remove(object);
  });
}

// One copy of a shape that the scene stamps out many times.
function one(instanced, scale, tint) {
  const material = instanced.material.clone();
  if (tint) material.color.set(tint);
  const mesh = new Mesh(instanced.geometry, material);
  mesh.scale.set(...scale);
  return mesh;
}

// ---- Models ----
const trunks = parts.trees.getObjectByName('trunks');
const boughs = parts.trees.getObjectByName('boughs');
const tree = one(trunks, [0.5, 28, 0.5]);
const crown = one(boughs, [4.4, 28, 4.4]);
tree.add(crown);
crown.scale.set(4.4 / 0.5, 1, 4.4 / 0.5); // undo the trunk's narrow scale for the crown
specimen('models', 'Conifer', 'Seven-sided trunk, nine tiers of flat bough cards. 170 in the scene.', tree, [-0.5, 0.05, 1]);
specimen('models', 'Conifer, lower trunk and boughs', 'Close view of the bark and the bough cards.', (() => {
  const t = one(trunks, [0.5, 28, 0.5]);
  const c = one(boughs, [4.4 / 0.5, 1, 4.4 / 0.5]);
  t.add(c);
  return t;
})(), [-0.5, 0.1, 1], 0.16);
specimen('models', 'Fern', 'Eight bent fronds, each a strip of three flat pieces. 520 in the scene.', one(parts.ferns, [1.4, 1.4, 1.4], 0x7f8f66), [1, 0.7, 1]);

function stone(index, hovered) {
  const copy = ruins.links[index].clone();
  copy.position.set(0, 0, 0);
  copy.rotation.set(0, 0, 0);
  if (hovered) {
    copy.material = copy.material.clone();
    copy.material.emissive.set(0x1c2218);
    copy.children[0].material = copy.children[0].material.clone();
    copy.children[0].material.emissive.set(0x9aa088);
  }
  return copy;
}
specimen('models', 'Link stone, front', 'One rough standing stone per link, with a column of signs cut into the flat face.', stone(1, false), [0.25, 0.1, 1]);
specimen('models', 'Link stone, pointer over it', 'The signs light up; the caption gives the plain word.', stone(1, true), [0.25, 0.1, 1]);
specimen('models', 'Link stone, side and back', 'The other faces are left rough.', stone(2, false), [-1, 0.15, -0.5]);
const perched = createCrow(ruins.links);
perched.group.position.set(0, 0, 0);
perched.group.rotation.set(0, 0, 0);
specimen('models', 'Crow, perched', 'Sits on a stone top and looks about.', perched.group, [1, 0.25, 0.8]);
const flying = createCrow(ruins.links);
flying.group.position.set(0, 0, 0);
flying.group.rotation.set(0, 0, 0);
flying.pose('flying', 2.95);
specimen('models', 'Crow, flying', 'Flies to whichever stone the pointer was last on.', flying.group, [0.8, 0.9, 0.9]);
// A fawn standing at the centre of the studio, facing +z.
function standingFawn() {
  const fawn = createFawn([]).group;
  fawn.position.set(0, 0, 0);
  fawn.rotation.set(0, 0, 0);
  return fawn;
}
specimen('models', 'Fawn, side', 'Wanders round the ruin and among the trees, stopping to graze and look.', standingFawn(), [1, 0.1, 0.12]);
specimen('models', 'Fawn, three-quarter', 'Flat-faced low-poly body, limbs joined to it as one skin, small pale spots.', standingFawn(), [0.8, 0.25, 1]);
specimen('models', 'Fawn, from the front', 'Narrow deep chest, wide-set ears.', standingFawn(), [0.05, 0.1, 1]);
view('models', 'The four link stones together', 'Work, Projects, About, Contact, as they stand in front of the ruin.', ['ground', 'ruins'], [0, 7, 21], [0, 3, 4], false);

// ---- Ruin ----
view('ruin', 'Whole ruin', 'Platform, tower stump, four pillars, a little rubble, ivy. No link stones.', ['ground', 'ruins', 'no-links'], [0, 12, 19], [0, 1.5, -1], false);
view('ruin', 'Tower stump', 'Round tower snapped off above its ledge, hung with ivy.', ['ground', 'ruins', 'no-links'], [5.5, 5.5, 5], [0, 3.2, -2.6], false);
view('ruin', 'Paving', 'Rings of slabs, some missing, moss tinted into the upward faces.', ['ground', 'ruins', 'no-links'], [0.5, 7.5, 6.5], [0, 0.85, 1.2], false);
view('ruin', 'Pillars and rubble behind', 'Standing, snapped and fallen pillars at the back of the platform.', ['ground', 'ruins', 'no-links'], [-11, 6, -1], [3, 1.5, -8], false);
view('ruin', 'Ivy', 'Flat hanging cards with a painted leaf picture.', ['ground', 'ruins', 'no-links'], [4.4, 3.4, -1.2], [0, 3.0, -2.6], false);

// ---- Ground, light, fog ----
view('world', 'Ground alone', 'One flat square with a single repeated texture.', ['ground'], [0, 9.5, 18], [0, 0, 6], false);
view('world', 'Ground with ferns', 'As seen from the scene camera.', ['ground', 'ferns'], [0, 9.5, 18], [0, 0, 6], false);
view('world', 'Ferns, close', 'From just above them.', ['ground', 'ferns'], [2, 2.8, 14.5], [0, 0.2, 10.5], false);
view('world', 'Light shafts', 'Seven see-through glowing sheets leaning the same way.', ['ground', 'trees', 'shafts'], [0, 9.5, 18], [0, 8, 0], true);
view('world', 'Forest without fog', 'Trees and ground only, fog switched off.', ['ground', 'trees'], [0, 9.5, 18], [0, 5, 0], false);
view('world', 'Forest with fog', 'The same view with the fog on. The fog hides the far edge of the world.', ['ground', 'trees'], [0, 9.5, 18], [0, 5, 0], true);
view('world', 'Everything together', 'All elements, before the final glow and vignette.', ['ground', 'ferns', 'trees', 'ruins', 'shafts'], [0, 9.5, 18], [0, 1.4, 0], true);

// ---- Textures ----
function swatchOf(name, note, texture, dark) {
  tile('textures', name, note, (canvas) => {
    const image = texture.image;
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = dark ? '#0d100c' : '#59614f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);
    canvas.style.imageRendering = 'pixelated';
  });
}
swatchOf('Ground', `${groundTexture().image.width} px`, groundTexture());
swatchOf('Stone blocks', 'ruin walls and paving', stoneTexture());
swatchOf('Plain rock', 'link stones', stoneTexture(false));
swatchOf('Bark', 'tree trunks', barkTexture());
swatchOf('Bough', 'conifer branch card', boughTexture());
swatchOf('Fern frond', 'one frond', frondTexture());
swatchOf('Ivy', 'hanging card', ivyTexture());
swatchOf('Light shaft', 'glow sheet', beamTexture(), true);
swatchOf('Engraving', 'one link sign and three script signs', engravedTexture('Work'));

// ---- Colours ----
const COLOURS = [
  ['#b1bdb9', 'Fog and sky'], ['#fff4dc', 'Sunlight'], ['#d2d3c4', 'Stone'], ['#66783f', 'Moss on stone'],
  ['#596070', 'Shade on stone'], ['#9aa474', 'Ground, lit'], ['#5f6d45', 'Ground, mossy'], ['#7d7458', 'Ground, worn'],
  ['#2a3230', 'Ground under trees'], ['#6a6352', 'Bark'], ['#2c3424', 'Trunk foot'], ['#4f5c40', 'Boughs'],
  ['#7f8f66', 'Fern, lit'], ['#2f3b27', 'Fern, shaded'], 
];
for (const [hex, name] of COLOURS) {
  const figure = document.createElement('figure');
  figure.innerHTML = `<div class="swatch" style="background:${hex}"></div><figcaption><b>${name}</b><span>${hex}</span></figcaption>`;
  document.getElementById('palette').append(figure);
}

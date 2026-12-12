/*
 * main.js — the starting point that wires every layer together.
 *
 * THE THREE THINGS EVERY three.js PAGE NEEDS
 * - A "renderer": the part that talks to the graphics card (through WebGL,
 *   the browser's 3D drawing system) and paints pixels into a <canvas>.
 * - A "scene": the container that holds everything that exists in the 3D
 *   world: meshes (drawable 3D objects, explained in ground.js), lights,
 *   and fog (distance haze, explained in fog.js).
 * - A "camera": the point of view the scene is drawn from.
 *
 * THE ANIMATION LOOP
 * A 3D page is redrawn many times a second, like a flip-book. Each redraw
 * is a "frame". The loop below runs once per frame: it asks how much time
 * has passed, moves the camera a little, and draws the picture again.
 *
 * LINKS
 * The standing stones are the site's menu. To know which stone the pointer
 * is over, a "raycaster" fires an invisible line from the camera through
 * the pointer's position and reports the nearest stone it hits. That stone
 * glows, a caption names it, and a click follows its link.
 * A finger cannot hover, so on a touch screen the first tap on a stone does
 * what hovering does (glow, caption, crow) and a second tap follows the link.
 * Pressing and holding only ever shows the name.
 *
 * Each layer lives in its own file. After this one, read them in this order:
 *   ground.js -> ferns.js -> trees.js -> textures.js ->
 *   ruins.js -> light.js -> shafts.js -> fog.js -> camera.js -> post.js
 */

import { Raycaster, Scene, Timer, Vector2, Vector3, WebGLRenderer } from 'three';
import { createGround } from './ground.js';
import { createFerns } from './ferns.js';
import { createTrees } from './trees.js';
import { createRuins } from './ruins.js';
import { createShafts } from './shafts.js';
import { addLights } from './light.js';
import { addFog } from './fog.js';
import { createCamera } from './camera.js';
import { createPost } from './post.js';
import { createCrow } from './crow.js';
import { createFawn } from './fawn.js';
import { createPages } from './pages.js';
import { createDungeon } from './dungeon.js';
import { createSound } from './sound.js';
import { keepTextures } from './keep.js';

const canvas = document.getElementById('view');
// For tuning on a phone: ?below=80 in the address sets how far (in pixels)
// the scene runs past the foot of the screen (index.html). To be removed
// once the right amount is known.
const below = new URLSearchParams(window.location.search).get('below');
if (/^\d{1,3}$/.test(below)) document.documentElement.style.setProperty('--below', `${below}px`);
const caption = document.getElementById('caption');

// antialias smooths jagged edges; we want them rough, so it stays off.
const renderer = new WebGLRenderer({ canvas, antialias: false });
// Count triangles and draw calls over the whole frame (both steps in
// post.js), not just the last step. See forestInfo at the bottom.
renderer.info.autoReset = false;

const scene = new Scene();
addFog(scene);
addLights(scene);
scene.add(createGround());
scene.add(createFerns());
const trees = createTrees();
scene.add(trees.group);
const ruins = createRuins();
scene.add(ruins.group);
const shafts = createShafts();
scene.add(shafts.group);
const crow = createCrow(ruins.links);
scene.add(crow.group);
// The fawn must walk round the link stones and the tree trunks.
const fawn = createFawn([
  ...ruins.links.map((stone) => [stone.position.x, stone.position.z, 1.5]),
  ...trees.spots.map(([x, z, girth]) => [x, z, girth + 0.5]),
]);
scene.add(fawn.group);

const rig = createCamera();
const post = createPost(renderer);
const dungeon = createDungeon(); // the rooms behind the gate: a second scene
// Spare copies of the painted textures, in case the graphics card loses them (keep.js).
keepTextures(canvas, [scene, dungeon.scene]);

const TALLER = 1.8;
function resize() {
  // The size of the picture on the page: the one measure used for the lens,
  // the drawing and (in stoneAt) the pointer.
  const width = canvas.clientWidth || window.innerWidth;
  const height = canvas.clientHeight || window.innerHeight;
  const upright = rig.resize(width, height); // 0 on a wide screen, 1 on a phone held upright
  dungeon.resize(width, height);
  post.resize(width, height); // this sets the canvas's own size too (see post.js)
  // A phone held upright shows far more of what is overhead. The trees are
  // stretched taller there (up to TALLER times), so their tops stay out of
  // the picture as they do on a wide screen.
  trees.group.scale.y = 1 + upright * (TALLER - 1);
}
window.addEventListener('resize', resize);
resize();

// If the visitor asked for reduced motion, the grain and shafts are frozen too.
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// LINKS: which stone is under the pointer?
const raycaster = new Raycaster();
const pointer = new Vector2(2, 2); // starts off screen
let hovered = null;

function setHovered(stone) {
  if (stone === hovered) return;
  if (hovered) {
    hovered.userData.link.material.emissive.setHex(0x000000);
    hovered.userData.link.label.emissive.setHex(0x000000);
  }
  hovered = stone;
  if (hovered) {
    // "emissive" is light a surface gives off by itself, on top of what
    // the lamps give it.
    hovered.userData.link.material.emissive.setHex(0x1c2218);
    hovered.userData.link.label.emissive.setHex(0x9aa088); // the cut signs catch the light
    caption.textContent = hovered.userData.link.word;
    crow.flyTo(hovered, reducedMotion.matches); // the crow follows your pointer from stone to stone
  }
  caption.classList.toggle('on', Boolean(hovered));
  canvas.style.cursor = hovered ? 'pointer' : 'default';
}

function stoneAt(event) {
  // The raycaster wants -1..1 with +y up; the browser gives pixels, +y down.
  const box = canvas.getBoundingClientRect();
  pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
  raycaster.setFromCamera(pointer, rig.camera);
  const hit = raycaster.intersectObjects(ruins.links, false)[0];
  return hit ? hit.object : null;
}
window.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch') return;
  arm(null); // a mouse has taken over from the finger
  setHovered(inside ? null : stoneAt(event));
});

// CHOOSING A STONE: press on it and let go on it. A mouse goes in at once.
// A finger's first tap only names the stone; a second tap on it goes in.
// Both come through these two listeners, so nothing can follow a link twice.
const HOLD_MS = 450; // a finger held longer than this only shows the name
let armed = null; // the stone named by the last tap of a finger
let pressed = null; // the stone the press began on
let pressedBy = null; // which finger or mouse began it (the browser numbers each one)
let pressedAt = 0;
function arm(stone) {
  armed = stone;
  caption.classList.toggle('armed', Boolean(stone)); // adds "tap again to enter" (index.html)
}
canvas.addEventListener('pointerdown', (event) => {
  // Only the first finger down, or the mouse's main button (button 0), can choose.
  if (!event.isPrimary) return;
  pressed = null;
  if (inside || event.button !== 0) return;
  pressed = stoneAt(event);
  pressedBy = event.pointerId;
  pressedAt = performance.now();
  if (event.pointerType !== 'touch') return;
  if (pressed !== armed) arm(null);
  setHovered(pressed);
});
canvas.addEventListener('pointerup', (event) => {
  if (event.pointerId !== pressedBy || event.button !== 0) return;
  const stone = pressed;
  pressed = null;
  if (inside || !stone) return;
  const touch = event.pointerType === 'touch';
  if (stoneAt(event) !== stone) {
    if (!touch) return;
    // The finger slid off the stone before lifting: put its light out.
    arm(null);
    setHovered(null);
    return;
  }
  const held = performance.now() - pressedAt > HOLD_MS;
  if (!touch || (stone === armed && !held)) window.location.hash = stone.userData.link.href;
  else arm(stone);
});
// The browser took the press away (a system gesture, say): forget it.
canvas.addEventListener('pointercancel', (event) => {
  if (event.pointerId !== pressedBy) return;
  pressed = null;
  if (event.pointerType !== 'touch') return;
  arm(null); // no lift of the finger will come to put the stone's light out
  setHovered(null);
});
// Holding a finger down must not open the browser's own menu over the scene.
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

// THE GATE: choosing a stone lights the signs on the ruin's doorway, sinks
// its door into the floor, and then opens the section pages (pages.js), laid over the dungeon (dungeon.js).
// The address bar is the one place that says where you are: a click only
// changes the part after the #, and everything else follows from that. So
// the browser's Back button, Escape and a link straight to "#about" all work.
const pages = createPages(() => {
  window.location.hash = '';
});
const ENTER_SECONDS = 2.8; // from the click to standing in the doorway
const LEAVE_SECONDS = 1.2;
let inside = null; // the section chosen: 'work', 'projects', 'about', 'contact', or null in the forest
let travel = 0; // 0 = in the forest, 1 = through the door
// Leaving the dungeon, the forest is picked up this far into the journey:
// the gate's signs alight, the camera back at its usual place.
const AT_REST = 0.3;

function route(instantly) {
  const key = window.location.hash.slice(1).toLowerCase();
  inside = pages.has(key) ? key : null;
  if (inside) {
    setHovered(null);
    arm(null);
  }
  const jump = instantly || reducedMotion.matches;
  if (jump) travel = inside ? 1 : 0;
  // Already below: walk to the new page's room. Still outside: be standing in it on arrival.
  if (inside) dungeon.goTo(inside, jump || travel < 1);
  if (inside && travel === 1) pages.show(inside, jump);
  if (!inside) {
    if (travel === 1) {
      travel = AT_REST; // come out standing before the gate, its signs still alight
      pages.blink(); // a sheet of light hides the step from dungeon to forest
    }
    pages.hide(jump);
  }
}
window.addEventListener('hashchange', () => route(false));
route(true);

// How far along a stretch of the journey we are, eased at both ends.
function stretch(from, to) {
  const shown = inside && travel === 1 ? AT_REST : travel;
  const t = Math.min(Math.max((shown - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
}

// SOUND: wind in the forest, a hum in the dungeon, the crow's caw (sound.js).
// It starts off, because browsers only allow sound after a click or a key.
const sound = createSound();
const soundButton = document.getElementById('sound');
function setSound(on) {
  sound.set(on);
  soundButton.textContent = `sound: ${on ? 'on' : 'off'}`;
  soundButton.setAttribute('aria-pressed', on);
}
// If it was on last visit it comes back on at the first click or key press
// (a page may not start sound by itself). Until then the button already
// reads "on", so pressing the button or M in that time means "off".
let waiting = sound.remembered;
function toggleSound() {
  setSound(waiting ? false : !sound.isOn());
  waiting = false;
}
soundButton.addEventListener('click', toggleSound);
window.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 'm' && !event.ctrlKey && !event.metaKey && !event.altKey) toggleSound();
});
if (waiting) {
  soundButton.textContent = 'sound: on (click anywhere)';
  const wake = (event) => {
    if (event.target === soundButton || event.key?.toLowerCase() === 'm') return; // toggleSound deals with these
    window.removeEventListener('pointerdown', wake);
    window.removeEventListener('keydown', wake);
    if (!waiting) return; // already switched by hand
    waiting = false;
    setSound(true);
  };
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
}
const crowWas = new Vector3(); // where the crow was last frame
let crowStill = true;
let nextCall = 20; // seconds until the crow next calls from its perch
let wingbeat = -1; // the crow's wingbeat last frame (-1 = not flying)

// Timer measures the time between frames. connect() makes it pause while
// the browser tab is hidden, so nothing jumps when you return.
const timer = new Timer();
timer.connect(document);

renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  const delta = Math.min(timer.getDelta(), 0.1); // never step more than 0.1 s
  renderer.info.reset();
  const elapsed = reducedMotion.matches ? 0 : timer.getElapsed();
  // Walk the journey towards the gate, or back out of it.
  if (inside && travel < 1) {
    travel = Math.min(1, travel + delta / ENTER_SECONDS);
    pages.light(travel === 1 ? 1 : stretch(0.72, 0.97)); // the door's light fills the screen
    if (travel === 1) pages.show(inside);
  } else if (!inside && travel > 0) {
    travel = Math.max(0, travel - delta / LEAVE_SECONDS);
    if (!pages.isOpen()) pages.light(stretch(0.72, 0.97)); // turned back before the door
  }
  ruins.gate.set(stretch(0, 0.3), stretch(0.2, 0.7)); // signs light first, then the door sinks
  rig.setPush(stretch(0.3, 1));

  sound.setBelow(inside && travel === 1 ? 1 : 0);
  if (inside && travel === 1) {
    // Below ground: draw the dungeon, and leave the forest alone until you return.
    dungeon.update(reducedMotion.matches ? 0 : delta, elapsed);
    post.render(dungeon.scene, dungeon.camera, elapsed);
    return;
  }

  rig.update(delta);
  shafts.update(elapsed);
  crow.update(elapsed, delta);
  // The crow calls as it leaves a perch, and now and then while it sits.
  const still = crow.group.position.distanceTo(crowWas) < 0.005;
  crowWas.copy(crow.group.position);
  nextCall -= delta;
  if ((crowStill && !still) || nextCall < 0) {
    sound.caw(nextCall < 0 ? 0.6 : 1);
    nextCall = 25 + Math.random() * 40;
  }
  crowStill = still;
  // Each downstroke of its wings is a soft puff, the first ones strongest.
  const beatNow = crow.wingbeat();
  if (beatNow !== wingbeat && beatNow >= 0) sound.flap(beatNow < 2 ? 1 : 0.7);
  wingbeat = beatNow;
  if (!reducedMotion.matches) fawn.update(delta);
  post.render(scene, rig.camera, elapsed);
});

// F switches the soft 448-line picture on and off.
const hint = document.getElementById('hint');
const noKeys = window.matchMedia('(hover: none)'); // a phone or tablet: no keyboard to press F or M on
function showSoft() {
  hint.textContent = noKeys.matches ? 'tap a stone' : `F: 480-line picture ${post.isSoft() ? 'on' : 'off'} · M: sound`;
}
window.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'f') return;
  post.setSoft(!post.isSoft());
  showSoft();
});
showSoft();

// For checking the cost in the browser console: window.forestInfo() gives
// the triangles and draw calls of the last frame.
window.forestInfo = () => ({ ...renderer.info.render });
// Triangles in each named part of the scene (one copy of each repeated shape).
window.forestParts = () => {
  const count = (object) => {
    let triangles = 0;
    object.traverse((child) => {
      if (!child.isMesh) return;
      const g = child.geometry;
      triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    return triangles;
  };
  return { ruinAndStones: count(ruins.group), crow: count(crow.group), fawn: count(fawn.group) };
};
// Where each link stone is on screen, in pixels (for checking taps and the framing).
window.forestStones = () =>
  ruins.links.map((stone) => {
    const at = stone.position.clone().project(rig.camera);
    return { word: stone.userData.link.word, x: Math.round(((at.x + 1) / 2) * canvas.clientWidth), y: Math.round(((1 - at.y) / 2) * canvas.clientHeight) };
  });
// For checking the gate: how far through the journey we are (0 forest, 1 inside).
window.forestTravel = () => ({ inside, travel });
// Is anything sounding? Gives the loudest value heard in a short listen.
window.forestSound = () => sound.level();
window.forestCaw = () => sound.caw();
window.forestFlap = () => sound.flap();

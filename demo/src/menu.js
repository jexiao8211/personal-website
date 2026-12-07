/*
 * menu.js — the old-console menu behind the gate.
 *
 * WHAT IT IS
 * The site's pages, drawn like the pause menu of a late-1990s console
 * game. Four panels (Work, Projects, About, Contact) sit like the inside
 * walls of a box; turning the box brings the next one round. A cursor
 * picks an entry and a plate along the bottom says what it is.
 *
 * HOW IT WORKS
 * - Everything is painted on a canvas only 320 x 240 pixels in size, then
 *   stretched over the window. The stretch smears the picture the way an
 *   old television did. That smallness is the whole look.
 * - It is redrawn 20 times a second, not 60: old menus were not smooth.
 * - The wall behind is the scene's own stone texture shrunk to 32 x 32,
 *   and each panel's sign is the stone's glyph shrunk to 16 x 16.
 * - A canvas is only a picture, so a hidden line of real text beside it
 *   says which panel and entry are chosen, for screen readers.
 * - main.js decides when to show and hide it (the gate opening).
 *
 * The entries below are placeholders until the real content is written.
 */

import './menu.css';
import { engravedTexture, stoneTexture } from './textures.js';

const W = 320;
const H = 240;
const FRAME_MS = 50; // 20 pictures a second
const TURN_STEPS = 7; // pictures a turn of the box takes

const FACES = [
  { key: 'work', name: 'Work', tint: [70, 84, 112], rows: [
    ['Placeholder project one', 'What it is and what it does, in a line or two.'],
    ['Placeholder project two', 'What it is and what it does, in a line or two.'],
    ['Placeholder project three', 'What it is and what it does, in a line or two.'],
    ['Placeholder project four', 'What it is and what it does, in a line or two.'],
  ] },
  { key: 'projects', name: 'Projects', tint: [112, 66, 60], rows: [
    ['Placeholder essay one', 'A sentence that says what the piece is about.'],
    ['Placeholder essay two', 'A sentence that says what the piece is about.'],
    ['Placeholder essay three', 'A sentence that says what the piece is about.'],
  ] },
  { key: 'about', name: 'About', tint: [62, 100, 76], rows: [
    ['Who', 'Placeholder: who you are and what you do.'],
    ['Now', 'Placeholder: what you are working on.'],
    ['Before', 'Placeholder: where you have been.'],
  ] },
  { key: 'contact', name: 'Contact', tint: [116, 98, 52], rows: [
    ['Email', 'Placeholder: address goes here.'],
    ['Elsewhere', 'Placeholder: links to other places.'],
  ] },
];

const SMALL = '8px Verdana, Geneva, sans-serif';
const BODY = '9px Verdana, Geneva, sans-serif';
const BOLD = 'bold 10px Verdana, Geneva, sans-serif';
const rgba = ([r, g, b], a, k = 1) => `rgba(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)},${a})`;

export function createMenu(onLeave) {
  const root = document.createElement('section');
  root.id = 'menu';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Menu');
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  const spoken = document.createElement('p'); // read aloud, not seen
  spoken.className = 'spoken';
  spoken.setAttribute('aria-live', 'polite');
  root.append(canvas, spoken);
  document.body.append(root);
  const ctx = canvas.getContext('2d');

  // A 32 x 32 copy of the scene's stone: few, fat pixels.
  const small = document.createElement('canvas');
  small.width = small.height = 32;
  small.getContext('2d').drawImage(stoneTexture().image, 0, 0, 32, 32);
  const wall = ctx.createPattern(small, 'repeat');
  for (const face of FACES) {
    face.sign = document.createElement('canvas');
    face.sign.width = face.sign.height = 16;
    face.sign.getContext('2d').drawImage(engravedTexture(face.name).image, 0, 0, 128, 128, 0, 0, 16, 16);
  }

  // face: which panel faces you. row: the chosen entry. reading: true
  // while an entry is open. turning: a turn of the box in progress.
  const state = { face: 0, row: 0, reading: false, turning: null, tick: 0 };
  let timer = 0;

  // A raised (or sunk) plate: lit edge on top and left, dark edge below.
  function plate(x, y, w, h, fill, sunk = false) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = sunk ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.35)';
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y, 1, h);
    ctx.fillStyle = sunk ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.6)';
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x + w - 1, y, 1, h);
  }
  // Words with a hard black shadow one pixel down and right.
  function text(string, x, y, color, font = BOLD, align = 'left') {
    ctx.font = font;
    ctx.textAlign = align;
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillText(string, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(string, x, y);
  }
  // Break a sentence into lines no wider than "wide" pixels.
  function wrap(string, wide, font) {
    ctx.font = font;
    const lines = [''];
    for (const word of string.split(' ')) {
      const longer = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (ctx.measureText(longer).width <= wide) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    return lines;
  }

  // One panel, drawn around x = 0. chosen: the row under the cursor, or -1.
  function drawFace(face, chosen, reading) {
    plate(-128, 40, 256, 142, rgba(face.tint, 0.86));
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; // a faint grid, like a tiled background
    for (let x = -112; x < 128; x += 16) ctx.fillRect(x, 41, 1, 140);
    for (let y = 56; y < 182; y += 16) ctx.fillRect(-127, y, 254, 1);
    ctx.strokeStyle = '#000';
    ctx.strokeRect(-128.5, 39.5, 257, 143);

    // Name plate, standing proud of the panel's top edge.
    plate(-56, 28, 112, 22, rgba(face.tint, 1, 0.55));
    ctx.drawImage(face.sign, -50, 31);
    text(face.name.toUpperCase(), 6, 43, '#f2e27a', 'bold 11px Verdana, Geneva, sans-serif', 'center');

    if (reading) {
      // An open entry: its name, a rule, and what it says.
      const [name, words] = face.rows[chosen];
      plate(-114, 60, 228, 108, 'rgba(0,0,0,0.38)', true);
      text(name, -104, 78, '#f2e27a');
      ctx.fillStyle = rgba(face.tint, 1, 1.5);
      ctx.fillRect(-104, 84, 208, 1);
      wrap(words, 204, BODY).forEach((line, i) => text(line, -104, 100 + i * 13, '#e8ecdf', BODY));
      return;
    }

    face.rows.forEach(([name], i) => {
      const y = 62 + i * 26;
      plate(-114, y, 228, 20, 'rgba(0,0,0,0.38)', true);
      ctx.fillStyle = i === chosen ? '#fff' : rgba(face.tint, 1, 1.5);
      ctx.fillRect(-106, y + 8, 4, 4);
      text(name, -96, y + 14, i === chosen ? '#ffffff' : '#c9cfd6');
    });
    if (chosen >= 0) {
      // The cursor: a box that breathes in and out.
      const beat = Math.floor(state.tick / 4) % 2;
      ctx.strokeStyle = beat ? '#ffffff' : '#7fd8ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(-116 - beat, 60 + chosen * 26 - beat, 232 + beat * 2, 24 + beat * 2);
      ctx.lineWidth = 1;
    }
  }

  function draw() {
    state.tick++;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);
    const shade = ctx.createRadialGradient(160, 110, 40, 160, 120, 210);
    shade.addColorStop(0, 'rgba(6,8,7,0.5)');
    shade.addColorStop(1, 'rgba(0,0,0,0.92)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);

    // One panel faces you. During a turn the old one swings away to one
    // side and narrows while the new one swings in from the other.
    const turn = state.turning;
    let showing = [[state.face, 0, state.row]];
    if (turn) {
      const k = turn.step / TURN_STEPS;
      showing = [[turn.from, -turn.way * k, -1], [turn.to, turn.way * (1 - k), -1]];
    }
    for (const [index, swing, chosen] of showing) {
      ctx.save();
      ctx.translate(160 + swing * 200, Math.abs(swing) * 6);
      ctx.scale(Math.cos(swing * Math.PI * 0.5), 1);
      ctx.globalAlpha = 1 - Math.abs(swing) * 0.5;
      drawFace(FACES[index], chosen, state.reading && !turn);
      ctx.restore();
    }

    if (!turn) {
      // Which panels are next door, with arrows that blink.
      if (!state.reading) {
        ctx.fillStyle = Math.floor(state.tick / 6) % 2 ? '#f2e27a' : '#b89c3c';
        ctx.beginPath(); ctx.moveTo(6, 112); ctx.lineTo(16, 104); ctx.lineTo(16, 120); ctx.fill();
        ctx.beginPath(); ctx.moveTo(314, 112); ctx.lineTo(304, 104); ctx.lineTo(304, 120); ctx.fill();
        text(`to ${FACES[(state.face + FACES.length - 1) % FACES.length].name}`, 4, 134, '#c9cfd6', SMALL);
        text(`to ${FACES[(state.face + 1) % FACES.length].name}`, 316, 134, '#c9cfd6', SMALL, 'right');
      }
      // The plate along the bottom says what the chosen entry is.
      plate(32, 190, 256, 30, 'rgba(12,16,22,0.88)');
      const line = state.reading ? 'Placeholder text. The real entry will open here.' : FACES[state.face].rows[state.row][1];
      text(wrap(line, 240, BODY)[0], 40, 208, '#e8ecdf', BODY);
    }

    // Key hints: coloured studs, like the buttons printed on old menus.
    const stud = (x, color, key, label) => {
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x + 1, 231, 5, 0, 7); ctx.fill();
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, 230, 5, 0, 7); ctx.fill();
      text(key, x, 233, '#fff', 'bold 7px Verdana, Geneva, sans-serif', 'center');
      text(label, x + 9, 233, '#c9cfd6', SMALL);
    };
    if (!state.reading) stud(40, '#3c7ad0', 'A', 'open');
    stud(state.reading ? 40 : 96, '#3f9a52', 'B', state.reading ? 'back' : 'forest');
    if (!state.reading) text('← → turn    ↑ ↓ choose', 288, 233, '#8f968c', SMALL, 'right');

    if (turn && ++turn.step > TURN_STEPS) {
      state.face = turn.to;
      state.row = 0;
      state.turning = null;
      settle();
    }
  }

  // After any change: put the panel's name in the address bar (without
  // adding a step to the Back button) and say the choice aloud.
  function settle() {
    const face = FACES[state.face];
    window.history.replaceState(null, '', `#${face.key}`);
    const [name, words] = face.rows[state.row];
    spoken.textContent = `${face.name}. ${name}. ${words}`;
  }

  function turnBy(way) {
    if (state.turning || state.reading) return;
    state.turning = { from: state.face, to: (state.face + way + FACES.length) % FACES.length, way, step: 0 };
  }
  function chooseBy(step) {
    if (state.turning || state.reading) return;
    const count = FACES[state.face].rows.length;
    state.row = (state.row + step + count) % count;
    settle();
  }
  function open() {
    if (!state.turning) state.reading = true;
  }
  function back() {
    if (state.reading) state.reading = false;
    else onLeave();
  }

  const isOpen = () => root.classList.contains('open');
  window.addEventListener('keydown', (event) => {
    if (!isOpen() || event.ctrlKey || event.metaKey || event.altKey) return; // leave the browser's own shortcuts alone
    const moves = {
      ArrowLeft: () => turnBy(-1), ArrowRight: () => turnBy(1), ArrowUp: () => chooseBy(-1), ArrowDown: () => chooseBy(1),
      Enter: open, ' ': open, a: open, A: open, Escape: back, Backspace: back, b: back, B: back,
    };
    if (!moves[event.key]) return;
    event.preventDefault();
    moves[event.key]();
  });
  canvas.addEventListener('click', (event) => {
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W;
    const y = ((event.clientY - box.top) / box.height) * H;
    if (y > 222) return x < 150 && (x > 80 || state.reading) ? back() : open(); // the studs
    if (state.reading) return back();
    if (x < 40) return turnBy(-1);
    if (x > 280) return turnBy(1);
    const row = Math.floor((y - 62) / 26);
    if (row < 0 || row >= FACES[state.face].rows.length) return undefined;
    if (row === state.row) return open(); // a second click on the chosen row opens it
    state.row = row;
    return settle();
  });

  // key: 'work', 'projects', 'about' or 'contact'. instantly: no fade.
  function show(key, instantly = false) {
    const index = FACES.findIndex((face) => face.key === key);
    if (index < 0) return;
    Object.assign(state, { face: index, row: 0, reading: false, turning: null });
    settle();
    root.classList.toggle('instant', instantly);
    root.classList.add('open');
    canvas.focus({ preventScroll: true });
    clearInterval(timer);
    timer = setInterval(draw, FRAME_MS);
    draw();
  }
  function hide(instantly = false) {
    root.classList.toggle('instant', instantly);
    root.classList.remove('open');
    clearInterval(timer);
  }

  return { show, hide, has: (key) => FACES.some((face) => face.key === key), isOpen };
}

/*
 * pages.js — the section pages behind the gate.
 *
 * WHAT IT IS
 * Work, Projects, About and Contact as an ordinary web page: real text that
 * scrolls, a bar of links along the top. It is laid over the dungeon
 * (dungeon.js), which main.js draws behind it.
 *
 * HOW IT WORKS
 * - The bar is the ruin's own stone texture, and each link carries the
 *   sign cut into that section's standing stone.
 * - The links only change the part of the address after the #. main.js
 *   watches the address and calls show() and hide() here.
 * - As the camera nears the open door, main.js turns up a sheet of the
 *   gate's pale light (light()). Once it covers the screen the page is
 *   shown and the light fades, so the camera can step back unseen.
 *
 * The words themselves live in content.js, so they can be changed without
 * touching anything here.
 */

import './pages.css';
import { engravedTexture, stoneTexture } from './textures.js';
import { NAME, SECTIONS } from './content.js';

// A small helper: make an element, give it a class and some text.
function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

// Text with its addresses made clickable, and **words** in bold: an email opens a new mail, and
// github.com or linkedin.com addresses open in a new tab. Built from DOM
// nodes, never innerHTML, so the words are always shown as plain text.
const ADDRESS = /([\w.+-]+@[\w-]+\.[\w.-]+|\b(?:github|linkedin|x)\.com\/[\w./-]*[\w/])/g;
function linked(tag, className, text) {
  const element = make(tag, className);
  // **words** are bold: every other piece between the stars.
  text.split('**').forEach((piece, index) => {
    if (index % 2) element.append(addresses(make('strong'), piece));
    else addresses(element, piece);
  });
  return element;
}
function addresses(element, text) {
  let last = 0;
  for (const match of text.matchAll(ADDRESS)) {
    element.append(text.slice(last, match.index));
    const address = match[0];
    const link = make('a', '', address);
    if (address.includes('@')) {
      link.href = `mailto:${address}`;
    } else {
      link.href = `https://${address}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    element.append(link);
    last = match.index + address.length;
  }
  element.append(text.slice(last));
  return element;
}

export function createPages(onLeave) {
  const root = make('section');
  root.id = 'pages';
  root.setAttribute('aria-label', 'Pages');

  const bar = make('nav');
  // The bar's stone is shrunk to 48 pixels and stretched back up, so it is
  // as soft as the textures in the scene behind it.
  const soft = make('canvas');
  soft.width = soft.height = 48;
  soft.getContext('2d').drawImage(stoneTexture().image, 0, 0, 48, 48);
  bar.style.backgroundImage = `url(${soft.toDataURL()})`;
  bar.append(make('span', 'name', NAME));
  const links = {};
  for (const section of SECTIONS) {
    const link = make('a');
    link.href = `#${section.key}`;
    const sign = make('canvas'); // the stone's sign, a little soft like the scene
    sign.width = sign.height = 40;
    sign.getContext('2d').drawImage(engravedTexture(section.name).image, 0, 0, 128, 128, 0, 0, 40, 40);
    link.append(sign, section.name);
    links[section.key] = link;
    bar.append(link);
  }
  const out = make('a', 'out', '← escape');
  out.href = '#';
  out.addEventListener('click', (event) => {
    event.preventDefault();
    onLeave();
  });
  bar.append(out);

  const main = make('main');
  root.append(bar, main);
  const flash = make('div'); // the gate's light, over everything
  flash.id = 'gate-light';
  // While it gives no light it is taken off the page altogether. A phone's
  // browser colours the strips above and below the page from any full-screen
  // layer it finds, even one that cannot be seen, and this one is pale.
  // setLight is the one place that changes the light, so it is the one
  // place that keeps this true.
  flash.hidden = true;
  // amount: 0 = no light, 1 = the screen is all light.
  // fadeSeconds: how long to take getting there (0 = at once).
  function setLight(amount, fadeSeconds = 0) {
    if (flash.hidden) fadeSeconds = amount > 0 ? fadeSeconds : 0; // nothing lit, so nothing to fade out
    if (amount > 0) flash.hidden = false;
    if (fadeSeconds) flash.offsetWidth; // make the browser notice where the fade starts
    flash.style.transition = fadeSeconds ? `opacity ${fadeSeconds}s` : 'none';
    flash.style.opacity = amount;
    if (!fadeSeconds && amount <= 0) flash.hidden = true;
  }
  // A fade down to nothing has ended.
  flash.addEventListener('transitionend', () => {
    if (flash.style.opacity === '0') flash.hidden = true;
  });
  document.body.append(root, flash);

  function fill(section) {
    const heading = make('h1', '', section.name);
    heading.tabIndex = -1;
    main.replaceChildren(heading, make('p', 'lede', section.lede));
    for (const [name, words, small, under, address] of section.rows) {
      const entry = make('article');
      entry.append(make('h2', '', name));
      if (under) entry.append(make('div', 'under', under));
      if (Array.isArray(words)) {
        // A list of points, one bullet each: a job and what was done there.
        const list = make('ul');
        for (const point of words) list.append(linked('li', '', point));
        entry.append(list);
      } else {
        entry.append(linked('p', '', words));
      }
      if (small) entry.append(linked('div', 'tags', small));
      if (address) entry.append(linked('div', 'address', address)); // its own line, last
      main.append(entry);
    }
    for (const key in links) links[key].classList.toggle('here', key === section.key);
    root.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }

  const isOpen = () => root.classList.contains('open');
  window.addEventListener('keydown', (event) => {
    if (isOpen() && event.key === 'Escape') onLeave();
  });

  // key: 'work', 'projects', 'about' or 'contact'. instantly: no light, no fade.
  function show(key, instantly = false) {
    const section = SECTIONS.find((each) => each.key === key);
    if (!section) return;
    if (!isOpen()) root.classList.toggle('instant', instantly);
    // Arriving through the gate, its light fades. Moving between pages
    // leaves the light alone, in case that fade is still running.
    if (!isOpen()) setLight(0, instantly ? 0 : 1.2);
    root.classList.add('open');
    document.body.classList.add('reading'); // hides the forest's own labels
    document.documentElement.classList.add('reading'); // and darkens the page's own colour
    fill(section);
  }
  function hide(instantly = false) {
    root.classList.toggle('instant', instantly);
    root.classList.remove('open');
    document.body.classList.remove('reading');
    document.documentElement.classList.remove('reading');
  }

  // Fill the screen with light at once, then let it fade.
  function blink() {
    setLight(1);
    setLight(0, 1);
  }

  return { show, hide, light: (amount) => setLight(amount), blink, has: (key) => SECTIONS.some((each) => each.key === key), isOpen };
}

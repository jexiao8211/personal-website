/*
 * simple.js — the simple page (index.html), the site's default.
 *
 * One plain, quick-to-read page: name, links, a short intro, then Work,
 * Projects, Skills and About. Built from content.js, the same words the
 * forest's pages use, so there is still only one file to edit.
 *
 * The forest (forest.html) is the other mode, linked at the top.
 * An old link such as /#work lands on that section of this page.
 */

import '@fontsource/cinzel/500.css';
import './simple.css';
import { NAME, ROLE, INTRO, SKILLS, SECTIONS } from './content.js';

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

// Same rules as the forest's pages: **words** are bold, and email,
// github.com, linkedin.com and x.com addresses become links. Built from
// DOM nodes, never innerHTML, so the words are always plain text.
const ADDRESS = /([\w.+-]+@[\w-]+\.[\w.-]+|\b(?:github|linkedin|x)\.com\/[\w./-]*[\w/])/g;
function linked(tag, className, text) {
  const element = make(tag, className);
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
    element.append(link(match[0], match[0]));
    last = match.index + match[0].length;
  }
  element.append(text.slice(last));
  return element;
}
function link(label, address) {
  const a = make('a', '', label);
  if (address.includes('@')) {
    a.href = `mailto:${address}`;
  } else {
    a.href = `https://${address}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  return a;
}

// A low row of pines, the forest's one appearance on this page.
function treeline() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 720 40');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('treeline');
  let x = -6;
  let seed = 7;
  const next = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  while (x < 726) {
    const w = 14 + next() * 14; // half-width of the lower tier
    const h = 18 + next() * 18;
    const mid = x + w;
    // A pine: a wide lower tier and a narrower upper one.
    const tree = document.createElementNS(ns, 'path');
    tree.setAttribute('d', `M${x} 40 L${mid} ${40 - h * 0.7} L${x + 2 * w} 40 Z M${mid - w * 0.7} ${40 - h * 0.45} L${mid} ${40 - h} L${mid + w * 0.7} ${40 - h * 0.45} Z`);
    svg.append(tree);
    x += w * (1.1 + next() * 1.6);
  }
  return svg;
}

const page = document.getElementById('page');

// Header: name, role, links, and the way into the forest.
const header = make('header');
const top = make('div', 'top');
const names = make('div');
names.append(make('h1', '', NAME), make('p', 'role', ROLE));
const forest = make('a', 'forest', 'Enter the forest →');
forest.href = './forest.html';
forest.title = 'The same site as a small 3D forest';
top.append(names, forest);

const contact = SECTIONS.find((section) => section.key === 'contact');
const links = make('nav', 'links');
links.setAttribute('aria-label', 'Contact');
for (const [label, address] of contact.rows) links.append(link(label, address));

header.append(top, links, linked('p', 'intro', INTRO), treeline());
page.append(header);

// Sections: Work, Projects, then Skills, then About. Contact is the links above.
const main = make('main');
function section(key, title) {
  const element = make('section');
  element.id = key;
  element.append(make('h2', '', title));
  main.append(element);
  return element;
}

for (const each of SECTIONS) {
  if (each.key === 'contact') continue;
  const element = section(each.key, each.name);
  for (const [name, words, tags, under, address] of each.rows) {
    let small = tags;
    const entry = make('article');
    const head = make('div', 'head');
    head.append(make('h3', '', name));
    if (under) {
      // 'Role · place · dates': the dates go to the right.
      const parts = under.split(' · ');
      const dates = parts.length > 1 ? parts.pop() : '';
      head.append(make('span', 'role', parts.join(' · ')));
      if (dates) head.append(make('span', 'when', dates));
    } else if (small && !Array.isArray(words) && /^\d{4}$/.test(small)) {
      head.append(make('span', 'when', small));
      small = '';
    }
    entry.append(head);
    if (Array.isArray(words)) {
      const list = make('ul');
      for (const point of words) list.append(linked('li', '', point));
      entry.append(list);
    } else {
      entry.append(linked('p', '', words));
    }
    if (small) entry.append(linked('div', 'tags', small));
    if (address) entry.append(linked('div', 'address', address));
    element.append(entry);
  }
  if (each.key === 'projects') {
    const skills = section('skills', 'Skills');
    const list = make('dl');
    for (const [group, items] of SKILLS) list.append(make('dt', '', group), make('dd', '', items));
    skills.append(list);
  }
}
page.append(main);

const footer = make('footer');
footer.append(document.createTextNode('© ' + new Date().getFullYear() + ' ' + NAME + ' · '));
const again = make('a', '', 'Enter the forest');
again.href = './forest.html';
footer.append(again);
page.append(footer);

// An old forest link such as /#work: go to that section.
const key = window.location.hash.slice(1).toLowerCase();
if (key) document.getElementById(key)?.scrollIntoView();

/*
 * simple.js — the simple page (index.html), the site's default.
 *
 * One quick-to-read page in two columns. On the left, a rail that stays
 * put while the page scrolls: name and role, one picture (cycle.js),
 * links to the sections, where to find me and the way into the forest.
 * On the right: the intro, then Skills, Work, Projects and About in
 * full. On a phone the rail is simply the top of the page.
 * Built from content.js, the same words the forest's pages use, so
 * there is still only one file to edit.
 *
 * The forest (forest.html) is the other mode, linked from the rail.
 * An old link such as /#work lands on that section of this page.
 */

import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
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

const HERO = 'cycle'; // the picture in the rail: 'cycle' (cycle.js, dots that re-form into one picture after another) or 'grain' (grain.js, the fawn in drifting grains)
const page = document.getElementById('page');
const find = (key) => SECTIONS.find((section) => section.key === key);
const forestLink = (label, className) => {
  const a = make('a', className, label);
  a.href = './forest.html';
  return a;
};
const jump = (label, key) => {
  const a = make('a', '', label);
  a.href = `#${key}`;
  return a;
};
// 'Role · place · dates' -> ['Role · place', 'dates']
function splitDates(under = '') {
  const parts = under.split(' · ');
  const dates = parts.length > 1 ? parts.pop() : '';
  return [parts.join(' · '), dates];
}

const work = find('work');
const projects = find('projects');
const about = find('about');

// The rail: name and role, the picture, links to the sections, where to find me, the forest.
const rail = make('header', 'rail');
rail.id = 'contact';
// The picture: fine dots on a canvas (see HERO). It is decoration, so screen readers skip it.
const picture = make('canvas', 'grain');
picture.setAttribute('aria-hidden', 'true');
const jumps = make('nav', 'jumps');
jumps.setAttribute('aria-label', 'On this page');
jumps.append(jump('Skills', 'skills'), jump(work.name, 'work'), jump(projects.name, 'projects'), jump(about.name, 'about'));
const contact = make('p', 'find', 'Find me on ');
const places = find('contact').rows;
places.forEach(([label, address], i) => {
  if (i) contact.append(i === places.length - 1 ? ' or ' : ', ');
  contact.append(link(label, address));
});
rail.append(make('h1', 'name', NAME), make('p', 'role', ROLE), picture, jumps, contact, forestLink('Enter the forest →', 'enter'));

// The body: everything in full.
const main = make('main', 'body');
// The intro, with its last sentence (what I'm looking for) on a line of its own.
const intro = make('div', 'intro');
const lastSentence = INTRO.search(/[^.!?]+[.!?]?\s*$/); // where the last sentence starts
for (const part of [INTRO.slice(0, lastSentence), INTRO.slice(lastSentence)]) if (part.trim()) intro.append(linked('p', '', part.trim()));
main.append(intro);
function section(key, title) {
  const element = make('section');
  element.id = key;
  element.append(make('h2', 'label', title));
  main.append(element);
  return element;
}
function row(left, right) {
  const div = make('div', 'row');
  div.append(left, make('span', 'when', right));
  return div;
}

const skills = make('dl', 'skills');
for (const [group, items] of SKILLS) skills.append(make('dt', '', group), make('dd', '', items));
section('skills', 'Skills').append(skills);

const workSection = section('work', work.name);
for (const [name, points, tags, under] of work.rows) {
  const [role, dates] = splitDates(under);
  const job = make('article', 'job');
  // content.js allows a job's words to be one sentence instead of a list of points.
  const list = make('ul', 'points');
  for (const point of [points].flat()) list.append(linked('li', '', point));
  job.append(row(make('h3', '', name), dates), make('p', 'title', role), list, make('p', 'tags', tags));
  workSection.append(job);
}

const projectSection = section('projects', projects.name);
for (const [name, words, tags, , address] of projects.rows) {
  const entry = make('article', 'entry');
  const title = make('h3');
  title.append(address ? link(name, address) : name);
  entry.append(row(title, tags), linked('p', '', words));
  projectSection.append(entry);
}

const aboutSection = section('about', about.name);
for (const [name, words, small] of about.rows) {
  const entry = make('article', 'entry');
  entry.append(row(make('h3', '', name), small), linked('p', '', words));
  aboutSection.append(entry);
}

const footer = make('footer');
footer.append(`© ${new Date().getFullYear()} ${NAME} · `, forestLink('Enter the forest'));

main.append(footer);
page.append(rail, main);
// Only the picture that is shown is fetched. It is decoration: if it cannot load, the page is complete without it.
const mounted = HERO === 'grain' ? import('./grain.js').then((grain) => grain.mountGrain(picture)) : import('./cycle.js').then((cycle) => cycle.mountCycle(picture));
mounted.catch(() => {});

// An old forest link such as /#work: go to that section.
const key = window.location.hash.slice(1).toLowerCase();
if (key) document.getElementById(key)?.scrollIntoView();

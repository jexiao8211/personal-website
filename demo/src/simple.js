/*
 * simple.js — the simple page (index.html), the site's default.
 *
 * One quick-to-read page. At the top: name and role, where to find me,
 * one picture (grain.js) and a three-column index. Below, in a narrower
 * column: the intro, then Work, Projects, Skills and About in full.
 * Built from content.js, the same words the forest's pages use, so
 * there is still only one file to edit.
 *
 * The forest (forest.html) is the other mode, linked from the index.
 * An old link such as /#work lands on that section of this page.
 */

import '@fontsource/cinzel/latin-500.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import './simple.css';
import { NAME, ROLE, INTRO, SKILLS, SECTIONS } from './content.js';
import { mountGrain } from './grain.js';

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

const INDEX_PROJECTS = 4; // how many projects the index at the top lists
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

// Top: name and role on the left, where to find me on the right.
const header = make('header', 'top');
header.id = 'contact';
const names = make('div');
names.append(make('h1', 'name', NAME), make('p', 'role', ROLE));
const contact = make('p', 'find', 'Find me on ');
const places = find('contact').rows;
places.forEach(([label, address], i) => {
  if (i) contact.append(i === places.length - 1 ? ' or ' : ', ');
  contact.append(link(label, address));
});
header.append(names, contact);

// The picture: a cloud of grains (grain.js). It is decoration, so screen readers skip it.
const picture = make('canvas', 'grain');
picture.setAttribute('aria-hidden', 'true');

// The index: three short columns of links into the page below.
const index = make('nav', 'index');
index.setAttribute('aria-label', 'On this page');
function column(title, items) {
  const div = make('div');
  const list = make('ul');
  for (const item of items) {
    const li = make('li');
    li.append(...item);
    list.append(li);
  }
  div.append(make('h2', '', title), list);
  index.append(div);
  return div;
}
const work = find('work');
const projects = find('projects');
const about = find('about');
column(work.name, work.rows.map(([name, , , under]) => [jump(name, 'work'), ' ', make('span', '', splitDates(under)[1])]));
column(projects.name, projects.rows.slice(0, INDEX_PROJECTS).map(([name]) => [jump(name, 'projects')]));
column('Elsewhere', [[jump('Skills', 'skills')], [jump(about.name, 'about')]]).append(forestLink('Enter the forest →', 'enter'));

// The body: everything in full, in a narrower column.
const main = make('main', 'body');
main.append(linked('p', 'intro', INTRO));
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

const skills = make('dl', 'skills');
for (const [group, items] of SKILLS) skills.append(make('dt', '', group), make('dd', '', items));
section('skills', 'Skills').append(skills);

const aboutSection = section('about', about.name);
for (const [name, words, small] of about.rows) {
  const entry = make('article', 'entry');
  entry.append(row(make('h3', '', name), small), linked('p', '', words));
  aboutSection.append(entry);
}

const footer = make('footer');
footer.append(`© ${new Date().getFullYear()} ${NAME} · `, forestLink('Enter the forest'));

page.append(header, picture, index, main, footer);
mountGrain(picture).catch(() => {}); // the picture is decoration: if it cannot load, the page is complete without it

// An old forest link such as /#work: go to that section.
const key = window.location.hash.slice(1).toLowerCase();
if (key) document.getElementById(key)?.scrollIntoView();

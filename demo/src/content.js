/*
 * content.js — every word on the section pages. THIS IS THE FILE TO EDIT.
 *
 * Each page has:
 *   key   the word in the address (/#work). Leave these four as they are.
 *   name  the heading, and the label in the bar along the top.
 *   lede  the sentence or two under the heading.
 *   rows  the entries, one per line: ['Title', 'What it says', 'small print'].
 *         Leave the small print as '' for none. Add or remove lines freely.
 *
 * Keep the quote marks and commas as they are. To put an apostrophe inside
 * the words, wrap that piece in "double quotes" instead: "Jerry's notes".
 */

export const NAME = 'Jerry Xiao'; // shown at the left of the bar

export const SECTIONS = [
  { key: 'work', name: 'Work', lede: 'Placeholder: one or two sentences that say what kind of work this is and who it is for.', rows: [
    ['Placeholder project one', 'What it is and what it does, in a line or two.', 'year · tag · tag'],
    ['Placeholder project two', 'What it is and what it does, in a line or two.', 'year · tag · tag'],
    ['Placeholder project three', 'What it is and what it does, in a line or two.', 'year · tag · tag'],
    ['Placeholder project four', 'What it is and what it does, in a line or two.', 'year · tag · tag'],
  ] },
  { key: 'projects', name: 'Projects', lede: 'Placeholder: what you build, in a sentence.', rows: [
    ['Placeholder side project one', 'What it is and why you made it, in a line or two.', 'year · tag'],
    ['Placeholder side project two', 'What it is and why you made it, in a line or two.', 'year · tag'],
    ['Placeholder side project three', 'What it is and why you made it, in a line or two.', 'year · tag'],
  ] },
  { key: 'about', name: 'About', lede: 'Placeholder: who you are, in a sentence.', rows: [
    ['Who', 'Placeholder: who you are and what you do.', ''],
    ['Now', 'Placeholder: what you are working on.', ''],
    ['Before', 'Placeholder: where you have been.', ''],
  ] },
  { key: 'contact', name: 'Contact', lede: 'Placeholder: the best way to reach you.', rows: [
    ['Email', 'Placeholder: address goes here.', ''],
    ['Elsewhere', 'Placeholder: links to other places.', ''],
  ] },
];

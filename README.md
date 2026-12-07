# datafawn

Jerry Xiao's personal website: **https://datafawn.dev**

The home page is a small foggy forest drawn in 3D in the browser, in the
manner of early-2000s console games: few triangles, small soft textures, a
low-resolution picture stretched to fit. A crow and a fawn live in it. Four
standing stones are the site's links. Choosing one lights the signs on the
ruin's gate, the door sinks, and you step through into a dungeon with one
room for each page.

| Page | Room |
| --- | --- |
| Work | a sword sunk in a stone, under a shaft of light |
| Writing | a wall cut with signs that light in slow waves |
| About | four sleeping giants of stone, lit only by the marks on them |
| Contact | a broken floor with a portal turning in the pit beneath |

## Changing the words

Every word on the pages is in one file: [`demo/src/content.js`](demo/src/content.js).
Edit it, save it to `main`, and the site rebuilds and republishes itself in
under a minute. The top of that file explains its format.

## Running it on your own computer

You need [Node.js](https://nodejs.org) 22 or newer.

```
cd demo
npm install
npm run dev
```

Then open http://localhost:5183.

## How it is made

- [three.js](https://threejs.org) draws the 3D scenes; [Vite](https://vite.dev) builds the site. Plain JavaScript, no framework.
- Everything is built in code. There are no model or image files: shapes are made from boxes, columns and hand-placed triangles, and every texture is painted onto a small canvas when the page loads.
- The animals follow simple rules (wander, graze, perch, fly), not a language model.
- The picture is drawn 448 lines tall and stretched, which gives the soft look and keeps it light: about 22,000 triangles in the forest and 4,000 in the dungeon.

## Where things are

| Path | What it holds |
| --- | --- |
| `demo/index.html` | the page itself |
| `demo/src/main.js` | start here: sets up the forest, the links and the gate |
| `demo/src/content.js` | the words on the pages |
| `demo/src/pages.js`, `pages.css` | the pages laid over the dungeon |
| `demo/src/dungeon.js` | the four rooms behind the gate |
| `demo/src/ruins.js`, `trees.js`, `ferns.js`, `ground.js` | the forest's pieces |
| `demo/src/crow.js`, `fawn.js` | the animals |
| `demo/src/textures.js` | every texture, painted in code |
| `demo/src/post.js` | the low-resolution picture |
| `demo/elements.html` | every piece of the scene shown on its own |
| `demo/menu.html`, `demo/src/menu.js` | an old-console style menu, set aside for now |
| `mocks/`, `style-sheets/`, `demo/*-mock*.html` | design sketches made along the way |
| `.github/workflows/deploy.yml` | publishes the site to GitHub Pages when `main` changes |

Each source file starts with a comment that says what it is and how it works.

## Publishing

The site is served by GitHub Pages at the custom domain `datafawn.dev`. A
push to `main` runs the workflow above, which installs, builds `demo/`, and
publishes the result.

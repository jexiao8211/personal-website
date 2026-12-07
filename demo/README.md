# Foggy forest tech demo

A small three.js learning project: a slow drift through a foggy forest, drawn
at low resolution with a milky, overexposed look. Everything is generated in
code. There are no image files and nothing is loaded from the internet.

## Run it

In PowerShell:

```powershell
cd C:\Users\jexia\Documents\projects\datafawn-forest\demo
npm install
npm run dev
```

Then open http://localhost:5183 in a browser.

- Move the mouse to look around a little.
- Press `R` to switch the low-res filter on and off.
- If your system is set to "reduce motion", the camera stays still.

To check that it builds:

```powershell
npm run build
```

## What each file teaches

Read them in this order. Each file opens with a plain-language explanation.

| File | What it teaches |
| --- | --- |
| `src/main.js` | The three things every three.js page needs (renderer, scene, camera), the animation loop, and handling window resize. |
| `src/ground.js` | What a mesh is (geometry + material), moving vertices to make terrain, and colouring vertices instead of using a picture. |
| `src/trees.js` | Instancing: drawing hundreds of copies of one shape in a single draw call, each with its own position, size and colour. |
| `src/light.js` | The two basic outdoor lights: a directional light (sun) and a hemisphere light (sky glow). |
| `src/fog.js` | Distance fog, and why the fog and the background must be the same colour. |
| `src/camera.js` | The perspective camera, moving it along a path, easing mouse look, and respecting "reduce motion". |
| `src/retro.js` | Render targets, nearest-neighbour upscaling, and a small fullscreen shader for bloom, exposure and film grain. |
| `src/rng.js` | A seeded random number generator, so the forest is the same on every visit. |

## Things to try

- `src/fog.js`: change `FOG_DENSITY` to `0.01` and to `0.05`.
- `src/trees.js`: change `SEED` for a different forest, or `TREE_COUNT` for a thinner or thicker one.
- `src/retro.js`: change `LOW_RES_WIDTH` to `240` or `960`.
- `src/light.js`: lower the hemisphere light to `0.8` to see how much of the milky feel it provides.

## Added after the first pass

| File | What it teaches |
|---|---|
| `src/grass.js` | Instanced grass tufts, vertex colours, why thin blades are left unlit |
| `src/monoliths.js` | Standing stones for the site's content; drawing words to a 2D canvas and using it as a texture |
| `src/ground.js` (grit) | Making a small texture in code and repeating it over a mesh |
| `src/trees.js` (kinds) | Three canopy shapes and three tree sizes from the same instancing idea |

## Second pass: the clearing

The camera no longer walks a trail. It stands at the edge of a clearing and
looks at a ruin in the middle. The earlier version is kept in `src-v1-trail/`.

| File | What it teaches |
|---|---|
| `src/camera.js` | A fixed viewpoint with a slow sway; widening the lens on narrow screens |
| `src/textures.js` | Painting small textures in code; see-through pixels; a 5 x 7 hand-made alphabet |
| `src/trees.js` | Conifers from a textured trunk plus tiers of crossed flat "cards" |
| `src/ferns.js` | Bent strips with a see-through frond picture, instanced |
| `src/ruins.js` | Building a ruin from cylinders and boxes; the link stones and their lettering |
| `src/shafts.js` | Faked light beams with additive blending |
| `src/retro.js` | 224-pixel-tall picture, 32 colour levels with dithering, vignette; R cycles crisp / soft / off |
| `src/main.js` (links) | Raycasting: finding which stone is under the pointer |

Cost of one frame, measured in the browser with `forestInfo()`: about 426,000
triangles in 66 draw calls. Most of the triangles are grass (`TUFT_COUNT` in
`src/grass.js`) and ferns (`FERN_COUNT` in `src/ferns.js`); lower those first
if it runs slowly.

## Third pass: full resolution, baked low-poly

The low-res filter and its R key are gone (`src/retro.js` became `src/post.js`:
bloom, exposure, vignette and grain at full resolution). The old-console feel
now comes from the models: few polygons with flat shading, small smoothed
tiling textures, and shading painted into vertex colours (`bake()` in
`src/ruins.js`, and the same idea in `ground.js` and `trees.js`). The camera
is raised and looks down. The ruin is broken and overgrown, and the link
stones carry engraved lettering drawn from a hand-made chisel alphabet
(`engravedTexture` in `src/textures.js`). The previous version is kept in
`src-v2-lowres-clearing/`.

One frame now costs about 269,000 triangles in 34 draw calls.

## Element sheet and standing stones

- `elements.html` (open http://localhost:5183/elements.html while `npm run dev` runs) shows every element alone: models, the ruin part by part, ground/light/fog, the painted textures and the colours. It is built by `src/elements.js` from the same modules as the scene, without the final glow pass. It is a dev page; `npm run build` does not include it.
- The four link stones are tall rough standing stones (`makeMonolithGeometry` in `src/ruins.js`), set clear of pillars and rubble.
- The forest is thinner (330 trees, 1,900 ferns) and the bark, stone and ground textures are plainer. Grass and fern cards are unchanged.
- The camera swings less (5 degrees of sway, 0.1 radians of mouse turn) so the stones never slide behind each other.
- `src-v3-before-sheet/` is a copy of `src` taken just before the sheet was added.

## Early-2000s console rules (current look)

Researched from the console's published hardware limits; the scene now follows them:

- Picture: drawn 448 lines tall and stretched smoothly to the window (`LINES` in `src/post.js`). Soft, not blocky.
- Ground: one flat square with one 256 px tiling texture (`src/ground.js`). No bumps, no painted patches.
- Textures: 64 to 256 px, built from layered noise so they look cut from grey photographs; no drawn lines (`noiseField` in `src/textures.js`).
- Shading: light is worked out at each corner and blended across faces. Outlines stay low-poly; the link stones use averaged normals (`smoothNormals` in `src/ruins.js`).
- Detail: 1,500 grass tufts and 420 ferns; about 76,000 triangles and 30 draw calls per frame.
- Colour: a quarter of the colour drained, stronger glow, paler grey haze.

The version before these rules is in `../archive/2026-12-06-before-ps2-rules/`.

## Engraving, crow, soft-picture switch

- Engraving: Cinzel capitals (open licence, bundled via `@fontsource/cinzel`), pale, reading down each stone (`engravedTexture` in `src/textures.js`, placed in `src/ruins.js`).
- Crow: `src/crow.js`. Perches on a link stone and flies to whichever stone the pointer was last on.
- Press F to switch the soft 448-line picture and grain on or off. Off (sharp) is the default.

## Minimal pass: haze, signs, crow, fawn

- Haze (`src/post.js`): no grain. Bright areas spill a long way over dark ones, and a thin veil of fog colour lies over everything, on top of the distance fog in `src/fog.js`.
- Simpler scene: 170 trees, ferns only on the floor (grass removed), ruin reduced to platform, tower stump, four pillars and a little rubble.
- Link stones carry a column of cut signs instead of a word (`SIGNS` in `src/textures.js`): mallet = Work, tablet = Writing, eye = About, bird = Contact, each over three small signs from a made-up script. The hover caption gives the word.
- Crow (`src/crow.js`): separate perched and flying poses, two-part beating wings, brakes to land.
- Fawn (`src/fawn.js`): walks, grazes and looks at the viewer; steers round the platform, link stones and tree trunks.
- F switches the 448-line picture on or off (off by default).
- The version before this pass is in `../archive/2026-12-06-b-before-minimal/`.

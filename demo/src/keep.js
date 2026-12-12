/*
 * keep.js — a spare copy of every painted texture, for when the graphics
 * card forgets them.
 *
 * THE PROBLEM
 * Every texture here is painted once, at the start, onto a small hidden
 * <canvas>, and then copied to the graphics card. A browser can lose its
 * hold on the graphics card: the computer sleeps, the graphics driver
 * restarts, or a tab is simply left open long enough. When that happens the
 * card's copies are gone, and the hidden canvases can be wiped blank too.
 * three.js then dutifully re-sends the textures from those blank canvases.
 * A blank texture is see-through black, so the stones and trunks turn to
 * dark shapes and the ferns, boughs and light shafts vanish.
 *
 * THE ANSWER
 * Straight after the scenes are built, read each painted canvas back into
 * ordinary memory (an ImageData: a plain list of pixel colours that no
 * graphics card can take away). When the browser says the graphics card is
 * back ("webglcontextrestored"), hand each texture its spare copy.
 */

// canvas: the page's 3D canvas. scenes: every scene whose textures to keep.
export function keepTextures(canvas, scenes) {
  const spares = new Map(); // texture -> its pixels
  for (const scene of scenes) {
    scene.traverse((object) => {
      if (!object.material) return;
      for (const material of [].concat(object.material)) {
        for (const value of Object.values(material)) {
          const painted = value?.isTexture && value.image?.getContext; // a texture painted on a canvas
          if (!painted || spares.has(value)) continue;
          const { width, height } = value.image;
          spares.set(value, value.image.getContext('2d').getImageData(0, 0, width, height));
        }
      }
    });
  }

  canvas.addEventListener('webglcontextrestored', () => {
    for (const [texture, pixels] of spares) {
      texture.image = pixels;
      texture.needsUpdate = true; // send it to the graphics card again
    }
  });
}

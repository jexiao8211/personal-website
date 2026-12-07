/*
 * post.js — the finishing pass over the whole picture.
 *
 * WHAT IT IS
 * Normally the scene is drawn straight to the screen. Here it is drawn in
 * two steps instead:
 *
 *   1. Draw the 3D scene into a "render target": an off-screen picture
 *      held in the graphics card's memory, the same size as the screen.
 *   2. Draw one flat rectangle that covers the whole screen, using that
 *      picture as its texture. The small program that colours it (a
 *      "fragment shader", run once for every pixel) can read the picture
 *      and change it.
 *
 * WHAT THE SHADER DOES
 * - Bloom: bright areas spill a soft glow over their surroundings, the
 *   overexposed, milky light this look depends on. It reads the picture a
 *   few times in a ring around each pixel and adds a share of whatever is
 *   bright there.
 * - Exposure: a slight lift, so the haze glows.
 * - Vignette: the corners and the top are darkened, which closes the
 *   forest in around the bright middle.
 * - Grain: a little flickering noise, so flat fog is never perfectly
 *   clean.
 *
 * THE 480-LINE PICTURE
 * Consoles of the early 2000s drew about 640 x 448 pixels and the
 * television stretched that to fill the glass, softening it on the way.
 * We do the same: the forest is drawn 448 pixels tall (as wide as the
 * window's shape needs), then stretched to the screen with smoothing, so
 * the result is soft, never blocky.
 *
 * WHY THE CANVAS ITSELF IS SMALL
 * The shader below reads the picture 33 times for every pixel it colours.
 * If it coloured every pixel of a big screen that would be the most
 * expensive thing on the page by far (tens of millions of reads a frame).
 * So the canvas is given only as many pixels as the 448-line picture has,
 * the shader colours those, and the browser does the stretching to the
 * window, which costs almost nothing. It looks the same and is about ten
 * times less work on an ordinary laptop screen.
 */

import {
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
} from 'three';

const LINES = 448; // height of the picture in pixels, as on a 2000s console

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // The rectangle's corners are already at the corners of the screen
    // (-1..1), so no camera maths is needed.
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D tScene;   // the picture of the forest
  uniform vec2 uGrid;         // its size in pixels
  uniform float uAspect;      // width / height
  uniform float uTime;        // seconds, drives the grain
  uniform float uGrain;       // 1 with the soft picture on, 0 with it off
  varying vec2 vUv;

  // A cheap "random" number from a 2D position.
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  // Returns the colour if it is bright, fading to nothing if it is dim.
  vec3 bright(vec3 c) {
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722)); // perceived brightness
    return c * smoothstep(0.32, 0.62, luma);
  }

  void main() {
    vec3 color = texture2D(tScene, vUv).rgb;

    // Bloom: 8 directions, three distances.
    vec3 glow = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982 + 0.3;
      vec2 dir = vec2(cos(a) / uAspect, sin(a));
      glow += bright(texture2D(tScene, vUv + dir * 0.006).rgb);
      glow += bright(texture2D(tScene, vUv + dir * 0.016).rgb);
      glow += bright(texture2D(tScene, vUv + dir * 0.034).rgb);
      glow += bright(texture2D(tScene, vUv + dir * 0.075).rgb);
    }
    // HAZE, part one: light from every bright area spills a long way over
    // its darker neighbours, so pale fog eats into the edges of trunks and
    // stones. This spill, not noise, is what makes the air look thick.
    color += glow / 32.0 * 0.95;

    // HAZE, part two: a thin veil of the fog's own colour over everything,
    // so nothing in the picture is ever fully black.
    color = mix(color, vec3(0.69, 0.74, 0.72), 0.08);

    // Drain some of the colour: the look is grey-green, never lush.
    float grey = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(color, vec3(grey), 0.25);

    color *= 1.1;
    color = mix(color, vec3(0.84, 0.87, 0.82), 0.03);

    // Vignette: darker towards the corners, and darker still along the top.
    vec2 fromCentre = (vUv - 0.5) * vec2(1.0, 1.1);
    color *= mix(1.0, 0.5, smoothstep(0.35, 0.9, length(fromCentre)));
    color *= mix(1.0, 0.72, smoothstep(0.6, 1.0, vUv.y));

    // (No grain: the haze comes from the glow and the veil above.)

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createPost(renderer) {
  const target = new WebGLRenderTarget(16, 16, {
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    type: HalfFloatType, // room for values brighter than white, which bloom needs
    depthBuffer: true, // needed so near things correctly hide far things
  });

  const material = new ShaderMaterial({
    uniforms: {
      tScene: { value: target.texture },
      uGrid: { value: new Vector2(16, 16) },
      uAspect: { value: 16 / 9 },
      uTime: { value: 0 },
      uGrain: { value: 0 },
    },
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });

  // A tiny second scene that holds only the screen-covering rectangle.
  const screenScene = new Scene();
  const screenCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const screenQuad = new Mesh(new PlaneGeometry(2, 2), material);
  screenQuad.frustumCulled = false;
  screenScene.add(screenQuad);

  const bufferSize = new Vector2();
  const windowSize = new Vector2(1, 1);
  // The 448-line picture can be switched off (F key) to see the scene at
  // the screen's full sharpness. On is the default: it is the look.
  let soft = true;

  // width, height: the window's size in CSS pixels.
  function resize(width = windowSize.x, height = windowSize.y) {
    windowSize.set(width, height);
    // Dense screens pack 2 or 3 real pixels into one CSS pixel; capping at
    // 1.5 keeps the work down when the full-sharpness picture is on.
    const real = Math.round(height * Math.min(window.devicePixelRatio, 1.5));
    // 448 lines tall, never more than the screen itself has.
    const lines = soft ? Math.min(LINES, real) : real;
    bufferSize.set(Math.round((lines * width) / height), lines);
    renderer.setPixelRatio(1);
    renderer.setSize(bufferSize.x, bufferSize.y, false); // false: CSS stretches the canvas to the window
    target.setSize(bufferSize.x, bufferSize.y);
    material.uniforms.uGrid.value.copy(bufferSize);
    material.uniforms.uAspect.value = bufferSize.x / bufferSize.y;
  }

  function render(scene, camera, timeSeconds) {
    material.uniforms.uTime.value = timeSeconds;

    renderer.setRenderTarget(target); // step 1: forest into the off-screen picture
    renderer.render(scene, camera);

    renderer.setRenderTarget(null); // step 2: null means "the screen"
    renderer.render(screenScene, screenCamera);
  }

  function setSoft(on) {
    soft = on;
    material.uniforms.uGrain.value = on ? 1 : 0;
    resize();
  }

  return { render, resize, setSoft, isSoft: () => soft };
}

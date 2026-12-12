/*
 * camera.js — the eye, raised at the edge of the clearing and looking down.
 *
 * WHAT IT IS
 * The "camera" decides what part of the 3D world ends up on screen. A
 * PerspectiveCamera works like a real lens: far things look smaller. Its
 * first number is the field of view, the vertical angle of the picture in
 * degrees.
 *
 * WHAT IT DOES
 * - It stands CAMERA_DISTANCE metres from the centre of the clearing and
 *   always looks at the ruins there.
 * - It sways very slowly left and right along an arc, like someone shifting
 *   their weight, so the trees in front slide across the ruins behind. That
 *   sliding (called parallax) is what makes a flat screen feel deep.
 * - Moving the mouse turns the view a little.
 * - If the visitor's system asks for reduced motion, the sway is off.
 */

import { PerspectiveCamera } from 'three';

export const CAMERA_DISTANCE = 18; // metres from the centre of the clearing
const EYE_HEIGHT = 9.5; // well above head height, looking down into the ruin
const LOOK_HEIGHT = 1.4; // the point on the ruins the camera aims at
const SWAY_ANGLE = 0.09; // furthest swing either side, radians (about 5 degrees)
const SWAY_SECONDS = 70; // one full swing there and back
const MAX_YAW = 0.1; // furthest the mouse can turn the view left/right, radians
const MAX_PITCH = 0.16; // furthest up/down

export function createCamera() {
  const camera = new PerspectiveCamera(55, 1, 0.1, 300);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let time = 0;
  let targetYaw = 0;
  let targetPitch = 0;
  let yaw = 0;
  let pitch = 0;
  let distance = CAMERA_DISTANCE;
  let push = 0; // 0 = the usual view, 1 = moved in towards the gate
  let viewWidth = window.innerWidth; // the picture's size on the page, kept by resize()
  let viewHeight = window.innerHeight;

  // Mouse position, mapped so the centre of the window is 0 and the edges
  // are -1 and +1.
  window.addEventListener('pointermove', (event) => {
    // A finger is not a mouse: a tap would leave the view turned to one side,
    // and on a narrow screen that pushes the outer stones off the edge.
    if (event.pointerType === 'touch') return;
    const nx = (event.clientX / viewWidth) * 2 - 1;
    const ny = (event.clientY / viewHeight) * 2 - 1;
    targetYaw = -nx * MAX_YAW;
    targetPitch = -ny * MAX_PITCH;
  });

  function update(deltaSeconds) {
    if (!reducedMotion.matches) time += deltaSeconds;
    const angle = Math.sin((time / SWAY_SECONDS) * Math.PI * 2) * SWAY_ANGLE;
    // When the gate opens the camera drifts forward and down a little,
    // staying above the ferns and the fawn.
    const far = distance - push * 7.5;
    camera.position.set(Math.sin(angle) * far * (1 - push), EYE_HEIGHT - push * 3.6, Math.cos(angle) * far);
    camera.lookAt(0, LOOK_HEIGHT + push * 1.2, 0);

    // Ease towards where the mouse points. This form of easing moves the
    // same amount per second whatever the frame rate is.
    const ease = 1 - Math.exp(-deltaSeconds * 3);
    yaw += (targetYaw - yaw) * ease;
    pitch += (targetPitch - pitch) * ease;
    camera.rotateY(yaw * (1 - push)); // turn left/right around the camera's own up axis
    camera.rotateX(pitch * (1 - push)); // then tilt up/down
  }

  // Returns how upright the screen is: 0 on a wide screen, rising to 1 on a
  // phone held upright. main.js uses it to stretch the trees to match.
  function resize(width, height) {
    viewWidth = width;
    viewHeight = height;
    camera.aspect = width / height;
    // On a tall, narrow screen the picture is cropped at the sides. Stepping
    // far back would put the camera among the trees, so instead widen the
    // lens (up to a point) and step back only a little.
    const narrow = Math.max(1, 1.15 / camera.aspect);
    const halfAngle = Math.atan(Math.tan((55 / 2) * (Math.PI / 180)) * narrow);
    camera.fov = Math.min(100, (halfAngle * 2 * 180) / Math.PI);
    // On a phone held upright both happen in full, so that all four link
    // stones stay on screen.
    const upright = Math.min(narrow - 1, 1);
    distance = CAMERA_DISTANCE + upright * 3.5;
    camera.updateProjectionMatrix(); // must be called after changing aspect
    return upright;
  }

  update(0);
  return { camera, update, resize, setPush: (amount) => (push = amount) };
}

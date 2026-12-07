/*
 * sound.js — the forest's wind, the dungeon's hum, and the crow's caw.
 *
 * WHAT IT IS
 * Three sounds, all made in code as they play. There are no sound files.
 *
 * HOW IT WORKS
 * The browser's Web Audio system is a box of small parts ("nodes") that
 * you wire together: things that make a signal, things that shape it, and
 * the loudspeaker at the end.
 * - "Noise" is hiss: every pitch at once. Passed through a filter that
 *   only lets low pitches by, hiss becomes wind.
 * - An "oscillator" hums at one pitch. Two of them a hair apart beat
 *   slowly against each other, which is the dungeon's drone.
 * - A "gain" is a volume knob. Turning knobs slowly, by hand or with a
 *   very slow oscillator, is what makes the sounds breathe.
 * - Browsers do not allow a page to make sound until the visitor has
 *   clicked or pressed something, so the sound starts switched off and is
 *   turned on with the button (or the M key). The choice is remembered.
 */

const KEY = 'sound'; // where the choice is remembered

export function createSound() {
  let context = null; // made on the first switch-on
  let master = null;
  let forest = null;
  let dungeon = null;
  let on = false;
  let below = 0; // 0 = in the forest, 1 = in the dungeon
  let dripTimer = 0;

  // Two seconds of hiss, played round and round.
  function noise() {
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      // Each value leans on the one before, which takes the harsh edge off.
      last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
      data[i] = last * 6;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.start();
    return source;
  }
  function gain(amount, into) {
    const node = context.createGain();
    node.gain.value = amount;
    node.connect(into);
    return node;
  }
  function filter(type, pitch, into, sharpness = 0.7) {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = pitch;
    node.Q.value = sharpness;
    node.connect(into);
    return node;
  }
  // A very slow oscillator that turns a knob up and down by itself.
  function sway(knob, rate, depth) {
    const slow = context.createOscillator();
    slow.frequency.value = rate;
    const amount = context.createGain();
    amount.gain.value = depth;
    slow.connect(amount).connect(knob);
    slow.start();
  }
  function hum(pitch, loudness, into) {
    const tone = context.createOscillator();
    tone.type = 'sine';
    tone.frequency.value = pitch;
    tone.connect(gain(loudness, into));
    tone.start();
  }

  function build() {
    context = new AudioContext();
    master = gain(0, context.destination);

    // THE FOREST: low wind that rises and falls, and a faint stir of leaves.
    forest = gain(1, master);
    const wind = gain(0.5, forest);
    const windTone = filter('lowpass', 420, wind);
    noise().connect(windTone);
    sway(wind.gain, 0.07, 0.22); // gusts, about every 14 seconds
    sway(windTone.frequency, 0.045, 160);
    const leaves = gain(0.05, forest);
    noise().connect(filter('bandpass', 3200, leaves, 0.6));
    sway(leaves.gain, 0.11, 0.035);

    // THE DUNGEON: a deep drone, air moving in stone, and water dripping.
    dungeon = gain(0, master);
    const drone = gain(0.5, dungeon);
    hum(55, 0.5, drone);
    hum(55.6, 0.5, drone); // a hair apart: the two beat slowly
    hum(82.4, 0.16, drone);
    hum(164.8, 0.04, drone);
    sway(drone.gain, 0.05, 0.14);
    const air = gain(0.22, dungeon);
    noise().connect(filter('lowpass', 180, air));
    // An echo: sound goes into a delay and a little of it is fed back in.
    const echo = context.createDelay(1);
    echo.delayTime.value = 0.37;
    const again = gain(0.45, echo);
    echo.connect(again);
    echo.connect(gain(0.5, dungeon));
    dungeon.echo = echo;
  }

  // One drop of water: a short high note that falls in pitch, with echoes.
  function drip() {
    if (!on || below < 0.5) return;
    const now = context.currentTime;
    const tone = context.createOscillator();
    const high = 900 + Math.random() * 900;
    tone.frequency.setValueAtTime(high, now);
    tone.frequency.exponentialRampToValueAtTime(high * 0.55, now + 0.09);
    const loud = context.createGain();
    loud.gain.setValueAtTime(0.0001, now);
    loud.gain.exponentialRampToValueAtTime(0.12, now + 0.004);
    loud.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    tone.connect(loud);
    loud.connect(dungeon);
    loud.connect(dungeon.echo);
    tone.start(now);
    tone.stop(now + 0.2);
  }
  function scheduleDrip() {
    dripTimer = setTimeout(() => {
      drip();
      scheduleDrip();
    }, 1800 + Math.random() * 5200);
  }

  // The crow: two or three harsh calls. A buzzing tone, made rough by
  // switching its loudness up and down very fast, through a filter that
  // gives it the hollow sound of a throat. loudness: 0 to 1.
  function caw(loudness = 1) {
    if (!on || below > 0.5) return;
    const calls = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < calls; i++) {
      const start = context.currentTime + 0.05 + i * (0.34 + Math.random() * 0.06);
      const long = 0.2 + Math.random() * 0.07;
      const voice = context.createOscillator();
      voice.type = 'sawtooth';
      const pitch = 520 + Math.random() * 60;
      voice.frequency.setValueAtTime(pitch, start);
      voice.frequency.linearRampToValueAtTime(pitch * 1.12, start + long * 0.25);
      voice.frequency.linearRampToValueAtTime(pitch * 0.78, start + long);
      const rough = context.createGain(); // the rasp
      rough.gain.value = 0.55;
      const rasp = context.createOscillator();
      rasp.type = 'square';
      rasp.frequency.value = 68 + Math.random() * 14;
      const raspDepth = context.createGain();
      raspDepth.gain.value = 0.45;
      rasp.connect(raspDepth).connect(rough.gain);
      const shape = context.createGain(); // loud at once, then dying away
      shape.gain.setValueAtTime(0.0001, start);
      shape.gain.exponentialRampToValueAtTime(0.16 * loudness, start + 0.02);
      shape.gain.setValueAtTime(0.16 * loudness, start + long * 0.6);
      shape.gain.exponentialRampToValueAtTime(0.0001, start + long);
      const throat = filter('bandpass', 1500, shape, 1.4);
      const breath = filter('bandpass', 2600, shape, 2);
      voice.connect(rough);
      rough.connect(throat);
      rough.connect(breath);
      shape.connect(forest);
      voice.start(start);
      rasp.start(start);
      voice.stop(start + long + 0.05);
      rasp.stop(start + long + 0.05);
    }
  }

  // Turn the sound on or off. Must be called from a click or a key press.
  function set(wanted) {
    on = wanted;
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {
      // Private windows may refuse to remember; the sound still works.
    }
    if (on && !context) build();
    if (!context) return;
    if (on) context.resume();
    master.gain.setTargetAtTime(on ? 0.5 : 0, context.currentTime, 0.4);
    clearTimeout(dripTimer);
    if (on) scheduleDrip();
    else setTimeout(() => !on && context.suspend(), 2500); // stop working once it has faded
  }

  // amount: 0 = in the forest, 1 = in the dungeon. Called every frame.
  function setBelow(amount) {
    if (amount === below) return;
    below = amount;
    if (!context) return;
    forest.gain.setTargetAtTime(1 - amount, context.currentTime, 0.25);
    dungeon.gain.setTargetAtTime(amount, context.currentTime, 0.25);
  }

  let remembered = false;
  try {
    remembered = localStorage.getItem(KEY) === 'on';
  } catch {
    // No memory available: start silent.
  }

  // For checking in the browser console: is anything actually sounding?
  function level() {
    if (!context) return null;
    const meter = context.createAnalyser();
    master.connect(meter);
    return new Promise((done) => {
      setTimeout(() => {
        const data = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(data);
        master.disconnect(meter);
        done({ state: context.state, peak: Math.max(...data.map(Math.abs)), below });
      }, 400);
    });
  }

  return { set, isOn: () => on, remembered, setBelow, caw, level };
}

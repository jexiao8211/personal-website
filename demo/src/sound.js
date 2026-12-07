/*
 * sound.js — the forest's air, the dungeon's hum, and the crow.
 *
 * WHAT IT IS
 * Two recordings (the forest, and a real crow's caw, in public/sounds) and
 * a handful of sounds made in code as they play (a faint wind under the
 * forest, the dungeon, the crow's wings).
 *
 * HOW IT WORKS
 * The browser's Web Audio system is a box of small parts ("nodes") that
 * you wire together: things that make a signal, things that shape it, and
 * the loudspeaker at the end.
 * - A recording is fetched, unpacked into a long list of numbers (a
 *   "buffer"), and played from that list.
 * - THE OLD-CONSOLE SOUND. A recording is a list of loudness values, many
 *   thousand a second. Old consoles had little memory, so they kept far
 *   fewer values a second and stored each one coarsely. retro() does the
 *   same to our recordings: it keeps one value where there were several
 *   and rounds it to one of a few hundred steps. The result is duller and
 *   a little gritty, like the picture.
 * - "Noise" is hiss: every pitch at once. Passed through a filter that
 *   only lets low pitches by, hiss becomes wind; a very short puff of it
 *   is a wingbeat.
 * - An "oscillator" hums at one pitch. Two of them a hair apart beat
 *   slowly against each other, which is the dungeon's drone.
 * - A "gain" is a volume knob. Turning knobs slowly, by hand or with a
 *   very slow oscillator, is what makes the sounds breathe.
 * - Browsers do not allow a page to make sound until the visitor has
 *   clicked or pressed something, so the sound starts switched off and is
 *   turned on with the button (or the M key). The choice is remembered.
 */

const KEY = 'sound'; // where the choice is remembered

// Knobs to turn by ear.
const RETRO_RATE = 11025; // values kept per second (a CD keeps 44,100)
const RETRO_STEPS = 256; // how many loudness steps each value may take
const FOREST_LOUD = 0.22; // the forest recording
const FOREST_SOFT = 1400; // pitches above this are turned down in it. Birdsong is mostly above 2000: lower = fewer birds, duller
const WIND_LOUD = 0.1; // the made-up wind under it: one tenth of what it was
const CAW_LOUD = 0.4;
const FLAP_LOUD = 0.45;

export function createSound() {
  let context = null; // made on the first switch-on
  let master = null;
  let forest = null;
  let dungeon = null;
  let on = false;
  let below = 0; // 0 = in the forest, 1 = in the dungeon
  let dripTimer = 0;
  let hiss = null; // the noise buffer, shared by everything that uses it
  let cawSound = null; // the crow recording, once it has arrived

  // Fetch a recording and make it sound like an old console's (see the top).
  async function recording(file) {
    const reply = await fetch(`sounds/${file}`);
    const heard = await context.decodeAudioData(await reply.arrayBuffer());
    return retro(heard);
  }
  function retro(heard) {
    const step = Math.max(1, Math.round(heard.sampleRate / RETRO_RATE));
    const half = RETRO_STEPS / 2;
    const out = context.createBuffer(1, heard.length, heard.sampleRate);
    const data = out.getChannelData(0);
    let loudest = 0;
    for (let from = 0; from < heard.length; from += step) {
      const to = Math.min(from + step, heard.length);
      let sum = 0; // the average of this stretch, over both ears
      for (let c = 0; c < heard.numberOfChannels; c++) {
        const channel = heard.getChannelData(c);
        for (let i = from; i < to; i++) sum += channel[i];
      }
      const value = sum / ((to - from) * heard.numberOfChannels);
      loudest = Math.max(loudest, Math.abs(value));
      data.fill(value, from, to); // held for the whole stretch
    }
    // Recordings arrive at all sorts of loudness. Bring the loudest moment
    // up to nearly full, then round every value to its step.
    const lift = loudest > 0 ? 0.9 / loudest : 1;
    for (let i = 0; i < data.length; i++) data[i] = Math.round(data[i] * lift * half) / half;
    return out;
  }
  // The part of a recording that is not silence, so a loop has no gap in it.
  function sounding(buffer) {
    const data = buffer.getChannelData(0);
    let first = 0;
    let last = data.length - 1;
    while (first < last && data[first] === 0) first++;
    while (last > first && data[last] === 0) last--;
    return [first / buffer.sampleRate, (last + 1) / buffer.sampleRate];
  }

  // Two seconds of hiss, played round and round.
  function noise() {
    if (!hiss) {
      hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = hiss.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        // Each value leans on the one before, which takes the harsh edge off.
        last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
        data[i] = last * 6;
      }
    }
    const source = context.createBufferSource();
    source.buffer = hiss;
    source.loop = true;
    source.start(0, Math.random() * 2); // each user starts somewhere else in it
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

    // THE FOREST: a recording of one, played round and round, and under it,
    // very quietly, a made-up wind that rises and falls.
    forest = gain(1 - below, master); // you may already be in the dungeon when the sound is switched on
    recording('forest.mp3')
      .then((buffer) => {
        const loop = context.createBufferSource();
        loop.buffer = buffer;
        loop.loop = true;
        [loop.loopStart, loop.loopEnd] = sounding(buffer);
        // Two filters one after the other cut the high pitches twice as hard.
        loop.connect(filter('lowpass', FOREST_SOFT, filter('lowpass', FOREST_SOFT, gain(FOREST_LOUD, forest))));
        loop.start(0, loop.loopStart);
      })
      .catch(() => {}); // no recording: the wind alone
    recording('caw.wav')
      .then((buffer) => (cawSound = buffer))
      .catch(() => {});
    const made = gain(WIND_LOUD, forest);
    const wind = gain(0.5, made);
    const windTone = filter('lowpass', 420, wind);
    noise().connect(windTone);
    sway(wind.gain, 0.07, 0.22); // gusts, about every 14 seconds
    sway(windTone.frequency, 0.045, 160);
    const leaves = gain(0.05, made);
    noise().connect(filter('bandpass', 3200, leaves, 0.6));
    sway(leaves.gain, 0.11, 0.035);

    // THE DUNGEON: a deep drone, air moving in stone, and water dripping.
    dungeon = gain(below, master);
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

  // The crow's call: the recording, a little higher or lower each time so
  // it never sounds quite the same twice. loudness: 0 to 1.
  function caw(loudness = 1) {
    if (!on || below > 0.5 || !cawSound) return;
    const call = context.createBufferSource();
    call.buffer = cawSound;
    call.playbackRate.value = 0.92 + Math.random() * 0.16;
    call.connect(gain(CAW_LOUD * loudness, forest));
    call.start();
  }

  // One wingbeat: a short soft puff of air. Hiss through a filter that
  // keeps the middle pitches, loud at once and gone in a tenth of a second.
  function flap(loudness = 1) {
    if (!on || below > 0.5) return;
    const now = context.currentTime;
    const shape = gain(0, forest);
    shape.gain.setValueAtTime(0.0001, now);
    shape.gain.exponentialRampToValueAtTime(FLAP_LOUD * loudness, now + 0.025);
    shape.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    const air = filter('bandpass', 1500 + Math.random() * 500, shape, 0.8);
    air.frequency.setValueAtTime(air.frequency.value, now);
    air.frequency.exponentialRampToValueAtTime(700, now + 0.13); // the pitch falls as the wing comes down
    const puff = noise();
    puff.connect(air);
    puff.stop(now + 0.15);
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
    master.gain.setTargetAtTime(on ? 0.5 : 0, context.currentTime, on ? 0.4 : 0.08); // in gently, out at once
    clearTimeout(dripTimer);
    if (on) scheduleDrip();
    else setTimeout(() => !on && context.suspend(), 600); // stop working once it has faded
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
        done({ state: context.state, peak: Math.max(...data.map(Math.abs)), below, forestKnob: forest.gain.value, dungeonKnob: dungeon.gain.value, cawReady: !!cawSound });
      }, 400);
    });
  }

  return { set, isOn: () => on, remembered, setBelow, caw, flap, level };
}

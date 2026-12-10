// A small, dependency-free Web Audio implementation of the report's ideas.
// Composition is pure data; this file performs it.

import { GENRES } from './data.js';

const PARTS = ['keys', 'bass', 'drums', 'lead', 'texture'];
const TRIMS = { keys: 0.9, bass: 0.92, drums: 0.78, lead: 1.12, texture: 0.58 };
const PANS = { keys: -0.22, bass: 0, drums: 0.16, lead: -0.06, texture: 0.3 };
const SENDS = { keys: 0.2, bass: 0.04, drums: 0.1, lead: 0.24, texture: 0.3 };
const LAGS = { keys: 0.011, bass: 0, drums: 0, lead: 0.009, texture: 0.006 };

export function audioRandom(seed) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  let state =
    (Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
      Math.imul(h2 ^ (h2 >>> 13), 3266489909)) >>>
    0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (random, list) => list[Math.floor(random() * list.length)];
export const mtof = (midi) => 440 * 2 ** ((midi - 69) / 12);

const COMP_PATTERNS = {
  lofi: {
    underHook: [
      [[0, 2.2], [2.75, 1.05]],
      [[0.5, 2.7]],
      [[0, 1.25], [1.5, 1.9]],
    ],
    alone: [
      [[0, 1.45], [1.5, 2.15]],
      [[0, 1.05], [2.5, 1.25]],
      [[0, 1.45], [1.5, 0.35], [2.5, 1.2]],
    ],
  },
  ambient: {
    underHook: [[[0, 3.85]]],
    alone: [[[0, 3.85]]],
  },
  bossa: {
    underHook: [
      [[0, 1.05], [1.5, 0.8], [2.5, 1.1]],
      [[0.5, 0.8], [1.5, 0.9], [2.75, 0.9]],
    ],
    alone: [
      [[0, 1.15], [1.5, 0.8], [2.5, 1.1]],
      [[0.5, 0.8], [1.5, 0.9], [2.5, 0.65], [3.25, 0.55]],
    ],
  },
  synthwave: {
    underHook: [
      [[0.5, 0.32], [1.5, 0.32], [2.5, 0.32], [3.5, 0.32]],
      [[0, 0.32], [1, 0.32], [2, 0.32], [3, 0.32]],
    ],
    alone: [
      [[0, 1.6], [2, 1.6]],
      [[0.5, 0.3], [1.5, 0.3], [2.5, 0.3], [3.5, 0.3]],
    ],
  },
};

function chooseComp(genre, hasHook, random) {
  const bank = COMP_PATTERNS[genre.id];
  return pick(random, hasHook ? bank.underHook : bank.alone);
}

function writeHook(notes, genre, barBeat, loopIndex, dynamic) {
  const phrase = genre.hook[loopIndex % genre.hook.length];
  for (const [at, len, midi] of phrase) {
    notes.push({
      at: barBeat + at,
      len,
      midi,
      vel: (genre.id === 'synthwave' ? 0.34 : 0.26) * dynamic,
      part: 'lead',
    });
  }
}

function writeKeys(notes, genre, chord, barBeat, pattern, dynamic, random) {
  for (const [offset, len] of pattern) {
    chord.voicing.forEach((midi, i) => {
      const jitter = (random() - 0.5) * 0.012;
      notes.push({
        at: barBeat + offset + i * 0.008 + jitter,
        len: Math.max(0.18, len - 0.06),
        midi,
        vel: (genre.id === 'ambient' ? 0.24 : 0.29) * dynamic,
        part: 'keys',
      });
    });
  }
}

function writeBass(notes, genre, chord, barBeat, dynamic, random, hasDrums) {
  const style = genre.bassStyle;
  if (style === 'pulse') {
    for (let i = 0; i < 8; i++) {
      const octave = i % 2 === 1 ? 12 : 0;
      notes.push({
        at: barBeat + i * 0.5,
        len: 0.34,
        midi: chord.root + octave,
        vel: (i === 0 ? 0.38 : 0.26) * dynamic,
        part: 'bass',
      });
    }
    return;
  }

  const patterns = hasDrums
    ? [
        [[0, 2.4, 'R'], [2.5, 1.15, 'F']],
        [[0, 3.35, 'R']],
        [[0, 1.35, 'R'], [1.5, 0.4, 'O'], [2.5, 1.15, 'F']],
      ]
    : [
        [[0, 3.6, 'R']],
        [[0, 1.5, 'R'], [2.5, 1.3, 'R']],
      ];
  const pattern = pick(random, patterns);
  for (const [offset, len, role] of pattern) {
    const midi =
      role === 'F' ? chord.fifth : role === 'O' ? chord.root + 12 : chord.root;
    notes.push({
      at: barBeat + offset,
      len,
      midi,
      vel: (style === 'sub' ? 0.2 : 0.33) * dynamic,
      part: 'bass',
    });
  }
}

function writeTexture(notes, genre, chord, barBeat, dynamic, random) {
  if (genre.texture === 'vibes') {
    const order = [0, 2, 1, 3];
    const spots = [1.5, 2.5, 3.5];
    spots.forEach((offset, i) => {
      if (random() < 0.22) return;
      notes.push({
        at: barBeat + offset,
        len: 0.42,
        midi: chord.voicing[order[i % order.length]] + 12,
        vel: 0.105 * dynamic,
        part: 'texture',
      });
    });
  } else if (genre.texture === 'air') {
    [chord.voicing[2] + 12, chord.voicing[3] + 12].forEach((midi, i) => {
      notes.push({
        at: barBeat + i * 0.08,
        len: 3.7,
        midi,
        vel: 0.085 * dynamic,
        part: 'texture',
      });
    });
  } else if (genre.texture === 'pluck') {
    [1.5, 3.5].forEach((offset, i) => {
      notes.push({
        at: barBeat + offset,
        len: 0.35,
        midi: chord.voicing[(i + 1) % chord.voicing.length] + 12,
        vel: 0.11 * dynamic,
        part: 'texture',
      });
    });
  } else if (genre.texture === 'arp') {
    for (let i = 0; i < 8; i++) {
      notes.push({
        at: barBeat + i * 0.5,
        len: 0.28,
        midi: chord.voicing[i % chord.voicing.length] + 12,
        vel: (i % 2 === 0 ? 0.14 : 0.09) * dynamic,
        part: 'texture',
      });
    }
  }
}

function writeDrums(notes, genre, barBeat, barIndex, section, dynamic, random) {
  const push = (at, drum, vel, len = 0.2) =>
    notes.push({
      at: barBeat + at,
      len,
      midi: 0,
      vel: vel * dynamic,
      part: 'drums',
      drum,
    });

  if (genre.drumStyle === 'brush') {
    push(0, 'kick', 0.5, 0.35);
    if (random() > 0.3) push(2.5, 'kick', 0.29, 0.3);
    push(1, 'rim', 0.24);
    push(3, 'rim', 0.3);
    [0, 1, 2, 3].forEach((beat) => push(beat, 'brush', 0.15, 0.3));
    [0.5, 1.5, 2.5, 3.5].forEach((beat) =>
      push(beat, 'hat', random() < 0.35 ? 0.055 : 0.075, 0.12),
    );
    if (barIndex === section.bars - 1 && section.bars >= 4) {
      push(3.55, 'rim', 0.18);
      push(3.7, 'rim', 0.14);
      push(3.84, 'rim', 0.2);
    }
  } else if (genre.drumStyle === 'bossa') {
    push(0, 'kick', 0.36, 0.3);
    if (random() < 0.5) push(2, 'kick', 0.22, 0.25);
    push(1.5, 'rim', 0.18);
    push(3.5, 'rim', 0.22);
    for (let i = 0; i < 8; i++) {
      push(i * 0.5, 'shaker', i % 2 === 0 ? 0.11 : 0.07, 0.1);
    }
  } else if (genre.drumStyle === 'four') {
    [0, 1, 2, 3].forEach((beat) => push(beat, 'kick', 0.43, 0.28));
    push(1, 'clap', 0.22);
    push(3, 'clap', 0.25);
    for (let i = 0; i < 8; i++) {
      push(i * 0.5, 'hat', i % 2 === 0 ? 0.055 : 0.075, 0.09);
    }
    push(3.75, 'snare', 0.16, 0.14);
  }
}

export function generateTake(genreId, seed, options = {}) {
  const genre = GENRES[genreId] ?? GENRES.lofi;
  const random = audioRandom(`piece:${genre.id}:${seed}`);
  const swingAmount = options.swing ?? genre.swing;
  const humanAmount = options.humanize ?? genre.humanize;
  const notes = [];
  const chart = [];
  const form = [];
  let bar = 0;

  for (const section of genre.form) {
    let comp = null;
    let hasHook = section.layers.includes('hook');
    const sectionStart = bar;
    const dynamic = section.dynamic ?? 1;

    comp = chooseComp(genre, hasHook, random);

    for (let b = 0; b < section.bars; b++, bar++) {
      const barBeat = bar * 4;
      const loopIndex = b % 4; // every section starts at the top of the loop
      const chord = genre.loop[loopIndex];
      chart.push({ at: barBeat, len: 4, chord });

      if (section.layers.includes('hook')) {
        writeHook(notes, genre, barBeat, loopIndex, dynamic);
      }
      if (section.layers.includes('keys')) {
        writeKeys(notes, genre, chord, barBeat, comp, dynamic, random);
      }
      if (section.layers.includes('bass')) {
        writeBass(notes, genre, chord, barBeat, dynamic, random, section.layers.includes('drums'));
      }
      if (section.layers.includes('texture')) {
        writeTexture(notes, genre, chord, barBeat, dynamic, random);
      }
      if (section.layers.includes('drums')) {
        writeDrums(notes, genre, barBeat, b, section, dynamic, random);
      }
    }

    form.push({
      ...section,
      startBar: sectionStart,
      endBar: bar,
      startBeat: sectionStart * 4,
      endBeat: bar * 4,
    });
  }

  // Endings matter. A final home chord, a root, and air after the form.
  const endBeat = bar * 4;
  const home = genre.loop[genre.homeIndex ?? 0];
  home.voicing.forEach((midi) => {
    notes.push({ at: endBeat, len: 6, midi, vel: 0.24, part: 'keys' });
  });
  notes.push({ at: endBeat, len: 6, midi: home.root, vel: 0.24, part: 'bass' });
  notes.push({
    at: endBeat,
    len: 7,
    midi: home.voicing[3] + 12,
    vel: 0.1,
    part: 'texture',
  });
  if (genre.id === 'lofi' || genre.id === 'bossa') {
    [0, 1, 2].forEach((i) => {
      notes.push({
        at: endBeat + i * 0.06,
        len: 0.25,
        midi: 0,
        vel: 0.12,
        part: 'drums',
        drum: 'brush',
      });
    });
  }

  const totalBeats = endBeat + 8;
  const swung = notes.map((note) => {
    const beat = Math.floor(note.at + 1e-9);
    const frac = note.at - beat;
    if (Math.abs(frac - 0.5) < 1e-6) {
      return { ...note, at: beat + swingAmount };
    }
    return note;
  });

  const human = swung.map((note) => {
    const timing = note.at > 0 ? (random() - 0.5) * 0.018 * humanAmount : 0;
    const velocity = note.vel * (1 + (random() - 0.5) * 0.1 * humanAmount);
    return {
      ...note,
      at: Math.max(0, note.at + timing),
      vel: Math.min(0.72, Math.max(0.015, velocity)),
    };
  });

  human.sort((a, b) => a.at - b.at || a.midi - b.midi);

  const beatSeconds = 60 / genre.bpm;
  const events = human
    .map((note) => ({
      time:
        note.at * beatSeconds +
        (LAGS[note.part] ?? 0) +
        (note.part === 'drums' ? 0.008 : 0),
      dur: note.len * beatSeconds,
      midi: note.midi,
      vel: note.vel,
      part: note.part,
      drum: note.drum,
    }))
    .sort((a, b) => a.time - b.time);

  const titleRandom = audioRandom(`title:${genre.id}:${seed}`);
  const title = pick(titleRandom, genre.titles);

  return {
    genreId: genre.id,
    genre,
    seed,
    title,
    bpm: genre.bpm,
    swing: swingAmount,
    key: genre.key,
    beats: totalBeats,
    duration: totalBeats * beatSeconds,
    notes: human,
    events,
    chart,
    form,
  };
}

function makeNoise(ctx, seconds = 2.2, seed = 'noise') {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const random = audioRandom(seed);
  for (let i = 0; i < length; i++) data[i] = random() * 2 - 1;
  return buffer;
}

function makeVinyl(ctx) {
  const seconds = 4;
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    const random = audioRandom(`vinyl:${ch}`);
    let hiss = 0;
    for (let i = 0; i < length; i++) {
      hiss += 0.06 * ((random() * 2 - 1) - hiss);
      data[i] = hiss * 0.055;
    }
    let slot = 0;
    while (slot < seconds * 4) {
      const at = Math.floor((slot / 4 + random() * 0.18) * ctx.sampleRate);
      if (at < length) {
        const amp = (0.08 + random() * 0.24) * (random() < 0.12 ? 1.7 : 1);
        for (let k = 0; k < 90 && at + k < length; k++) {
          data[at + k] += (random() * 2 - 1) * amp * Math.exp(-k / 18);
        }
      }
      slot += 1;
    }
    // Fade the seam so the loop does not click.
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const w = i / fade;
      data[i] *= w;
      data[length - 1 - i] *= w;
    }
  }
  return buffer;
}

function makeImpulse(ctx) {
  const seconds = 1.5;
  const pre = Math.floor(ctx.sampleRate * 0.02);
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    const random = audioRandom(`room:${ch}`);
    let smooth = 0;
    for (let i = pre; i < length; i++) {
      const t = (i - pre) / (length - pre);
      smooth += (0.42 - t * 0.28) * ((random() * 2 - 1) - smooth);
      data[i] = smooth * Math.exp(-5.6 * t) * 0.42;
    }
  }
  return buffer;
}

function clipperCurve(k = 1.35, ceiling = 0.9) {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 1024 - 1;
    curve[i] = (Math.tanh(k * x) / Math.tanh(k)) * ceiling;
  }
  return curve;
}

const clampAmbient = (x) => Math.max(0.0001, x);

function ampEnvelope(gain, at, peak, attack, hold, release) {
  const g = gain.gain;
  const end = at + Math.max(attack + 0.02, hold);
  g.setValueAtTime(0.0001, at);
  g.exponentialRampToValueAtTime(clampAmbient(peak), at + attack);
  g.setValueAtTime(clampAmbient(peak), end);
  g.exponentialRampToValueAtTime(0.0001, end + release);
  return end + release + 0.03;
}

function stopAndCleanup(source, nodes, stopAt) {
  try {
    source.stop(stopAt);
  } catch {
    // The source may already have been stopped.
  }
  source.onended = () => {
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
    }
  };
}

export class AudioEngine extends EventTarget {
  constructor() {
    super();
    this.ctx = null;
    this.master = null;
    this.musicInput = null;
    this.musicBus = null;
    this.analyser = null;
    this.reverb = null;
    this.reverbWet = null;
    this.noiseBuffer = null;
    this.vinylBuffer = null;
    this.previewSends = [];
    this.session = null;
    this.track = null;
    this.playing = false;
    this.vinylOn = true;
    this.volume = 0.78;
    this.layers = { keys: true, bass: true, drums: true, lead: true, texture: true, vinyl: true };
    this.feel = { swing: null, humanize: null };
    this._rampId = null;
  }

  async ensure() {
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) throw new Error('Web Audio is not available in this browser.');
      this.ctx = new Ctor();
      this.build();
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    return this.ctx;
  }

  build() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume * 0.88;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -16;
    this.compressor.knee.value = 14;
    this.compressor.ratio.value = 4.5;
    this.compressor.attack.value = 0.006;
    this.compressor.release.value = 0.25;

    this.softClipper = ctx.createWaveShaper();
    this.softClipper.curve = clipperCurve();
    this.softClipper.oversample = '2x';

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.85;

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.93;
    this.musicBus.connect(this.compressor);
    this.compressor.connect(this.softClipper);
    this.softClipper.connect(this.master);
    this.master.connect(ctx.destination);
    this.master.connect(this.analyser);

    this.musicInput = ctx.createGain();
    this.highpass = ctx.createBiquadFilter();
    this.highpass.type = 'highpass';
    this.highpass.frequency.value = 32;
    this.highpass.Q.value = 0.6;
    this.lowShelf = ctx.createBiquadFilter();
    this.lowShelf.type = 'lowshelf';
    this.lowShelf.frequency.value = 120;
    this.lowShelf.gain.value = 1.8;
    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = 7600;
    this.lowpass.Q.value = 0.5;
    this.saturation = ctx.createWaveShaper();
    this.saturation.curve = clipperCurve(0.8, 0.98);
    this.saturation.oversample = '2x';

    this.musicInput.connect(this.highpass);
    this.highpass.connect(this.lowShelf);
    this.lowShelf.connect(this.lowpass);
    this.lowpass.connect(this.saturation);
    this.saturation.connect(this.musicBus);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = makeImpulse(ctx);
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0.3;
    this.reverb.connect(this.reverbWet);
    this.reverbWet.connect(this.musicInput);

    this.noiseBuffer = makeNoise(ctx);
    this.vinylBuffer = makeVinyl(ctx);
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume * 0.88, this.ctx.currentTime, 0.04);
    }
  }

  setFeel(feel = {}) {
    this.feel = {
      swing: typeof feel.swing === 'number' ? feel.swing : null,
      humanize: typeof feel.humanize === 'number' ? feel.humanize : null,
    };
  }

  async play(genreId, seed, options = {}) {
    await this.ensure();
    this._teardownPreview(this.preview);
    this.preview = null;
    this.stop({ silent: true });
    this.lowpass.frequency.setTargetAtTime(
      { lofi: 7200, ambient: 8800, bossa: 10200, synthwave: 11500 }[genreId] ?? 7600,
      this.ctx.currentTime,
      0.1,
    );

    const track = generateTake(genreId, seed, this.feel);
    this.track = track;

    const start = this.ctx.currentTime + 0.12;
    const session = {
      track,
      startTime: start,
      iterationStart: start,
      next: 0,
      gain: this.ctx.createGain(),
      parts: {},
      active: true,
    };
    session.gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    session.gain.gain.linearRampToValueAtTime(0.92, start + 0.18);
    session.gain.connect(this.musicInput);

    for (const part of PARTS) {
      const gain = this.ctx.createGain();
      const panner = this.ctx.createStereoPanner();
      const send = this.ctx.createGain();
      panner.pan.value = PANS[part];
      gain.gain.value = this.layers[part] ? TRIMS[part] : 0;
      gain.connect(panner);
      panner.connect(session.gain);
      send.gain.value = this.layers[part] ? SENDS[part] : 0;
      panner.connect(send);
      send.connect(this.reverb);
      session.parts[part] = { gain, panner, send };
    }

    this.session = session;
    this.playing = true;
    this._startVinyl(start);
    this._schedule();
    session.timer = window.setInterval(() => this._schedule(), 25);
    this._emit('play', { track });
    return track;
  }

  stop(options = {}) {
    if (this.session) {
      const session = this.session;
      session.active = false;
      window.clearInterval(session.timer);
      try {
        const now = this.ctx.currentTime;
        session.gain.gain.cancelScheduledValues(now);
        session.gain.gain.setValueAtTime(session.gain.gain.value, now);
        session.gain.gain.linearRampToValueAtTime(0.0001, now + 0.16);
        window.setTimeout(() => {
          try {
            session.gain.disconnect();
          } catch {
            // Already gone.
          }
        }, 500);
      } catch {
        // Context may have been closed.
      }
      this.session = null;
    }
    this._stopVinyl();
    const wasPlaying = this.playing;
    this.playing = false;
    if (!options.silent && wasPlaying) this._emit('stop', {});
  }

  _startVinyl(at) {
    if (!this.ctx || !this.vinylBuffer || !this.vinylOn || !this.track?.genre.vinyl) {
      this._stopVinyl();
      return;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = this.vinylBuffer;
    source.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.019, at + 1.3);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 5200;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicInput);
    source.start(at, (at * 0.73) % 3.2);
    source.onended = () => {
      for (const node of [source, filter, gain]) {
        try {
          node.disconnect();
        } catch {
          // no-op
        }
      }
    };
    this.vinyl = { source, gain, filter };
  }

  _stopVinyl() {
    if (!this.vinyl) return;
    const v = this.vinyl;
    this.vinyl = null;
    try {
      const now = this.ctx.currentTime;
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setTargetAtTime(0.0001, now, 0.08);
      v.source.stop(now + 0.5);
    } catch {
      // no-op
    }
  }

  setVinyl(on) {
    this.vinylOn = on;
    this.layers.vinyl = on;
    if (!this.ctx) return;
    if (on) {
      if (this.playing && this.track?.genre.vinyl) this._startVinyl(this.ctx.currentTime);
    } else {
      this._stopVinyl();
    }
  }

  setLayer(part, on) {
    this.layers[part] = on;
    if (!this.session) return;
    const nodes = this.session.parts[part];
    if (!nodes) return;
    const now = this.ctx.currentTime;
    const target = on ? TRIMS[part] : 0;
    nodes.gain.gain.cancelScheduledValues(now);
    nodes.gain.gain.setTargetAtTime(target, now, 0.03);
    nodes.send.gain.cancelScheduledValues(now);
    nodes.send.gain.setTargetAtTime(on ? SENDS[part] : 0, now, 0.03);
  }

  _schedule() {
    const s = this.session;
    if (!s || !s.active || !this.ctx) return;
    const now = this.ctx.currentTime;
    const until = now + 0.32;
    let guard = 0;

    while (guard++ < 400) {
      if (s.next >= s.track.events.length) {
        s.next = 0;
        s.iterationStart += s.track.duration + 1.15;
      }
      const event = s.track.events[s.next];
      const abs = s.iterationStart + event.time;
      if (abs > until) break;
      s.next++;
      const left = abs + event.dur - now;
      if (abs < now - 0.09) {
        if (!['keys', 'bass', 'texture'].includes(event.part) || left < 0.25) continue;
        this._playEvent(s, event, now, left);
      } else {
        this._playEvent(s, event, abs, event.dur);
      }
    }
  }

  _playEvent(session, event, at, duration) {
    const out = session.parts[event.part]?.gain;
    if (!out || !session.active) return;
    const genre = session.track.genre;
    const ctx = this.ctx;
    try {
      if (event.part === 'keys') {
        playKeys(ctx, out, at, event.midi, duration, event.vel, genre.keysStyle);
      } else if (event.part === 'bass') {
        playBass(ctx, out, at, event.midi, duration, event.vel, genre.bassStyle);
      } else if (event.part === 'texture') {
        playTexture(ctx, out, at, event.midi, duration, event.vel, genre.texture);
      } else if (event.part === 'lead') {
        playLead(ctx, out, at, event.midi, duration, event.vel, genre.leadStyle, this.noiseBuffer);
      } else if (event.part === 'drums') {
        playDrum(ctx, out, at, event.drum, event.vel, this.noiseBuffer, this.vinylBuffer);
      }
    } catch {
      // A single failed voice should never stop the transport.
    }
  }

  getAnalyser() {
    return this.analyser;
  }

  getProgress() {
    if (!this.session || !this.ctx) return 0;
    const cycle = this.session.track.duration + 1.15;
    const elapsed = Math.max(0, this.ctx.currentTime - this.session.startTime);
    return { elapsed: elapsed % cycle, duration: this.session.track.duration, fraction: Math.min(1, (elapsed % cycle) / this.session.track.duration) };
  }

  async _previewChannel(duration = 3) {
    await this.ensure();
    // Only one audition at a time; clicking around should not layer takes.
    this._teardownPreview(this.preview);
    this.preview = null;
    this._duck(duration);
    const gain = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = 0;
    gain.connect(panner);
    panner.connect(this.musicInput);
    const send = this.ctx.createGain();
    send.gain.value = 0.22;
    panner.connect(send);
    send.connect(this.reverb);
    const preview = { gain, panner, send, timer: null };
    preview.timer = window.setTimeout(() => {
      this._teardownPreview(preview);
      if (this.preview === preview) this.preview = null;
    }, (duration + 1.5) * 1000);
    this.preview = preview;
    return { gain, panner, send };
  }

  _duck(seconds) {
    if (!this.session) return;
    const gain = this.session.gain.gain;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0.15, now, 0.06);
    window.clearTimeout(this._unduckTimer);
    this._unduckTimer = window.setTimeout(() => {
      if (!this.session) return;
      const t = this.ctx.currentTime;
      this.session.gain.gain.cancelScheduledValues(t);
      this.session.gain.gain.setTargetAtTime(0.92, t, 0.18);
    }, Math.max(400, seconds * 1000));
  }

  _teardownPreview(preview) {
    if (!preview) return;
    window.clearTimeout(preview.timer);
    try {
      const now = this.ctx.currentTime;
      preview.gain.gain.cancelScheduledValues(now);
      preview.gain.gain.setTargetAtTime(0.0001, now, 0.03);
    } catch {
      // Context may already be gone.
    }
    window.setTimeout(() => {
      for (const node of [preview.gain, preview.panner, preview.send]) {
        try {
          node.disconnect();
        } catch {
          // no-op
        }
      }
    }, 220);
  }

  async previewInstrument(id, genreId = 'lofi') {
    const genre = GENRES[genreId] ?? GENRES.lofi;
    const channel = await this._previewChannel(2.2);
    const at = this.ctx.currentTime + 0.03;
    const out = channel.gain;
    if (id === 'keys') {
      [60, 64, 67, 71].forEach((midi, i) =>
        playKeys(this.ctx, out, at + i * 0.055, midi, 1.5, 0.28, genre.keysStyle),
      );
    } else if (id === 'bass') {
      playBass(this.ctx, out, at, 41, 0.9, 0.38, 'upright');
      playBass(this.ctx, out, at + 0.7, 48, 0.8, 0.3, 'upright');
      playBass(this.ctx, out, at + 1.35, 43, 0.6, 0.26, 'upright');
    } else if (id === 'drums') {
      playDrum(this.ctx, out, at, 'kick', 0.45, this.noiseBuffer);
      playDrum(this.ctx, out, at, 'brush', 0.2, this.noiseBuffer);
      playDrum(this.ctx, out, at + 0.32, 'hat', 0.09, this.noiseBuffer);
      playDrum(this.ctx, out, at + 0.65, 'rim', 0.26, this.noiseBuffer);
      playDrum(this.ctx, out, at + 0.65, 'brush', 0.14, this.noiseBuffer);
      playDrum(this.ctx, out, at + 1.3, 'kick', 0.3, this.noiseBuffer);
      playDrum(this.ctx, out, at + 1.3, 'brush', 0.18, this.noiseBuffer);
    } else if (id === 'vibes') {
      [72, 76, 79, 83].forEach((midi, i) =>
        playTexture(this.ctx, out, at + i * 0.24, midi, 1.1, 0.2, 'vibes'),
      );
    } else if (id === 'flute') {
      [72, 76, 74, 79].forEach((midi, i) =>
        playLead(this.ctx, out, at + i * 0.3, midi, i === 3 ? 0.9 : 0.28, 0.24, 'flute', this.noiseBuffer),
      );
    }
  }

  async previewHarmony(preset) {
    const beat = 60 / preset.bpm;
    const duration = preset.bars.length * 4 * beat;
    const channel = await this._previewChannel(duration);
    const at = this.ctx.currentTime + 0.04;
    const out = channel.gain;
    preset.bars.forEach((chord, bar) => {
      const start = at + bar * 4 * beat;
      chord.voicing.forEach((midi, i) =>
        playKeys(this.ctx, out, start + i * 0.012, midi, 3.35 * beat, 0.26, 'rhodes'),
      );
      playBass(this.ctx, out, start, chord.root, 3.2 * beat, 0.3, 'upright');
      const brush = this.noiseBuffer;
      [0, 2].forEach((b) => playDrum(this.ctx, out, start + b * beat, 'brush', 0.11, brush));
      playDrum(this.ctx, out, start + beat, 'rim', 0.13, brush);
      playDrum(this.ctx, out, start + 3 * beat, 'rim', 0.13, brush);
    });
    return duration;
  }

  _emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}

// ---------------------------------------------------------------- voices

function playKeys(ctx, out, at, midi, len, vel, style) {
  const f = mtof(midi);
  if (style === 'pad') return playPad(ctx, out, at, midi, len, vel);
  if (style === 'nylon') return playNylon(ctx, out, at, midi, len, vel);
  if (style === 'synth') return playSynthKeys(ctx, out, at, midi, len, vel);

  const carrier = ctx.createOscillator();
  const modulator = ctx.createOscillator();
  const modDepth = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  carrier.type = 'sine';
  modulator.type = 'sine';
  carrier.frequency.value = f;
  modulator.frequency.value = f;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1700 + vel * 5200, at);
  filter.frequency.setTargetAtTime(2100 + vel * 2200, at, 0.25);
  filter.Q.value = 0.4;
  const index = 0.55 + vel * 1.9;
  modDepth.gain.setValueAtTime(f * index, at);
  modDepth.gain.setTargetAtTime(f * 0.1, at + 0.02, 0.4);
  modulator.connect(modDepth);
  modDepth.connect(carrier.frequency);
  carrier.connect(filter);
  filter.connect(amp);
  amp.connect(out);
  const attack = 0.007;
  const end = ampEnvelope(amp, at, 0.19 + vel * 0.12, attack, len, 0.55);
  carrier.start(at);
  modulator.start(at);
  stopAndCleanup(carrier, [carrier, modulator, modDepth, filter, amp], end);
  try {
    modulator.stop(end);
  } catch {
    // no-op
  }

  // A quiet, fast tine partial. On hard notes it adds the Rhodes bark.
  const tine = ctx.createOscillator();
  const tineGain = ctx.createGain();
  tine.type = 'sine';
  tine.frequency.value = f * 14;
  tineGain.gain.setValueAtTime(0.0001, at);
  tineGain.gain.exponentialRampToValueAtTime(0.0001 + 0.026 * vel * vel, at + 0.004);
  tineGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
  tine.connect(tineGain);
  tineGain.connect(out);
  tine.start(at);
  stopAndCleanup(tine, [tine, tineGain], at + 0.16);
}

function playPad(ctx, out, at, midi, len, vel) {
  const f = mtof(midi);
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(900 + vel * 900, at);
  filter.frequency.linearRampToValueAtTime(1500 + vel * 900, at + 0.5);
  filter.Q.value = 0.35;
  const sources = [];
  [-0.07, 0.07].forEach((detune) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = f;
    osc.detune.value = detune * 100;
    osc.connect(filter);
    sources.push(osc);
  });
  const sine = ctx.createOscillator();
  const sineGain = ctx.createGain();
  sine.type = 'sine';
  sine.frequency.value = f;
  sineGain.gain.value = 0.4;
  sine.connect(sineGain);
  sineGain.connect(filter);
  sources.push(sine);
  filter.connect(amp);
  amp.connect(out);
  const end = ampEnvelope(amp, at, 0.08 + vel * 0.06, 0.35, len, 1.4);
  sources.forEach((osc) => {
    osc.start(at);
    try {
      osc.stop(end);
    } catch {
      // no-op
    }
  });
  stopAndCleanup(sources[0], [...sources, sineGain, filter, amp], end);
}

function playSynthKeys(ctx, out, at, midi, len, vel) {
  const f = mtof(midi);
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(500 + vel * 1200, at);
  filter.frequency.linearRampToValueAtTime(2400 + vel * 2600, at + 0.12);
  filter.frequency.setTargetAtTime(1800 + vel * 1200, at + 0.15, 0.7);
  filter.Q.value = 2.2;
  const sources = [];
  [-7, 7].forEach((cents) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = f;
    osc.detune.value = cents;
    osc.connect(filter);
    sources.push(osc);
  });
  filter.connect(amp);
  amp.connect(out);
  const end = ampEnvelope(amp, at, 0.05 + vel * 0.06, 0.08, len, 0.7);
  sources.forEach((osc) => {
    osc.start(at);
    try {
      osc.stop(end);
    } catch {
      // no-op
    }
  });
  stopAndCleanup(sources[0], [...sources, filter, amp], end);
}

function playNylon(ctx, out, at, midi, len, vel) {
  const f = mtof(midi);
  const tri = ctx.createOscillator();
  const saw = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  tri.type = 'triangle';
  saw.type = 'sawtooth';
  tri.frequency.value = f;
  saw.frequency.value = f;
  const sawGain = ctx.createGain();
  sawGain.gain.value = 0.14;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(3200 + vel * 2400, at);
  filter.frequency.exponentialRampToValueAtTime(850, at + 0.22);
  filter.Q.value = 1.2;
  tri.connect(filter);
  saw.connect(sawGain);
  sawGain.connect(filter);
  filter.connect(amp);
  amp.connect(out);
  const end = ampEnvelope(amp, at, 0.13 + vel * 0.08, 0.006, Math.min(len, 1.4), 0.35);
  tri.start(at);
  saw.start(at);
  stopAndCleanup(tri, [tri, saw, sawGain, filter, amp], end);
  try {
    saw.stop(end);
  } catch {
    // no-op
  }
}

function playBass(ctx, out, at, midi, len, vel, style) {
  const f = mtof(midi);

  if (style === 'sub') {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    osc2.type = 'triangle';
    osc2.frequency.value = f * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.18;
    osc.connect(amp);
    osc2.connect(g2);
    g2.connect(amp);
    amp.connect(out);
    const end = ampEnvelope(amp, at, 0.17 + vel * 0.06, 0.45, len, 1.2);
    osc.start(at);
    osc2.start(at);
    stopAndCleanup(osc, [osc, osc2, g2, amp], end);
    try {
      osc2.stop(end);
    } catch {
      // no-op
    }
    return;
  }

  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const body = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  const isPulse = style === 'pulse';
  osc.type = isPulse ? 'sawtooth' : 'triangle';
  sub.type = 'sine';
  osc.frequency.value = f;
  sub.frequency.value = f;
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(isPulse ? f * 2.2 : f * (4 + 5 * vel), at);
  lp.frequency.setTargetAtTime(f * (isPulse ? 1.4 : 1.55), at, isPulse ? 0.04 : 0.07);
  lp.Q.value = isPulse ? 3.6 : 0.8;
  body.type = 'peaking';
  body.frequency.value = 95;
  body.Q.value = 1.4;
  body.gain.value = 3.8;
  const subGain = ctx.createGain();
  subGain.gain.value = 0.32;
  osc.connect(lp);
  lp.connect(body);
  body.connect(amp);
  sub.connect(subGain);
  subGain.connect(amp);
  amp.connect(out);
  const attack = isPulse ? 0.008 : 0.014;
  const end = ampEnvelope(amp, at, 0.17 + vel * 0.08, attack, len, isPulse ? 0.08 : 0.16);
  if (isPulse) {
    osc.detune.setValueAtTime(0, at);
    sub.detune.setValueAtTime(0, at);
  } else {
    osc.detune.setValueAtTime(18, at);
    sub.detune.setValueAtTime(18, at);
    osc.detune.setTargetAtTime(0, at, 0.035);
    sub.detune.setTargetAtTime(0, at, 0.035);
  }
  osc.start(at);
  sub.start(at);
  stopAndCleanup(osc, [osc, sub, subGain, lp, body, amp], end);
  try {
    sub.stop(end);
  } catch {
    // no-op
  }


}

function playTexture(ctx, out, at, midi, len, vel, style) {
  const f = mtof(midi);
  if (style === 'air') {
    const osc = ctx.createOscillator();
    const shimmer = ctx.createOscillator();
    const amp = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    osc.type = 'sine';
    osc.frequency.value = f;
    shimmer.type = 'triangle';
    shimmer.frequency.value = f * 2.01;
    lp.type = 'lowpass';
    lp.frequency.value = 4200;
    const sg = ctx.createGain();
    sg.gain.value = 0.1;
    osc.connect(lp);
    shimmer.connect(sg);
    sg.connect(lp);
    lp.connect(amp);
    amp.connect(out);
    const end = ampEnvelope(amp, at, 0.045 + vel * 0.05, 0.7, len, 1.6);
    osc.start(at);
    shimmer.start(at);
    stopAndCleanup(osc, [osc, shimmer, sg, lp, amp], end);
    try {
      shimmer.stop(end);
    } catch {
      // no-op
    }
    return;
  }
  if (style === 'pluck' || style === 'arp') {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = f;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(style === 'arp' ? 3200 : 2400, at);
    filter.frequency.exponentialRampToValueAtTime(700, at + 0.18);
    osc.connect(filter);
    filter.connect(amp);
    amp.connect(out);
    const end = ampEnvelope(amp, at, 0.08 + vel * 0.08, 0.004, Math.min(len, 0.4), 0.24);
    osc.start(at);
    stopAndCleanup(osc, [osc, filter, amp], end);
    return;
  }

  // Vibraphone: inharmonic partials, each with a different decay.
  const partials = [
    [1, 1, 0.95],
    [4, 0.24, 0.3],
    [10, 0.055, 0.1],
  ];
  const nodes = [];
  const amp = ctx.createGain();
  amp.connect(out);
  amp.gain.setValueAtTime(0.0001, at);
  const peak = 0.09 + vel * 0.11;
  amp.gain.exponentialRampToValueAtTime(peak, at + 0.004);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.6, len) + 0.7);
  const lfo = ctx.createOscillator();
  const lfoDepth = ctx.createGain();
  lfo.frequency.value = 5.4;
  lfoDepth.gain.value = 2.2;
  lfo.connect(lfoDepth);
  lfo.start(at);
  nodes.push(lfo, lfoDepth);
  partials.forEach(([ratio, level, decay]) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = f * ratio;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak * level, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.35, len * decay) + 0.25);
    lfoDepth.connect(osc.detune);
    osc.connect(g);
    g.connect(amp);
    osc.start(at);
    osc.stop(at + Math.max(0.8, len) + 0.6);
    nodes.push(osc, g);
  });
  const last = nodes.find((n) => n instanceof OscillatorNode) ?? lfo;
  const end = at + Math.max(0.8, len) + 0.75;
  try {
    lfo.stop(end);
  } catch {
    // no-op
  }
  stopAndCleanup(last, nodes.concat(amp), end);
}

function playLead(ctx, out, at, midi, len, vel, style, noiseBuffer) {
  const f = mtof(midi);
  if (style === 'bell') {
    [1, 2.76, 4].forEach((ratio, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f * ratio;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime((i === 0 ? 0.12 : 0.025) * (0.5 + vel), at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, at + (i === 0 ? 1.4 : 0.55));
      osc.connect(g);
      g.connect(out);
      osc.start(at);
      stopAndCleanup(osc, [osc, g], at + 1.5);
    });
    return;
  }

  if (style === 'synthlead') {
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    const sources = [];
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(700, at);
    filter.frequency.exponentialRampToValueAtTime(4200 + vel * 3000, at + 0.08);
    filter.frequency.setTargetAtTime(1900, at + 0.12, 0.4);
    filter.Q.value = 3.2;
    [-8, 8].forEach((cents) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.detune.value = cents;
      osc.connect(filter);
      sources.push(osc);
    });
    const vibrato = ctx.createOscillator();
    const depth = ctx.createGain();
    vibrato.frequency.value = 5.3;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(8, at + 0.35);
    vibrato.connect(depth);
    sources.forEach((osc) => depth.connect(osc.detune));
    vibrato.start(at);
    filter.connect(amp);
    amp.connect(out);
    const end = ampEnvelope(amp, at, 0.1 + vel * 0.07, 0.025, len, 0.3);
    sources.forEach((osc) => {
      osc.start(at);
      try {
        osc.stop(end);
      } catch {
        // no-op
      }
    });
    stopAndCleanup(sources[0], [...sources, vibrato, depth, filter, amp], end);
    try {
      vibrato.stop(end);
    } catch {
      // no-op
    }
    return;
  }

  // Flute: a soft tone plus breath, a scoop, and delayed vibrato.
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  const breath = ctx.createBufferSource();
  const breathFilter = ctx.createBiquadFilter();
  const breathGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = f;
  osc.detune.setValueAtTime(-22, at);
  osc.detune.setTargetAtTime(0, at + 0.02, 0.06);
  lp.type = 'lowpass';
  lp.frequency.value = 3000 + vel * 2600;
  lp.Q.value = 0.5;
  osc.connect(lp);
  lp.connect(amp);
  amp.connect(out);
  const vibrato = ctx.createOscillator();
  const depth = ctx.createGain();
  vibrato.frequency.value = 5.1;
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(9 + vel * 5, at + 0.36);
  vibrato.connect(depth);
  depth.connect(osc.detune);
  vibrato.start(at);
  const end = ampEnvelope(amp, at, 0.08 + vel * 0.07, 0.055, len, 0.22);
  osc.start(at);
  stopAndCleanup(osc, [osc, lp, amp, vibrato, depth], end);
  try {
    vibrato.stop(end);
  } catch {
    // no-op
  }

  breath.buffer = noiseBuffer ?? makeNoise(ctx, 1.2, `breath:${midi}`);
  breathFilter.type = 'bandpass';
  breathFilter.frequency.value = f * 2.4;
  breathFilter.Q.value = 7;
  breathGain.gain.setValueAtTime(0.0001, at);
  breathGain.gain.linearRampToValueAtTime(0.023 + vel * 0.018, at + 0.03);
  breathGain.gain.exponentialRampToValueAtTime(0.0001, at + Math.min(0.9, len + 0.25));
  breath.connect(breathFilter);
  breathFilter.connect(breathGain);
  breathGain.connect(out);
  breath.start(at);
  stopAndCleanup(breath, [breath, breathFilter, breathGain], at + Math.min(1, len + 0.3));
}

function playDrum(ctx, out, at, drum, vel, noiseBuffer) {
  if (drum === 'kick') {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(96, at);
    osc.frequency.exponentialRampToValueAtTime(48, at + 0.12);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.24 + vel * 0.24, at + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.34);
    osc.connect(amp);
    amp.connect(out);
    osc.start(at);
    stopAndCleanup(osc, [osc, amp], at + 0.37);
    return;
  }

  if (drum === 'clap' || drum === 'snare') {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    source.buffer = noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = drum === 'clap' ? 1450 : 1900;
    filter.Q.value = drum === 'clap' ? 1.1 : 0.9;
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(0.1 + vel * 0.16, at + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + (drum === 'clap' ? 0.22 : 0.16));
    source.connect(filter);
    filter.connect(amp);
    amp.connect(out);
    source.start(at, (at * 11.7) % 1.2);
    stopAndCleanup(source, [source, filter, amp], at + 0.25);
    if (drum === 'snare') {
      const tone = ctx.createOscillator();
      const tg = ctx.createGain();
      tone.type = 'triangle';
      tone.frequency.value = 185;
      tg.gain.setValueAtTime(0.04 * vel, at);
      tg.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
      tone.connect(tg);
      tg.connect(out);
      tone.start(at);
      stopAndCleanup(tone, [tone, tg], at + 0.14);
    }
    return;
  }

  if (drum === 'rim') {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    const tone = ctx.createOscillator();
    const toneGain = ctx.createGain();
    source.buffer = noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 2.5;
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(0.05 + vel * 0.12, at + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    tone.type = 'triangle';
    tone.frequency.value = 1100;
    toneGain.gain.setValueAtTime(0.03 * vel, at);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(out);
    tone.connect(toneGain);
    toneGain.connect(out);
    source.start(at, (at * 9.2) % 1.4);
    tone.start(at);
    stopAndCleanup(source, [source, filter, amp], at + 0.1);
    stopAndCleanup(tone, [tone, toneGain], at + 0.08);
    return;
  }

  if (drum === 'brush') {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    source.buffer = noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2300, at);
    filter.frequency.linearRampToValueAtTime(4300, at + 0.24);
    filter.Q.value = 1.3;
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(0.04 + vel * 0.1, at + 0.04);
    amp.gain.linearRampToValueAtTime(0.028 + vel * 0.05, at + 0.16);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.36);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(out);
    source.start(at, (at * 5.3) % 1.6);
    stopAndCleanup(source, [source, filter, amp], at + 0.4);
    return;
  }

  if (drum === 'shaker') {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    source.buffer = noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = 5200;
    filter.Q.value = 2.1;
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(0.018 + vel * 0.065, at + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(out);
    source.start(at, (at * 13.1) % 1.1);
    stopAndCleanup(source, [source, filter, amp], at + 0.1);
    return;
  }

  if (drum === 'hat') {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    source.buffer = noiseBuffer;
    filter.type = 'highpass';
    filter.frequency.value = 6200;
    filter.Q.value = 0.8;
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(0.02 + vel * 0.08, at + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.065);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(out);
    source.start(at, (at * 7.7) % 1.8);
    stopAndCleanup(source, [source, filter, amp], at + 0.08);
  }
}

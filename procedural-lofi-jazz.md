# Procedural Lo-Fi Jazz: A Portable Design Report

## How an all-synthesized, algorithmic jazz score was designed, and how to rebuild the method anywhere

---

## Contents

1. [The architecture in one picture](#1-the-architecture-in-one-picture)
2. [Data model and musical time](#2-data-model-and-musical-time)
3. [Deterministic randomness](#3-deterministic-randomness)
4. [Harmony: chord-scale theory as a constraint system](#4-harmony-chord-scale-theory-as-a-constraint-system)
5. [Melody, hooks, and motifs](#5-melody-hooks-and-motifs)
6. [Form and arrangement: loops, hooks, and layers](#6-form-and-arrangement-loops-hooks-and-layers)
7. [Rhythm, groove, and humanisation](#7-rhythm-groove-and-humanisation)
8. [Instrument synthesis](#8-instrument-synthesis-a-small-orchestra-from-first-principles)
9. [Mixing and the lo-fi aesthetic](#9-mixing-and-the-lo-fi-aesthetic)
10. [Scheduling, playback, and streaming](#10-scheduling-playback-and-streaming)
11. [Adaptive music and event-driven sound](#11-adaptive-music-and-event-driven-sound)
12. [Testing and verification without ears](#12-testing-and-verification-without-ears)
13. [Porting blueprint](#13-porting-blueprint-building-this-from-scratch)
14. [Failure modes and hard-won lessons](#14-failure-modes-and-hard-won-lessons)
15. [Appendices](#15-appendices)
16. [Closing: the transferable idea](#closing-the-transferable-idea)

---

## Preface: what this document is

This report describes the complete method used by a reference browser-based game to produce an endless, all-synthesized lo-fi jazz score. No recordings, sample packs, audio files, or network requests are involved. The instruments are synthesized from oscillators, filters, noise, and a small amount of sample-by-sample DSP. The compositions are encoded as note data and then arranged, varied, humanised, mixed, and scheduled by deterministic algorithms.

The musical material and the techniques in the reference implementation were designed by Claude Opus 5.5. No human manually wrote or performed the compositions. This report extracts the transferable engineering and musical ideas so that a brand-new project — a game, a generative album, an installation, a tool, or anything else that needs music — can build its own version without depending on the reference codebase.

The most important thing to understand before reading further:

> **The system is not a random note generator. It is a procedural arranger built around authored musical material.**

That distinction is the difference between music that sounds intentional and music that sounds like a random walk through a scale. The reference system uses randomness only for choices a human player would vary from take to take: timing, velocity, grace notes, ghost notes, fills, which comping pattern to use this section, which piece to play next, and so on. Harmonic identity, melodic hooks, chord voicings, and the overall form are deliberately composed as data. The algorithm then performs, repeats, varies, layers, and mixes that material.

This hybrid approach is the core reusable insight. Everything else in this document supports it.

### Terminology used in this report

- **Piece**: a complete musical unit, expressed as notes plus tempo, length, orchestration, and metadata.
- **Part**: a functional role in the band — keys, lead, texture, bass, kick, rim, brush, ride. Parts are not instruments; they are jobs that an instrument can fill.
- **Voice**: a synthesis function that renders one note on a Web Audio context.
- **Charts**: the chord spans of a piece, used by tests and by orchestration logic.
- **Hook**: a short, repeatable melody, usually four bars, written against a fixed chord loop.
- **Motif**: a very short signature melody associated with a character, place, or idea.
- **Sting**: a short transformed motif used as a dramatic punctuation.
- **Cue**: a non-musical sound effect, although often built from musical voices.
- **Mood**: a high-level state that selects which pieces may play next.
- **Seed**: a string that deterministically determines every random choice in a piece.

### What the method is good at

- Producing minutes of music from a few kilobytes of note data.
- Keeping an entire score in one coherent harmonic and timbral world.
- Making repeated listening pleasant rather than grating.
- Adapting to game state without jump-cutting or leaking information.
- Running entirely in the browser with no audio assets and no network.
- Being testable without ears: determinism, ranges, chords, levels, and scheduling can all be asserted in code.

### What the method deliberately avoids

- Random pitch selection as the main generator.
- Real-time improvisation that invents new harmony every bar.
- One-shot generative pieces that cannot be rehearsed, tested, or tuned.
- Sample libraries and recorded loops.
- Complex music notation software in the runtime.
- Loud, busy, or information-bearing sound effects.

---

## 1. The architecture in one picture

The system is split into two worlds with a hard boundary:

1. **Pure composition and decision code** — deterministic TypeScript. It knows about notes, chords, sections, playlists, moods, settings, and levels. It never touches Web Audio. It runs in Node tests and produces identical output for identical inputs.
2. **A thin audio rendering layer** — Web Audio nodes, buffers, filters, oscillators, and scheduling. Every voice accepts a `BaseAudioContext`, so the same code can render live through an `AudioContext` or offline through an `OfflineAudioContext`.

```
 ┌────────────────────────────────────────────────────────────────┐
 │                        PURE COMPOSITION                        │
 │                                                                │
 │  theory / chord-scale guard                                    │
 │  note + pitch helpers        seeded random generator           │
 │  score writer                groove + humanise + swing         │
 │  chord loop + hooks          section form + arranger           │
 │  motif + sting transforms    playlist / mood / cue decisions   │
 └───────────────────────────────┬────────────────────────────────┘
                                 │  Piece: notes, tempo, parts,
                                 │  orchestration, lag, tonic
                                 ▼
 ┌────────────────────────────────────────────────────────────────┐
 │                       AUDIO RENDERING                          │
 │                                                                │
 │  voice library: keys, mallets, plucked, bass, winds, brass,    │
 │                 strings, drums                                 │
 │  mixer: buses, pan, room send, lo-fi chain, compressor,        │
 │         soft clipper, tape wow, vinyl bed, pump                │
 │  scheduler: look-ahead clock, late-note policy, fades          │
 │  radio: gapless chaining, rests, adaptive selection            │
 └───────────────────────────────┬────────────────────────────────┘
                                 ▼
                            speakers / file
```

### Why this split matters

- **Determinism**: the same seed always produces the same piece. That makes bugs reproducible and lets tests compare exact note lists.
- **Testability**: you can assert that every note is in range, in key, under a velocity ceiling, inside the piece length, and above the comping without rendering a single sample.
- **Portability**: the composition layer can be moved to another language or runtime. Only the synthesis layer depends on Web Audio.
- **Safety**: audio can never mutate game state, saves, replays, or simulation randomness. Audio has its own random generator.
- **Performance**: notes are cheap data. Expensive DSP is created only when a note is actually played.
- **Offline rendering**: the same piece can be rendered to a buffer for level measurement, previews, or export.

### The data flow for one note

```
composer writes a Note { at, len, midi, vel, part }
          │
          ▼
timeline() converts beats to seconds and adds per-part lag
          │
          ▼
scheduler finds notes due within the look-ahead window
          │
          ▼
voice(rig, out, at, frequency(midi), duration, velocity)
          │
          ▼
oscillators / filters / buffers → part gain → pump → pan → lo-fi chain
          → music bus → master → compressor → soft clipper → destination
```

### Recommended module boundaries for a new project

You do not need to copy the reference file layout, but keeping these responsibilities separate pays off:

| Module | Purity | Responsibility |
|---|---|---|
| `theory` | pure | Pitch classes, chord reading, avoid notes, passing tones, roughness |
| `composer` | pure | Note and piece types, pitch parsing, seeded RNG, writer, swing, humanise, timeline |
| `score` | pure | Authored themes and motifs as data |
| `arranger` | pure | Chord loops, hooks, section forms, pattern selection, endings |
| `playlist` | pure | Seeded selection, rests, mood pools, no-repeat rules |
| `director` | pure decisions | Screen/mood/event decisions, cue selection, priorities, hysteresis |
| `settings` | pure | Persistent levels and defensive parsing |
| `voices` | impure | One function per instrument, Web Audio only |
| `physical` | pure DSP | Karplus–Strong, additive piano, vinyl noise, pitch detection |
| `mixer` | impure | Buses, sends, pan, lo-fi chain, compressor, limiter |
| `engine` | impure | Look-ahead scheduler, fades, gapless playback, offline render |
| `cues` | impure | Short effects built from voices and noise |
| `debug` | impure | Audition page, level report, instrument lab |

---

## 2. Data model and musical time

### 2.1 Notes are data, not code

The central type is deliberately small:

```ts
type Part = 'keys' | 'lead' | 'texture' | 'bass'
          | 'kick' | 'rim' | 'brush' | 'ride';

interface Note {
  at: number;    // start, in beats from the start of the piece
  len: number;   // written length, in beats
  midi: number;  // pitch as a MIDI note number; 60 = middle C
  vel: number;   // 0..1, velocity and brightness
  part: Part;    // functional role, not instrument
}

interface Piece {
  id: string;
  title: string;
  bpm: number;
  beats: number;                 // total written length
  notes: Note[];
  lag?: Partial<Record<Part, number>>;          // per-part late offset, ms
  orchestration?: Partial<Record<Part, string>>; // part → instrument id
  tonic?: number;                // pitch class of the home major key
}
```

Why beats rather than seconds in the score:

- The same material can be played at any tempo.
- Rhythmic relationships are readable and testable.
- Swing, humanisation, and lag are applied before conversion to seconds.
- A piece can be transposed or re-orchestrated without rewriting timing.

### 2.2 Conversion to the audio clock

```ts
interface Event {
  time: number;  // seconds from the start of the piece
  dur: number;   // seconds
  midi: number;
  vel: number;
  part: Part;
}

function timeline(piece: Piece): Event[] {
  const beat = 60 / piece.bpm;
  return piece.notes
    .map(n => ({
      time: n.at * beat + (piece.lag?.[n.part] ?? 0) / 1000,
      dur: n.len * beat,
      midi: n.midi,
      vel: n.vel,
      part: n.part,
    }))
    .sort((a, b) => a.time - b.time);
}
```

The per-part `lag` is the lo-fi "laid-back" feel. It is a fixed late offset in milliseconds, not random jitter. A typical small-combo setting:

| Part | Lag |
|---|---|
| rim / snare | 18 ms |
| keys | 10–12 ms |
| lead | 8–10 ms |
| brush | 6 ms |
| bass, kick | 0 ms |

This produces a relaxed ensemble where the melody and comping sit slightly behind the rhythm section. The effect is subtle; 10–20 ms is enough. Larger values sound like a timing mistake.

### 2.3 A writer that reads like sheet music

The reference implementation uses a tiny builder rather than a full notation format:

```ts
type Step = [name: string, beats: number];

class Writer {
  notes: Note[] = [];

  note(part: Part, at: number, len: number, name: string, vel: number) {
    this.notes.push({ at, len, midi: pitch(name), vel, part });
    return this;
  }

  chord(part: Part, at: number, len: number, names: string[], vel: number) {
    for (const name of names) this.note(part, at, len, name, vel);
    return this;
  }

  line(part: Part, at: number, vel: number, steps: Step[], legato = 0.92) {
    let t = at;
    for (const [name, beats] of steps) {
      if (name !== 'r') this.note(part, t, beats * legato, name, vel);
      t += beats;
    }
    return t;
  }
}
```

This supports the three things a composer needs most:

- a single note,
- a chord,
- a melody line with rests and legato.

`'r'` is a rest. `legato` shortens each note to a fraction of its step so successive notes do not butt together. In a lo-fi context, `0.92–0.95` is a good default.

### 2.4 Pitch and frequency

Note names are parsed once, then stored as MIDI numbers:

```ts
const names: Record<string, number> = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
};

function pitch(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error('Not a pitch: ' + name);
  return 12 * (Number(m[3]) + 1)
       + names[m[1]]
       + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
```

MIDI is preferable to hertz in the score because:

- transposition is integer addition,
- pitch-class relationships are modulo 12,
- instrument ranges are easy to express,
- tests can compare numbers directly.

### 2.5 The chord chart

The arranger records the harmony alongside the notes:

```ts
interface ChartSpan {
  at: number;        // beat
  len: number;       // beats
  root: number;      // MIDI root used by the bass
  voicing: number[]; // MIDI notes in the comping voicing
  scale: number[];   // pitch classes available in the piece
}
```

The chart is not needed by the audio engine. It exists so the composition can be validated against its own harmony. The theory guard uses it to ask: "At the moment this note sounds, what chord is it over, and is that note allowed?"

This is a powerful pattern: **write the harmony down as data, then use it as the specification for both the arranger and the tests.**

---

## 3. Deterministic randomness

### 3.1 One seeded generator, never the global RNG

All audio randomness comes from a string-seeded generator. The reference implementation hashes the string with a cyrb53-style function and feeds the result into a mulberry32 generator:

```ts
function audioRandom(seed: string): () => number {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  let state = (Math.imul(h1 ^ (h1 >>> 16), 2246822507)
            ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

Properties that matter:

- It is fast and dependency-free.
- It produces a float in `[0, 1)`.
- The same string always produces the same sequence.
- Different strings produce effectively independent sequences.
- It does not touch `Math.random()` or the host game's simulation RNG.

### 3.2 Seed taxonomy

A single piece is rarely driven by one flat seed. The reference uses structured seed strings so that unrelated decisions stay independent:

```
piece:<piece-id>:<match-seed>
playlist:<match-seed>:<piece-index>
cycle:<match-seed>:<cycle-number>
mood-cycle:<match-seed>:<mood>:<cycle-number>
noise
vinyl
felt:<frequency>:<velocity-bucket>
piano:<frequency>:<velocity-bucket>
```

The exact strings do not matter. The principle does: **namespace every independent random stream.** If all decisions share one generator, adding a new random choice in one place changes every later choice and makes the music difficult to reason about. If each concern has its own seed, you can add a grace-note rule without altering the drum fills.

### 3.3 Determinism as a product feature

Determinism enables:

- replaying the same match with the same music,
- automated tests that compare exact note lists,
- debugging a problematic piece from a report,
- reproducible offline renders,
- "same world, same soundtrack" behaviour,
- stable caching of generated buffers.

A useful discipline: **never seed audio from wall-clock time, frame count, object identity, or iteration order.** Use only stable strings derived from piece identity, match/run identity, and the musical role.

### 3.4 What randomness is allowed to decide

In the reference arranger, randomness may choose:

- which comping rhythm a section uses,
- which bass pattern a section uses,
- whether a later hearing of a hook gets a grace note,
- whether a drum ghost note or fill appears,
- which piece comes next in a shuffled cycle,
- small timing and velocity deviations,
- which of several available tensions an authored voicing contains (if the composer allows it).

It does **not** choose:

- the chord progression,
- the chord roots,
- the core voicings,
- the hook pitches,
- the form,
- the instrument family for a part,
- the key of a piece.

That boundary is the difference between procedural arrangement and stochastic noodling.

---

## 4. Harmony: chord-scale theory as a constraint system

### 4.1 The harmonic vocabulary

The reference score is jazz-derived, so the harmony is built from four-note chords with extensions:

- **Core tones**: root, third, fifth, seventh (or sixth in a sixth chord).
- **Tensions**: ninth, eleventh, thirteenth.
- **Guide tones**: third and seventh, the two notes that define chord quality.
- **Rootless voicings**: the keys play the third, seventh, ninth, and often the fifth, eleventh, or thirteenth; the bass plays the root.
- **Typical qualities**: major 9, minor 11, dominant 13, suspended 9/13, altered dominant, minor 9.

Common four-bar loops in the reference style include:

| Function | Example loop | Character |
|---|---|---|
| ii–V–I–vi | Dm11 → G13 → Cmaj9 → Am11 | Circular, warm, slightly wistful |
| descending IV–iii–ii–I | B♭maj9 → Am11 → Gm11 → Fmaj9 | Calm, falling, lo-fi classic |
| I–vi–IV–V | E♭maj9 → Cm11 → A♭maj9 → B♭9sus4 | Floating, unresolved, spacious |
| i–VI–iv–v | Dm11 → B♭maj9 → Gm11 → C9sus4 | Minor, nocturnal, introspective |
| I–vi–IV–V with 13 | B♭maj9 → Gm11 → E♭maj9 → F13 | Climactic, bright, full |

These are not random progressions. They are functional jazz loops chosen for a mood. The arranger repeats them; it does not reharmonise every bar.

### 4.2 Reading a chord from its root and voicing

The theory module takes a root and the actual MIDI voicing, then derives:

```ts
interface Harmony {
  root: number;           // pitch class
  core: Set<number>;      // root, 3rd, 5th, 7th/6th
  tensions: Set<number>;  // 9th, 11th, 13th present in the voicing
  strong: Set<number>;    // core + tensions − avoid notes
  guides: Set<number>;    // 3rd and 7th
  voiced: Set<number>;    // pitch classes actually voiced
}
```

The algorithm:

```ts
function harmony(root: number, voicing: number[], scale?: Iterable<number>): Harmony {
  const r = pc(root);
  const core = new Set([r]);
  const tensions = new Set<number>();
  const guides = new Set<number>();

  for (const m of voicing) {
    const i = pc(m - r);

    // 3, 4, 7, 6, 10, 11 are core; a 9 is core only in an add9 chord
    // with no seventh present.
    if ([3, 4, 7, 6, 10, 11].includes(i) ||
        (i === 9 && !voicing.some(v => [10, 11].includes(pc(v - r))))) {
      core.add(pc(m));
    } else if (i !== 0) {
      tensions.add(pc(m));
    }

    if ([3, 4, 10, 11].includes(i)) guides.add(pc(m));
  }

  // The natural fifth is always available unless the chord alters it.
  if (!voicing.some(v => [6, 8].includes(pc(v - r)))) core.add(pc(r + 7));

  // A sus4 takes the third's place.
  if (![...core].some(p => [3, 4].includes(pc(p - r)))) {
    for (const t of [...tensions]) {
      if (pc(t - r) === 5) {
        tensions.delete(t);
        core.add(t);
        guides.add(t);
      }
    }
  }

  // Scale tones a 9th, 11th, or 13th above the root become available tensions.
  for (const p of scale ?? []) {
    if ([2, 5, 9].includes(pc(p - r)) && !core.has(pc(p))) tensions.add(pc(p));
  }

  const avoid = (p: number) =>
    [...core].some(c => pc(p - c) === 1);

  const strong = new Set(
    [...core, ...tensions].filter(p => !avoid(p))
  );

  return {
    root: r, core, tensions, strong, guides,
    voiced: new Set(voicing.map(pc)),
  };
}
```

### 4.3 Avoid notes

An **avoid note** is a pitch a semitone above a core tone. Against the chord it sounds like a mistake, not a colour. The classic cases:

- the eleventh over a major third (the natural 11 against the major 3),
- the root over a major seventh (a minor ninth against the seventh),
- a flat ninth over a natural ninth or root, depending on context,
- any scale tone a semitone above a chord tone that is held long enough to be heard as harmony.

The rule is implemented as:

```ts
const avoid = (p: number) =>
  [...core].some(c => pc(p - c) === 1);
```

The `strong` set is `core ∪ tensions` minus avoid notes. This set is the vocabulary for:

- long melody notes,
- notes on strong beats,
- sustained texture notes,
- any note that will be heard as part of the harmony.

Short off-beat notes may use other scale tones as passing or neighbour tones, provided they resolve by step:

```ts
function passing(h: Harmony, scale: Set<number>): Set<number> {
  return new Set(
    [...scale].filter(p =>
      ![...h.core].some(c => pc(p - c) === 1) || h.strong.has(p)
    )
  );
}
```

### 4.4 Guide tones and voice leading

The third and seventh are the **guide tones**. They tell the ear what the chord is, even when the root is in the bass and the upper voices are rootless. Good voicings:

- keep guide tones in the middle register,
- move by small steps from chord to chord,
- avoid minor ninths between any two voices,
- keep the melody above the comping,
- use the ninth, eleventh, or thirteenth as colour, not as a replacement for the third and seventh.

The reference quantifies the harshest interval:

```ts
function roughness(voicing: number[]): number {
  let r = 0;
  for (let i = 0; i < voicing.length; i++) {
    for (let j = i + 1; j < voicing.length; j++) {
      const lo = Math.min(voicing[i], voicing[j]);
      const hi = Math.max(voicing[i], voicing[j]);
      if (pc(hi - lo) === 1) r += hi >= 64 ? 8 : 5;
    }
  }
  return r;
}
```

A minor second or minor ninth between adjacent voices is penalised more in the upper register, where it is more exposed. A voicing search can use this score to choose an inversion that turns a minor ninth into a major seventh or another acceptable interval.

### 4.5 Choosing voicings

The reference does not compute voicings from scratch at runtime. It uses **authored voicings** stored as data, because voicing is one of the most personal and style-defining choices in jazz. The arranger is allowed to:

- choose the register,
- roll the chord slightly,
- add or omit a tension,
- move a voicing an octave,
- re-orchestrate it onto another instrument.

For a new system, two approaches work:

1. **Authored voicings** (recommended for a distinctive style): write each chord as a list of note names in a comfortable middle register, with the bass root separate. Reuse them across pieces.
2. **Constrained search** (useful for large harmonic spaces): generate candidate voicings from the chord tones and available tensions, filter by range and spacing, then score by:
   - number of guide tones present,
   - smoothness of voice leading from the previous chord,
   - absence of minor ninths,
   - closeness to a target register,
   - preference for rootless shapes.

A simple scoring function:

```ts
function voicingScore(candidate: number[], previous: number[] | null): number {
  let score = roughness(candidate) * 10;

  // Reward guide tones in the middle register.
  // Penalise large leaps between consecutive voicings.
  if (previous) {
    const moves = candidate.map(n =>
      Math.min(...previous.map(p => Math.abs(n - p)))
    );
    score += moves.reduce((a, b) => a + b, 0);
  }

  // Keep the voicing in a comfortable range.
  const low = Math.min(...candidate), high = Math.max(...candidate);
  if (low < 48) score += (48 - low) * 2;
  if (high > 84) score += (high - 84) * 2;

  return score;
}
```

### 4.6 Bass and harmony

The bass is intentionally simple:

- play the chord root on the first beat of each chord,
- use the fifth, octave, or a chromatic approach tone later in the bar,
- keep the line below the comping,
- do not double the melody,
- leave space.

The reference tests assert that the bass pitch class equals the chord root on each chord's first beat. That single rule prevents most harmonic mud.

### 4.7 A practical harmony checklist

Before accepting a generated or authored bar, check:

- Does every long note belong to `strong` for the chord under it?
- Does every chord have a third or a sus fourth?
- Is there a seventh or sixth to define the quality?
- Are guide tones in the middle register?
- Is there any minor ninth between voices?
- Does the bass land on the root at the chord change?
- Does the melody sit above the comping?
- Does any note held across a chord change belong to the new chord?
- Is the harmonic rhythm clear — one chord per bar, or two chords of two beats?

If the answer to all of these is yes, the bar will sound intentional even if the rhythm and orchestration vary.

### 4.8 The authoring-time workflow that produced the material

The runtime contains a theory guard and an arranger, not a melody generator. The quality of the material came from a constrained **authoring-time** workflow. Reconstructing that workflow is essential if you want to create new pieces in the same style; copying only the chord-scale predicate will produce locally legal notes that still sound wrong.

The workflow, in order:

1. **Choose one pitch universe per piece.** Declare exactly seven scale notes. For minor-centred pieces, use the relative-major collection, so the same set of pitch classes supports the minor key. A chromatic note is allowed only as a deliberate short approach, not as a general licence.
2. **Choose a functional four-bar loop.** Use a conventional jazz template that closes back to its start: ii–V–I–vi, I–vi–IV–V, descending IV–iii–ii–I, i–VI–iv–♭VII, and so on. Occasionally split a bar into two two-beat chords for a turnaround.
3. **Voice each chord in a compact, rootless shape.** Include the third (or the sus fourth if there is no third) and the seventh where the chord has one. Fill the remaining voices from the fifth, ninth, eleventh, and thirteenth, restricted to what the key and chord-scale supply and excluding avoid notes. Keep the span roughly an octave-plus. Let the bass state the root.
4. **Optimise the inversions across the whole loop.** Choose octaves and orderings so successive voicings share common tones and move by small steps, including the wrap from the last chord back to the first. Minimise voice movement plus the roughness penalty. Require the bass root on each chord's first beat.
5. **Compose two hooks of 16 beats each.** Long notes and notes on even beats must be in the chord's `strong` set. Short off-beat notes may use other scale tones only as passing or neighbour tones that resolve by step. Keep the melody mostly stepwise, above the comping, with rests and repeated rhythmic cells. A leap is an accent, usually followed by a step back.
6. **Derive all accompaniment from the voicing.** Comping plays the authored voicing. A pad holds its top two tones. An arpeggio cycles its pitch classes. The accompaniment must never invent a competing harmony.
7. **Build the form by layering over the unchanged loop.** Add and remove keys, bass, texture, light drums, full drums, and hooks. Restart every section at loop bar 1 so hooks meet the same chords. Keep the melody absent for at least half the bars.
8. **Render and validate over several seeds.** Because grace notes and humanisation depend on the seed, validate the rendered notes against the chord chart for at least three seeds. Check long/strong notes, held-over notes, bass roots, half-step rubs, range, palette, density, tempo, and velocity caps.
9. **Revise the exact failure, then repeat.** A failure should name the piece, seed, part, MIDI pitch, beat, and chord root. Change the specific voicing or hook note, not the whole piece.
10. **Listen, then revise timbre or register.** Tests guarantee consonance, ranges, and levels. They do not guarantee taste. Audition through a debug/listening gate and change one or two things per review cycle.

Two documented revision examples show the loop working:

- A prominent root note over a major-seven chord was an **avoid note** because it sat a semitone above the major seventh. The fix was to move it to the ninth.
- Six half-step rubs in another piece came from a note in one part sitting a minor ninth under a note in another. The fix was to revoice the chord, not to rewrite the melody.

#### Why the theory module alone is not enough

| Missing ingredient | Audible consequence |
|---|---|
| Rootless guide-tone voicing grammar | Muddy, root-heavy harmony; parts duplicate roles |
| Voice-leading optimisation and rub avoidance | Inner voices jump; minor-ninth clashes between parts |
| Strong/long versus passing distinction | Scale notes land prominently on chord changes |
| Held-over rule | Notes consonant at onset turn wrong a beat later |
| Hook-above-comping register rule | Melody masks harmony or disappears |
| One-loop repetition and layer form | No memorability; sounds like a generated solo |
| Accompaniment restricted to voicing pitch classes | Parts invent competing harmonies |
| Multi-seed rendered-score validation | Ornaments and humanisation reintroduce violations |
| Listening-revision loop | Legal-but-harsh timbre or register survives |

In one line: the theory module is a **local legality predicate** — which pitch classes may sound against this chord, and how harshly pairs rub. The quality came from the grammar around it: functional loop, rootless voicings, minimal voice movement, bass-root separation, constrained hooks, repetition by layering, multi-seed validation with targeted revoicing, and listening feedback.

#### What the reference runtime does not do

Be precise about this if you are extending or reimplementing the system:

- There is **no runtime melody generator**. The hooks and motifs are authored as data.
- There is **no runtime voice-leading search**. The voicings are authored; the roughness and nearest-note helpers exist mainly as an authoring and testing vocabulary.
- The theory guard is a **predicate**, not a composer. It rejects bad notes; it does not choose good ones.
- Seeded randomness is confined to performance details and playlist choices.
- The arranger cannot invent a new chord progression. It can only execute one.

This is a strength, not a limitation. It is why the output sounds intentional.

---

## 5. Melody, hooks, and motifs

### 5.1 The hook is the identity of a piece

In lo-fi music, a track is usually built from a short chord loop and a short melodic hook. The hook repeats. That repetition is not a bug; it is what makes the music easy to listen to while doing something else.

The reference system treats the hook as authored material:

- four bars long (16 beats),
- written against the four-bar chord loop,
- mostly stepwise,
- landing on chord tones or available tensions on strong beats,
- with rests so it can breathe,
- always above the comping,
- repeated exactly, with only tiny ornaments on later hearings.

A hook template in data:

```ts
const hookA: Step[] = [
  ['r', .5], ['A4', .5], ['C5', 1], ['E5', 1.5],
  ['D5', .5], ['B4', 2], ['A4', 1], ['G4', 1],
  ['r', .5], ['E5', 1], ['D5', .5], ['B4', 2],
  ['C5', 1.5], ['A4', 2.5],
];
```

The durations sum to 16 beats. The opening rest is important: it lets the listener hear the chord before the melody enters. The rhythm is syncopated but not crowded. The contour rises, falls, pauses, and resolves.

### 5.2 Rules for writing hooks over a loop

A reliable recipe:

1. **Start with the chord loop.** Know the root, quality, and voicing of every bar.
2. **Choose a register.** Keep the melody above the comping, usually in the octave from C4 to C6.
3. **Pick a rhythmic motif.** Two or three rhythmic cells are enough. Repeat them with variation.
4. **Place chord tones on strong beats.** Beat 1 and beat 3 should usually be core tones or available tensions.
5. **Use stepwise motion.** Leaps are accents; steps are the norm. A sixth or seventh can open a phrase, but do not leap on every note.
6. **Leave rests.** A hook with no rests sounds like an exercise. Rests create phrasing.
7. **Resolve.** End phrases on a chord tone, often the third, fifth, or ninth, not always the root.
8. **Keep it singable.** If you cannot hum it after two hearings, it is probably too complex.

### 5.3 Variation without destroying the hook

The reference uses a function called `vary` that moves a small fraction of long notes to a neighbouring scale tone:

```ts
function vary(
  steps: Step[],
  random: () => number,
  scale: string[],
  chance = 0.25
): Step[] {
  return steps.map(([name, len]) => {
    if (name === 'r' || len < 1 || random() >= chance) return [name, len];
    const i = scale.indexOf(name);
    if (i < 0) return [name, len];
    return [
      scale[Math.max(0, Math.min(scale.length - 1,
        i + (random() < 0.5 ? -1 : 1)))],
      len,
    ];
  });
}
```

Properties:

- only notes at least one beat long are varied,
- only notes present in the supplied scale are moved,
- the move is to an adjacent scale degree, never a random pitch,
- the rhythm is untouched,
- the contour is preserved,
- the variation is seeded, so it is reproducible.

This is a good general pattern for generative variation: **change one dimension at a time, within a small neighbourhood, and keep the underlying phrase recognisable.**

### 5.4 Grace notes and ornaments

On later hearings of a hook, the arranger may add a grace note from the scale step below:

```ts
if (heard > 0 && note.len >= 1 && random() < 0.22) {
  let grace = note.midi - 1;
  while (!scaleSet.has(pc(grace))) grace--;
  if (note.midi - grace <= 2) {
    push('lead', note.at - 0.12, 0.1, grace, velocity * 0.7);
  }
}
```

The rules that keep this musical:

- only on repeated hearings,
- only on long notes,
- only 22% of eligible notes,
- always a scale tone below,
- never more than a whole step below,
- short and quiet.

This is the kind of detail that makes a repeated loop feel performed rather than sequenced.

### 5.5 Motifs: tiny signatures

A motif is shorter than a hook: typically one or two bars, four to eight notes. It is a signature that identifies a character, faction, place, or idea. The reference writes one motif per character, each with:

- a melodic line in C major or A minor,
- an instrument,
- a tempo,
- a mode,
- a one-line description of character,
- a rhythm and register that suit that character.

A motif data format:

```ts
interface MotifNote { midi: number; at: number; dur: number }

interface Motif {
  id: string;
  instrument: string;
  mode: 'major' | 'minor';
  bpm: number;
  feel: string;
  notes: MotifNote[];
}
```

A compact text notation is useful for authoring:

```
"C5:.5 E5:.5 G5:1 r:.5 E5:.5 F5:.5 D5:1.5"
```

Parsing rules:

- tokens separated by whitespace,
- `name:duration` in beats,
- `r` is a rest,
- the parser advances a cursor by each duration.

### 5.6 Transposing motifs into the current key

A motif written in C major or A minor must not clash with whatever piece is playing. The reference stores each piece's home major tonic as a pitch class and shifts the motif into that key:

```ts
const transposeTo = (tonic: number | undefined) =>
  tonic === undefined ? 0 : ((tonic + 5) % 12) - 5;
```

This maps the shift into the range −5 to +6 semitones, the shortest movement into the target key. For a motif written in A minor, the relevant home major key is C major; for a motif written in C major, it is C. Once the target piece's tonic is known, the shift is deterministic.

### 5.7 Fitting a motif to an instrument's range

After transposition, a motif may fall outside the instrument's comfortable range. The reference tries three octave placements and chooses the one that strays least:

```ts
function fitMotif(
  notes: MotifNote[],
  instrumentRange: [number, number],
  tonic?: number
) {
  const [low, high] = instrumentRange;
  const lo = Math.min(...notes.map(n => n.midi));
  const hi = Math.max(...notes.map(n => n.midi));
  const t = transposeTo(tonic);

  const stray = (shift: number) =>
    Math.max(0, low - lo - shift) +
    Math.max(0, hi + shift - high);

  const shift = [t, t - 12, t + 12]
    .sort((a, b) => stray(a) - stray(b) || Math.abs(a) - Math.abs(b))[0];

  return notes.map(n => ({ ...n, midi: n.midi + shift }));
}
```

This is a good general solution for any melodic fragment that must be placed on a constrained instrument. It preserves the interval content and chooses the nearest octave that fits.

### 5.8 Making motifs distinguishable

With many motifs, small stepwise openings can become indistinguishable. The reference uses a pairwise distinctness rule:

> Two motifs are considered distinct if they differ in at least two of:
> 1. the interval sequence of their first three notes,
> 2. the rhythm of their first three notes,
> 3. the instrument family.

This is more achievable than requiring every opening to be unique, and it still gives the ear multiple cues. A new project with fewer motifs can use a stricter rule; a project with dozens should use a multi-dimensional rule like this.

### 5.9 Stings: transforming a motif into a dramatic gesture

A sting is a motif transformed to match a dramatic event. The reference defines a small algebra of transforms, each a pure function from event list to event list:

```ts
type Transform = (
  events: StingEvent[],
  context: { shift: number }
) => StingEvent[];
```

Available transforms:

| Transform | Effect |
|---|---|
| `drop(n)` | lower pitches by `n` semitones, abruptly or gradually |
| `slow(f)` / `rush(f)` | stretch or compress time |
| `breakOff(n)` | stop after `n` notes, clipping the last |
| `glitch(i, times)` | repeat note `i` as a stutter, delay the rest |
| `overplay()` | double every note an octave up, add a big tonic chord |
| `voice(instrument)` | move the line to another instrument, octave-fitting it |
| `tag(sound)` | append a comic or dramatic sound effect |
| `twice(transform)` | play the motif again through a second transform |
| `onBeats(sound, bpm)` | place a tag on every beat under the line |

A recipe is just a list of transforms:

```ts
const recipes: Record<string, Transform[]> = {
  rageQuit: [breakOff(7), tag('slam', { gap: 0.15 })],
  hazmat: [tag('hiss', { at: 0 }), rush(1.2), tag('chime')],
  grandReveal: [rush(1.6), overplay(), tag('gong', { gap: -0.85 })],
  glitchedStream: [glitch(1, 4), glitch(6, 3), tag('snap')],
  sinkingSigh: [rush(1.3), drop(2), tag('cushion')],
  heroicMarch: [voice('trumpet'), rush(1.35), overplay()],
  verySerious: [voice('muted-trumpet'), slow(1.15), onBeats('thump', 104), tag('gong')],
};
```

This is one of the most reusable ideas in the system. It turns a small amount of authored material into a large expressive vocabulary, while keeping every sting recognisably related to its source motif.

### 5.10 Design rules for motifs and stings

- A motif should be recognisable after two hearings.
- Write motifs in a simple key and transpose them at playback time.
- Keep them in the instrument's range after transposition, in every key.
- Use rhythm, register, articulation, and instrument family as identity, not just pitch.
- A sting should last 2–5 seconds.
- A sting should duck the music, not fight it.
- At most one sting per report/event, even if many events occurred.
- Apply a global gap (the reference uses 20 seconds) so stings remain special.
- Use a comic or dramatic tag only at the end; do not stack tags.
- A winner's flourish can be the motif played in full, doubled, with a final chord.

---

## 6. Form and arrangement: loops, hooks, and layers

### 6.1 The lo-fi production model

The arranger is modelled on how a lo-fi track is actually made:

1. Find one short chord loop, usually four bars.
2. Voice it by hand in a warm middle register.
3. Write a short hook over it.
4. Repeat the loop for the whole track.
5. Build the arrangement by adding and removing layers.
6. Vary small performance details: fills, ghost notes, grace notes, which pattern the comping uses.
7. End with a tag, fade, button, or held chord.

The loop does not change. That is the key. A generative system that writes new chords every bar will sound restless and incoherent. A system that repeats a strong loop and varies the layers will sound like music.

### 6.2 The arrangement spec

A piece is described by a spec rather than by a list of every note:

```ts
interface Chord {
  voicing: string[];  // e.g. ['F3', 'A3', 'C4', 'D4']
  root: string;       // bass root, e.g. 'Bb1'
  fifth: string;      // bass fifth/alternative, e.g. 'F2'
}

type Bar = Chord[];   // one chord, or two chords of two beats each

type Layer =
  | 'keys' | 'bass' | 'drums' | 'lightDrums'
  | 'hook' | 'texture';

interface Section {
  bars: number;
  layers: Layer[];
  hook?: 'A' | 'AB' | 'B';   // which hook, if any
  dynamic?: number;          // velocity multiplier
}

interface Spec {
  id: string;
  title: string;
  bpm: number;
  swing: number;
  scale: string[];           // seven pitch names
  loop: Bar[];               // usually four bars
  band: Partial<Record<Part, string>>;
  hookA: Step[];
  hookB: Step[];
  texture: 'arpeggio' | 'pad';
  drums: 'boombap' | 'laidback' | 'brushes' | 'ambient';
  form: Section[];
  ending: 'tag' | 'fade' | 'button' | 'held';
  level?: number;            // overall velocity scale
}
```

### 6.3 The arrangement algorithm

The arranger is a pure function `arrange(spec, seed)`. Its outline:

```
function arrange(spec, seed):
    random = seededRandom(spec.id + ':' + seed)
    writer = new Writer()
    chart = []

    for each section in spec.form:
        dynamic = section.dynamic ?? 1
        reset compingPattern, bassPattern
        for each bar b in 0 .. section.bars-1:
            t = globalBar * 4
            here = spec.loop[b mod loop.length]
            loopStart = (b mod 4 == 0)

            chords = split here into one or two spans
            record each span in chart

            hookName = choose A or B from section.hook
            hookOn = section has hook and a full four-bar hook fits
            if hookOn and loopStart:
                writeHook(hookName, t, 0.4 * dynamic, hearingsSoFar)
                increment hearingsSoFar

            if section has keys:
                choose compingPattern for this section
                for each chord span:
                    for each [beat, length] in pattern:
                        roll the voicing slightly
                        write keys notes with dynamic velocity

            if section has bass:
                choose bassPattern for this section
                for each chord span:
                    if short chord: write root
                    else: write root/fifth/octave pattern

            if section has texture:
                for each chord span:
                    if arpeggio: walk voicing in a fixed order
                    if pad: hold the top two tones

            if section has drums:
                write kick/snare/hat/brush pattern
                add a fill on the last bar if the section is long enough

    write an ending according to spec.ending
    apply overall level
    swing, humanise, and return the piece plus chart
```

### 6.4 Why every section starts at the top of the loop

The reference resets the loop position per section:

```ts
const here = spec.loop[b % spec.loop.length];
const loopStart = b % 4 === 0;
```

This ensures hooks always line up with the chords they were written against. If sections started at arbitrary loop positions, a hook's first note could land on the wrong chord even though the notes are individually "allowed". Starting every section at bar 1 is a simple constraint that prevents a whole class of harmonic accidents.

### 6.5 Layer dynamics

Layers enter and leave over the unchanging loop:

- intro: keys alone, or bass alone, or texture alone;
- build: add bass, light drums, texture;
- main: keys, bass, drums, hook;
- breakdown: drop drums, keep keys and texture;
- return: full band, hook in a different register;
- outro: strip back, then a tag or held chord.

The reference uses forms of 8–11 sections, each 2–8 bars, producing pieces of roughly 3.5–6 minutes. A typical form:

```
intro        4 bars   keys
groove       4 bars   keys + bass + light drums + texture
hook A/B     8 bars   keys + bass + drums + hook
texture      8 bars   keys + bass + drums + texture
hook A/B     8 bars   keys + bass + drums + hook
break        4 bars   keys + texture
groove       8 bars   keys + bass + drums
peak         8 bars   keys + bass + drums + texture
hook A/B     8 bars   keys + bass + drums + hook
outro        4 bars   keys + texture
```

The exact form is authored per piece. The arranger only executes it.

### 6.6 Comping patterns

The keys comping is chosen from a small library of rhythms. Patterns are expressed as `[beat, length]` pairs within a four-beat bar:

```ts
const compUnderHook = [
  [[0, 3.8]],
  [[0.5, 3.3]],
  [[0, 1.4], [1.5, 2.3]],
];

const compAlone = [
  [[0, 1.4], [1.5, 2.3]],
  [[0, 0.9], [2.5, 1.4]],
  [[0, 1.4], [1.5, 0.4], [2.5, 1.3]],
  [[0.5, 1.8], [2.5, 1.3]],
];
```

Rules:

- Choose one pattern per section and keep it for that section.
- Use the sparser "under hook" patterns when the melody is playing.
- Roll chords by a few milliseconds per voice, like a pianist's hand.
- Keep the chord length slightly shorter than the pattern length, leaving space.
- If a bar has two chords, use a simpler pattern so the changes are clear.

### 6.7 Bass patterns

Bass patterns are expressed as `[beat, length, role]`, where role is root (`R`), fifth (`F`), or octave (`O`):

```ts
const bassPatterns = [
  [[0, 3.6, 'R']],
  [[0, 1.4, 'R'], [2.5, 1.3, 'R']],
  [[0, 1.9, 'R'], [2, 1.4, 'F'], [3.5, 0.4, 'O']],
  [[0, 1.4, 'R'], [1.5, 0.4, 'O'], [2.5, 1.3, 'F']],
];
```

Rules:

- Root on the downbeat of each chord.
- Use the fifth and octave as motion, not as a new harmony.
- When there is no drummer, choose from the first two simpler patterns.
- When a bar has two chords, play only the root of each.
- Keep the bass below the comping and the melody.

### 6.8 Texture: arpeggios and pads

Texture is a quiet second keyboard or mallet part. It should never compete with the hook.

**Arpeggio mode**:

- Take the chord voicing.
- If the hook is playing, keep the voicing in its written register.
- If the hook is resting, move the voicing up an octave.
- Walk the tones in a fixed order, e.g. `[0, 1, 2, 3, 2, 1, 2, 3]`.
- Play on eighth notes, but skip some with a seeded probability.
- Keep every note inside the bar.

**Pad mode**:

- Hold the top two tones of the voicing.
- Play them softly for almost the whole bar.
- Do not use a pad under a dense hook unless the arrangement is intentionally lush.

### 6.9 Drum patterns

Drums are functional and textural, not a showcase. The reference uses four pattern families:

- **Boom-bap**: kick on 1 and 2.5, snare on 2 and 4, swung eighth hats, occasional ghost notes.
- **Laid-back**: sparse kick, snare on 2 and 4, quarter-note hats with occasional off-beats, brush on each beat.
- **Brushes**: soft kick on 1, continuous brush sweeps, sparse ride, snare on 4.
- **Ambient**: one soft hat and two brush swells, no full kit.

A fill appears only on the last bar of a section of at least four bars, and only with a full kit. The fill is three quick snare hits near the end of the bar. This is enough to mark the form without overplaying.

### 6.10 Endings

The ending is part of the composition. The reference supports four:

| Ending | Recipe |
|---|---|
| `tag` | Repeat the last loop bar twice, softer each time, then a final home chord. |
| `fade` | Reduce the velocity of the last 16 beats linearly, then a soft final chord. |
| `button` | A short final chord on the downbeat, with a kick and rim click. |
| `held` | A long final chord, with a high texture arpeggio fading out. |

A final chord is written into the chart and voiced in the same way as the loop. The bass plays the root. The piece length includes eight extra beats of tail so reverb and ring-out have room.

### 6.11 Overall level and per-section dynamics

Each section has an optional `dynamic` multiplier. The reference uses values like `0.8` for an intro, `0.9` for a groove, `0.95` for a peak, and `1.08` for a climax. Everything in that section — keys, bass, hook, drums — is scaled by it.

After arranging, a global `level` scales the whole piece. Background pieces sit at `0.82`; a climax piece might sit at `1.35`. This is a musical decision expressed as a single number, and it is validated by offline loudness measurement.

### 6.12 Why this form works

- **Repetition gives the ear a home.** The loop is short enough to learn and long enough to avoid obvious looping.
- **Layering gives the form motion.** The harmony does not need to change if the orchestration does.
- **Hooks give the piece identity.** A listener remembers the melody, not the chord chart.
- **Rests give the arrangement air.** The melody is absent for at least half the bars in background pieces.
- **Authored voicings give the piece style.** The computer does not choose chord shapes that sound like a theory exercise.
- **Small randomness gives performance.** The same loop feels different on each pass without losing its identity.

---

## 7. Rhythm, groove, and humanisation

### 7.1 Swing

Swing moves only the off-beat eighth notes. Straight eighths sit at 0.5 of a beat; swung eighths sit later:

```ts
function swing(notes: Note[], ratio: number): Note[] {
  return notes.map(note => {
    const beat = Math.floor(note.at + 1e-9);
    const frac = note.at - beat;
    return Math.abs(frac - 0.5) < 1e-6
      ? { ...note, at: beat + ratio }
      : note;
  });
}
```

Reference values:

- `0.5` — straight
- `0.55–0.58` — lazy lo-fi swing
- `0.60–0.62` — walking, more pronounced
- `0.62+` — obviously shuffled, use sparingly

The function intentionally does not touch other subdivisions (e.g. 0.25 or 0.75). Only the exact half-beat is moved. This avoids accumulating timing errors and keeps the grid intact.

### 7.2 Humanisation

Humanisation adds small timing and velocity deviations:

```ts
function humanise(
  notes: Note[],
  random: () => number,
  timing = 0.02,
  vel = 0.1
): Note[] {
  return notes.map(note => ({
    ...note,
    at: Math.max(0, note.at +
      (note.at > 0 ? (random() - 0.5) * timing : 0)),
    vel: Math.min(1, Math.max(0.02,
      note.vel * (1 + (random() - 0.5) * vel))),
  })).sort((a, b) => a.at - b.at || a.midi - b.midi);
}
```

Reference settings:

- timing deviation: `±0.01` beat (about ±8 ms at 76 BPM),
- velocity deviation: `±5–6%`,
- downbeats are not moved (`note.at > 0` guard),
- every note is clamped to a safe velocity range.

The important design choice is **restraint**. A perfectly quantised score sounds mechanical; a score with 30 ms of random timing sounds sloppy. The reference keeps humanisation small and layer-specific:

- fixed per-part lag for the laid-back feel,
- small seeded jitter for the performance,
- no randomisation of the written rhythm.

### 7.3 Velocity as timbre

Velocity is not just loudness. In the synthesis layer, velocity also:

- opens the filter further,
- increases FM modulation index,
- increases breath noise,
- increases reed drive,
- increases brightness in the additive piano,
- increases the amount of hammer noise.

This is why a soft note sounds mellow and a hard note sounds bright, as on a real instrument. A synth that only changes gain with velocity sounds synthetic.

### 7.4 Drum feel

The drum patterns are simple, but the timing treatment makes them feel like a player:

- rim/snare lag: 18 ms,
- keys lag: 10–12 ms,
- lead lag: 8–10 ms,
- brush lag: 6 ms,
- bass and kick: on the grid.

The result is a rhythm section that sits slightly behind the beat while the bass and kick anchor it. This is a defining characteristic of lo-fi jazz.

### 7.5 Groove pattern library

A small library is better than an infinite generator. The reference uses a handful of patterns per role:

- 3 comping patterns under a hook,
- 4 comping patterns when the keys are alone,
- 4 bass patterns,
- 4 drum families.

Each section picks one pattern and keeps it. That consistency is what makes the section sound like a performance rather than a sequence of random bars.

### 7.6 A groove checklist

- Is the downbeat clear?
- Is the swing consistent within the piece?
- Does the melody sit behind or on the beat deliberately?
- Are the drums sparse enough for the harmony?
- Is there a fill only at a section boundary?
- Does the bass support the chord changes without cluttering them?
- Is the humanisation small enough to sound relaxed, not drunk?
- Does the groove leave room for the hook?

---

## 8. Instrument synthesis: a small orchestra from first principles

### 8.1 The voice contract

Every instrument is a function with the same signature:

```ts
type Voice = (
  rig: { ctx: BaseAudioContext; wow?: AudioNode },
  out: AudioNode,
  at: number,       // start time on the audio clock
  f: number,        // frequency in Hz
  len: number,      // held length in seconds
  vel: number       // 0..1
) => void;
```

This uniformity is what lets the arranger swap instruments freely. A piece says "the keys part is a Rhodes" and the scheduler calls the Rhodes voice. If the Rhodes does not suit the piece, change the orchestration string; no note data changes.

Each voice must:

- create its own oscillators, filters, gains, and buffers,
- schedule `start` and `stop` times precisely,
- ramp gains instead of setting `.value` on a live parameter,
- disconnect all nodes when the last source ends,
- use the `wow` node for shared tape drift if the voice supports detune,
- respect the note's frequency and duration,
- use velocity for both level and brightness.

### 8.2 Shared helpers

**Envelope** — attack, hold, exponential release:

```ts
function envelope(
  param: AudioParam,
  at: number,
  peak: number,
  attack: number,
  len: number,
  release: number
): number {
  const end = at + Math.max(len, attack);
  param.setValueAtTime(0, at);
  param.linearRampToValueAtTime(peak, at + attack);
  param.setValueAtTime(peak, end);
  param.setTargetAtTime(0, end, release / 4);
  return end + release * 1.3;
}
```

`setTargetAtTime` gives a natural exponential tail. The time constant is one quarter of the requested release, so the sound is about 98% gone after four constants.

**Vibrato** — a delayed LFO:

```ts
function vibrato(
  ctx: BaseAudioContext,
  at: number,
  rate: number,
  cents: number,
  delay: number,
  stop: number,
  targets: AudioParam[]
) {
  const lfo = sine(ctx, rate);
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(cents, at + delay);
  lfo.connect(depth);
  for (const t of targets) depth.connect(t);
  lfo.start(at);
  lfo.stop(stop);
  return [lfo, depth];
}
```

The delay is crucial. Real players do not start a note with full vibrato; the vibrato arrives after the attack. A synth that applies constant vibrato from sample zero sounds mechanical.

**Breath / bow / rosin noise** — band-passed noise:

```ts
function breath(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  stop: number,
  centre: number,
  q: number,
  attackLevel: number,
  sustainLevel: number,
  attack = 0.06
) {
  const n = noiseSource(ctx, at, stop);
  const bp = filter(ctx, 'bandpass', centre, q);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, at);
  amp.gain.linearRampToValueAtTime(attackLevel, at + 0.01);
  amp.gain.setTargetAtTime(sustainLevel, at + 0.01, attack);
  amp.gain.setTargetAtTime(0, stop - 0.25, 0.06);
  n.connect(bp).connect(amp).connect(out);
  cleanup(n, [n, bp, amp]);
}
```

**Noise source** — one seeded buffer per context:

```ts
function noiseSource(ctx: BaseAudioContext, at: number, stop: number) {
  const source = ctx.createBufferSource();
  source.buffer = noise(ctx);
  source.loop = true;
  source.start(at, (at * 7.31) % 1.9);
  source.stop(stop);
  return source;
}
```

Starting each noise source at a different offset prevents repeated sounds from sharing the same grain.

**Cleanup**:

```ts
function cleanup(last: AudioScheduledSourceNode, nodes: AudioNode[]) {
  last.onended = () => {
    for (const node of nodes) node.disconnect();
  };
}
```

A game may play thousands of notes in a session. Without cleanup, the audio graph grows until it becomes slow or unstable.

**Shared wow**:

```ts
function wobble(wow: AudioNode | undefined, sources: AudioScheduledSourceNode[]) {
  if (!wow) return;
  for (const s of sources) wow.connect(s.detune);
  sources[0].addEventListener('ended', () => {
    for (const s of sources) wow.disconnect(s.detune);
  });
}
```

The wow node is a shared signal in cents. Connecting every voice to it makes the whole band drift together, like tape. Independent wobble per voice sounds out of tune.

### 8.3 Additive piano

A piano note is a sum of up to 40 sine partials. The reference computes it sample by sample and caches the result as an `AudioBuffer`.

Key ingredients:

1. **Stretched partials.** Piano strings are stiff, so partial `p` sits at:

   ```
   f_p = p · f · sqrt(1 + B · p²)
   ```

   `B` is around `0.00018`, rising for higher notes.

2. **Hammer position.** The hammer strikes at about `1/7.5` of the string, so partial amplitudes follow:

   ```
   |sin(π · p / 7.5)|
   ```

   This mutes partials near the 7th and 8th.

3. **Velocity brightness.** Amplitudes fall as:

   ```
   1 / p^(2.3 − 1.3 · vel)
   ```

   Soft notes are mellow; hard notes are bright.

4. **Two strings per note**, about ±0.7 cents apart with a little random spread, so the tone beats gently. Below 90 Hz, use one string.

5. **Two-stage decay.** Each partial is a fast-decaying part (60%) plus a slow "aftersound" (40%). Higher partials decay faster. Sustain scales as:

   ```
   3.4 · sqrt(130 / f) seconds
   ```

6. **Felt variant.** A felt piano uses a darker velocity exponent, shorter sustain, and a softer hammer noise. This is the classic lo-fi upright sound.

7. **Hammer noise.** About 20 ms of low-passed seeded noise at the start.

8. **Efficient sines.** Use a rotating complex phasor rather than `Math.sin` per sample:

   ```
   re' = re·cos(w) − im·sin(w)
   im' = re·sin(w) + im·cos(w)
   output += im · (a1 + a2)
   ```

   This is much faster for dozens of partials.

9. **Damper.** At playback time, a gain falls exponentially at the end of the written note length, so the note stops when the score says.

10. **Velocity buckets.** Cache one buffer per pitch and per velocity bucket (e.g. 0.3, 0.55, 0.8), then scale the gain by the actual velocity divided by the bucket. This keeps the cache small.

A generic skeleton:

```ts
function pianoSamples(
  sampleRate: number,
  f: number,
  vel: number,
  opts: { felt?: boolean; seed: string }
): Float32Array {
  const felt = opts.felt ?? false;
  const sustain = 3.4 * Math.sqrt(130 / f) * (felt ? 0.6 : 1);
  const seconds = Math.min(7, sustain + 0.5);
  const out = new Float32Array(Math.ceil(sampleRate * seconds));
  const random = audioRandom(opts.seed);

  const B = 0.00018 * (1 + Math.max(0, (f - 260) / 500));
  const exponent = (felt ? 2.8 : 2.3) - 1.3 * vel;
  const strings = f < 90
    ? [0]
    : [-0.7, 0.7].map(c => c + (random() - 0.5) * 0.3);

  for (const cents of strings) {
    const base = f * 2 ** (cents / 1200);
    for (let p = 1; p <= 40; p++) {
      const fp = p * base * Math.sqrt(1 + B * p * p);
      if (fp > sampleRate * 0.45) break;
      const amp = Math.abs(Math.sin(Math.PI * p / 7.5))
                / p ** exponent / strings.length;
      if (amp < 1e-4) continue;

      const fast = Math.exp(-1 / (sampleRate * sustain * 0.12 / (1 + p * 0.4)));
      const slow = Math.exp(-1 / (sampleRate * sustain / (1 + p * 0.25)));
      const w = 2 * Math.PI * fp / sampleRate;
      const cw = Math.cos(w), sw = Math.sin(w);
      let re = Math.cos(random() * 6.28);
      let im = Math.sin(random() * 6.28);
      let a1 = amp * 0.6, a2 = amp * 0.4;

      for (let i = 0; i < out.length; i++) {
        out[i] += im * (a1 + a2);
        const nr = re * cw - im * sw;
        im = re * sw + im * cw;
        re = nr;
        a1 *= fast;
        a2 *= slow;
        if (a1 + a2 < 1e-6) break;
      }
    }
  }

  // Soft hammer.
  const hammer = Math.floor(sampleRate * 0.02);
  let smooth = 0;
  for (let i = 0; i < hammer; i++) {
    smooth += (felt ? 0.08 : 0.2) * ((random() * 2 - 1) - smooth);
    out[i] += smooth * 0.15 * vel * (1 - i / hammer);
  }

  return normaliseAndFade(out, sampleRate);
}
```

**Lesson:** the additive piano is one of the most convincing voices in the reference, and it is not a sample. The physical details — inharmonicity, hammer position, two-stage decay, string detune — do most of the work.

### 8.4 Karplus–Strong plucked string

A burst of noise circulates in a delay line one period long. On each pass it goes through a gentle low-pass, so high frequencies die faster than low ones.

```ts
function pluck(
  sampleRate: number,
  f: number,
  seconds: number,
  opts: { brightness: number; t60: number; pick: number; seed: string }
): Float32Array {
  const out = new Float32Array(Math.ceil(sampleRate * seconds));
  const period = sampleRate / f;

  // Loss filter weight; it also adds a small delay.
  const s = 0.5 - 0.35 * opts.brightness;
  const n = Math.max(2, Math.floor(period - s - 0.1));
  const fraction = period - s - n;

  // First-order all-pass supplies the fractional delay.
  const c = (1 - fraction) / (1 + fraction);

  // Per-pass loss for a 60 dB fall in t60 seconds.
  const gain = 10 ** (-3 / (opts.t60 * f));

  // Excitation: smoothed seeded noise, mean removed, then a comb notch.
  const random = audioRandom(opts.seed);
  const line = new Float32Array(n);
  const smooth = 0.15 + 0.8 * opts.brightness;
  let state = 0, mean = 0;
  for (let i = 0; i < n; i++) {
    state += smooth * ((random() * 2 - 1) - state);
    line[i] = state;
    mean += state;
  }
  mean /= n;
  const raw = Float32Array.from(line, v => v - mean);
  const notch = Math.max(1, Math.round(opts.pick * n));
  for (let i = 0; i < n; i++) {
    line[i] = raw[i] - (i >= notch ? raw[i - notch] : 0) * 0.9;
  }

  let index = 0, previous = 0, apIn = 0, apOut = 0;
  for (let i = 0; i < out.length; i++) {
    const x = line[index];
    const filtered = gain * ((1 - s) * x + s * previous);
    previous = x;
    const tuned = c * filtered + apIn - c * apOut;
    apIn = filtered;
    apOut = tuned;
    line[index] = tuned;
    index = index + 1 === n ? 0 : index + 1;
    out[i] = x;
  }

  return normaliseAndFade(out, sampleRate);
}
```

Key points:

- **Tuning**: plain Karplus–Strong is out of tune at high pitches because the delay must be an integer number of samples. The all-pass filter supplies the fractional delay.
- **Pick position**: the comb notch removes harmonics based on where the string is plucked. Near the bridge is thinner and brighter; near the middle is rounder.
- **Brightness**: the loss-filter weight and the excitation smoothing both follow it.
- **Decay**: `t60` sets the time for a 60 dB fall.
- **Normalise and fade**: peak to 0.9, then a 20 ms fade at the end so the buffer never clicks.

**Crucial lesson from the reference:** Karplus–Strong is excellent for plucked strings (guitar, harp-like tones) but was rejected for upright bass and guitar in this style because it keeps every harmonic ringing, making the bass sound like an odd harpsichord. The reference replaced those with subtractive models. Do not assume a physical model is automatically better; match the model to the instrument and the genre.

### 8.5 Rhodes-style electric piano

The Rhodes is two-operator FM plus a quiet tine partial:

- carrier at the note frequency,
- modulator at the same frequency (1:1) for the body,
- modulation index falls with time and rises with velocity,
- tine partial at 14× the note, decaying in about 150 ms,
- amplitude: fast attack, continuous decay while held, damper at the end.

```ts
const car = sine(ctx, f);
const mod = sine(ctx, f);
const depth = ctx.createGain();
const index = 0.6 + 1.9 * vel;

depth.gain.setValueAtTime(index * f, at);
depth.gain.setTargetAtTime(0.25 * f, at, 0.35);
mod.connect(depth).connect(car.frequency);
```

The tine is quiet and only audible on harder notes:

```ts
const tine = sine(ctx, f * 14);
tineAmp.gain.setValueAtTime(f * 14 < 16000 ? 0.035 * vel * vel : 0, at);
tineAmp.gain.setTargetAtTime(0, at, 0.04);
```

This voice is a good example of using a small number of parameters to capture an instrument's character rather than trying to model every physical detail.

### 8.6 Drawbar organ

A drawbar organ is a set of sine partials at harmonic ratios:

```
0.5×  (16')
1×    (8')
1.5×  (5⅓')
2×    (4')
4×    (2')
```

The reference adds:

- a key click: 10 ms of high-passed noise,
- a slow rotary-speaker wobble: 6.2 Hz vibrato and amplitude modulation.

This is simple and effective. The rotary effect is what makes it sound like an organ in a room rather than a stack of sines.

### 8.7 Struck bars: vibraphone, marimba, celesta, kalimba

A struck bar is a few sine partials at the instrument's own ratios, each with its own decay, plus a short knock.

```ts
function bars(
  partials: [ratio: number, level: number, decay: number][],
  knock: number,
  motor = 0,
  peak = 0.12
): Voice
```

Examples:

| Instrument | Partials (ratio, level, decay) | Knock | Motor |
|---|---|---|---|
| Vibraphone | `[1, 1, 1]`, `[4, .25, .3]`, `[10, .06, .1]` | 0 | 5.5 Hz |
| Marimba | `[1, 1, .5]`, `[3.93, .3, .15]`, `[9.3, .08, .05]` | 2.5× | 0 |
| Celesta | `[1, 1, .6]`, `[2.76, .15, .2]`, `[4, .2, .08]` | 0 | 0 |
| Kalimba | `[1, 1, .7]`, `[5.95, .25, .12]`, `[13.1, .08, .04]` | 4× | 0 |

The inharmonic ratios are what make each bar sound like itself. A pure harmonic stack would sound like an organ.

### 8.8 Harp

A triangle plus a quiet sine an octave up, through a low-pass that closes quickly:

- the filter opens to several times the note on the attack,
- closes to about twice the note over 120 ms,
- lower notes ring longer: `decay = max(.25, .9 − f / 2500)`,
- a small finger noise is optional.

This cheap voice is surprisingly convincing and was a favourite in listening tests.

### 8.9 Guitars: subtractive, not Karplus–Strong

The reference uses a subtractive guitar model:

- triangle wave at the note,
- a little sawtooth for edge,
- a second triangle a few cents detuned for a second string,
- a low-pass that opens on the pluck and closes quickly,
- a body made of peaking filters,
- a short fingertip noise.

```ts
function guitar(options: {
  saw: number;
  open: number;
  close: number;
  closeTime: number;
  decay: number;
  body: [hz: number, db: number][];
  peak: number;
}): Voice
```

Parameter sets:

| Guitar | Saw | Filter open | Close | Body peaks | Character |
|---|---|---|---|---|---|
| Nylon | .15 | 5× | 1.8× | 98, 205, 420 Hz; −4 dB at 2600 | Warm fingerstyle |
| Jazz archtop | .12 | 3.5× | 1.4× | 110, 240, 700 Hz; −5 dB at 2000 | Round, dark, hollow |
| Ukulele | .25 | 6× | 2.2× | 260, 520, 1800 Hz | Bright, short, small |

The filter envelope is the pluck. The body peaks are the instrument. The detuned second string is the width.

### 8.10 Upright and electric bass

The upright bass is subtractive:

- a fundamental-heavy triangle and a sine sub,
- a low-pass that opens on the pluck and closes in about 70 ms,
- a slight pitch drop on the attack (about 18 cents settling to zero),
- a wooden body made of peaking filters at 95 Hz and 220 Hz,
- a high-pass at 32 Hz to remove rumble,
- a low-passed finger thump.

```ts
lp.frequency.setValueAtTime(f * (4 + 5 * vel), at);
lp.frequency.setTargetAtTime(f * 1.6, at, 0.07);

for (const osc of [tri, sub]) {
  osc.detune.setValueAtTime(18, at);
  osc.detune.setTargetAtTime(0, at, 0.03);
}
```

The electric bass is similar but sustains longer: a sine plus a filtered saw, with a slower filter close.

This is a good example of using a subtractive model where a physical model failed. The upright bass needs a strong fundamental, a quick bloom, and a woody thump, not a long ringing string.

### 8.11 Flutes

A flute voice has:

- a soft fundamental with weak overtones: `[1, .12, .05]`,
- pitched breath: band-passed noise on the note, Q around 9,
- open breath: wider noise around 4× the note,
- a chiff: a short puff at the start,
- a scoop: the note bends up into pitch by 15–40 cents,
- delayed vibrato: 5.2 Hz, fading in after about 0.35 s.

Parameter sets:

| Flute | Breath | Scoop | Vibrato | Attack |
|---|---|---|---|---|
| Concert | .35 | 15¢ | 12¢ | .06 s |
| Pan | .6 | 25¢ | 9¢ | .09 s |
| Whistle | .15 | 40¢ | 18¢ | .04 s |

The same function produces all three; only the numbers change.

### 8.12 Reeds: clarinet and saxophone

**Clarinet**:

- a square wave (odd harmonics, hollow),
- two detuned oscillators,
- a low-pass that opens with the attack,
- formants at 700 Hz and 1600 Hz,
- breath noise,
- a scoop,
- a small late vibrato.

**Saxophone**:

The first attempt used a saw through band-pass formants, which removed the spectrum between the formants and sounded like a generic flute. The revised model:

- two saws a few cents apart plus a quiet square,
- driven into a soft clipper for reedy buzz,
- the clipper curve uses `tanh` with a small asymmetry,
- the low-pass opens wide on the attack and stays open,
- peaking formants colour rather than replace the spectrum,
- low-passed noise modulates amplitude for growl,
- the note swells slightly while held,
- scoop and wide late vibrato,
- breath noise.

```ts
function buzz(ctx: BaseAudioContext): WaveShaperNode {
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 512 - 1;
    curve[i] = Math.tanh(2.6 * x + 0.35 * x * x) / Math.tanh(2.95);
  }
  const shaper = ctx.createWaveShaper();
  shaper.curve = curve;
  shaper.oversample = '2x';
  return shaper;
}
```

Parameter sets:

| Sax | Formants (Hz, dB, Q) | Drive | Growl | Scoop | Vibrato |
|---|---|---|---|---|---|
| Tenor | 450, 1250, 2500, 4500 | 2.2 | .18 | 50¢ | 18¢ |
| Alto | 620, 1550, 2900, 5200 | 1.9 | .12 | 40¢ | 15¢ |

The lesson: **peaking formants colour a full spectrum; band-pass formants delete it.** If a reed sounds like a flute, keep the full spectrum and add coloured resonances.

### 8.13 Brass

Brass is:

- three sawtooth oscillators at −5, 0, +5 cents,
- a low-pass that "blats" open on the attack:
  - starts at 1.1× the note,
  - rises exponentially to `f × (2 + brightness × vel)` over 80 ms,
  - settles to 75% of that,
- a 30-cent scoop into pitch,
- breath noise on the attack,
- delayed vibrato,
- for muted brass, cap the filter at 2.5× the note and add a nasal peaking filter at 1600 Hz.

Parameter sets:

| Brass | Muted | Bright | Level | Attack | Vibrato |
|---|---|---|---|---|---|
| Muted trumpet | yes | 0 | .07 | .03 | 8¢ |
| Trumpet | no | 5 | .055 | .025 | 7¢ |
| Trombone | no | 3 | .07 | .05 | 6¢ |
| French horn | no | 1.6 | .075 | .07 | 3¢ |

The attack filter sweep is the defining characteristic. A static filter makes brass sound like a synth pad.

### 8.14 Bowed strings

A convincing string section is not one detuned saw. It is a section of players inside wooden bodies:

1. One saw per player (e.g. 6 violins, 3 violas, 3 cellos).
2. Each player tuned slightly apart, plus a small fixed irregularity.
3. Each player has their own vibrato rate and starts a few milliseconds after the last.
4. A body of 4–5 peaking filters at the instrument's resonances.
5. A high-pass and low-pass per section.
6. The bow stroke opens the low-pass over the attack.
7. Rosin noise on the attack.
8. Level compensation: `level × sqrt(6 / players)`, so smaller sections are not quieter.

Example body resonances:

| Section | Body peaks (Hz, dB, Q) | High-pass | Low-pass |
|---|---|---|---|
| Violins | 290, 480, 1050, 2900, 4800 | 190 Hz | 6.5 kHz |
| Violas | 230, 380, 900, 2400, 4000 | 120 Hz | 5 kHz |
| Cellos | 110, 210, 600, 1900, 3000 | 55 Hz | 3.8 kHz |

The body resonances are the single biggest improvement. They give the wooden, nasal character that distinguishes a viola from a cello.

### 8.15 Drums

The drum voices are short and textural:

- **Kick**: a sine dropping from about 95 Hz to 50 Hz over 120 ms, with a fast decay. Felt more than heard.
- **Rim click**: 10 ms of band-passed noise at 1.8 kHz plus a quick 1.1 kHz triangle knock.
- **Brush sweep**: band-passed noise whose centre rises from 2.6 kHz to 4.2 kHz across the note, with a slow swell and a quick stop.
- **Ride**: inharmonic sine partials around 2.9 kHz (ratios 1, 1.47, 2.09, 2.68) plus a high noise shimmer, low-passed at 6.5 kHz.
- **Relay / mechanical click**: band-passed noise plus two quickly damped tones at 950 and 1450 Hz.

No crashes. The reference deliberately avoids big transient cymbals; they date the sound and dominate the mix.

### 8.16 Instrument metadata

Each instrument carries:

```ts
interface Instrument {
  id: string;
  name: string;
  family: 'keys' | 'mallets' | 'plucked' | 'bass'
        | 'winds' | 'brass' | 'strings' | 'drums';
  voice: Voice;
  range: [lowMidi: number, highMidi: number];
  poly: boolean;
  level: number;   // gain trim, measured
  note?: string;
  home?: number;   // octave offset for demos
}
```

The metadata enables:

- range tests,
- orchestration checks,
- automatic octave fitting,
- level calibration,
- an instrument lab that can audition every voice,
- swapping an instrument without rewriting the score.

A rule that matters: **the instrument library should be measured, not guessed.** The reference renders each instrument on the same phrase, measures peak and RMS, and sets a gain trim so instruments swap at roughly equal loudness. Without this, a celesta will disappear under a piano or a sax will overpower the band.

---

## 9. Mixing and the lo-fi aesthetic

### 9.1 The bus structure

A simple, reliable structure:

```
part inputs → trim → pump → pan → lo-fi chain → music bus
                                      ↘ room send
effects → effects bus → master
music bus → master
master → compressor → soft clipper → destination
```

Reference gains:

- master: `0.49`
- music: `0.30`
- effects: `0.12`

These are deliberately low because multiple voices sum. The compressor and clipper catch peaks.

### 9.2 The compressor and soft clipper

Compressor settings:

```ts
compressor.threshold.value = -12;
compressor.knee.value = 6;
compressor.ratio.value = 8;
compressor.attack.value = 0.004;
compressor.release.value = 0.25;
```

A compressor alone can let a fast transient through. Add a `WaveShaperNode` with a `tanh` curve, scaled so output never exceeds about −1 dBFS:

```ts
function clipper(ctx: BaseAudioContext, k = 1.4, ceiling = 0.89) {
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    curve[i] = Math.tanh(k * (i / 1024 - 1)) / Math.tanh(k) * ceiling;
  }
  shaper.curve = curve;
  shaper.oversample = '2x';
  return shaper;
}
```

This makes clipping impossible and sounds like gentle saturation if it is ever reached.

### 9.3 The lo-fi chain

The music bus, and only the music bus, goes through:

1. **High-pass at 35 Hz** — remove rumble.
2. **Low shelf +2 dB at 120 Hz** — warmth.
3. **Low-pass at 7.5 kHz** — darker top, like old tape.
4. **Soft saturation** — a second `tanh` clipper at low drive.

Effects stay clean so they remain readable.

### 9.4 Tape wow and flutter

Two shared LFOs feed a `wow` gain node in cents:

- 0.4 Hz at ±6 cents — slow wow,
- 5.1 Hz at ±1.5 cents — faster flutter.

Every voice that supports detune connects to the same `wow` node. This makes the whole band drift together, which is what tape does. Independent wobble per voice sounds out of tune.

### 9.5 Reverb without files

A convolution reverb needs an impulse response. Generate one:

- stereo noise,
- exponential decay,
- progressively darker low-pass over time,
- 20 ms pre-delay,
- different seed per channel for width.

```ts
function impulse(
  ctx: BaseAudioContext,
  seconds: number,
  seed: string,
  darkness = 0.6
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const pre = Math.floor(ctx.sampleRate * 0.02);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    const random = audioRandom(seed + ch);
    let smooth = 0;
    for (let i = pre; i < length; i++) {
      const t = (i - pre) / (length - pre);
      smooth += (0.55 - darkness * 0.7 * t)
              * ((random() * 2 - 1) - smooth);
      data[i] = smooth * Math.exp(-6.9 * t) * 0.5;
    }
  }
  return buffer;
}
```

The reference uses a single small, dark room (1.2 s) for everything, with separate returns to the music and effects buses so the sliders still work.

### 9.6 Stereo placement

A small combo on a small stage:

| Part | Pan | Room send |
|---|---|---|
| Keys | −0.25 | 0.20 |
| Lead | −0.08 | 0.24 |
| Texture | +0.32 | 0.28 |
| Bass | 0 | 0.04 |
| Kick | 0 | 0.02 |
| Rim | +0.15 | 0.14 |
| Brush | +0.22 | 0.10 |
| Ride | +0.30 | 0.16 |

Section trims keep melody above comping and bass level with the kick:

```ts
const trim = {
  keys: 1, lead: 1.9, texture: 0.8, bass: 1,
  kick: 0.5, rim: 1, brush: 2, ride: 1.8,
};
```

These numbers are not universal; measure your own. The principle is: **mix by role, not by instrument.**

### 9.7 The pump

Each kick briefly lowers the keys and lead by about 2 dB:

```ts
function pump(mixer: Mixer, at: number) {
  for (const gain of Object.values(mixer.pumps)) {
    gain.gain.setTargetAtTime(0.79, at, 0.01);
    gain.gain.setTargetAtTime(1, at + 0.04, 0.07);
  }
}
```

This is a scheduled gain dip, not a real sidechain compressor. It gives the lo-fi "breathing" feel without adding latency or complexity.

### 9.8 Vinyl bed

A looping bed of seeded noise and sparse crackle:

- soft low-passed hiss,
- roll a chance per 0.25 s slot,
- 1–2 clicks per occupied slot,
- random amplitude, occasionally a larger click,
- cross-fade the seam so it loops cleanly,
- play only while music plays,
- fade in over about 1.5 s at roughly −42 dBFS.

The vinyl bed is not a substitute for the music; it is a texture. Keep it quiet enough that it disappears when the music is interesting and becomes audible in the gaps.

### 9.9 Loudness by measurement

Without a mixing engineer, measure. Render at default levels and compare peak and RMS in dBFS.

A useful hierarchy from the reference:

| Material | Approximate peak |
|---|---|
| Loudest climax | −2.5 dBFS |
| Busy music | −4.3 dBFS |
| Calm music | −7.6 to −13.2 dBFS |
| Effects | −16 to −27 dBFS |
| Ambience | −21 to −30 dBFS |

Rules:

- every peak at or below −1 dBFS,
- no invalid samples,
- nothing silent when it should sound,
- effects at least 12 dB under the music,
- background music no louder than the main theme,
- the climax is the loudest piece,
- motifs/stings sit between the music and the effects.

Write these relationships into automated tests so a later change cannot silently break the balance.

### 9.10 A lo-fi mix checklist

- Is the low end clear, or is the bass fighting the kick?
- Is the top dark but not muddy?
- Is the melody still intelligible over the comping?
- Does the chord sound like one instrument or several unrelated layers?
- Is the reverb small enough to feel like a room, not a hall?
- Is the wow shared across the band?
- Is the vinyl bed audible only in the gaps?
- Is the loudest moment still below clipping?
- Do effects sit clearly below the music?

---

## 10. Scheduling, playback, and streaming

### 10.1 The look-ahead scheduler

JavaScript timers are imprecise. The audio clock is exact. The solution is a look-ahead scheduler:

- a `setInterval` runs every 25 ms,
- each tick schedules every note due in the next 300 ms,
- notes are placed on the audio clock at their exact written times,
- timing remains exact even if the main thread stutters.

```ts
const lookAhead = 0.3;

function schedule(until: number) {
  while (next < events.length && start + events[next].time < until) {
    const event = events[next++];
    voices[event.part](
      rig, out, start + event.time,
      frequency(event.midi), event.dur, event.vel
    );
  }
}
```

The scheduler should be a pure function where possible:

```ts
function dueEvents(events, next, start, until, now) {
  const play = [];
  while (next < events.length && start + events[next].time < until) {
    const e = events[next++];
    const t = start + e.time;
    if (t >= now - lateLimit) {
      play.push({ event: e, time: Math.max(t, now), dur: e.dur });
      continue;
    }
    const left = t + e.dur - now;
    if ((e.part === 'keys' || e.part === 'bass' || e.part === 'texture')
        && left > 0.25) {
      play.push({ event: e, time: now, dur: left });
    }
  }
  return { next, play };
}
```

### 10.2 The late-note policy

Browsers throttle timers in hidden tabs and during heavy main-thread work. If the scheduler simply plays every overdue note at `currentTime`, returning to the tab produces a burst of dozens of notes at once.

The reference policy:

- notes less than 60 ms late play immediately,
- shorter notes more than 60 ms late are dropped,
- sustained keys, bass, or texture notes that are still sounding start now, shortened,
- a stalled tab never produces a pile-up.

This is one of the most important practical details for browser music. It is also a good policy for any real-time generative system: **drop what is no longer musically useful; rescue what is still sounding.**

### 10.3 Per-playback gain nodes

Each playback creates one gain node per part:

```ts
const take = {} as Record<Part, GainNode>;
for (const part of parts) {
  take[part] = ctx.createGain();
  take[part].gain.value = instruments[band[part]].level;
  take[part].connect(mixer.sections[part]);
}
```

Why:

- stopping is a fade on those gains,
- a new piece can start while the old one's reverb tail dies,
- per-part levels can be adjusted without touching individual voices,
- cleanup is straightforward.

### 10.4 Gapless chaining

A radio/playlist player asks for the next piece before the current one ends:

- line up the next piece about 2 seconds before the written end,
- start it exactly at the written end,
- let the previous piece's ringing tails overlap the new start,
- use rests as pieces with no notes; do not play the vinyl bed under silence.

```ts
function queue(at: number) {
  const piece = next(index++);
  const playing = playPiece(mixer, piece, at, {
    vinylBed: piece.notes.length > 0,
  });
  const end = playing.end;
  setTimeout(() => queue(end), (end - mixer.ctx.currentTime - 2) * 1000);
}
```

This produces continuous music with no clicks or gaps, while still allowing silence between pieces.

### 10.5 Offline rendering

Every voice accepts a `BaseAudioContext`, so the same piece can be rendered offline:

```ts
async function renderOffline(seconds: number, build: (mixer: Mixer) => void) {
  const ctx = new OfflineAudioContext(2, Math.ceil(48000 * seconds), 48000);
  const mixer = createMixer(ctx);
  build(mixer);
  return ctx.startRendering();
}
```

Offline rendering is used for:

- loudness measurement,
- peak and invalid-sample checks,
- instrument calibration,
- regression tests,
- previews and exports.

A useful detail: when rendering offline, schedule only the notes that fall inside the render length. Creating nodes for later notes costs time for nothing.

### 10.6 Buffer caching and warming

Additive piano and physical-model buffers are expensive to compute. Cache them:

- raw sample arrays by sample rate and key,
- `AudioBuffer`s per context in a `WeakMap`,
- velocity buckets rather than a buffer per exact velocity,
- precompute a piece's buffers before it starts if possible,
- warm the next piece during idle time.

This keeps playback smooth without pre-rendering the whole score.

### 10.7 Playback checklist

- Is the scheduler look-ahead long enough for your worst main-thread stall?
- Are late notes dropped rather than burst?
- Are sustained notes rescued?
- Does stopping fade rather than cut?
- Are old nodes disconnected?
- Does chaining overlap tails without clicking?
- Are rests truly silent?
- Does offline rendering match live playback?

---

## 11. Adaptive music and event-driven sound

### 11.1 The director pattern

The rest of the application should not talk to the audio engine directly. It should talk to a **director** with a small, intention-level interface:

```ts
interface AudioDirector {
  setSettings(settings: AudioSettings): void;
  screen(screen: Screen, seed?: string): void;
  cue(id: CueId): void;
  report(events: readonly Event[], me: Actor, before: number, after: number): void;
  motif(actor: Actor, options?: MotifOptions): void;
  sting(actor: Actor, delay?: number): boolean;
  mood(mood: Mood): void;
  paused(on: boolean): void;
  state(): { context: string; music: string | null; piece: string | null; mood: Mood };
  dispose(): void;
}
```

The director:

- maps screens to music keys,
- starts and stops the radio,
- selects cues from visible events,
- plays motifs and stings,
- ducks the music,
- handles settings, hidden tabs, and user gestures,
- exposes a silent implementation for when audio is unavailable.

### 11.2 Pure decisions, testable in Node

The director's decisions are pure functions:

- `musicFor(screen, seed)` — which music key a screen wants,
- `sequenceFor(key, mood)` — the piece sequence for a key,
- `cuesForReport(events, me, before, after)` — which cues to play,
- `contestWinner(events, me)` — whose motif opens a report,
- `stingFor(events, me)` — which sting, if any,
- `moodFor(view, round, reviewRound)` — the requested mood,
- `stepMood(state, requested)` — hysteresis.

This makes the adaptive layer testable without a browser and without rendering audio.

### 11.3 Music keys and screen changes

A music key is a string that identifies a sequence:

```ts
function musicFor(screen, seed) {
  return screen === 'title' ? 'theme'
       : screen === 'review' ? 'review:' + seed
       : 'radio:' + seed;
}
```

Rules:

- the same key keeps the current music playing,
- changing to a different key stops the old radio and starts the new sequence,
- a new match with a new seed gets a new radio sequence,
- returning to the title stops the radio and plays the title theme,
- the review gets its own climax piece.

### 11.4 Mood

A mood is a high-level descriptor such as `calm`, `busy`, or `late`. It should be derived only from information the player can already see. The reference rule:

```ts
function moodFor(view, me, round, reviewRound) {
  const mood = view.moods[me];
  if (mood === 'frazzled' || mood === 'unhinged' ||
      view.contests.some(c => !c.result &&
        (c.challenger === me || c.defender === me))) {
    return 'busy';
  }
  return round > reviewRound * 2 / 3 ? 'late' : 'calm';
}
```

Important design choices:

- "flustered" is too common to count; it would make every match busy,
- an open contest involving the player counts as busy,
- a settled contest does not,
- the last third of the match is late,
- the mood is read only when a piece is chosen, never mid-piece.

### 11.5 Hysteresis

A mood should not flap. The reference requires two consecutive rounds of the same request before changing:

```ts
interface MoodState { mood: Mood; asked: Mood; streak: number }

function stepMood(state: MoodState, asked: Mood): MoodState {
  const streak = asked === state.asked ? state.streak + 1 : 1;
  return {
    mood: asked !== state.mood && streak >= 2 ? asked : state.mood,
    asked,
    streak,
  };
}
```

This gives stability without making the system unresponsive.

### 11.6 Mood-aware playlists

A playlist maps a mood to a pool of pieces:

```ts
const moodPools = {
  calm: ['calm-a', 'calm-b', 'calm-c'],
  busy: ['busy-a', 'busy-b'],
  late: ['late-a', 'late-b'],
};
```

Selection rules:

- shuffle each pool into cycles,
- play every piece before repeating any,
- never play the same piece twice running,
- alternate music with rests,
- use shorter rests after a mood change so the change is heard sooner,
- use shorter rests in busy moods,
- if the mood has no pool, fall back to calm.

A rest is a piece with no notes:

```ts
const rest = (seconds: number): Piece => ({
  id: 'rest', title: 'Rest', bpm: 60, beats: seconds, notes: [],
});
```

### 11.7 Cues: flavour, not feedback

Sound effects follow a strict philosophy:

- every cue has a visible equivalent,
- turning sound off loses no information,
- plain selection, hover, and tab changes are silent,
- cues are for decisions and important events,
- effects sit at least 12 dB under the music,
- a repeat gate prevents bursts.

A repeat gate:

```ts
class CueGate {
  private last = new Map<string, number>();
  constructor(private gap = 120, private now = () => performance.now()) {}

  pass(id: string): boolean {
    const t = this.now();
    const previous = this.last.get(id);
    if (previous !== undefined && t - previous < this.gap) return false;
    this.last.set(id, t);
    return true;
  }
}
```

Use wall time for the gate, not the audio clock. The audio clock can stand still when no output is available.

### 11.8 Report cues: priority and caps

When a report contains many events, do not play a sound for each one. The reference:

- chooses at most three cues per report,
- one cue per family,
- uses a priority order,
- suppresses the generic "settled"/"blocked" cue if a winner's motif already conveys it,
- lets a sting lead, then follows with at most two cues,
- ensures a 25-actor report sounds no busier than a 4-actor report.

This is essential for scalability. Without caps, the audio becomes a slot machine.

### 11.9 Motifs over ducked music

When a motif plays in full, the music ducks by about 9 dB:

```ts
function duck(seconds: number) {
  duckUntil = Math.max(duckUntil, performance.now() + seconds * 1000);
  mixer.setBus('music', currentMusicLevel * 0.35, 0.08);
  setTimeout(() => {
    duckUntil = 0;
    restoreLevels();
  }, seconds * 1000);
}
```

A short motif (two notes) may play without ducking if it is brief enough. A full motif over a piece should duck.

### 11.10 Sting priority

When many dramatic events occur in one round:

- play the player's own sting first,
- then a rival the player is fighting,
- then the first one in the report,
- never more than one sting per report,
- enforce a global gap (20 s in the reference),
- make stings follow the sound toggle, not the music toggle.

### 11.11 Review / climax reveals

A finale can synchronise sound to a visual reveal:

- open with a cymbal swell or filter sweep,
- play one vibraphone note per standings row as it appears,
- climb a scale as the ranks approach first,
- play the winner's motif on the first downbeat after the reveal,
- if the player wins, use an overplayed flourish instead of the plain motif,
- limit the number of rows that get notes in a large field (the reference uses eight).

This is a general pattern for award ceremonies, score screens, level results, or any ranked reveal.

### 11.12 Adaptive music rules that generalise

- Never change music mid-piece; change at piece boundaries.
- Read only information the player can see.
- Cap the number of cues per event batch.
- Prioritise the player's own events.
- Duck music under speech, motifs, and stings.
- Use a repeat gate for repeated events.
- Keep silence in the design; not every moment needs sound.
- Make every sound optional.
- Fail silently if audio is unavailable.
- Create the audio context only after a user gesture.
- Suspend the context when the tab is hidden or sound is off.

---

## 12. Testing and verification without ears

### 12.1 What can be tested

Tests cannot decide whether music sounds good, but they can catch almost everything else:

- determinism,
- pitch accuracy,
- range violations,
- out-of-key notes,
- avoid notes,
- half-step clashes,
- bass roots,
- melody under the comping,
- excessive density,
- excessive loudness,
- invalid samples,
- scheduler bursts,
- playlist invariants,
- cue caps,
- settings parsing,
- theme/motif distinctness.

### 12.2 Determinism tests

```ts
assert.deepEqual(makePiece('seed'), makePiece('seed'));
assert.notDeepEqual(makePiece('seed').notes, makePiece('other').notes);
```

Every random decision must be seeded from stable strings.

### 12.3 Theory guard

For every piece and several seeds:

- compute the chord at each note's onset,
- for long or strong melody/texture notes, assert the pitch class is in `harmony.strong`,
- assert no non-bass note is held into a chord it does not belong to,
- assert the bass plays the root on each chord's first beat,
- count half-step/minor-ninth rubs between held notes and assert they are rare (the reference allows at most 3).

This is the single most valuable composition test. It catches the "sounds off" class of bugs that are hard to hear in isolation.

### 12.4 Style and density tests

For background pieces:

- length 200–360 seconds,
- tempo 60–84 BPM,
- every velocity ≤ 0.6,
- melody velocity ≤ 0.45,
- no pitched note above C6 (except ride),
- at most 2.5 note onsets per beat, counting a rolled chord as one,
- melody rests in at least half the bars,
- every note within the instrument's range (±2 semitones),
- every pitched note in the piece's palette,
- hooks are exactly 16 beats,
- the hook sits above the comping,
- every piece opens with a different combination of parts.

For a different genre, replace these with your own constraints: tempo range, density, register, allowed instruments, brightness, etc.

### 12.5 Motif tests

- every character/actor has a motif,
- every motif is at most two bars,
- at least four notes,
- within the instrument's range in all 12 keys,
- lasts at most 7.5 seconds,
- strong notes are in the motif's key,
- the last note is on the tonic chord (unless intentionally unresolved),
- every pair differs in at least two of intervals/rhythm/family,
- motifs are deterministic.

### 12.6 Sting tests

- every dramatic event has a sting recipe,
- every sting lasts 2–5 seconds in all 12 keys,
- no event starts before zero,
- every note is within its instrument's range,
- every tag exists,
- stings are deterministic,
- one sting per report, by priority,
- a crowded report still produces at most one.

### 12.7 Playlist tests

Run hundreds of picks:

- music and rests alternate,
- rest lengths are in range,
- no piece repeats back to back,
- shuffled cycles cover every piece before repeating,
- the same seed produces the same order,
- mood pools are respected,
- a mood change shortens the next rest,
- hysteresis works in both directions.

### 12.8 Scheduler tests

Use a fake clock:

- a long sleep drops past short notes,
- sustained notes that are still sounding are rescued, shortened,
- slightly late notes play immediately,
- offline mode (`now = -Infinity`) plays everything at its written time.

### 12.9 Settings tests

- defaults on null or invalid JSON,
- out-of-range values clamp,
- wrong types fall back,
- storage failures fall back to defaults,
- music off sets the music bus to 0,
- sound off sets the master bus to 0,
- hidden tab sets the master bus to 0,
- paused lowers music.

### 12.10 Offline audio tests

Render every instrument, effect, piece, and sting in a real browser through `OfflineAudioContext`, then assert:

- no `NaN` or infinite samples,
- every peak ≤ −1 dBFS,
- nothing silent,
- effects at least 12 dB under the music,
- background pieces no louder than the main theme,
- the climax is the loudest piece,
- motifs and stings sit between music and effects,
- expected pitch within a few cents for physical models.

### 12.11 Pitch tests

For Karplus–Strong and additive piano, estimate the fundamental by autocorrelation and assert it is within a few cents:

```ts
const cents = 1200 * Math.log2(detectPitch(data, sampleRate, low, high) / expected);
assert.ok(Math.abs(cents) < 10);
```

This catches fractional-delay and inharmonicity errors that are easy to introduce.

### 12.12 The listening gate

Build an audition page before integrating audio into the product:

- one button per piece,
- one button per instrument, playing a short phrase,
- one button per chord/voicing,
- one button per cue and sting,
- sliders for every bus,
- a level report,
- a motif gallery,
- an instrument lab that can recast a piece onto different instruments.

The reference treats the listening gate as the primary review tool. Tests catch clashes and levels; ears decide taste.

### 12.13 Recommended test order

1. Pure helpers: pitch, RNG, swing, humanise, timeline.
2. Physical models: pitch and decay.
3. Theory guard on every piece.
4. Style/density/range constraints.
5. Playlist and director decisions.
6. Scheduler late-note policy.
7. Offline loudness and invalid-sample checks.
8. Listening gate.
9. Full-product integration with sound on and sound off.

---

## 13. Porting blueprint: building this from scratch

### 13.1 The minimum viable version

If you have a weekend rather than a month, build this:

1. **Pitch and RNG helpers** — MIDI conversion, frequency, seeded random.
2. **A four-bar chord loop as data** — one chord per bar, with a bass root and a four-note voicing.
3. **A 16-beat hook as data** — one melody, written against the loop.
4. **A form of 6–8 sections** — intro, groove, hook, texture, hook, break, outro.
5. **Three voices** — a Rhodes-like FM keys sound, a sine/triangle bass, and a noise-based brush/hat.
6. **A mixer** — gains, a low-pass, a compressor, a soft clipper, a generated reverb.
7. **A look-ahead scheduler** — 25 ms timer, 300 ms horizon, 60 ms late-note cutoff.
8. **A loop player** — schedule the piece, then repeat it with different layers.
9. **A vinyl bed** — optional, but it sells the genre.
10. **A debug page** — play/pause, one button per section, level meter.

That will already produce minutes of listenable lo-fi jazz.

### 13.2 A generic generation pipeline

```
generatePiece(spec, seed):
    random = seededRandom(spec.id + ':' + seed)
    piece = emptyPiece(spec.bpm)

    scale = pitchClasses(spec.scale)
    chart = []

    for section in spec.form:
        for bar in section.bars:
            chordSpans = splitLoopBar(spec.loop, globalBar)
            chart += chordSpans

            if section has hook and bar starts loop:
                writeHook(piece, section.hook, globalBar * 4, ...)
            if section has keys:
                writeComping(piece, chordSpans, chooseCompPattern(...))
            if section has bass:
                writeBass(piece, chordSpans, chooseBassPattern(...))
            if section has texture:
                writeTexture(piece, chordSpans, spec.texture)
            if section has drums:
                writeDrums(piece, spec.drums, ...)

    writeEnding(piece, spec.ending)
    applyLevel(piece, spec.level)
    swingNotes(piece, spec.swing)
    humanise(piece, random)
    setOrchestration(piece, spec.band)
    setTonic(piece, spec.scale)
    return { piece, chart }
```

### 13.3 Parameter starting points

These are the reference values that worked. Treat them as a starting point, not law.

| Parameter | Starting value |
|---|---|
| Tempo, background | 60–84 BPM |
| Tempo, title | 76 BPM |
| Tempo, climax | 84 BPM |
| Swing | 0.55–0.62 |
| Piece length, background | 200–360 s |
| Piece length, title | 90–180 s |
| Piece length, climax | 60–95 s |
| Velocity ceiling, background | 0.6 |
| Velocity ceiling, melody | 0.45 |
| Onsets per beat | ≤ 2.5 |
| Melody rest | ≥ 50% of bars |
| Humanise timing | ±0.01 beat |
| Humanise velocity | ±5–6% |
| Per-part lag | 0–18 ms |
| Look-ahead | 300 ms |
| Scheduler tick | 25 ms |
| Late-note cutoff | 60 ms |
| Cue gate | 120 ms |
| Max cues per report | 3 |
| Sting gap | 20 s |
| Music duck under motif | ~9 dB (×0.35) |
| Master bus | 0.49 |
| Music bus | 0.30 |
| Effects bus | 0.12 |
| Peak ceiling | −1 dBFS |

### 13.4 Adapting the method to another genre

The architecture is genre-agnostic. Change these dimensions:

| Dimension | Lo-fi jazz choice | Other possibilities |
|---|---|---|
| Harmony | ii–V–I, maj9, m11, 13, sus | modal, pentatonic, chromatic, drone |
| Tempo | 60–84 BPM | 120–180 for action, 40–60 for ambient |
| Swing | 0.55–0.62 | straight for electronic, triplet for blues |
| Form | loop + layers | through-composed, verse/chorus, evolving drone |
| Lead | sax, trumpet, flute, vibes | synth lead, choir, guitar, none |
| Rhythm | brushed kit, rim, ride | drum machine, taiko, hand percussion, none |
| Mix | warm, dark, vinyl | bright, wide, clean, distorted |
| Ends | tag/fade/button/held | hard stop, crossfade, loop point |
| Randomness | grace notes, fills, pattern choice | same principles apply |

The constants that transfer to almost any genre:

- deterministic seeds,
- pure composition data,
- authored harmonic and melodic identity,
- small musical variation,
- layering rather than constant change,
- measured levels,
- late-note handling,
- capped event sounds,
- a listening gate.

### 13.5 Adapting to non-game projects

The same system works for:

- **Generative albums**: render a sequence offline through `OfflineAudioContext` or an equivalent, then write WAV/FLAC files. Use a fixed seed per track for reproducibility.
- **Installations**: run a long playlist with moods driven by time of day, foot traffic, or sensor data.
- **Podcast/radio beds**: generate loops at different densities and let a director duck them under speech.
- **Interactive fiction**: map scenes to moods and use motifs for characters.
- **Tools and toys**: expose the arranger parameters (key, tempo, swing, density, instrument set) as user controls.
- **Music education**: show the chord chart, the allowed tensions, and the avoid notes alongside the audio.

If there is no real-time requirement, you can render the whole piece to a buffer and play it back. The composition layer stays identical.

### 13.6 A minimal data schema for a new project

```ts
interface Note {
  at: number; len: number; midi: number; vel: number;
  part: string;
}

interface Piece {
  id: string; title: string; bpm: number; beats: number;
  notes: Note[];
  lag?: Record<string, number>;
  orchestration?: Record<string, string>;
  tonic?: number;
}

interface ChordSpec {
  root: string;          // bass root
  fifth: string;
  voicing: string[];     // upper voices
}

interface SectionSpec {
  bars: number;
  layers: string[];
  hook?: string;
  dynamic?: number;
}

interface PieceSpec {
  id: string;
  title: string;
  bpm: number;
  swing: number;
  scale: string[];
  loop: ChordSpec[][];   // each bar can hold one or two chords
  hooks: Record<string, Step[]>;
  texture: 'arpeggio' | 'pad';
  drums: string;
  form: SectionSpec[];
  ending: string;
  level?: number;
}
```

### 13.7 A porting checklist

1. Decide the **musical identity**: genre, instrumentation, tempo range, harmonic vocabulary, emotional palette.
2. Write **one four-bar loop** and **two hooks** as data.
3. Write a **theory guard** before writing the arranger; let it reject bad notes.
4. Implement **swing, humanise, and timeline**; verify with unit tests.
5. Implement **three to five instruments** first; get them convincing before adding more.
6. Build the **mixer and lo-fi chain**; measure levels offline.
7. Build the **look-ahead scheduler** and the late-note policy.
8. Implement **sections and layering**; keep the loop fixed.
9. Add **endings** and **rests**.
10. Add the **playlist / mood director** and cue caps.
11. Build the **debug/audition page**.
12. Add **offline render tests** and a **full-product smoke test**.
13. Listen. Iterate by ear in small steps. Replace any voice that does not convince.
14. Write down the parameters and constraints that worked; they are part of the composition.

---

## 14. Failure modes and hard-won lessons

### 14.1 "Generative" does not mean "random notes"

The biggest failure mode is a system that picks pitches randomly from a scale. It will be in key and still sound aimless, because:

- it has no motif,
- it has no phrase rhythm,
- it has no harmonic destination,
- it has no repetition,
- it has no rests.

The reference avoids this by authoring the material and making the algorithm an arranger.

### 14.2 Theory alone is not enough

A note can be "allowed" and still be a poor choice. The reference's theory guard checks what is legal, but the hooks and voicings are authored. The lesson:

> Music theory tells you which notes are available. It does not tell you which notes a musician would choose.

Use theory as a constraint and a test, not as the generator.

### 14.3 Too much humanisation sounds sloppy

Small timing and velocity deviations make a performance feel alive. Large deviations make it feel drunk. Keep timing under about 20 ms of jitter and velocity under about 10%.

### 14.4 A physical model is not automatically better

Karplus–Strong is excellent for plucked strings, but it was rejected for upright bass and guitars in this style because it kept every harmonic ringing. The subtractive models sounded more like the intended instruments. Match the model to the timbre and the genre.

### 14.5 Band-pass formants can delete the instrument

A sax built from a saw through band-pass formants sounded like a generic flute, because the filters removed the spectrum between the formants. The fix was to keep the full spectrum and use **peaking** filters to colour it. This is a general lesson for reed and vocal synthesis.

### 14.6 Static filters sound synthetic

Brass, strings, and plucks need a filter that moves with the attack. A static low-pass on a saw sounds like a synth patch, not an instrument.

### 14.7 Identical vibrato sounds mechanical

Give each player its own vibrato rate, and delay the vibrato until after the attack. A section with six identical saws and one LFO sounds like a pad; six slightly different players sound like a section.

### 14.8 Loudness must be measured

A cello, a celesta, and a sax do not produce the same output level for the same velocity. Measure each instrument on a common phrase and set a trim. Then measure the whole mix and assert relationships. Without measurement, the balance will drift every time an instrument is added.

### 14.9 More events do not make better sound

A report with 25 actors can generate dozens of events. Playing a cue for each one turns the audio into noise. Cap the number of cues, merge by family, prioritise the player's own events, and let one sting lead.

### 14.10 Sound must not leak hidden information

If audio reveals an event the player cannot see, it changes the game. Derive every cue from the same data the UI shows. This is both an accessibility and a fairness rule.

### 14.11 Browsers require a gesture

No audio context may start before a user gesture. Create or resume the context on the first pointer or key event, and fail silently if audio is unavailable. Do not make silence look like a bug: show a gentle hint until sound starts.

### 14.12 Silence is part of the score

Long rests between pieces are not dead air; they prevent fatigue. The reference uses 15–45 seconds of silence between background pieces. In a game, silence also gives the player space to think.

### 14.13 Reusing a loop is a feature

A fixed four-bar loop with changing layers sounds more like produced music than a new progression every bar. Repetition is what lets the listener relax into the track.

### 14.14 The hook must sit above the comping

A melody that dips into the chord voicing turns to mud. Test it: every sustained melody note should be at or above the highest sounding comping note.

### 14.15 Endings matter

A piece that simply stops sounds unfinished. A tag, fade, button, or held chord gives closure and makes the next piece feel intentional.

### 14.16 A listening gate is worth building first

You cannot test taste. Build a page where a person can audition every instrument, chord, hook, cue, and sting before integrating anything. Iterate by ear in small steps. The reference's review history is full of sounds that measured correctly but did not convince.

### 14.17 Seed strings are part of the musical content

Because every performance decision, buffer, and playlist order is derived from strings, changing a piece's ID reshuffles its performance. Treat IDs and seed namespaces as stable content. If you want a new take, add a new seed suffix; do not rename an existing piece casually.

### 14.18 Not every helper needs to be in the runtime

The reference contains useful helpers that are used only by tests or authoring tools: the roughness score, the nearest-allowed-note search, the Karplus–Strong pluck, and a standalone playlist function. That is acceptable. A clean production path can be smaller than the codebase that produced it. The important thing is to know which code is on the runtime path and which is a design or test aid.

### 14.19 Rests are not free

A rest is usually implemented as a note-less piece. That is simple, but the scheduler still wakes up and may still create gain nodes. For long silences, stop the radio and suspend the context rather than scheduling an empty piece. Silence should save CPU as well as attention.

### 14.20 One context, one owner

Use one audio context per page or director. Close it and remove global listeners when the owner is disposed. A second context in a debug page is fine, but production should not leak contexts across hot reloads, route changes, or repeated initialisation.

### 14.21 The mix has a hierarchy

Decide the hierarchy once and test it:

1. the loudest musical climax,
2. ordinary music,
3. motifs and stings,
4. cues,
5. ambience and texture.

If a later addition violates the hierarchy, the mix will feel wrong even if every individual sound is good. Measure the hierarchy, assert it, and re-audition after changes.

---

## 15. Appendices

### Appendix A: useful formulas

**MIDI to frequency**

```
f = 440 · 2^((midi − 69) / 12)
```

**Frequency to MIDI**

```
midi = 69 + 12 · log2(f / 440)
```

**Cents between two frequencies**

```
cents = 1200 · log2(f / reference)
```

**Pitch class**

```
pc(n) = ((n % 12) + 12) % 12
```

**Swing position**

```
if frac(note.at) == 0.5:
    note.at = floor(note.at) + swingRatio
```

**Bar length in seconds**

```
barSeconds = 4 · 60 / bpm
```

**Piece length in seconds**

```
seconds = beats · 60 / bpm
```

**Per-pass Karplus–Strong loss for a 60 dB decay**

```
gain = 10^(−3 / (t60 · f))
```

**Piano partial frequency**

```
f_p = p · f · sqrt(1 + B · p²)
```

**Piano partial amplitude**

```
amp_p = |sin(π · p / hammerPosition)| / p^(brightnessExponent)
```

**Equal-power-ish pan law** (if you need one)

```
left  = cos((pan + 1) · π / 4)
right = sin((pan + 1) · π / 4)
```

Web Audio's `StereoPannerNode` already handles pan; this formula is for manual implementations.

### Appendix B: chord and voicing quick reference

A practical way to think about four-note jazz voicings:

| Chord | Core | Common tensions | Rootless shape |
|---|---|---|---|
| Major 7 / 9 | 1, 3, 5, 7 | 9, 13 | 3, 5, 7, 9 |
| Minor 7 / 9 / 11 | 1, ♭3, 5, ♭7 | 9, 11 | ♭3, 5, ♭7, 9 |
| Dominant 7 / 9 / 13 | 1, 3, 5, ♭7 | 9, 13; altered 5/9 | 3, ♭7, 9, 13 |
| Suspended 9 / 13 | 1, 4, 5, ♭7 | 9, 13 | 4, 5, ♭7, 9 |
| Minor 7♭5 | 1, ♭3, ♭5, ♭7 | 9, 11 | ♭3, ♭5, ♭7, 9 |
| Diminished 7 | 1, ♭3, ♭5, 𝄫7 | — | ♭3, ♭5, 𝄫7, 1 |

Voice-leading rules:

- prefer common tones,
- move other voices by step,
- keep the top voice singable,
- avoid minor ninths,
- do not double the third in a dense voicing,
- let the bass carry the root,
- keep the comping in the middle register,
- leave the melody room above.

### Appendix C: groove pattern library

**Comping, under a hook**

```
[[0, 3.8]]
[[0.5, 3.3]]
[[0, 1.4], [1.5, 2.3]]
```

**Comping, keys alone**

```
[[0, 1.4], [1.5, 2.3]]
[[0, 0.9], [2.5, 1.4]]
[[0, 1.4], [1.5, 0.4], [2.5, 1.3]]
[[0.5, 1.8], [2.5, 1.3]]
```

**Bass**

```
[[0, 3.6, 'R']]
[[0, 1.4, 'R'], [2.5, 1.3, 'R']]
[[0, 1.9, 'R'], [2, 1.4, 'F'], [3.5, 0.4, 'O']]
[[0, 1.4, 'R'], [1.5, 0.4, 'O'], [2.5, 1.3, 'F']]
```

**Drums, boom-bap**

```
kick:  0, 2.5 (or 2.25 every other bar), maybe 1.75 ghost
snare: 1, 3, maybe 2.75 ghost
hats:  8 swung eighths
```

**Drums, laid-back**

```
kick:  0, 2.5
snare: 1, 3
hats:  quarter notes, occasional off-beat
brush: every beat
```

**Drums, brushes**

```
kick:  0
brush: every beat, alternating accents
ride:  0, 2
snare: 3
```

**Drums, ambient**

```
hat:   0
brush: 1, 3
```

### Appendix D: signal chain quick reference

```
Voice output
  → part input gain (trim)
  → pump gain (kick sidechain simulation)
  → stereo panner
  → music input
  → high-pass 35 Hz
  → low shelf +2 dB @ 120 Hz
  → low-pass 7.5 kHz
  → soft saturation (tanh)
  → music bus (0.30)
  → master bus (0.49)
  → compressor (−12 dB, 6 dB knee, 8:1, 4 ms attack, 250 ms release)
  → soft clipper (−1 dBFS ceiling)
  → destination

Part panner → room send → convolver (1.2 s generated impulse) → music input
Effects → effects bus (0.12) → master
Effects → effects room send → convolver → effects bus
```

### Appendix E: playlist and seed recipes

```
pieceSeed       = "piece:" + pieceId + ":" + runSeed
playlistSeed    = "playlist:" + runSeed + ":" + pieceIndex
cycleSeed       = "cycle:" + runSeed + ":" + cycleNumber
moodCycleSeed   = "mood-cycle:" + runSeed + ":" + mood + ":" + cycleNumber
noiseSeed       = "noise"
vinylSeed       = "vinyl"
pianoSeed       = "piano:" + frequency + ":" + velocityBucket
feltSeed        = "felt:" + frequency + ":" + velocityBucket
```

**Shuffled cycle**

```
order = copy(pool)
for i from order.length-1 down to 1:
    j = floor(random() * (i + 1))
    swap(order[i], order[j])
if order[0] == lastPlayed and order.length > 1:
    swap(order[0], order[1])
```

**Music/rest alternation**

```
if index is odd:
    return rest(restLength(mood, random))
else:
    return nextPiece(mood, index)
```

**Mood change rest**

```
if mood changed since the last piece:
    5–10 seconds
else if mood == busy:
    12–42 seconds
else:
    15–45 seconds
```

### Appendix F: a compact generic implementation sketch

```ts
// ---- pure composition ----

function makePiece(spec: PieceSpec, seed: string): Piece {
  const random = audioRandom(spec.id + ':' + seed);
  const w = new Writer();
  const chart: ChartSpan[] = [];
  let bar = 0;

  for (const section of spec.form) {
    let compPattern: Pattern | undefined;
    let bassPattern: BassPattern | undefined;
    const dynamic = section.dynamic ?? 1;

    for (let b = 0; b < section.bars; b++, bar++) {
      const t = bar * 4;
      const here = spec.loop[b % spec.loop.length];
      const loopStart = b % 4 === 0;
      const spans = splitBar(here);

      for (const span of spans) chart.push(toChartSpan(span, t));

      const hookName = chooseHook(section, b);
      const hookOn = section.layers.includes('hook') && hookName && loopStart;

      if (hookOn) writeHook(w, hookName, t, 0.4 * dynamic, spec);

      if (section.layers.includes('keys')) {
        compPattern ??= pick(random, compPatterns(hookOn));
        writeComping(w, spans, compPattern, t, dynamic, hookOn);
      }

      if (section.layers.includes('bass')) {
        bassPattern ??= pick(random, bassPatterns(
          section.layers.includes('drums')
        ));
        writeBass(w, spans, bassPattern, t, dynamic);
      }

      if (section.layers.includes('texture')) {
        writeTexture(w, spans, spec.texture, t, dynamic, hookOn);
      }

      if (section.layers.includes('drums')) {
        writeDrums(w, spec.drums, t, b, section.bars, dynamic, random);
      }
    }
  }

  writeEnding(w, spec.ending, spec.loop, bar, chart);
  applyLevel(w, spec.level ?? 0.82);
  const notes = humanise(swing(w.notes, spec.swing), random, 0.02, 0.1);

  return {
    id: spec.id,
    title: spec.title,
    bpm: spec.bpm,
    beats: bar * 4 + 8,
    notes,
    lag: { rim: 18, keys: 10, lead: 10, brush: 6 },
    orchestration: spec.band,
    tonic: pitch(spec.scale[0] + '4') % 12,
  };
}

// ---- playback ----

function playPiece(mixer: Mixer, piece: Piece, start: number) {
  const events = timeline(piece);
  let next = 0;

  const schedule = (until: number) => {
    const due = dueEvents(events, next, start, until, mixer.ctx.currentTime);
    next = due.next;
    for (const { event, time, dur } of due.play) {
      const instrument = instruments[piece.orchestration[event.part]!];
      instrument.voice(
        mixer.rig, mixer.sections[event.part],
        time, frequency(event.midi), dur, event.vel
      );
    }
  };

  schedule(mixer.ctx.currentTime + lookAhead);
  const timer = setInterval(() => {
    schedule(mixer.ctx.currentTime + lookAhead);
    if (next >= events.length) clearInterval(timer);
  }, 25);
}
```

### Appendix G: design checklist for a new piece

- [ ] One four-bar loop, voiced by hand or by a constrained search.
- [ ] Two 16-beat hooks, written against the loop.
- [ ] A form of 6–11 sections, each 2–8 bars.
- [ ] A distinct opening combination of layers.
- [ ] A breakdown where drums or melody rest.
- [ ] A clear ending (tag, fade, button, held).
- [ ] Every long note is a chord tone or available tension.
- [ ] Bass plays roots at chord changes.
- [ ] Melody stays above the comping.
- [ ] No minor ninths between voices.
- [ ] Instrument ranges respected.
- [ ] Tempo, density, and velocity within the intended mood.
- [ ] The hook is memorable after two hearings.
- [ ] The piece is deterministic from its seed.
- [ ] Offline render has no invalid samples and peaks below −1 dBFS.

### Appendix H: glossary

- **Avoid note**: a pitch a semitone above a core chord tone; sounds like a mistake if held.
- **Chart**: the harmony of a piece as time spans with root, voicing, and scale.
- **Comping**: the chords a pianist or guitarist plays under a soloist or melody.
- **Core tone**: root, third, fifth, seventh/sixth.
- **Cue**: a short sound effect.
- **Ducking**: lowering music under another sound.
- **Guide tones**: third and seventh, which define chord quality.
- **Hook**: a short, repeatable melody.
- **Humanise**: small seeded timing and velocity deviations.
- **Look-ahead**: scheduling notes slightly before they are due.
- **Motif**: a very short signature melody.
- **Orchestration**: which instrument plays each part.
- **Rootless voicing**: a chord voicing without the root, because the bass plays it.
- **Sting**: a short transformed motif used as punctuation.
- **Swing**: delaying off-beat eighth notes.
- **Tension**: ninth, eleventh, or thirteenth added to a chord.
- **Voice**: a synthesis function for one instrument.

---

## Closing: the transferable idea

The reference system proves that a small, well-chosen set of ideas can produce an apparently endless, coherent, all-synthesized jazz score:

1. **Encode music as data.**
2. **Author the identity**: the loop, the voicings, the hooks, the motifs, the form.
3. **Let the algorithm arrange, repeat, vary, and perform.**
4. **Use theory as a constraint, not a generator.**
5. **Synthesize every sound from first principles.**
6. **Mix with measurement, not guesswork.**
7. **Schedule with a look-ahead and a humane late-note policy.**
8. **Make the music adaptive but never jump-cut.**
9. **Cap and prioritise event sounds.**
10. **Test everything you can, then listen.**

A new project does not need this exact code, these exact instruments, or this exact genre. It needs the same discipline: **compose the parts that give the music identity, and generate the parts that a performer would vary.** That is the method worth carrying forward.

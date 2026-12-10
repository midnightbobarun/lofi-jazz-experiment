// Authored musical material for the interactive companion.
// Rhythm, harmony and hooks are data. The engine performs and varies it.

const lofiLoop = [
  {
    name: 'B♭maj9',
    roman: 'IV',
    root: 46,
    fifth: 53,
    voicing: [62, 65, 69, 72], // D F A C
    roles: ['3', '5', '7', '9'],
    guides: [0, 2],
    avoid: 'E♭',
  },
  {
    name: 'Am11',
    roman: 'iii',
    root: 45,
    fifth: 52,
    voicing: [60, 64, 67, 74], // C E G D
    roles: ['3', '5', '7', '11'],
    guides: [0, 2],
    avoid: 'B♭',
  },
  {
    name: 'Gm11',
    roman: 'ii',
    root: 43,
    fifth: 50,
    voicing: [58, 62, 65, 72], // B♭ D F C
    roles: ['3', '5', '7', '11'],
    guides: [0, 2],
    avoid: 'A♭',
  },
  {
    name: 'Fmaj9',
    roman: 'I',
    root: 41,
    fifth: 48,
    voicing: [57, 60, 64, 67], // A C E G
    roles: ['3', '5', '7', '9'],
    guides: [0, 2],
    avoid: 'B',
  },
];

const ambientLoop = [
  {
    name: 'Dmaj9',
    roman: 'I',
    root: 38,
    fifth: 45,
    voicing: [66, 69, 73, 76], // F# A C# E
    roles: ['3', '5', '7', '9'],
    guides: [0, 2],
    avoid: 'G',
  },
  {
    name: 'Bm11',
    roman: 'vi',
    root: 35,
    fifth: 42,
    voicing: [62, 66, 69, 76], // D F# A E
    roles: ['3', '5', '7', '11'],
    guides: [0, 2],
    avoid: 'C',
  },
  {
    name: 'Gmaj9',
    roman: 'IV',
    root: 43,
    fifth: 50,
    voicing: [59, 62, 66, 69], // B D F# A
    roles: ['3', '5', '7', '9'],
    guides: [0, 2],
    avoid: 'C',
  },
  {
    name: 'A9sus',
    roman: 'V',
    root: 45,
    fifth: 52,
    voicing: [62, 64, 67, 71], // D E G B
    roles: ['4', '5', '7', '9'],
    guides: [0, 2],
    avoid: 'A♯',
  },
];

const bossaLoop = [
  {
    name: 'Cmaj9',
    roman: 'I',
    root: 36,
    fifth: 43,
    voicing: [64, 67, 71, 74], // E G B D
    roles: ['3', '5', '7', '9'],
    guides: [0, 2],
    avoid: 'F',
  },
  {
    name: 'Am11',
    roman: 'vi',
    root: 45,
    fifth: 52,
    voicing: [60, 64, 67, 74], // C E G D
    roles: ['3', '5', '7', '11'],
    guides: [0, 2],
    avoid: 'B♭',
  },
  {
    name: 'Dm9',
    roman: 'ii',
    root: 38,
    fifth: 45,
    voicing: [65, 69, 72, 76], // F A C E
    roles: ['3', '5', '7', '9'],
    guides: [0, 2],
    avoid: 'G♯',
  },
  {
    name: 'G13',
    roman: 'V',
    root: 43,
    fifth: 50,
    voicing: [65, 69, 71, 76], // F A B E
    roles: ['7', '9', '3', '13'],
    guides: [0, 2],
    avoid: 'A♭',
  },
];

const synthLoop = [
  {
    name: 'Am9',
    roman: 'i',
    root: 45,
    fifth: 52,
    voicing: [60, 64, 67, 71], // C E G B
    roles: ['3', '5', '7', '9'],
    guides: [0, 2],
    avoid: 'B♭',
  },
  {
    name: 'Fmaj9',
    roman: 'VI',
    root: 41,
    fifth: 48,
    voicing: [64, 67, 69, 72], // E G A C
    roles: ['3', '5', '7', '9'],
    guides: [0, 2],
    avoid: 'B',
  },
  {
    name: 'Cmaj9',
    roman: 'III',
    root: 48,
    fifth: 55,
    voicing: [64, 67, 71, 74], // E G B D
    roles: ['3', '5', '7', '9'],
    guides: [0, 2],
    avoid: 'F',
  },
  {
    name: 'G6/9',
    roman: 'VII',
    root: 43,
    fifth: 50,
    voicing: [59, 62, 64, 69], // B D E A
    roles: ['3', '5', '13', '9'],
    guides: [0, 0],
    avoid: 'A♭',
  },
];

// Hooks are authored phrases: [beat within four-bar loop, length in beats, midi].
const lofiHook = [
  [
    [0.5, 0.75, 74],
    [1.25, 0.5, 77],
    [2, 1.5, 74],
    [3.6, 0.3, 72],
  ],
  [
    [0.5, 1, 76],
    [1.5, 0.5, 72],
    [2.25, 1.4, 74],
  ],
  [
    [0, 0.75, 74],
    [0.75, 0.5, 70],
    [1.5, 1.75, 72],
    [3.5, 0.35, 69],
  ],
  [
    [0.5, 1.4, 69],
    [2, 0.75, 72],
    [2.75, 1.2, 76],
  ],
];

const ambientHook = [
  [
    [1, 2, 78],
    [3.5, 0.9, 76],
  ],
  [
    [0.5, 2.5, 74],
    [3.5, 0.5, 69],
  ],
  [
    [1, 1.5, 78],
    [3, 1, 74],
  ],
  [
    [0.5, 2, 76],
    [3, 1.8, 71],
  ],
];

const bossaHook = [
  [
    [0.5, 0.75, 76],
    [1.25, 0.5, 79],
    [2, 1.25, 74],
    [3.5, 0.4, 76],
  ],
  [
    [0.5, 1, 72],
    [1.5, 0.5, 76],
    [2.25, 1.25, 74],
  ],
  [
    [0.5, 0.75, 77],
    [1.25, 0.5, 76],
    [2, 1.25, 72],
    [3.5, 0.4, 74],
  ],
  [
    [0.5, 1.2, 74],
    [2, 0.75, 71],
    [2.75, 1, 67],
  ],
];

const synthHook = [
  [
    [0, 0.75, 76],
    [0.75, 0.5, 72],
    [1.5, 0.75, 74],
    [2.5, 0.5, 71],
    [3, 0.75, 72],
  ],
  [
    [0, 1.5, 76],
    [1.5, 0.5, 72],
    [2, 1.5, 69],
  ],
  [
    [0, 0.75, 79],
    [0.75, 0.5, 76],
    [1.5, 0.75, 74],
    [2.5, 1.2, 72],
  ],
  [
    [0, 1, 74],
    [1.25, 0.5, 71],
    [2, 1.5, 69],
  ],
];

export const GENRES = {
  lofi: {
    id: 'lofi',
    name: 'Lo-fi jazz',
    shortName: 'Lo-fi jazz',
    tagline: 'Brushed drums, felt keys, rain on the glass.',
    description:
      'The reference sound. A four-bar descending loop, rootless jazz voicings, a singable hook and a rhythm section that sits a little behind the beat.',
    bpm: 76,
    swing: 0.57,
    titles: [
      'Rain on the Awning',
      'Two Sugars, No Rush',
      'The Long Way Home',
      'Steam on the Window',
      'A Table by the Door',
      'Soft Focus',
      'Closing Time, Almost',
      'Paper Cup Weather',
      'Sunday in No Hurry',
      'Warm Cup, Cold Rain',
    ],
    loop: lofiLoop,
    hook: lofiHook,
    key: 'F major',
    homeIndex: 3,
    texture: 'vibes',
    keysStyle: 'rhodes',
    bassStyle: 'upright',
    leadStyle: 'flute',
    drumStyle: 'brush',
    vinyl: true,
    humanize: 0.7,
    color: '#b75b35',
    form: [
      { bars: 2, layers: ['keys', 'texture'], dynamic: 0.78, label: 'Intro' },
      { bars: 2, layers: ['keys', 'bass', 'drums', 'texture'], dynamic: 0.9, label: 'Groove' },
      { bars: 4, layers: ['keys', 'bass', 'drums', 'texture', 'hook'], dynamic: 1, label: 'Hook' },
      { bars: 1, layers: ['keys', 'texture'], dynamic: 0.74, label: 'Break' },
      { bars: 3, layers: ['keys', 'bass', 'drums', 'texture', 'hook'], dynamic: 1.04, label: 'Return' },
    ],
    recipe: {
      Tempo: '60–84 BPM',
      Harmony: 'maj9 · m11 · 13 · sus',
      Feel: 'swing 0.55–0.62',
      Rhythm: 'brushed kit · rim · ride',
      Lead: 'flute · vibes · sax',
      Mix: 'warm, dark, vinyl',
    },
  },
  ambient: {
    id: 'ambient',
    name: 'Ambient',
    shortName: 'Ambient',
    tagline: 'Long tones, no drums, more air than event.',
    description:
      'The same arranger at a slower tempo with a modal loop, pads instead of comping, and silence treated as a layer. The loop is longer; the form barely moves.',
    bpm: 54,
    swing: 0.5,
    titles: [
      'Dust in the Sunbeam',
      'The Room Breathes',
      'Clouds in a Cup',
      'Held Open',
      'Low Ceiling, Wide Sky',
      'A Window Left Ajar',
    ],
    loop: ambientLoop,
    hook: ambientHook,
    key: 'D major',
    homeIndex: 0,
    texture: 'air',
    keysStyle: 'pad',
    bassStyle: 'sub',
    leadStyle: 'bell',
    drumStyle: 'none',
    vinyl: false,
    humanize: 0.45,
    color: '#657c68',
    form: [
      { bars: 2, layers: ['keys'], dynamic: 0.75, label: 'Open' },
      { bars: 3, layers: ['keys', 'bass', 'texture'], dynamic: 0.85, label: 'Drift' },
      { bars: 4, layers: ['keys', 'bass', 'texture', 'hook'], dynamic: 0.95, label: 'Hover' },
      { bars: 2, layers: ['keys', 'texture'], dynamic: 0.72, label: 'Thin' },
      { bars: 1, layers: ['keys', 'bass', 'texture', 'hook'], dynamic: 1, label: 'Settle' },
    ],
    recipe: {
      Tempo: '40–60 BPM',
      Harmony: 'modal · sus · add9',
      Feel: 'straight, elastic',
      Rhythm: 'none or very sparse',
      Lead: 'bells · soft synth',
      Mix: 'wide, clean, deep',
    },
  },
  bossa: {
    id: 'bossa',
    name: 'Bossa nova',
    shortName: 'Bossa',
    tagline: 'Nylon strings, syncopated bass, a lighter step.',
    description:
      'A faster, straighter groove with a nylon-string comp, syncopated bass and a flute-like lead. The harmony is still functional, but the rhythm and orchestration do the genre work.',
    bpm: 98,
    swing: 0.5,
    titles: [
      'Green Shutters',
      'A Small Breeze',
      'Postcard from the Corner',
      'Salt on the Rim',
      'Late Afternoon, Ipanema',
      'Two Chairs, One Table',
    ],
    loop: bossaLoop,
    hook: bossaHook,
    key: 'C major',
    homeIndex: 0,
    texture: 'pluck',
    keysStyle: 'nylon',
    bassStyle: 'upright',
    leadStyle: 'flute',
    drumStyle: 'bossa',
    vinyl: false,
    humanize: 0.55,
    color: '#c08a3e',
    form: [
      { bars: 2, layers: ['keys'], dynamic: 0.8, label: 'Intro' },
      { bars: 2, layers: ['keys', 'bass', 'drums'], dynamic: 0.9, label: 'Step' },
      { bars: 4, layers: ['keys', 'bass', 'drums', 'hook'], dynamic: 1, label: 'Melody' },
      { bars: 2, layers: ['keys', 'bass', 'texture'], dynamic: 0.82, label: 'Break' },
      { bars: 2, layers: ['keys', 'bass', 'drums', 'hook'], dynamic: 1.02, label: 'Return' },
    ],
    recipe: {
      Tempo: '90–110 BPM',
      Harmony: 'maj9 · m11 · 13',
      Feel: 'straight, syncopated',
      Rhythm: 'nylon guitar · shaker',
      Lead: 'flute · voice',
      Mix: 'bright, close, clean',
    },
  },
  synthwave: {
    id: 'synthwave',
    name: 'Synthwave',
    shortName: 'Synthwave',
    tagline: 'Minor-key pads, a pulse bass, neon on the horizon.',
    description:
      'A straight, driving take on the same architecture: minor-key harmony, an arpeggiated texture, synth pad, pulse bass and a four-on-the-floor kit. The method travels; the musical vocabulary changes.',
    bpm: 108,
    swing: 0.5,
    titles: [
      'Neon Receipt',
      'Midnight Arcade',
      'Chrome Coffee',
      'After Hours Drive',
      'VHS Sunset',
      'Electric Umbrella',
    ],
    loop: synthLoop,
    hook: synthHook,
    key: 'A minor',
    homeIndex: 0,
    texture: 'arp',
    keysStyle: 'synth',
    bassStyle: 'pulse',
    leadStyle: 'synthlead',
    drumStyle: 'four',
    vinyl: false,
    humanize: 0.38,
    color: '#6d6888',
    form: [
      { bars: 2, layers: ['keys'], dynamic: 0.8, label: 'Power on' },
      { bars: 2, layers: ['keys', 'bass', 'drums', 'texture'], dynamic: 0.9, label: 'Pulse' },
      { bars: 4, layers: ['keys', 'bass', 'drums', 'texture', 'hook'], dynamic: 1, label: 'Drive' },
      { bars: 1, layers: ['keys', 'texture'], dynamic: 0.76, label: 'Blink' },
      { bars: 3, layers: ['keys', 'bass', 'drums', 'texture', 'hook'], dynamic: 1.05, label: 'Chrome' },
    ],
    recipe: {
      Tempo: '100–120 BPM',
      Harmony: 'minor 9 · sus · add9',
      Feel: 'straight, mechanical',
      Rhythm: 'four-on-the-floor · clap',
      Lead: 'saw lead · bell',
      Mix: 'bright, wide, clean',
    },
  },
};

export const GENRE_ORDER = ['lofi', 'ambient', 'bossa', 'synthwave'];

export const HARMONY_PRESETS = [
  {
    id: 'descending',
    title: 'Descending IV–iii–ii–I',
    subtitle: 'Calm, falling, a lo-fi classic.',
    key: 'F major',
    bpm: 76,
    bars: lofiLoop,
  },
  {
    id: 'turnaround',
    title: 'ii–V–I–vi',
    subtitle: 'Circular, warm, slightly wistful.',
    key: 'C major',
    bpm: 76,
    bars: [
      {
        name: 'Dm11', roman: 'ii', root: 38, fifth: 45,
        voicing: [65, 67, 69, 72], roles: ['3', '11', '5', '7'],
        guides: [0, 3], avoid: 'G♯',
      },
      {
        name: 'G13', roman: 'V', root: 43, fifth: 50,
        voicing: [65, 69, 71, 76], roles: ['7', '9', '3', '13'],
        guides: [2, 1], avoid: 'A♭',
      },
      {
        name: 'Cmaj9', roman: 'I', root: 36, fifth: 43,
        voicing: [64, 67, 71, 74], roles: ['3', '5', '7', '9'],
        guides: [0, 2], avoid: 'F',
      },
      {
        name: 'Am11', roman: 'vi', root: 45, fifth: 52,
        voicing: [60, 64, 67, 74], roles: ['3', '5', '7', '11'],
        guides: [0, 2], avoid: 'B♭',
      },
    ],
  },
  {
    id: 'nocturne',
    title: 'i–VI–iv–v',
    subtitle: 'Minor, nocturnal, introspective.',
    key: 'D minor',
    bpm: 72,
    bars: [
      {
        name: 'Dm11', roman: 'i', root: 38, fifth: 45,
        voicing: [65, 69, 72, 79], roles: ['3', '5', '7', '11'],
        guides: [0, 2], avoid: 'G♯',
      },
      {
        name: 'B♭maj9', roman: 'VI', root: 46, fifth: 53,
        voicing: [62, 65, 69, 72], roles: ['3', '5', '7', '9'],
        guides: [0, 2], avoid: 'E♭',
      },
      {
        name: 'Gm11', roman: 'iv', root: 43, fifth: 50,
        voicing: [58, 62, 65, 72], roles: ['3', '5', '7', '11'],
        guides: [0, 2], avoid: 'A♭',
      },
      {
        name: 'C9sus', roman: 'v', root: 36, fifth: 43,
        voicing: [65, 67, 70, 74], roles: ['4', '5', '7', '9'],
        guides: [0, 2], avoid: 'F♯',
      },
    ],
  },
  {
    id: 'floating',
    title: 'I–vi–IV–V with 13',
    subtitle: 'Floating, unresolved, spacious.',
    key: 'E♭ major',
    bpm: 80,
    bars: [
      {
        name: 'E♭maj9', roman: 'I', root: 39, fifth: 46,
        voicing: [67, 70, 74, 77], roles: ['3', '5', '7', '9'],
        guides: [0, 2], avoid: 'A',
      },
      {
        name: 'Cm11', roman: 'vi', root: 36, fifth: 43,
        voicing: [63, 67, 70, 77], roles: ['3', '5', '7', '11'],
        guides: [0, 2], avoid: 'D♭',
      },
      {
        name: 'A♭maj9', roman: 'IV', root: 44, fifth: 51,
        voicing: [60, 63, 67, 70], roles: ['3', '5', '7', '9'],
        guides: [0, 2], avoid: 'D',
      },
      {
        name: 'B♭9sus', roman: 'V', root: 46, fifth: 53,
        voicing: [63, 65, 68, 72], roles: ['4', '5', '7', '9'],
        guides: [0, 0], avoid: 'B',
      },
    ],
  },
];

export const INSTRUMENTS = [
  {
    id: 'keys',
    name: 'Felt Rhodes',
    family: 'Keys',
    note: 'Two-operator FM + a quiet tine partial',
    description:
      'A sine carrier and modulator make the body; a fast 14× partial gives the strike. Velocity opens the tone and the modulation index.',
    recipe: 'FM · tine · damper',
    icon: 'keys',
  },
  {
    id: 'bass',
    name: 'Upright bass',
    family: 'Bass',
    note: 'Subtractive, not physically modelled',
    description:
      'A triangle fundamental and sine sub, a filter that blooms open on the pluck, and a tiny pitch drop. The reference rejected Karplus–Strong here because the harmonics rang too long.',
    recipe: 'triangle + sub · wooden body',
    icon: 'bass',
  },
  {
    id: 'drums',
    name: 'Brush kit',
    family: 'Drums',
    note: 'Noise, filters and short pitched hits',
    description:
      'A felt kick, a band-passed rim click, a swept brush and a quiet ride. No crashes; transients are kept soft so the harmony stays in front.',
    recipe: 'noise · band-pass · envelope',
    icon: 'drums',
  },
  {
    id: 'vibes',
    name: 'Vibraphone',
    family: 'Mallets',
    note: 'Inharmonic partials, each with its own decay',
    description:
      'A sine fundamental, a 4× partial and a faint 10× sparkle, plus a slow motor wobble. The inharmonic ratios are what make the bar sound like metal rather than an organ.',
    recipe: 'partials · knock · motor',
    icon: 'vibes',
  },
  {
    id: 'flute',
    name: 'Breathy flute',
    family: 'Winds',
    note: 'Tone + pitched breath + delayed vibrato',
    description:
      'A soft fundamental, band-passed breath and a small upward scoop. Vibrato arrives after the attack instead of being present from the first sample.',
    recipe: 'sine · breath · scoop',
    icon: 'flute',
  },
];

export const SEED_WORDS = [
  'rainy', 'warm', 'paper', 'slow', 'amber', 'window', 'velvet', 'quiet',
  'sugar', 'cloud', 'corner', 'steam', 'dusty', 'blue', 'small', 'late',
  'soft', 'copper', 'mellow', 'night', 'toasted', 'gentle', 'honey', 'still',
];

export const LAYER_META = [
  { id: 'keys', label: 'Keys', part: 'keys', note: 'Rootless jazz voicings' },
  { id: 'bass', label: 'Bass', part: 'bass', note: 'Roots, fifths, space' },
  { id: 'drums', label: 'Drums', part: 'drums', note: 'Brushes and soft transients' },
  { id: 'hook', label: 'Hook', part: 'lead', note: 'The four-bar melody' },
  { id: 'texture', label: 'Texture', part: 'texture', note: 'A quiet second colour' },
];

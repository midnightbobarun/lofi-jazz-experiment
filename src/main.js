import { AudioEngine, audioRandom, generateTake } from './audio.js';
import {
  GENRES,
  GENRE_ORDER,
  HARMONY_PRESETS,
  INSTRUMENTS,
  LAYER_META,
  SEED_WORDS,
} from './data.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const engine = new AudioEngine();
const state = {
  genreId: 'lofi',
  seed: 'rainy-window-01',
  playing: false,
  hasAudio: false,
  muted: false,
  volume: 0.78,
  layers: { keys: true, bass: true, drums: true, hook: true, texture: true, vinyl: true },
  harmonyPreset: 'descending',
  harmonyTimers: [],
  heroOutOfView: false,
  raf: null,
};

const noteNames = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const noteName = (midi) => `${noteNames[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
const notePcName = (midi) => noteNames[((midi % 12) + 12) % 12];

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

let toastTimer = null;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('is-visible'), 2800);
}

function randomSeed() {
  const values = new Uint32Array(2);
  if (window.crypto?.getRandomValues) window.crypto.getRandomValues(values);
  else {
    values[0] = Math.floor(Math.random() * 1e9);
    values[1] = Math.floor(Math.random() * 1e9);
  }
  let first = SEED_WORDS[values[0] % SEED_WORDS.length];
  let second = SEED_WORDS[values[1] % SEED_WORDS.length];
  if (second === first) second = SEED_WORDS[(values[1] + 7) % SEED_WORDS.length];
  return `${first}-${second}-${String(values[1] % 100).padStart(2, '0')}`;
}

function currentGenre() {
  return GENRES[state.genreId] ?? GENRES.lofi;
}

function currentPreviewTrack() {
  return generateTake(state.genreId, state.seed);
}

// ---------------------------------------------------------------- renderers

function renderFingerprint(seed) {
  const target = $('#seedFingerprint');
  if (!target) return;
  const random = audioRandom(`fingerprint:${seed}`);
  target.innerHTML = '';
  for (let i = 0; i < 36; i++) {
    const bar = document.createElement('span');
    bar.style.height = `${8 + random() * 66}px`;
    bar.style.opacity = `${0.34 + random() * 0.55}`;
    target.append(bar);
  }
}

function renderFeelGraph() {
  const graph = $('#feelGraph');
  if (!graph) return;
  if (!graph.children.length) {
    for (let i = 0; i < 8; i++) {
      const note = document.createElement('span');
      note.className = `feel-note${i % 2 ? ' is-offbeat' : ''}`;
      graph.append(note);
    }
    const beat = document.createElement('span');
    beat.className = 'feel-note';
    beat.style.cssText = 'left: 0%; width: 2px; height: 82%; background: rgba(246,237,222,.12);';
    graph.append(beat);
  }
  const swing = Number($('#swingSlider').value);
  const human = Number($('#humanSlider').value);
  const random = audioRandom(`feel:${swing}:${human}:${state.genreId}`);
  const notes = $$('.feel-note', graph).slice(0, 8);
  const heights = [32, 49, 42, 61, 38, 54, 29, 46];
  notes.forEach((note, i) => {
    const offbeat = i % 2 === 1;
    const base = (i / 2) * 25;
    const shift = offbeat ? (swing - 0.5) * 50 : 0;
    const jitter = (random() - 0.5) * human * 2.4;
    note.style.left = `${Math.max(0, Math.min(92, base + shift + jitter))}%`;
    note.style.height = `${Math.max(20, heights[i] + (random() - 0.5) * human * 10)}px`;
  });
  $('#swingValue').textContent = swing.toFixed(2);
  $('#humanValue').textContent = human.toFixed(2);
  const genre = currentGenre();
  const ms = Math.round(0.009 * human * (60 / genre.bpm) * 1000);
  $('#feelReadout').textContent =
    `Off-beat eighths land at ${swing.toFixed(2)} · timing jitter stays around ±${Math.max(1, ms)} ms.`;
}

function renderHarmony(presetId = state.harmonyPreset) {
  const preset = HARMONY_PRESETS.find((p) => p.id === presetId) ?? HARMONY_PRESETS[0];
  state.harmonyPreset = preset.id;

  const tabs = $('#harmonyTabs');
  if (!tabs.children.length) {
    HARMONY_PRESETS.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'preset-tab';
      button.dataset.preset = item.id;
      button.textContent = item.title;
      button.setAttribute('role', 'tab');
      button.addEventListener('click', () => renderHarmony(item.id));
      tabs.append(button);
    });
  }
  $$('.preset-tab', tabs).forEach((button) => {
    const active = button.dataset.preset === preset.id;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  });

  $('#harmonyKey').textContent = `${preset.key} · ${preset.bpm} bpm`;
  $('#harmonyTitle').textContent = preset.title;
  $('#harmonySubtitle').textContent = preset.subtitle;

  const barsRoot = $('#chordBars');
  barsRoot.innerHTML = '';
  preset.bars.forEach((chord, barIndex) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `chord-bar${barIndex === 0 ? ' is-active' : ''}`;
    card.dataset.bar = String(barIndex);
    card.setAttribute('aria-label', `${chord.name}, ${chord.roman}`);

    const roman = document.createElement('span');
    roman.className = 'chord-roman';
    roman.textContent = `${String(barIndex + 1).padStart(2, '0')} / ${chord.roman}`;
    card.append(roman);

    const name = document.createElement('span');
    name.className = 'chord-name';
    name.textContent = chord.name;
    card.append(name);

    const list = document.createElement('span');
    list.className = 'chord-note-list';
    chord.voicing.forEach((midi, index) => {
      const note = document.createElement('span');
      note.className = `chord-note${chord.guides.includes(index) ? ' is-guide' : ''}`;
      note.innerHTML = `<span>${notePcName(midi)}</span><small>${chord.roles[index]}</small>`;
      list.append(note);
    });
    card.append(list);

    const avoid = document.createElement('span');
    avoid.className = 'chord-avoid';
    avoid.textContent = `avoid ${chord.avoid}`;
    card.append(avoid);

    card.addEventListener('click', () => {
      $$('.chord-bar', barsRoot).forEach((el) => el.classList.remove('is-active'));
      card.classList.add('is-active');
      setAvoidReadout(chord);
    });
    barsRoot.append(card);
  });

  setAvoidReadout(preset.bars[0]);
}

function setAvoidReadout(chord) {
  $('#avoidReadout').textContent =
    `${chord.avoid} sits a semitone above a chord tone in ${chord.name}. A passing tone is fine; a held one sounds like a mistake.`;
}

async function playHarmony() {
  const preset = HARMONY_PRESETS.find((p) => p.id === state.harmonyPreset) ?? HARMONY_PRESETS[0];
  state.harmonyTimers.forEach((timer) => window.clearTimeout(timer));
  state.harmonyTimers = [];
  try {
    await engine.previewHarmony(preset);
    const beat = 60 / preset.bpm;
    const barSeconds = 4 * beat;
    const cards = $$('.chord-bar');
    cards.forEach((card, i) => {
      state.harmonyTimers.push(
        window.setTimeout(() => {
          cards.forEach((c) => c.classList.remove('is-active'));
          card.classList.add('is-active');
          const chord = preset.bars[i];
          if (chord) setAvoidReadout(chord);
        }, i * barSeconds * 1000),
      );
    });
    state.harmonyTimers.push(
      window.setTimeout(() => {
        cards.forEach((card, i) => card.classList.toggle('is-active', i === 0));
        setAvoidReadout(preset.bars[0]);
      }, preset.bars.length * barSeconds * 1000),
    );
  } catch (error) {
    toast('Your browser could not start audio.');
  }
}

function renderInstrumentLab() {
  const root = $('#instrumentLab');
  if (!root.children.length) {
    INSTRUMENTS.forEach((instrument) => {
      const card = document.createElement('article');
      card.className = 'instrument-card';
      const art = document.createElement('div');
      art.className = `instrument-art art-${instrument.icon}`;
      art.style.setProperty('--art-bg', instrument.icon === 'bass' ? '#66503f' : instrument.icon === 'drums' ? '#7a6b56' : '#e4d7c2');
      if (instrument.icon === 'keys') {
        art.innerHTML = '<span class="art-piece"></span>'.repeat(6);
      } else if (instrument.icon === 'bass') {
        art.innerHTML = '<span class="body art-piece"></span>' +
          [34, 40, 46, 52, 58].map((left) => `<span class="string art-piece" style="left:${left}%"></span>`).join('');
      } else if (instrument.icon === 'drums') {
        art.innerHTML = '<span class="drum art-piece"></span><span class="drum art-piece"></span><span class="brush art-piece"></span>';
      } else if (instrument.icon === 'vibes') {
        const bars = [
          [26, 50, 1], [47, 64, 2], [68, 42, 3], [89, 56, 4], [110, 34, 5],
        ];
        art.innerHTML = '<span class="rail art-piece"></span>' +
          bars.map(([left, height]) => `<span class="bar art-piece" style="left:${left}px;height:${height}px"></span>`).join('');
      } else if (instrument.icon === 'flute') {
        art.innerHTML = '<span class="tube art-piece"></span>' +
          '<span class="hole art-piece"></span>'.repeat(4);
      }
      const body = document.createElement('div');
      body.className = 'instrument-body';
      body.innerHTML = `
        <span class="instrument-family">${instrument.family}</span>
        <h3>${instrument.name}</h3>
        <p class="instrument-note">${instrument.note}</p>
        <p class="instrument-desc">${instrument.description}</p>
        <div class="instrument-foot">
          <span class="recipe-pill">${instrument.recipe}</span>
          <button class="hear-button" type="button" data-instrument="${instrument.id}">
            <svg><use href="#icon-play"></use></svg> Hear it
          </button>
        </div>
      `;
      card.append(art, body);
      root.append(card);
    });
  }
}

function renderGenreTabs() {
  const tabs = $('#genreTabs');
  if (!tabs.children.length) {
    GENRE_ORDER.forEach((id) => {
      const genre = GENRES[id];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'genre-tab';
      button.dataset.genre = id;
      button.setAttribute('role', 'tab');
      button.style.setProperty('--tab-color', genre.color);
      button.innerHTML = `<i></i><span>${genre.name}</span>`;
      button.addEventListener('click', () => selectGenre(id, { autoplay: state.playing }));
      tabs.append(button);
    });
  }
}

function updateGenreUI(genre) {
  const stage = $('#genreStage');
  stage?.style.setProperty('--genre-color', genre.color);
  const index = String(GENRE_ORDER.indexOf(genre.id) + 1).padStart(2, '0');
  $('#genreIndex').textContent = `${index} / ${genre.name.toUpperCase()}`;
  $('#genreName').textContent = genre.name;
  $('#genreTagline').textContent = genre.tagline;
  $('#genreDescription').textContent = genre.description;
  $('#genreKey').textContent = `${genre.key} · ${genre.bpm} bpm`;

  const recipe = $('#genreRecipe');
  recipe.innerHTML = '';
  Object.entries(genre.recipe).forEach(([key, value]) => {
    const row = document.createElement('div');
    row.className = 'recipe-row';
    row.innerHTML = `<span class="recipe-key">${key}</span><span class="recipe-value">${value}</span>`;
    recipe.append(row);
  });

  const loop = $('#genreLoop');
  loop.innerHTML = '';
  genre.loop.forEach((chord) => {
    const chip = document.createElement('span');
    chip.className = 'genre-chord';
    chip.textContent = chord.name;
    loop.append(chip);
  });

  $$('.genre-tab').forEach((button) => {
    const active = button.dataset.genre === genre.id;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  });

  if (!state.playing || state.genreId !== genre.id) {
    // The displayed track follows browsing; the audible take only changes on click/play.
  }
}

function updateTrackUI(track) {
  const tags = track.genre.id === 'lofi'
    ? [track.key, `swing ${track.swing.toFixed(2)}`, `${track.form.reduce((n, s) => n + s.bars, 0)}-bar form`]
    : [track.key, `${track.bpm} bpm`, `${track.genre.name}`];
  $('#trackGenre').textContent = `${track.genre.name} · ${track.bpm} bpm`;
  $('#trackTitle').textContent = track.title;
  $('#trackSeed').textContent = `seed ${track.seed}`;
  $('#playerTags').innerHTML = tags.map((tag) => `<span>${tag}</span>`).join('');
  $('#miniKicker').textContent = track.genre.name;
  $('#miniTitle').textContent = track.title;
  $('#arrangementTitle').textContent = track.title;
  $('#arrangementGenre').textContent = track.genre.name;
  $('#arrangementBars').textContent = `${track.form.reduce((n, s) => n + s.bars, 0)} bars`;
  $('#arrangementSeed').textContent = track.seed;
  $('#seedInput').value = track.seed;
  renderFingerprint(track.seed);
  renderTimeline(track);
  renderMixer();
  renderFeelGraph();
}

function updateSelectedPreview(genreId, { updateFeel = true } = {}) {
  const genre = GENRES[genreId];
  state.genreId = genreId;
  updateGenreUI(genre);
  if (updateFeel) resetFeelToGenre(genre);
  const track = generateTake(genreId, state.seed);
  updateTrackUI(track);
}

function renderTimeline(track) {
  const root = $('#formTimeline');
  if (!root) return;
  root.innerHTML = '';
  track.form.forEach((section) => {
    const bar = document.createElement('div');
    bar.className = 'timeline-section';
    bar.style.setProperty('--bars', section.bars);
    const label = document.createElement('span');
    label.className = 'timeline-section-label';
    label.textContent = `${section.label} · ${section.bars}b`;
    bar.append(label);
    [...section.layers].forEach((layer) => {
      const strip = document.createElement('i');
      strip.className = `timeline-layer ${layer}`;
      bar.append(strip);
    });
    root.append(bar);
  });
  const playhead = document.createElement('i');
  playhead.className = 'timeline-playhead';
  playhead.id = 'timelinePlayhead';
  root.append(playhead);
}

function renderMixer() {
  const root = $('#mixerRows');
  if (!root) return;
  root.innerHTML = '';
  const rows = [
    ...LAYER_META,
    { id: 'vinyl', label: 'Vinyl', note: 'Hiss and crackle, in the gaps', part: 'vinyl' },
  ];
  rows.forEach((layer) => {
    const row = document.createElement('div');
    row.className = 'mixer-row';
    const on = state.layers[layer.id];
    row.innerHTML = `
      <span class="mixer-name">${layer.label}</span>
      <span class="mixer-role">${layer.note}</span>
      <button class="mixer-switch${on ? ' is-on' : ''}" type="button" data-layer="${layer.id}" aria-label="Toggle ${layer.label}" aria-pressed="${on}"></button>
    `;
    root.append(row);
  });
}

function syncLayerButtons() {
  $$('[data-layer]').forEach((button) => {
    const layer = button.dataset.layer;
    const on = !!state.layers[layer];
    button.classList.toggle('is-on', on);
    button.setAttribute('aria-pressed', String(on));
  });
}

function resetFeelToGenre(genre) {
  $('#swingSlider').value = genre.swing;
  $('#humanSlider').value = genre.humanize;
  engine.setFeel({});
  renderFeelGraph();
}

// ---------------------------------------------------------------- playback

function updatePlayUI() {
  document.body.classList.toggle('is-playing', state.playing);
  const status = $('#playerStatus');
  if (status) status.textContent = state.playing ? 'playing · generated live' : state.hasAudio ? 'stopped · ready' : 'ready to play';
  $('#playToggle').setAttribute('aria-label', state.playing ? 'Stop generated take' : 'Play generated take');
  $('#miniPlay').setAttribute('aria-label', state.playing ? 'Stop' : 'Play');
  if (!state.playing) {
    $('#progressFill').style.width = '0%';
    $('#miniProgressFill').style.width = '0%';
    $('#progressTime').textContent = `00:00 / ${formatTime(engine.track?.duration ?? 0)}`;
    $('#playerClock').textContent = '00:00';
    $('#miniTime').textContent = '00:00';
    const playhead = $('#timelinePlayhead');
    if (playhead) playhead.style.left = '5px';
  }
  updateMiniVisibility();
}

function updateMiniVisibility() {
  const mini = $('#miniPlayer');
  if (!mini) return;
  const show = state.hasAudio && state.heroOutOfView;
  mini.classList.toggle('is-visible', show);
  mini.setAttribute('aria-hidden', String(!show));
  // Keep the hidden player out of the tab order and accessibility tree.
  mini.inert = !show;
}

async function startPlayback({ genreId = state.genreId, seed = state.seed, quiet = false } = {}) {
  try {
    state.genreId = genreId;
    state.seed = seed;
    const track = await engine.play(genreId, seed);
    state.playing = true;
    state.hasAudio = true;
    updateTrackUI(track);
    updateGenreUI(track.genre);
    updatePlayUI();
    if (!quiet) toast(`Playing “${track.title}”`);
    stopProgressLoop();
    startProgressLoop();
  } catch (error) {
    console.error(error);
    toast('Audio could not start. Try a browser with Web Audio enabled.');
    state.playing = false;
    updatePlayUI();
  }
}

function stopPlayback() {
  engine.stop();
  state.playing = false;
  updatePlayUI();
  stopProgressLoop();
  drawIdleWave();
}

async function selectGenre(genreId, { autoplay = false } = {}) {
  const genre = GENRES[genreId];
  if (!genre) return;
  updateSelectedPreview(genreId);
  if (autoplay) {
    await startPlayback({ genreId, seed: state.seed });
  }
}

function setSeed(seed, { play = true } = {}) {
  state.seed = seed.trim() || randomSeed();
  $('#seedInput').value = state.seed;
  renderFingerprint(state.seed);
  const track = generateTake(state.genreId, state.seed);
  updateTrackUI(track);
  if (play) startPlayback({ genreId: state.genreId, seed: state.seed });
}

async function newTake() {
  state.seed = randomSeed();
  $('#seedInput').value = state.seed;
  renderFingerprint(state.seed);
  await startPlayback({ genreId: state.genreId, seed: state.seed });
}

// ---------------------------------------------------------------- canvas + progress

let waveContext = null;

function setupCanvas() {
  const canvas = $('#waveCanvas');
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  waveContext = canvas.getContext('2d');
  if (waveContext) waveContext.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawIdleWave() {
  const canvas = $('#waveCanvas');
  if (!canvas || !waveContext) return;
  const { width, height } = canvas.getBoundingClientRect();
  waveContext.clearRect(0, 0, width, height);
  waveContext.beginPath();
  waveContext.strokeStyle = 'rgba(231, 195, 173, 0.22)';
  waveContext.lineWidth = 1;
  for (let x = 0; x < width; x++) {
    const y = height / 2 + Math.sin(x * 0.035) * 2.5 + Math.sin(x * 0.011) * 1.2;
    if (x === 0) waveContext.moveTo(x, y);
    else waveContext.lineTo(x, y);
  }
  waveContext.stroke();
}

function drawWave() {
  const analyser = engine.getAnalyser();
  const canvas = $('#waveCanvas');
  if (!analyser || !canvas || !waveContext) return;
  const data = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(data);
  const { width, height } = canvas.getBoundingClientRect();
  waveContext.clearRect(0, 0, width, height);

  // A very quiet baseline makes the panel feel alive even between notes.
  waveContext.beginPath();
  waveContext.strokeStyle = 'rgba(231, 195, 173, 0.08)';
  waveContext.lineWidth = 1;
  for (let x = 0; x < width; x++) {
    const y = height / 2 + Math.sin(x * 0.028) * 1.6;
    if (x === 0) waveContext.moveTo(x, y);
    else waveContext.lineTo(x, y);
  }
  waveContext.stroke();

  waveContext.beginPath();
  waveContext.strokeStyle = 'rgba(231, 195, 173, 0.82)';
  waveContext.lineWidth = 1.4;
  const slice = width / data.length;
  for (let i = 0; i < data.length; i++) {
    const v = (data[i] - 128) / 128;
    const y = height / 2 + v * height * 0.42;
    const x = i * slice;
    if (i === 0) waveContext.moveTo(x, y);
    else waveContext.lineTo(x, y);
  }
  waveContext.stroke();

  waveContext.beginPath();
  waveContext.strokeStyle = 'rgba(198, 149, 79, 0.34)';
  waveContext.lineWidth = 0.8;
  for (let i = 0; i < data.length; i += 2) {
    const v = (data[i] - 128) / 128;
    const y = height / 2 + v * height * 0.2;
    const x = i * slice;
    if (i === 0) waveContext.moveTo(x, y);
    else waveContext.lineTo(x, y);
  }
  waveContext.stroke();
}

function updateProgress() {
  if (!state.playing) return;
  const progress = engine.getProgress();
  const pct = Math.max(0, Math.min(100, progress.fraction * 100));
  $('#progressFill').style.width = `${pct}%`;
  $('#miniProgressFill').style.width = `${pct}%`;
  $('#progressTime').textContent = `${formatTime(progress.elapsed)} / ${formatTime(progress.duration)}`;
  $('#playerClock').textContent = formatTime(progress.elapsed);
  $('#miniTime').textContent = formatTime(progress.elapsed);
  const playhead = $('#timelinePlayhead');
  const timeline = $('#formTimeline');
  if (playhead && timeline) {
    const target = engine.track?.genreId === state.genreId ? engine.track : null;
    const total = target ? target.form.reduce((n, section) => n + section.bars, 0) : 12;
    const fraction = target ? Math.min(1, progress.elapsed / (total * 4 * (60 / target.bpm))) : progress.fraction;
    const width = timeline.clientWidth - 10;
    playhead.style.left = `${5 + fraction * width}px`;
  }
}

function startProgressLoop() {
  const tick = () => {
    if (!state.playing) return;
    drawWave();
    updateProgress();
    state.raf = requestAnimationFrame(tick);
  };
  state.raf = requestAnimationFrame(tick);
}

function stopProgressLoop() {
  if (state.raf) cancelAnimationFrame(state.raf);
  state.raf = null;
}

// ---------------------------------------------------------------- events

function bindEvents() {
  $('#heroPlay').addEventListener('click', () => startPlayback());
  $('#closingPlay').addEventListener('click', () => startPlayback());
  $('#arrangementPlay').addEventListener('click', () => startPlayback());
  $('#playToggle').addEventListener('click', () => (state.playing ? stopPlayback() : startPlayback()));
  $('#miniPlay').addEventListener('click', () => (state.playing ? stopPlayback() : startPlayback()));
  $('#newTake').addEventListener('click', newTake);
  $('#miniNew').addEventListener('click', newTake);
  $('#miniUp').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  $('#harmonyPlay').addEventListener('click', playHarmony);
  $('#genrePlay').addEventListener('click', () => startPlayback({ genreId: state.genreId, seed: state.seed }));
  $('#seedUse').addEventListener('click', () => setSeed($('#seedInput').value));
  $('#seedRandom').addEventListener('click', () => setSeed(randomSeed()));
  $('#seedInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      setSeed(event.currentTarget.value);
    }
  });
  $('#seedInput').addEventListener('input', (event) => {
    renderFingerprint(event.currentTarget.value || ' ');
  });
  $('#applyFeel').addEventListener('click', () => {
    const swing = Number($('#swingSlider').value);
    const humanize = Number($('#humanSlider').value);
    engine.setFeel({ swing, humanize });
    startPlayback({ genreId: state.genreId, seed: state.seed });
  });

  $('#swingSlider').addEventListener('input', renderFeelGraph);
  $('#humanSlider').addEventListener('input', renderFeelGraph);

  $('#volume').addEventListener('input', (event) => {
    const value = Number(event.currentTarget.value);
    state.volume = value;
    state.muted = value === 0;
    engine.setVolume(value);
    updateSoundButton();
  });

  $('#soundToggle').addEventListener('click', () => {
    state.muted = !state.muted;
    engine.setVolume(state.muted ? 0 : state.volume);
    updateSoundButton();
  });

  document.addEventListener('click', async (event) => {
    const layerButton = event.target.closest('[data-layer]');
    if (layerButton) {
      const layer = layerButton.dataset.layer;
      const on = !state.layers[layer];
      state.layers[layer] = on;
      if (layer === 'vinyl') engine.setVinyl(on);
      else engine.setLayer(layer === 'hook' ? 'lead' : layer, on);
      syncLayerButtons();
      return;
    }

    const instrumentButton = event.target.closest('[data-instrument]');
    if (instrumentButton) {
      const id = instrumentButton.dataset.instrument;
      try {
        await engine.previewInstrument(id, state.genreId);
        const name = INSTRUMENTS.find((instrument) => instrument.id === id)?.name ?? 'voice';
        toast(`Auditioning ${name}`);
      } catch (error) {
        toast('Audio could not start. Try a browser with Web Audio enabled.');
      }
    }
  });

  window.addEventListener('resize', () => {
    setupCanvas();
    if (!state.playing) drawIdleWave();
  });

  const heroObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      state.heroOutOfView = !entry.isIntersecting;
      updateMiniVisibility();
    },
    { threshold: 0.08 },
  );
  heroObserver.observe($('.hero'));

  const links = $$('.site-nav a[href^="#"]');
  const sections = links
    .map((link) => ({ link, section: $(link.getAttribute('href')) }))
    .filter((item) => item.section);
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((link) => {
          const active = link.getAttribute('href') === `#${entry.target.id}`;
          link.classList.toggle('is-active', active);
          if (active) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        });
      });
    },
    { rootMargin: '-30% 0px -58% 0px', threshold: 0 },
  );
  sections.forEach(({ section }) => sectionObserver.observe(section));
}

function updateSoundButton() {
  const button = $('#soundToggle');
  const muted = state.muted || state.volume === 0;
  button.setAttribute('aria-pressed', String(!muted));
  button.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
  $('span', button).textContent = muted ? 'Sound off' : 'Sound on';
}

function initReveal() {
  document.body.classList.add('js-ready');
  const items = $$('[data-reveal]');
  if (!('IntersectionObserver' in window)) {
    items.forEach((item) => item.classList.add('is-inview'));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-inview');
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
  );
  items.forEach((item, index) => {
    item.style.transitionDelay = `${Math.min(index % 5, 4) * 55}ms`;
    observer.observe(item);
  });
}

function init() {
  initReveal();
  renderFingerprint(state.seed);
  renderHarmony(state.harmonyPreset);
  renderInstrumentLab();
  renderGenreTabs();
  updateSelectedPreview(state.genreId);
  updateSoundButton();
  engine.setVolume(state.volume);
  syncLayerButtons();
  setupCanvas();
  drawIdleWave();
  bindEvents();
  // A small initial title refresh so the deck is in sync before the first gesture.
  updatePlayUI();
  window.setTimeout(() => {
    setupCanvas();
    drawIdleWave();
  }, 100);
}

init();

# The Slow Room

An interactive companion to *Procedural Lo-Fi Jazz*: a coffeehouse-styled single page that
explains, demonstrates, and lets you play the report's methods. Everything you hear is
synthesized in the browser with the Web Audio API — no samples, no recordings.

## Run it

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # static build in dist/
npm run preview   # serve the production build
```

## What's inside

- `index.html` — the whole page: hero player, the short answer, method, harmony lab,
  groove/seed controls, arrangement, instrument lab, genre lab, and limits.
- `src/data.js` — authored material: four chord loops, hooks, forms, recipes, instruments,
  seed vocabulary.
- `src/audio.js` — the seeded generator and Web Audio engine: look-ahead scheduler,
  synthesis voices, swing/humanise, vinyl, previews.
- `src/main.js` — UI wiring: players, harmony explorer, timeline, mixer, genre lab,
  canvas visualizer, reveal animations.
- `src/styles.css` — the paper, espresso, rust, and sage visual system.
- `public/procedural-lofi-jazz.md` — the source report, downloadable from the footer.

## The short answer

The architecture is genre-agnostic; the sound is not. The same scheduler, theory
constraints, seeded RNG, and synthesizer contract can drive other styles, but each genre
needs its own authored loops, voicings, hooks, instruments, mix, and listening tests.
The genre lab demonstrates exactly that: four styles on one skeleton, each wearing its
own authored suit.

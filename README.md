# A Lo-Fi Jazz Experiment

**Live:** https://midnightbobarun.github.io/lofi-jazz-experiment/

An interactive companion to *Procedural Lo-Fi Jazz*: a coffeehouse-styled single page that
explains, demonstrates, and lets you play the report's methods. Everything you hear is
synthesized in the browser with the Web Audio API — no samples, no recordings.

## Run it

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # static build in dist/
npm run preview   # serve the production build
npm test          # generator determinism and arrangement checks
npm run test:browser  # Web Audio smoke test (needs Google Chrome)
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
- `scripts/smoke-browser.mjs` — boots the app in Chrome, counts real Web Audio nodes, and
  plays every genre.

## Deploy to GitHub Pages

This repo includes `.github/workflows/deploy.yml`, which builds and publishes the site on
every push to `main`. It also sets Vite's base path to `/<repo-name>/` automatically, so
project pages work without editing config.

1. Create a repository on GitHub. Public is simplest — Pages from a private repo needs a
   paid GitHub plan.
2. From this folder:

   ```bash
   git init -b main
   git add .
   git commit -m "A Lo-Fi Jazz Experiment: procedural lo-fi jazz site"
   gh repo create lofi-jazz-experiment --public --source=. --remote=origin --push
   ```

3. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. The workflow runs on that first push (or **Actions → Deploy to GitHub Pages → Run
   workflow**). The site appears at `https://<your-user>.github.io/<repo>/`.

Other static hosts — Netlify, Vercel, Cloudflare Pages — also work: build command
`npm run build`, output directory `dist`, no base path needed.

## License

MIT © 2026 James. See [LICENSE](LICENSE).

## The short answer

The architecture is genre-agnostic; the sound is not. The same scheduler, theory
constraints, seeded RNG, and synthesizer contract can drive other styles, but each genre
needs its own authored loops, voicings, hooks, instruments, mix, and listening tests.
The genre lab demonstrates exactly that: four styles on one skeleton, each wearing its
own authored suit.

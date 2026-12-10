# A Lo-Fi Jazz Experiment

**Live:** https://midnightbobarun.github.io/lofi-jazz-experiment/

This project started out as a way to add music (specifically, lo-fi jazz) to a game that
I was working on as a side project. I had seen other people on social media say that they 
had gotten Claude, or their other AI agents of choice, to procedurally generate music for 
their games and tech demos, and I wanted to try the same thing. There was a lot of trial and error involved. I'm still not satisfied with how it turned out. Still, if only to save time 
when working on other projects, I wanted to write down the progress that I had made after 
all that trial and error, and eventually that because this separate repo.

I also wound up making a website for it (the one linked above), if only to make it easier
for people to hear what I'm talking about. The music here wasn't recorded, and there are
no audio files. Everything is just procedurally generated via code and some music theory.

All music theory is just mathematics anyway, so in theory it should be easy to break
down into code. 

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
  Pass this into an AI agent and ask it to learn the contents and it should make it
  much easier to add procedural music generation to your own projects. 
- `scripts/smoke-browser.mjs` — boots the app in Chrome, counts real Web Audio nodes, and
  plays every genre.

## License

MIT © 2026 @midnightbobarun
See [LICENSE](LICENSE).



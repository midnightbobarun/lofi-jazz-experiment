import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import process from 'node:process';

import { chromium } from 'playwright-core';

const PORT = 4179;
const chromeCandidates = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
].filter(Boolean);
const executablePath = chromeCandidates.find((candidate) => existsSync(candidate));

if (!executablePath) {
  console.error('No Chrome found. Set CHROME_PATH to a Chrome or Chromium binary.');
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const server = spawn(
  'npx',
  ['vite', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
  { stdio: 'ignore' },
);

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await sleep(200);
  }
  throw new Error('Vite did not start in time.');
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  // Count real Web Audio nodes so the test proves the synth ran, not just the UI.
  await page.addInitScript(() => {
    window.__audioStats = { oscillators: 0, buffers: 0 };
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    const createOscillator = Context.prototype.createOscillator;
    Context.prototype.createOscillator = function patched(...args) {
      window.__audioStats.oscillators += 1;
      return createOscillator.apply(this, args);
    };
    const createBufferSource = Context.prototype.createBufferSource;
    Context.prototype.createBufferSource = function patched(...args) {
      window.__audioStats.buffers += 1;
      return createBufferSource.apply(this, args);
    };
  });

  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.locator('#playToggle').click();
  await page.waitForTimeout(1500);

  if (!(await page.locator('body').evaluate((el) => el.classList.contains('is-playing')))) {
    throw new Error('Playback did not start.');
  }
  const first = await page.evaluate(() => window.__audioStats);
  if (first.oscillators < 3) {
    throw new Error(`Expected synth voices, saw ${first.oscillators} oscillators.`);
  }

  for (const id of ['ambient', 'bossa', 'synthwave', 'lofi']) {
    await page.locator(`.genre-tab[data-genre="${id}"]`).click();
    await page.waitForTimeout(600);
    if (!(await page.locator('body').evaluate((el) => el.classList.contains('is-playing')))) {
      throw new Error(`Playback stopped after switching to ${id}.`);
    }
  }
  const after = await page.evaluate(() => window.__audioStats);
  if (after.oscillators <= first.oscillators) {
    throw new Error('Genre switches produced no new voices.');
  }
  if (errors.length) {
    throw new Error(`Console errors:\n${errors.join('\n')}`);
  }

  console.log(
    `Browser smoke test passed: ${after.oscillators} oscillators and ` +
      `${after.buffers} buffer sources created across all genres.`,
  );
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}

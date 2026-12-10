import { defineConfig } from 'vite';

// VITE_BASE lets CI build for a sub-path such as /my-repo/ on GitHub Pages.
// Locally (and on hosts that serve from the domain root) the base stays "/".
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
});

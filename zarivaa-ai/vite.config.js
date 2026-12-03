import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { PAGES } from './src/sections.js';

// Multi-page build: the home world plus one page per place.
export default defineConfig({
  build: {
    rollupOptions: {
      input: Object.fromEntries([
        ['home', resolve(__dirname, 'index.html')],
        ...PAGES.map((p) => [p.slug, resolve(__dirname, p.slug, 'index.html')]),
      ]),
    },
  },
});

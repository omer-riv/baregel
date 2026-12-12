import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the built game works from any folder or static host.
  base: './',
  // The street map (src/data/tel-aviv-streets.json) is one ~600 kB chunk, loaded after the page.
  build: { chunkSizeWarningLimit: 1500 },
});

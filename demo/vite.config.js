// How the site is built for publishing (npm run build).
import { defineConfig } from 'vite';

export default defineConfig({
  // './' makes every link in the built pages relative, so the site works
  // from any address: its own domain, or a folder such as name.github.io/site/.
  base: './',
  build: {
    rollupOptions: {
      // The pages to build: the forest, the console menu, the element sheet.
      input: ['index.html', 'menu.html', 'elements.html'],
    },
    chunkSizeWarningLimit: 700, // three.js is one large file; that is expected
  },
});

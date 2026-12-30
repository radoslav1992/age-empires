import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { bulgarianPage } from './bg/page.ts';

const API = 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [tailwindcss(), bulgarianPage()],
  // `npm run dev:api` runs the Worker and a local D1 database. It only accepts requests from its own origin.
  server: { proxy: { '/api': { target: API, changeOrigin: true, headers: { Origin: API } } } },
  build: {
    target: 'es2022', chunkSizeWarningLimit: 900,
    rolldownOptions: { input: ['index.html', 'privacy.html', 'terms.html', 'bg/privacy.html', 'bg/terms.html'] },
  },
});

import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { SUPPORT_EMAIL } from './src/services/contact.ts';

const API = 'http://127.0.0.1:8787';

/** Puts whoever runs the game on the privacy and terms pages, and where to write. The name comes from the build's environment, so it need not be in the repository. */
function operator(env: Record<string, string>): Plugin {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const name = esc(env.OPERATOR_NAME ?? '');
  return {
    name: 'operator',
    buildStart() { if (!name) this.warn('OPERATOR_NAME is not set, so the privacy and terms pages do not say who runs the game.'); },
    transformIndexHtml: (html) => html.replace('<!-- operator -->',
      `<p>${name ? `Mud to Marble is run by ${name}.` : 'The operator’s name has not been added to this page yet.'} Write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with any question about the game, a purchase or your data.</p>`),
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [tailwindcss(), operator(loadEnv(mode, process.cwd(), 'OPERATOR_'))],
  // `npm run dev:api` runs the Worker and a local D1 database. It only accepts requests from its own origin.
  server: { proxy: { '/api': { target: API, changeOrigin: true, headers: { Origin: API } } } },
  build: {
    target: 'es2022', chunkSizeWarningLimit: 900,
    rolldownOptions: { input: ['index.html', 'privacy.html', 'terms.html'] },
  },
}));

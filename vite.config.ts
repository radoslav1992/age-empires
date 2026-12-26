import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';

const API = 'http://127.0.0.1:8787';

/** Puts whoever runs the game on the privacy and terms pages. They come from the build's environment, so they need not be in the repository. */
function operator(env: Record<string, string>): Plugin {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const name = esc(env.OPERATOR_NAME ?? ''), email = esc(env.OPERATOR_EMAIL ?? '');
  const known = !!name && !!email;
  return {
    name: 'operator',
    buildStart() { if (!known) this.warn('OPERATOR_NAME and OPERATOR_EMAIL are not set, so the privacy and terms pages do not say who runs the game.'); },
    transformIndexHtml: (html) => html.replace('<!-- operator -->', known
      ? `<p>Mud to Marble is run by ${name}. Write to <a href="mailto:${email}">${email}</a> with any question about this page or your data.</p>`
      : '<p>The operator’s name and contact address have not been added to this page yet.</p>'),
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

import { createRequire } from 'node:module';
import { createElement as h, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Navigation } from './src/navigation.jsx';
import { ReplayLoading } from './src/replay-loading.jsx';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
// Load from disk so the config bundler cannot rewrite the editable function source.
const strategy = createRequire(import.meta.url)('../strategy.js');
// Paint the spectator layout while the browser is still downloading React.
function spectatorShells() {
  return {
    name: 'spectator-shells',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html'].source;
      for (const view of ['watch', 'replay', 'review']) {
        const header = h(
          'header',
          null,
          h(
            'div',
            { className: 'shell headerbar' },
            h(Navigation, { active: '' }),
            h('span', { className: 'account-placeholder' }),
          ),
        );
        const body = h(
          'main',
          { className: 'shell' },
          h(ReplayLoading, {
            lobby: view === 'watch',
            review: view === 'review',
            message: '连接空域中…',
          }),
        );
        const markup = renderToStaticMarkup(h(Fragment, null, header, body));
        this.emitFile({
          type: 'asset',
          fileName: view + '.html',
          source: html.replace('<div id="root"></div>', '<div id="root">' + markup + '</div>'),
        });
      }
    },
  };
}
export default defineConfig({
  plugins: [tailwindcss(), spectatorShells()],
  define: {
    __SKYRACE_REPLAY_ONLY__: 'true',
    __SKYRACE_STARTER__: JSON.stringify(strategy.examples[0].code),
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 2,
            },
            { name: 'ui', test: /[\\/]node_modules[\\/]/, priority: 1 },
          ],
        },
      },
      onwarn(warning, warn) {
        // The entire app runs in the browser. React server boundaries are unnecessary here.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('use client')) return;
        warn(warning);
      },
    },
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  oxc: { jsx: { runtime: 'automatic' } },
});

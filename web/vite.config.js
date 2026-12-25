import { createRequire } from 'node:module';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
// Load from disk so the config bundler cannot rewrite the editable function source.
const strategy = createRequire(import.meta.url)('../strategy.js');
export default defineConfig({
  plugins: [tailwindcss()],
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

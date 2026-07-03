import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

/**
 * Plugin to remove crossorigin attributes from generated HTML tags.
 * In Electron's file:// protocol, crossorigin causes CSP violations.
 */
function removeCrossorigin() {
  return {
    name: 'remove-crossorigin',
    enforce: 'post' as const,
    generateBundle(_options: any, bundle: any) {
      for (const fileName of Object.keys(bundle)) {
        if (fileName.endsWith('.html')) {
          const chunk = bundle[fileName];
          if (chunk.type === 'asset' && typeof chunk.source === 'string') {
            chunk.source = chunk.source.replace(/\s+crossorigin(?=\s|>|\/)/g, '');
          }
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), removeCrossorigin()],
  root: 'src/renderer',
  base: './',
  build: {
    outDir: '../../dist/renderer',
    emptyOutDir: true,
    target: 'es2021',
    // Disable module preload polyfill (uses crossorigin)
    modulePreload: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'src/renderer/index.html'),
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
  },
  resolve: {
    alias: {
      '@renderer': path.resolve(__dirname, 'src/renderer'),
      '@shared': path.resolve(__dirname, 'src/shared'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});

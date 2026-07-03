import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  build: {
    outDir: 'dist/main',
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'src/main/index.ts'),
        preload: path.resolve(__dirname, 'src/main/preload.ts'),
      },
      output: {
        entryFileNames: '[name].js',
        format: 'cjs',
      },
      external: ['electron', 'better-sqlite3', 'bcryptjs', 'drizzle-orm', 'uuid', 'path', 'fs', 'xlsx', 'archiver', 'unzipper'],
    },
    minify: false,
    sourcemap: true,
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'src/shared'),
    },
  },
});

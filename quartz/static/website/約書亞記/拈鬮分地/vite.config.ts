import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  server: { host: '127.0.0.1', port: 3013, strictPort: true },
  preview: { host: '127.0.0.1', port: 4213, strictPort: true },
  build: { target: 'es2022', copyPublicDir: false, modulePreload: false },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
});

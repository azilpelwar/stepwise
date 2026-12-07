/// <reference types="vitest/config" />
import { existsSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiTarget = process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3000';

/**
 * FR-44: link docs/auto/REPORT.md on the About page only when it exists at build time. Vite copies VITE_* variables
 * from process.env into import.meta.env, so setting it here is enough. An explicit VITE_HAS_REPORT wins (tests).
 * In Docker the repo's docs/auto is copied to /docs/auto, which is ../docs/auto from the /app build dir.
 */
process.env.VITE_HAS_REPORT ??= String(existsSync(fileURLToPath(new URL('../docs/auto/REPORT.md', import.meta.url))));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    // The API's routes live under /api (D-012), so the prefix is kept: /api/problems → :3000/api/problems.
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
});

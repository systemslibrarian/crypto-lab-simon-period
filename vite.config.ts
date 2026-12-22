import { defineConfig } from 'vitest/config';
import pyodideAssets from 'crypto-lab-hidden-bit/vite-pyodide';
import pythonKit from 'crypto-lab-hidden-bit/vite-python-kit';

export default defineConfig({
  worker: { format: 'es' as const },
  plugins: [
    pyodideAssets(),
    pythonKit({ directory: 'python', fileName: 'simon-period-python-kit.zip', prefix: 'simon-period-python-kit' }),
  ],
  base: '/crypto-lab-simon-period/',
  build: { target: 'es2022' },
  test: {
    // Keep the Playwright accessibility specs out of the Vitest run — they are
    // driven by `npm run test:a11y`, not by the unit suite.
    include: ['src/**/*.test.ts'],
  },
});

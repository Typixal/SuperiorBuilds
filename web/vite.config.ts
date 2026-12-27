import react from '@vitejs/plugin-react';
import {defineConfig} from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // The security policy allows no data: fonts, so nothing is inlined.
  build: {assetsInlineLimit: 0},
  worker: {format: 'es'},
  test: {include: ['tests/**/*.test.{ts,tsx,mjs}']},
});

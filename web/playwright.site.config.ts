// Builds the site and checks it the way the host serves it, with the headers and addresses of vercel.json: npm run e2e:site
import {defineConfig} from '@playwright/test';

const port = 5188;
export default defineConfig({
  testDir: 'tests/site',
  fullyParallel: true,
  use: {baseURL: `http://127.0.0.1:${port}`, channel: 'msedge', colorScheme: 'dark', actionTimeout: 8000},
  webServer: {command: `npm run build && node ../tools/preview.mjs ${port}`, port, reuseExistingServer: false, timeout: 120_000},
});

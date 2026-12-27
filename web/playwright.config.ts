import {defineConfig} from '@playwright/test';

const port = 5187;
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  use: {baseURL: `http://localhost:${port}`, channel: 'msedge', colorScheme: 'dark', actionTimeout: 8000},
  webServer: {command: `npm run dev -- --port ${port} --strictPort`, port, reuseExistingServer: true},
});

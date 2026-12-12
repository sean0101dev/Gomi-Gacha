import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'https://localhost:5173', ignoreHTTPSErrors: true,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    viewport: { width: 393, height: 852 },
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
});

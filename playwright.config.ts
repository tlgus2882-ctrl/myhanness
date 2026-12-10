declare const process: { env: Record<string, string | undefined> };
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  use: { baseURL: 'http://localhost:5174' },
  webServer: { command: 'pnpm dev --port 5174 --strictPort', url: 'http://localhost:5174', reuseExistingServer: !process.env.CI },
});

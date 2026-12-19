import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

// Clerk testing credentials are local-only; see .env.e2e.example.
if (existsSync('.env.e2e.local')) process.loadEnvFile('.env.e2e.local')

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  reporter: 'list',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})

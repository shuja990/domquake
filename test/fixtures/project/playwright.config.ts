import { defineConfig, devices } from '@playwright/test';
import { withDomquake } from '../../../src/index.js';

export default withDomquake(defineConfig({
  testDir: './tests',
  fullyParallel: true,
  workers: 2,
  reporter: 'line',
  use: { trace: 'on' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
}));

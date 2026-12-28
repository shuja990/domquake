import { defineConfig } from '@playwright/test';
import { withDomquake } from '../../../src/index.js';

export default withDomquake(defineConfig({ testDir: './tests', reporter: 'line' }), { failOnWrong: true });

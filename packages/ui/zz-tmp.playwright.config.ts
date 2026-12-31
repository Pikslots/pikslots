import { defineConfig } from '@playwright/test';
export default defineConfig({
	use: { baseURL: 'http://localhost:4173', channel: 'chromium' },
	testDir: 'tests',
	testMatch: '**/*.e2e.{ts,js}',
	reporter: 'list',
	workers: 2,
	outputDir: '/tmp/claude-1000/s/746764114762/scratchpad/pw-out'
});

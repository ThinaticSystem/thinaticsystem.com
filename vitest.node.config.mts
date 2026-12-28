import {defineConfig} from 'vitest/config';

/** Angularを通さず、Node.jsからそのまま動かすテスト */
export default defineConfig({
	test: {
		globals: true,
		projects: [
			{
				extends: true,
				test: {
					name: 'browser',
					include: ['src/**/*.browser.test.ts'],
					testTimeout: 30_000,
					hookTimeout: 30_000,
				},
			},
			{
				extends: true,
				test: {
					name: 'scripts',
					include: ['scripts/**/*.spec.ts'],
					testTimeout: 180_000,
				},
			},
		],
	},
});

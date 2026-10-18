import {beforeAll, afterAll} from 'vitest';
import {installMatchMedia} from './test-support/match-media';

let restoreMatchMedia: (() => void) | null = null;
beforeAll(() => {
	restoreMatchMedia = installMatchMedia(window);
});
afterAll(() => {
	restoreMatchMedia?.();
});

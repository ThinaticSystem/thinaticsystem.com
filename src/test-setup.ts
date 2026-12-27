import {afterAll, beforeAll, vi} from 'vitest';

// NOTE: JSDOMにはmatchMediaがない。既定では、どの条件にも一致しない端末として振る舞う
beforeAll(() => {
	vi.stubGlobal('matchMedia', (media: string) => Object.assign(new EventTarget(), {media, matches: false}));
});

afterAll(() => {
	vi.unstubAllGlobals();
});

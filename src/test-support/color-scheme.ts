import {vi} from 'vitest';

/**
 * JSDOMにない`matchMedia`の代わりに、OSの配色の設定を返す
 * @returns 開いている途中で、OSの設定を変える関数
 */
export function stubOsColorScheme(initial: 'light' | 'dark' = 'light') {
	const query = Object.assign(new EventTarget(), {matches: initial === 'dark'});
	vi.stubGlobal('matchMedia', () => query);

	return (colorScheme: 'light' | 'dark') => {
		query.matches = colorScheme === 'dark';
		query.dispatchEvent(new Event('change'));
	};
}

import {vi} from 'vitest';

/** JSDOMにないクリップボードの代わりに、コピーした文字列を記録する */
export function stubClipboard() {
	const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
	Object.defineProperty(navigator, 'clipboard', {value: {writeText}, configurable: true});

	return writeText;
}

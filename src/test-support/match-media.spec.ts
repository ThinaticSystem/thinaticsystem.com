import {createMatchMedia, installMatchMedia} from './match-media';

describe('Explicit matchMedia test installation', () => {
	it('does not mutate the global when imported or constructed', async () => {
		const before = Object.getOwnPropertyDescriptor(window, 'matchMedia');
		await import('./match-media');
		createMatchMedia();
		expect(Object.getOwnPropertyDescriptor(window, 'matchMedia')).toEqual(before);
	});

	it.each([true, false])('reports %s and dispatches modern, legacy and property listeners', matches => {
		const query = createMatchMedia(() => matches)('(prefers-reduced-motion: reduce)');
		const calls: string[] = [];
		const modern = () => calls.push('modern');
		const legacy = () => calls.push('legacy');
		query.addEventListener('change', modern);
		query.addListener(legacy);
		query.onchange = () => calls.push('property');
		expect(query.matches).toBe(matches);
		expect(query.media).toBe('(prefers-reduced-motion: reduce)');
		expect(query.dispatchEvent(new Event('change'))).toBe(true);
		expect(calls).toEqual(['modern', 'legacy', 'property']);
		query.removeEventListener('change', modern);
		query.removeListener(legacy);
		query.dispatchEvent(new Event('change'));
		expect(calls).toEqual(['modern', 'legacy', 'property', 'property']);
	});

	it('restores missing and existing descriptors, including nested installations', () => {
		const target = {} as Window;
		const restore = installMatchMedia(target);
		const first = Object.getOwnPropertyDescriptor(target, 'matchMedia');
		const restoreSecond = installMatchMedia(
			target,
			createMatchMedia(() => true),
		);
		expect(target.matchMedia('query').matches).toBe(true);
		restoreSecond();
		expect(Object.getOwnPropertyDescriptor(target, 'matchMedia')).toEqual(first);
		restoreSecond();
		restore();
		restore();
		expect(Object.prototype.hasOwnProperty.call(target, 'matchMedia')).toBe(false);
	});
});

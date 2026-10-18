type ChangeListener = NonNullable<MediaQueryList['onchange']>;

class TestMediaQueryList extends EventTarget implements MediaQueryList {
	readonly media: string;
	readonly matches: boolean;
	onchange: MediaQueryList['onchange'] = null;

	constructor(query: string, matches: boolean) {
		super();
		this.media = query;
		this.matches = matches;
	}

	addListener(listener: ChangeListener | null): void {
		if (listener) this.addEventListener('change', listener as EventListener);
	}

	removeListener(listener: ChangeListener | null): void {
		if (listener) this.removeEventListener('change', listener as EventListener);
	}

	override dispatchEvent(event: Event): boolean {
		const accepted = super.dispatchEvent(event);
		if (event.type === 'change') this.onchange?.call(this, event as MediaQueryListEvent);
		return accepted;
	}
}

/** Pure factory: importing or creating this function never changes window. */
export function createMatchMedia(matches: (query: string) => boolean = () => false): Window['matchMedia'] {
	return query => new TestMediaQueryList(query, matches(query));
}

/** Install at the runner-owned entrypoint; restore the exact prior descriptor once. */
export function installMatchMedia(target: Window, replacement = createMatchMedia()): () => void {
	const descriptor = Object.getOwnPropertyDescriptor(target, 'matchMedia');
	Object.defineProperty(target, 'matchMedia', {configurable: true, writable: true, value: replacement});
	let installed = true;
	return () => {
		if (!installed) return;
		installed = false;
		if (descriptor) Object.defineProperty(target, 'matchMedia', descriptor);
		else Reflect.deleteProperty(target, 'matchMedia');
	};
}

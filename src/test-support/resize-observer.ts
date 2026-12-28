/** JSDOMにないResizeObserverの代わりに、要素の幅をテストから決める */
export class FakeResizeObserver {
	static width = 0;
	static readonly observing = new Set<FakeResizeObserver>();

	static reset(width: number): void {
		FakeResizeObserver.width = width;
		FakeResizeObserver.observing.clear();
	}

	static resize(width: number): void {
		FakeResizeObserver.width = width;
		FakeResizeObserver.observing.forEach(observer => observer.#deliver());
	}

	constructor(readonly callback: (entries: readonly Pick<ResizeObserverEntry, 'contentRect'>[]) => void) {}

	observe(): void {
		FakeResizeObserver.observing.add(this);
		this.#deliver();
	}

	disconnect(): void {
		FakeResizeObserver.observing.delete(this);
	}

	#deliver(): void {
		this.callback([{contentRect: new DOMRectReadOnly(0, 0, FakeResizeObserver.width, 0)}]);
	}
}

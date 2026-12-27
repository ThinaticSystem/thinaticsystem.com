export interface Discography {
	readonly id: number;
	readonly title: string;
	readonly demoComponent: readonly Demo[];
	readonly detailComponent: readonly Detail[];
	readonly buyComponent: readonly Buy[];
	readonly dlComponent: readonly Dl[];
	readonly detail: string;
	readonly url: string;
	readonly release: string;
	readonly artwork: Artwork | null;
}

interface Demo {
	readonly title: string;
	readonly iframe: string;
}

interface Detail {
	readonly title: string;
	readonly body: string;
	readonly url: string;
}

export interface Buy {
	readonly id: number;
	readonly store: string;
	readonly url: string;
}

export interface Dl {
	readonly id: number;
	readonly name: string;
	readonly url: string;
}

export interface Artwork {
	readonly alternativeText: string;
	readonly width: number;
	readonly height: number;
	readonly formats: ArtworkFormats;
	readonly url: string;
}

export interface ArtworkFormats {
	readonly large: ArtworkAllSize;
	readonly small: ArtworkAllSize;
	readonly medium: ArtworkAllSize;
	readonly thumbnail: ArtworkAllSize;
}

export interface ArtworkAllSize {
	readonly ext: string;
	readonly url: string;
	readonly hash: string;
	readonly mime: string;
	readonly name: string;
	readonly path?: null;
	readonly size: number;
	readonly width: number;
	readonly height: number;
}

export interface Blog {
	readonly id: number;
	readonly title: string;
	readonly body: string;
	readonly published_at: string;
	readonly created_at: string;
	readonly updated_at: string;
	readonly blogTags?: readonly (BlogTagsEntity | null)[] | null;
	readonly eyecatch?: Eyecatch | null;
}

export interface BlogTagsEntity {
	readonly id?: number;
	readonly tag: string;
}

interface Eyecatch {
	readonly id: number;
	readonly name: string;
	readonly alternativeText: string;
	readonly caption: string;
	readonly width: number;
	readonly height: number;
	readonly formats: Formats;
	readonly hash: string;
	readonly ext: string;
	readonly mime: string;
	readonly size: number;
	readonly url: string;
	readonly previewUrl?: null;
	readonly provider: string;
	readonly provider_metadata?: null;
	readonly created_at: string;
	readonly updated_at: string;
}

interface Formats {
	readonly large: LargeOrSmallOrMediumOrThumbnail;
	readonly small: LargeOrSmallOrMediumOrThumbnail;
	readonly medium: LargeOrSmallOrMediumOrThumbnail;
	readonly thumbnail: LargeOrSmallOrMediumOrThumbnail;
}

interface LargeOrSmallOrMediumOrThumbnail {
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

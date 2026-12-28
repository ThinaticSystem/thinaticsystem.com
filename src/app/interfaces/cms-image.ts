interface ImageFile {
	/** CMSのホストからの相対パス */
	readonly url: string;
	readonly width: number;
}

/** CMSに登録された画像 */
export interface CmsImage extends ImageFile {
	readonly alternativeText: string;
	/** 縮小した画像。元の画像より大きいものは作られない */
	readonly formats: Readonly<Partial<Record<'small' | 'medium' | 'large', ImageFile>>> | null;
}

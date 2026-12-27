/** CMSに登録された画像。URLはCMSのホストからの相対パス */
export interface CmsImage {
	readonly url: string;
	readonly alternativeText: string;
	/** 一覧などで使う、縮小した画像 */
	readonly formats: {readonly small: {readonly url: string}};
}

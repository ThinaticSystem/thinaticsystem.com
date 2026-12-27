import type {CmsImage} from './cms-image';

/** CMSの作品。画面で使う項目だけを並べている */
export interface Discography {
	readonly id: number;
	readonly title: string;
	/** 発売日。ISO 8601 */
	readonly release: string;
	/** Markdownの紹介文 */
	readonly detail: string;
	readonly artwork: CmsImage | null;
	readonly detailComponent: readonly DiscographyDetail[];
	readonly buyComponent: readonly {readonly store: string; readonly url: string}[];
	readonly dlComponent: readonly {readonly name: string; readonly url: string}[];
	readonly demoComponent: readonly DiscographyDemo[];
}

export interface DiscographyDetail {
	readonly title: string;
	readonly body: string;
	/** 空文字なら、`body`をリンクにしない */
	readonly url: string;
}

export interface DiscographyDemo {
	readonly title: string;
	/** 試聴プレーヤーの埋め込みHTML。検査してから表示する */
	readonly iframe: string | null;
}

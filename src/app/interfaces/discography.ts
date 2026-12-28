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
	readonly buyComponent: readonly {readonly id: number; readonly store: string; readonly url: string}[];
	readonly dlComponent: readonly {readonly id: number; readonly name: string; readonly url: string}[];
	readonly demoComponent: readonly DiscographyDemo[];
}

export interface DiscographyDetail {
	readonly id: number;
	readonly title: string;
	readonly body: string;
	/** なければ、`body`をリンクにしない */
	readonly url: string | null;
}

export interface DiscographyDemo {
	readonly id: number;
	readonly title: string | null;
	/** 試聴プレーヤーの埋め込みHTML。検査してから表示する */
	readonly iframe: string | null;
}

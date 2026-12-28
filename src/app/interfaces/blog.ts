import type {CmsImage} from './cms-image';

/** CMSの記事。画面で使う項目だけを並べている */
export interface Blog {
	readonly id: number;
	readonly title: string;
	/** Markdown。HTMLも混ざる */
	readonly body: string;
	readonly created_at: string;
	/** 登録途中のタグが、`null`や空文字で残っていることがある */
	readonly blogTags?: readonly ({readonly id: number; readonly tag: string} | null)[] | null;
	readonly eyecatch?: CmsImage | null;
}

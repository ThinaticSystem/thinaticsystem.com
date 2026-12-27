import {admitPlayerUrl} from './embed-policy';
import type {MediaEmbed} from './embed-policy';

export type EmbedAdmission =
	| {readonly type: 'empty'}
	| {readonly type: 'blocked'}
	| {readonly type: 'media'; readonly media: MediaEmbed};

/**
 * CMSの埋め込みHTMLから、許可したプレーヤーだけを取り出す
 * @remarks 単独のiframe以外は受け付けない。CMSの要素や属性は、画面に渡さない
 */
export function readEmbedHtml(html: unknown): EmbedAdmission {
	if (html === null || html === undefined) return {type: 'empty'};
	if (typeof html !== 'string' || html.length > 16_384) return {type: 'blocked'};
	if (html.trim() === '') return {type: 'empty'};

	// NOTE: templateの中では、スクリプトの実行も画像の読み込みも起きない
	const template = document.createElement('template');
	template.innerHTML = html.trim();

	const [frame, ...others] = template.content.childNodes;
	if (!(frame instanceof HTMLIFrameElement) || others.length > 0 || frame.textContent?.trim()) return {type: 'blocked'};
	if ([...frame.attributes].some(({name}) => name === 'srcdoc' || name.startsWith('on'))) return {type: 'blocked'};

	const media = admitPlayerUrl(frame.getAttribute('src') ?? '');
	return media === null ? {type: 'blocked'} : {type: 'media', media};
}

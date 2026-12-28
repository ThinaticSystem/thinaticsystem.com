import type {Provider} from '@angular/core';
import {MARKED_OPTIONS, MarkedRenderer, provideMarkdown} from 'ngx-markdown';
import type {MarkedOptions} from 'ngx-markdown';
import {environment} from '../../../environments/environment';

/**
 * 記事のMarkdownを、画像はCMSから読み込み、外部へのリンクは別のタブで開くHTMLに変換する
 * @remarks 危険なHTMLはここでは取り除かない。`innerHTML`へ渡すときに、Angularが無害にする
 */
export function markedOptionsFactory(): MarkedOptions {
	const renderer = new MarkedRenderer();
	const {image: originalImage, link: originalLink} = renderer;

	// NOTE: markedが解析中の状態をthisで渡すので、アロー関数にはできない
	renderer.image = function (token) {
		const isOnCms = /^\/(?!\/)/.test(token.href);

		return originalImage.call(this, {...token, href: isOnCms ? environment.cmsUrl + token.href : token.href});
	};

	renderer.link = function (token) {
		const html = originalLink.call(this, token);

		if (isInternal(token.href)) return html;

		return html.replace(/^<a /, '<a target="_blank" rel="noreferrer noopener nofollow" ');
	};

	return {renderer};
}

/**
 * 記事のMarkdownを表示する画面の`providers`に書く
 * @remarks 使わない画面が変換の処理まで読み込まないよう、サイト全体には登録しない
 */
export const siteMarkdown: Provider[] = provideMarkdown({
	markedOptions: {provide: MARKED_OPTIONS, useFactory: markedOptionsFactory},
});

/** 省略された部分を今のページで補い、同じサイトを指すかを調べる */
function isInternal(href: string): boolean {
	return URL.canParse(href, location.href) && new URL(href, location.href).origin === location.origin;
}

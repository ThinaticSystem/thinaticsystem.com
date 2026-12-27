import {MarkedRenderer} from 'ngx-markdown';
import type {MarkedOptions} from 'ngx-markdown';
import {environment} from '../../../environments/environment';

/**
 * 記事のMarkdownを、画像はCMSから読み込み、外部へのリンクは別のタブで開くHTMLに変換する
 * @remarks 危険なHTMLはここでは取り除かない。`innerHTML`へ渡すときに、Angularが無害にする
 */
export function markedOptionsFactory(): MarkedOptions {
	const renderer = new MarkedRenderer();
	const {image, link} = renderer;

	// NOTE: markedが解析中の状態をthisで渡すので、アロー関数にはできない
	renderer.image = function (token) {
		const isOnCms = /^\/(?!\/)/.test(token.href);

		return image.call(this, {...token, href: isOnCms ? environment.cmsUrl + token.href : token.href});
	};

	renderer.link = function (token) {
		const html = link.call(this, token);

		return isInternal(token.href)
			? html
			: html.replace(/^<a /, '<a target="_blank" rel="noreferrer noopener nofollow" ');
	};

	return {renderer};
}

/** 省略された部分を今のページで補い、同じサイトを指すかを調べる */
function isInternal(href: string): boolean {
	return URL.canParse(href, location.href) && new URL(href, location.href).origin === location.origin;
}

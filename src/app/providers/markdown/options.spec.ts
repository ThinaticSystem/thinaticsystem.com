import {screen} from '@testing-library/angular';
import {htmlSecurityCases} from '../../../test-support/html-security-cases.mjs';
import {blogWith} from '../../../test-support/blog';
import {cms, openPage} from '../../../test-support/page';

/** 公開サイトと同じ設定で、記事の本文を描画する */
async function renderMarkdown(body: string) {
	const page = await openPage('/blog/article/1');
	await page.respond(cms('/blogs/1'), blogWith({body: `書き出し\n\n${body}`}));
	await screen.findByText('書き出し');

	return screen.getByRole('article', {name: '記事本文'});
}

describe('記事のMarkdown', () => {
	describe('リンク', () => {
		it('外部へのリンクは、別のタブで開く', async () => {
			await renderMarkdown('[外部の *資料*](https://example.test/path?a=1&b=2)');

			const link = screen.getByRole('link', {name: '外部の 資料'});
			expect(link.getAttribute('href')).toBe('https://example.test/path?a=1&b=2');
			expect(link.getAttribute('target')).toBe('_blank');
			expect(link.getAttribute('rel')).toBe('noreferrer noopener nofollow');
			expect(link.querySelector('em')?.textContent).toBe('資料');
		});

		it('サイト内へのリンクは、同じタブで開く', async () => {
			await renderMarkdown('[**次の記事**](/blog/article/2)');

			const link = screen.getByRole('link', {name: '次の記事'});
			expect(link.getAttribute('href')).toBe('/blog/article/2');
			expect(link.getAttribute('target')).toBeNull();
			expect(link.querySelector('strong')).toBeTruthy();
		});
	});

	describe('画像', () => {
		it('CMSに置いた画像は、CMSから読み込む', async () => {
			await renderMarkdown('![**日本の画像**](/uploads/example.png)');

			expect(screen.getByRole('img', {name: '日本の画像'}).getAttribute('src')).toBe(cms('/uploads/example.png'));
		});
	});

	describe('危険なHTML', () => {
		const activeElements = ['script', 'iframe', 'object', 'embed', 'svg', 'math', 'template'].join();
		const isUnsafe = ({name, value}: Attr) =>
			name.startsWith('on') ||
			name === 'srcdoc' ||
			(['href', 'src', 'xlink:href'].includes(name) && /^javascript:/i.test(value.replace(/[\u0000-\u0020]/g, '')));

		it.each(htmlSecurityCases.map(({name, html}) => [name, html]))('%sを、無害にする', async (_, html) => {
			const article = await renderMarkdown(html);

			expect(article.querySelector(activeElements)).toBeNull();
			expect([...article.querySelectorAll('*')].flatMap(element => [...element.attributes]).filter(isUnsafe)).toEqual(
				[],
			);
		});

		it('テンプレートの構文に見える文字を、評価せずそのまま表示する', async () => {
			const article = await renderMarkdown('<p>{{ 7 * 7 }}</p>');

			expect(article.textContent).toContain('{{ 7 * 7 }}');
		});
	});
});

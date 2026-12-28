import {styleOf, useSite} from '../../../test-support/browser';
import type {OpenOptions, Theme} from '../../../test-support/browser';
import {htmlSecurityCases} from '../../../test-support/html-security-cases';
import {article, json} from '../../../test-support/public-api';

suite('記事のMarkdown', () => {
	const site = useSite();

	const openArticle = async (body: string, options: OpenOptions = {}) => {
		const page = await site.open('/blog/article/1', {
			...options,
			responses: {
				'https://cms.thinaticsystem.com/blogs/1': json({...article, body: `書き出し\n\n${body}`}),
			},
		});
		const content = page.getByRole('article', {name: '記事本文'});
		await content.getByText('書き出し', {exact: true}).waitFor();

		return {page, content};
	};

	test.each([
		['dark', 'light', 'rgb(255, 255, 255)'],
		['light', 'dark', 'rgb(13, 17, 23)'],
	] satisfies readonly [colorScheme: Theme, theme: Theme, backgroundColor: string][])(
		'OSの設定が%sでも、サイトの%sテーマに合わせた配色にする',
		async (colorScheme, theme, backgroundColor) => {
			const {content} = await openArticle('| 曲名 |\n| --- |\n| 新曲 |', {theme, colorScheme});
			const row = content.getByRole('row').first();

			expect(await styleOf(row, ['backgroundColor'])).toEqual({backgroundColor});
		},
	);

	test.each(htmlSecurityCases)('記事に紛れ込んだスクリプトを実行しない: $name', async ({html}) => {
		const {page, content} = await openArticle(html);

		expect(await content.locator('script, iframe, object, embed, svg, math, template').count()).toBe(0);

		const protocols = await content
			.locator('a')
			.evaluateAll((links: HTMLAnchorElement[]) => links.map(({protocol}) => protocol));
		expect(protocols).not.toContain('javascript:');

		expect(await page.evaluate(() => Reflect.get(window, '__htmlSentinel'))).toBeUndefined();
	});
});

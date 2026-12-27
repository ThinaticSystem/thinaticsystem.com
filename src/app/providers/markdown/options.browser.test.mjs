import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {article} from '../../../../scripts/performance/fixtures.mjs';
import {json, styleOf, useSite} from '../../../test-support/browser.mjs';
import {htmlSecurityCases} from '../../../test-support/html-security-cases.mjs';

describe('記事のMarkdown', () => {
	const site = useSite();

	const openArticle = async (body, options) => {
		const page = await site.open('/blog/article/1', {
			...options,
			responses: {'https://cms.thinaticsystem.com/blogs/1': json({...article, body: `書き出し\n\n${body}`})},
		});
		const content = page.getByRole('article', {name: '記事本文'});
		await content.getByText('書き出し', {exact: true}).waitFor();

		return {page, content};
	};

	for (const {theme, colorScheme, background} of [
		{theme: 'light', colorScheme: 'dark', background: 'rgb(255, 255, 255)'},
		{theme: 'dark', colorScheme: 'light', background: 'rgb(13, 17, 23)'},
	]) {
		test(`OSの設定が${colorScheme}でも、サイトの${theme}テーマに合わせた配色にする`, async () => {
			const {content} = await openArticle('| 曲名 |\n| --- |\n| 新曲 |', {theme, colorScheme});

			assert.deepEqual(await styleOf(content.getByRole('row').first(), ['backgroundColor']), {
				backgroundColor: background,
			});
		});
	}

	for (const {name, html} of htmlSecurityCases) {
		test(`${name}を含む記事を開いても、スクリプトを実行しない`, async () => {
			const {page, content} = await openArticle(html);

			assert.equal(await content.locator('script, iframe, object, embed, svg, math, template').count(), 0);
			assert.ok(
				!(await content.locator('a').evaluateAll(links => links.map(({protocol}) => protocol))).includes('javascript:'),
			);
			assert.equal(await page.evaluate(() => window.__htmlSentinel), undefined);
		});
	}
});

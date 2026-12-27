import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {article, articleTitle} from '../../../scripts/performance/fixtures.mjs';
import {json, styleOf, tabTo, useSite} from '../../test-support/browser.mjs';

const cms = 'https://cms.thinaticsystem.com';
const listUrl = start => `${cms}/blogs?_sort=published_at:desc&_limit=6&_start=${start}`;
const articles = start =>
	Array.from({length: 6}, (_, index) => ({...article, id: start + index + 1, title: `記事${start + index + 1}`}));

describe('ブログ', () => {
	const site = useSite();

	const openBlog = ({first = articles(0), ...options} = {}) =>
		site.open('/blog', {
			...options,
			responses: {
				[`${cms}/blogs/count`]: json(first.length && 12),
				[listUrl(0)]: json(first),
				[listUrl(6)]: json(articles(6)),
			},
		});

	test('ページを切り替えて、記事を読める', async () => {
		const page = await openBlog();

		await page.getByRole('navigation', {name: 'Pagination'}).getByText('2', {exact: true}).click();
		await page.getByRole('link', {name: '記事7', exact: true}).waitFor();
		assert.equal(new URL(page.url()).search, '?page=2');

		await page.goBack();
		await page.getByRole('link', {name: '記事1', exact: true}).click();
		await page.getByRole('heading', {name: articleTitle, exact: true}).waitFor();
	});

	describe('記事のカード', () => {
		for (const theme of ['light', 'dark']) {
			test(`${theme}テーマでも、背景画像の上で読める色にする`, async () => {
				const page = await openBlog({theme});
				const link = page.getByRole('link', {name: '記事1', exact: true});
				await link.waitFor();

				assert.deepEqual(await styleOf(link, ['color']), {color: 'rgb(255, 255, 255)'});
				assert.deepEqual(await styleOf(page.getByText('2024/01/01').first(), ['color']), {color: 'rgb(229, 231, 235)'});
			});
		}

		test('カードのどこを押しても、記事を開く', async () => {
			const page = await openBlog();
			const card = page.locator('app-blog-card > div').first();
			await card.waitFor();

			await card.click({position: {x: 10, y: 10}});
			await page.waitForURL('**/blog/article/1');
		});

		test('重ねると影が変わり、Tabキーで移るとカード全体を囲む', async () => {
			const page = await openBlog();
			const link = page.getByRole('link', {name: '記事1', exact: true});
			const card = page.locator('app-blog-card > div').first();
			await link.waitFor();
			const {boxShadow} = await styleOf(card, ['boxShadow']);

			await link.hover();
			await page.waitForFunction(
				([element, before]) => getComputedStyle(element).boxShadow !== before,
				[await card.elementHandle(), boxShadow],
			);

			await tabTo(page, link);
			assert.deepEqual(await styleOf(link, ['outlineStyle', 'outlineWidth', 'outlineOffset'], '::after'), {
				outlineStyle: 'solid',
				outlineWidth: '3px',
				outlineOffset: '-3px',
			});
		});

		for (const width of [375, 1280]) {
			test(`幅${width}pxでも、長いタグを折り返して画面に収め、次の行のタグと左端を揃える`, async () => {
				const longTag = 'LongTag-'.repeat(20);
				const [first, ...rest] = articles(0);
				const page = await openBlog({
					viewport: {width, height: 900},
					first: [{...first, blogTags: [{tag: longTag}, {tag: '2つ目'}]}, ...rest],
				});
				const tag = page.getByRole('link', {name: longTag, exact: true});
				await tag.waitFor();

				const box = await tag.boundingBox();
				assert.ok(box.height > 24);
				assert.ok(box.width <= width);
				assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

				const nextTag = page.getByRole('link', {name: '2つ目', exact: true});
				const nextBox = await nextTag.boundingBox();
				assert.equal(nextBox.x, box.x);
				assert.equal(nextBox.y - box.y - box.height, 6);

				await tabTo(page, nextTag);
			});
		}
	});

	describe('記事がないとき', () => {
		for (const {theme, width, padding} of [
			{theme: 'light', width: 767, padding: '12px 32px'},
			{theme: 'light', width: 768, padding: '16px 40px'},
			{theme: 'dark', width: 768, padding: '16px 40px'},
		]) {
			test(`${theme}テーマの幅${width}pxで、サイトトップへのリンクをボタンの形で見せる`, async () => {
				const page = await openBlog({first: [], theme, viewport: {width, height: 900}});
				const message = page.getByText('まだ記事がありません', {exact: true});
				const link = page.getByRole('link', {name: 'サイトトップへ戻る', exact: true});
				await link.waitFor();

				assert.deepEqual(await styleOf(link, ['padding', 'borderRadius', 'backgroundColor']), {
					padding,
					borderRadius: '6px',
					backgroundColor: 'rgb(183, 221, 194)',
				});

				const [messageBox, linkBox] = await Promise.all([message.boundingBox(), link.boundingBox()]);
				assert.equal(linkBox.y - messageBox.y - messageBox.height, 24);

				await link.hover();
				await page.waitForFunction(
					element => getComputedStyle(element).backgroundColor === 'rgb(163, 215, 178)',
					await link.elementHandle(),
				);
			});
		}
	});

	describe('記事のアイキャッチ', () => {
		for (const [width, height] of [
			[767, '192px'],
			[768, '288px'],
			[1023, '288px'],
			[1024, '384px'],
		]) {
			test(`幅${width}pxでは、高さを${height}にする`, async () => {
				const page = await site.open('/blog/article/1', {
					viewport: {width, height: 900},
					responses: {[`${cms}/blogs/1`]: json({...article, eyecatch: {url: '/uploads/performance-artwork.svg'}})},
				});
				const eyecatch = page.locator('[style*="performance-artwork.svg"]');
				await eyecatch.waitFor();

				assert.deepEqual(await styleOf(eyecatch, ['height']), {height});
			});
		}
	});
});

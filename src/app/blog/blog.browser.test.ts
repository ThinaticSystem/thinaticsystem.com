import {styleOf, tabTo, useSite, waitForStyle} from '../../test-support/browser';
import type {OpenOptions, Theme} from '../../test-support/browser';
import {article, json} from '../../test-support/public-api';
import type {Blog} from '../interfaces/blog';

const cms = 'https://cms.thinaticsystem.com';
const listUrl = (start: number) => `${cms}/blogs?_sort=published_at:desc&_limit=6&_start=${start}`;

/** 1ページ分の記事。`start`が6なら「記事7」から始まる */
const articlesFrom = (start: number) =>
	Array.from({length: 6}, (_, index): Blog => {
		const id = start + index + 1;

		return {...article, id, title: `記事${id}`};
	});

suite('ブログ', () => {
	const site = useSite();

	const openBlog = (options: OpenOptions = {}, firstPage: readonly Blog[] = articlesFrom(0)) =>
		site.open('/blog', {
			...options,
			responses: {
				[`${cms}/blogs/count`]: json(firstPage.length === 0 ? 0 : 12),
				[listUrl(0)]: json(firstPage),
				[listUrl(6)]: json(articlesFrom(6)),
			},
		});

	test('ページを切り替えて、記事を読める', async () => {
		const page = await openBlog();

		await page.getByRole('navigation', {name: 'ページ送り'}).getByRole('link', {name: '2ページ'}).click();
		await page.getByRole('link', {name: '記事7', exact: true}).waitFor();
		expect(new URL(page.url()).search).toBe('?page=2');

		await page.goBack();
		await page.getByRole('link', {name: '記事1', exact: true}).click();
		await page.getByRole('heading', {name: article.title, exact: true}).waitFor();
	});

	test('ページ番号を新しいタブで開ける', async () => {
		const page = await openBlog();
		const second = page.getByRole('link', {name: '2ページ'});

		const [tab] = await Promise.all([
			page.context().waitForEvent('page'),
			second.click({modifiers: ['ControlOrMeta']}),
		]);

		await tab.getByRole('link', {name: '記事7', exact: true}).waitFor();
		expect(new URL(page.url()).search).toBe('');
	});

	suite('記事のカード', () => {
		test.each(['light', 'dark'] satisfies readonly Theme[])(
			'%sテーマでも、背景画像の上で読める色にする',
			async theme => {
				const page = await openBlog({theme});
				const link = page.getByRole('link', {name: '記事1', exact: true});
				await link.waitFor();

				expect(await styleOf(link, ['color'])).toEqual({color: 'rgb(255, 255, 255)'});
				expect(await styleOf(page.getByText('2024/01/01').first(), ['color'])).toEqual({color: 'rgb(229, 231, 235)'});
			},
		);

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
			const before = await styleOf(card, ['boxShadow']);

			await link.hover();
			await expect.poll(() => styleOf(card, ['boxShadow'])).not.toEqual(before);

			await tabTo(page, link);
			expect(await styleOf(link, ['outlineStyle', 'outlineWidth', 'outlineOffset'], '::after')).toEqual({
				outlineStyle: 'solid',
				outlineWidth: '3px',
				outlineOffset: '-3px',
			});
		});

		test.each([375, 1280])('幅%ipxでも、長いタグを折り返し、次の行のタグと左端を揃える', async width => {
			const longTag = 'LongTag-'.repeat(20);
			const [first, ...rest] = articlesFrom(0);
			const tagged = {
				...first!,
				blogTags: [
					{id: 1, tag: longTag},
					{id: 2, tag: '2つ目'},
				],
			};
			const page = await openBlog({viewport: {width, height: 900}}, [tagged, ...rest]);
			const tag = page.getByRole('link', {name: longTag, exact: true});
			await tag.waitFor();

			const box = (await tag.boundingBox())!;
			expect(box.height).toBeGreaterThan(24);
			expect(box.width).toBeLessThanOrEqual(width);
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

			const nextTag = page.getByRole('link', {name: '2つ目', exact: true});
			const nextBox = (await nextTag.boundingBox())!;
			expect(nextBox.x).toBe(box.x);
			expect(nextBox.y - (box.y + box.height)).toBe(6);

			await tabTo(page, nextTag);
		});
	});

	suite('記事がないとき', () => {
		test.each([
			['light', 767, '12px 32px'],
			['light', 768, '16px 40px'],
			['dark', 768, '16px 40px'],
		] satisfies readonly [theme: Theme, width: number, padding: string][])(
			'%sテーマの幅%ipxで、サイトトップへのリンクをボタンの形で見せる',
			async (theme, width, padding) => {
				const page = await openBlog({theme, viewport: {width, height: 900}}, []);
				const message = page.getByText('まだ記事がありません', {exact: true});
				const link = page.getByRole('link', {name: 'サイトトップへ戻る', exact: true});
				await link.waitFor();

				expect(await styleOf(link, ['padding', 'borderRadius', 'backgroundColor'])).toEqual({
					padding,
					borderRadius: '6px',
					backgroundColor: 'rgb(183, 221, 194)',
				});

				const messageBox = (await message.boundingBox())!;
				const linkBox = (await link.boundingBox())!;
				expect(linkBox.y - (messageBox.y + messageBox.height)).toBe(24);

				await link.hover();
				await waitForStyle(link, 'backgroundColor', 'rgb(163, 215, 178)');
			},
		);
	});

	suite('記事のアイキャッチ', () => {
		test.each([
			[767, '192px'],
			[768, '288px'],
			[1023, '288px'],
			[1024, '384px'],
		] satisfies readonly [width: number, height: string][])('幅%ipxでは、高さを%sにする', async (width, height) => {
			const page = await site.open('/blog/article/1', {
				viewport: {width, height: 900},
				responses: {
					[`${cms}/blogs/1`]: json({...article, eyecatch: {url: '/uploads/picture.svg', width: 96, formats: null}}),
				},
			});
			const eyecatch = page.locator('.eyecatch');
			await eyecatch.waitFor();

			expect(await styleOf(eyecatch, ['height'])).toEqual({height});
		});
	});
});

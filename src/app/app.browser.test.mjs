import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {useSite} from '../test-support/browser.mjs';
import {article, release} from '../test-support/fixtures.mjs';

const mobile = {width: 375, height: 812};

describe('サイト全体', () => {
	const site = useSite();

	test('一覧から記事を読み、戻って作品を見られる', async () => {
		const page = await site.open('/');
		await page.getByText('最初のおしらせ', {exact: true}).waitFor();

		await page.getByRole('link', {name: 'Blog', exact: true}).click();
		await page.getByRole('link', {name: article.title, exact: true}).click();
		await page.getByText('記事の本文', {exact: true}).waitFor();

		await page.goBack();
		await page.getByRole('heading', {name: 'Blog', exact: true}).waitFor();

		await page.getByRole('link', {name: 'Discography', exact: true}).click();
		await page.getByText(release.title, {exact: true}).waitFor();
	});

	describe('アクセシビリティの自動検査', () => {
		const LINK_COLOR = 'link-in-text-block';
		const CONTRAST = 'color-contrast';

		// NOTE: 直すと見た目が変わるので残している違反を、knownに書く。ほかの違反が増えても、直っても失敗する
		for (const {path, ready, known = {}} of [
			{path: '/', ready: '最初のおしらせ'},
			{path: '/about', ready: 'サイトの紹介文'},
			{path: '/blog', ready: article.title},
			{path: '/blog/article/1', ready: '記事の本文', known: {light: [LINK_COLOR], dark: [LINK_COLOR]}},
			{path: '/discography', ready: release.title, known: {light: [CONTRAST]}},
			{path: '/discography/1', ready: '作品の紹介文'},
		]) {
			for (const theme of ['light', 'dark']) {
				test(`${theme}テーマの${path}に、新しい違反がない`, async () => {
					const page = await site.open(path, {theme});
					await page.getByText(ready, {exact: true}).waitFor();
					await page.getByRole('status', {name: 'ページを読み込み中'}).waitFor({state: 'detached'});

					const {violations} = await new AxeBuilder({page}).analyze();
					assert.deepEqual(
						violations.map(({id}) => id),
						known[theme] ?? [],
					);
				});
			}
		}
	});

	describe('モバイル表示', () => {
		const openButton = page => page.getByRole('button', {name: 'メニューを開きます'});
		const closeButton = page => page.getByRole('button', {name: 'メニューを閉じます'});
		const menu = page => page.getByRole('navigation', {name: 'モバイルナビゲーション'});

		test('横にはみ出さない', async () => {
			const page = await site.open('/', {viewport: mobile});
			await page.getByText('最初のおしらせ', {exact: true}).waitFor();

			assert.ok(
				await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
			);
		});

		test('キーボードだけで、メニューを開いて閉じられる', async () => {
			const page = await site.open('/', {viewport: mobile});

			await openButton(page).press('Enter');
			await menu(page).waitFor();

			await closeButton(page).press('Enter');
			await menu(page).waitFor({state: 'detached'});
		});

		test('メニューから移動すると、メニューを閉じる', async () => {
			const page = await site.open('/', {viewport: mobile});

			await openButton(page).click();
			await menu(page).getByRole('link', {name: 'Blog', exact: true}).click();

			await page.getByRole('heading', {name: 'Blog', exact: true}).waitFor();
			await menu(page).waitFor({state: 'detached'});
		});

		for (const {reducedMotion, durationInMs} of [
			{reducedMotion: 'no-preference', durationInMs: 500},
			{reducedMotion: 'reduce', durationInMs: 1},
		]) {
			test(`動きの設定が${reducedMotion}なら、開くたびに${durationInMs}ミリ秒で表示する`, async () => {
				const page = await site.open('/', {viewport: mobile, reducedMotion});

				for (let count = 0; count < 2; count++) {
					await openButton(page).click();
					await menu(page).waitFor();

					const animations = await menu(page).evaluate(async element =>
						Promise.all(
							element.getAnimations().map(async animation => {
								await animation.finished;
								const {duration, iterations} = animation.effect.getTiming();

								return {name: animation.animationName, duration, iterations};
							}),
						),
					);
					assert.deepEqual(animations, [{name: 'fadeIn', duration: durationInMs, iterations: 1}]);

					await closeButton(page).click();
					await menu(page).waitFor({state: 'detached'});
				}
			});
		}
	});
});

import type {Page, ViewportSize} from 'playwright';
import {useSite, waitForStyle} from '../test-support/browser';
import type {OpenOptions, Theme} from '../test-support/browser';
import {article, release} from '../test-support/public-api';

const mobile = {width: 375, height: 812};

suite('サイト全体', () => {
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

	test('スクロールバーが消えても、本文の幅を変えない', async () => {
		const page = await site.open('/');
		await page.getByText('最初のおしらせ', {exact: true}).waitFor();
		const widthOfBody = () => page.evaluate(() => document.body.getBoundingClientRect().width);
		const scrollable = await widthOfBody();
		expect(scrollable).toBeLessThan(1280);

		await page.setViewportSize({width: 1280, height: 5_000});

		expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(5_000);
		expect(await widthOfBody()).toBe(scrollable);
	});

	suite('ヘッダー', () => {
		test('Tabキーで最初に移るボタンから、本文へ飛べる', async () => {
			const page = await site.open('/');
			const skipButton = page.getByRole('button', {name: '本文へ移動'});
			await skipButton.waitFor();

			await page.keyboard.press('Tab');
			expect(await skipButton.evaluate(element => element === document.activeElement)).toBe(true);

			await page.keyboard.press('Enter');
			expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('MAIN');
		});

		test('今いるページのリンクを、支援技術へ伝える', async () => {
			const page = await site.open('/blog/article/1');
			await page.getByText('記事の本文', {exact: true}).waitFor();

			const current = page.getByRole('navigation', {name: 'メイン'}).locator('[aria-current="page"]');
			expect(await current.allTextContents()).toEqual(['Blog']);
		});

		test.each([
			['広い画面', {width: 1280, height: 900}],
			['狭い画面', mobile],
		] satisfies readonly [name: string, viewport: ViewportSize][])(
			'%sで、今いるページのリンクだけに下線を付ける',
			async (_, viewport) => {
				const page = await site.open('/blog', {viewport});
				if (viewport === mobile) await page.getByRole('button', {name: 'メニューを開きます'}).click();
				const links = page.getByRole('navigation', {name: 'メイン'}).getByRole('link');
				await links.filter({hasText: 'Blog'}).waitFor();

				const underlined = await links.evaluateAll(elements =>
					elements
						.filter(element => getComputedStyle(element.querySelector('span')!, '::after').borderTopWidth !== '0px')
						.map(element => element.textContent),
				);
				expect(underlined).toEqual(['Blog']);
			},
		);
	});

	suite('テーマ', () => {
		test.each([
			[null, 'dark', true],
			[null, 'light', false],
			['light', 'dark', false],
			['dark', 'light', true],
		] satisfies readonly [theme: Theme | null, colorScheme: Theme, isDark: boolean][])(
			'保存した設定が%s、OSの設定が%sのとき、最初の描画からダークモードにするかは%s',
			async (theme, colorScheme, isDark) => {
				// NOTE: Angularが起動する前の状態を調べる
				const page = await site.open('/', {theme, colorScheme, blocksJavaScriptFiles: true});

				expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(isDark);
				await waitForStyle(page.locator('html'), 'colorScheme', isDark ? 'dark' : 'light');
			},
		);

		test('OSと同じ側に戻したあとは、開いたままでもOSの設定に合わせる', async () => {
			const page = await site.open('/', {theme: 'dark', colorScheme: 'light'});
			const isDark = () => page.evaluate(() => document.documentElement.classList.contains('dark'));
			const themeButton = page.getByRole('button', {name: 'ライトモードとダークモードを切り替えます'});

			await themeButton.click();
			await expect.poll(isDark).toBe(false);

			await page.emulateMedia({colorScheme: 'dark'});
			await expect.poll(isDark).toBe(true);
		});
	});

	suite('モバイル表示', () => {
		const openButton = (page: Page) => page.getByRole('button', {name: 'メニューを開きます'});
		const closeButton = (page: Page) => page.getByRole('button', {name: 'メニューを閉じます'});
		const menu = (page: Page) => page.locator('#mobile-navigation');

		test('横にはみ出さない', async () => {
			const page = await site.open('/', {viewport: mobile});
			await page.getByText('最初のおしらせ', {exact: true}).waitFor();

			const {scrollWidth, clientWidth} = await page.evaluate(() => {
				const {scrollWidth, clientWidth} = document.documentElement;

				return {scrollWidth, clientWidth};
			});
			expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
		});

		test('キーボードだけで、メニューを開いて閉じられる', async () => {
			const page = await site.open('/', {viewport: mobile});

			await openButton(page).press('Enter');
			await menu(page).waitFor();

			await closeButton(page).press('Enter');
			await menu(page).waitFor({state: 'hidden'});
		});

		test('Escapeキーで閉じると、フォーカスを開いたボタンへ戻す', async () => {
			const page = await site.open('/', {viewport: mobile});
			await openButton(page).press('Enter');
			await menu(page).waitFor();

			await page.keyboard.press('Escape');

			await menu(page).waitFor({state: 'hidden'});
			expect(await openButton(page).evaluate(element => element === document.activeElement)).toBe(true);
		});

		test('メニューの外を押すと閉じる', async () => {
			const page = await site.open('/', {viewport: mobile});
			await openButton(page).click();
			await menu(page).waitFor();

			await page.mouse.click(mobile.width / 2, mobile.height - 10);

			await menu(page).waitFor({state: 'hidden'});
		});

		test('メニューから移動すると、メニューを閉じる', async () => {
			const page = await site.open('/', {viewport: mobile});

			await openButton(page).click();
			await menu(page).getByRole('link', {name: 'Blog', exact: true}).click();

			await page.getByRole('heading', {name: 'Blog', exact: true}).waitFor();
			await menu(page).waitFor({state: 'hidden'});
		});

		test.each([
			['no-preference', 500],
			['reduce', 1],
		] satisfies readonly [reducedMotion: OpenOptions['reducedMotion'], durationInMs: number][])(
			'動きの設定が%sなら、開くたびに%iミリ秒で表示する',
			async (reducedMotion, durationInMs) => {
				const page = await site.open('/', {viewport: mobile, reducedMotion});

				for (let count = 0; count < 2; count++) {
					await openButton(page).click();
					await menu(page).waitFor();

					const animations = await menu(page).evaluate(element => {
						const finished = element.getAnimations().map(async animation => {
							await animation.finished;
							const {duration, iterations} = animation.effect!.getTiming();

							return {name: (animation as CSSAnimation).animationName, duration, iterations};
						});

						return Promise.all(finished);
					});
					expect(animations).toEqual([{name: 'fadeIn', duration: durationInMs, iterations: 1}]);

					await closeButton(page).click();
					await menu(page).waitFor({state: 'hidden'});
				}
			},
		);
	});
});

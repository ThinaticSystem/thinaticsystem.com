import AxeBuilder from '@axe-core/playwright';
import type {Page} from 'playwright';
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
	});

	suite('アクセシビリティの自動検査', () => {
		interface ScannedPage {
			readonly path: string;
			/** 表示されたら検査を始める文字列 */
			readonly ready: string;
			/** 直すと見た目が変わるので残している違反。ほかの違反が増えても、直っても失敗する */
			readonly known?: Readonly<Partial<Record<Theme, readonly string[]>>>;
		}

		const LINK_COLOR = 'link-in-text-block';
		const CONTRAST = 'color-contrast';

		suite.each([
			{path: '/', ready: '最初のおしらせ'},
			{path: '/about', ready: 'サイトの紹介文'},
			{path: '/blog', ready: article.title},
			{path: '/blog/article/1', ready: '記事の本文', known: {light: [LINK_COLOR], dark: [LINK_COLOR]}},
			{path: '/discography', ready: release.title, known: {light: [CONTRAST]}},
			{path: '/discography/1', ready: '作品の紹介文'},
			{path: '/glossary', ready: 'ゴママヨサラダ'},
			{path: '/glossary/honi', ready: '『ほに』とは', known: {dark: [CONTRAST]}},
			{path: '/404', ready: 'サイトトップに戻る'},
		] satisfies readonly ScannedPage[])('$path', ({path, ready, known}: ScannedPage) => {
			test.each(['light', 'dark'] satisfies readonly Theme[])('%sテーマで、新しい違反がない', async theme => {
				const page = await site.open(path, {theme});
				await page.getByText(ready, {exact: true}).waitFor();
				await page.getByRole('status', {name: 'ページを読み込み中'}).waitFor({state: 'detached'});

				const {violations} = await new AxeBuilder({page}).analyze();

				expect(violations.map(({id}) => id)).toEqual(known?.[theme] ?? []);
			});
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

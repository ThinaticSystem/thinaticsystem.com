import AxeBuilder from '@axe-core/playwright';
import type {Page} from 'playwright';
import {useSite} from '../test-support/browser';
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
		const menu = (page: Page) => page.getByRole('navigation', {name: 'モバイルナビゲーション'});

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
			await menu(page).waitFor({state: 'detached'});
		});

		test('メニューから移動すると、メニューを閉じる', async () => {
			const page = await site.open('/', {viewport: mobile});

			await openButton(page).click();
			await menu(page).getByRole('link', {name: 'Blog', exact: true}).click();

			await page.getByRole('heading', {name: 'Blog', exact: true}).waitFor();
			await menu(page).waitFor({state: 'detached'});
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
					await menu(page).waitFor({state: 'detached'});
				}
			},
		);
	});
});

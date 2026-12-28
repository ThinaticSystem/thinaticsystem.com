import type {ViewportSize} from 'playwright';
import {useSite} from '../../test-support/browser';
import {json} from '../../test-support/public-api';
import type {ApiResponse} from '../../test-support/public-api';

const debobi = 'https://api.thinaticsystem.com/v1/debobigego';
const notifications = 'https://cms.thinaticsystem.com/notifications';

suite('トップページ', () => {
	const site = useSite();

	suite('デボビゲゴの生成', () => {
		test('生成した文字列を、投稿画面へそのまま渡す', async () => {
			const page = await site.open('/', {
				responses: {[debobi]: json({generated: '日本語 & # ? + %'})},
			});
			const share = page.getByRole('link', {name: 'Xでデボビゲゴを共有します'});
			await share.waitFor();

			const {searchParams} = new URL((await share.getAttribute('href'))!);
			expect(searchParams.get('text')).toBe('「日本語 & # ? + %」\n');
		});

		test.each([
			['広い画面', {width: 1280, height: 900}],
			['狭い画面', {width: 375, height: 812}],
		] satisfies readonly [name: string, viewport: ViewportSize][])(
			'%sで、生成が終わっても周りの配置を変えない',
			async (_, viewport) => {
				const response = Promise.withResolvers<ApiResponse>();
				const page = await site.open('/', {viewport, responses: {[debobi]: response.promise}});
				const measure = async () => {
					const heading = (await page.getByRole('heading', {name: '無料ガチャ'}).boundingBox())!;
					const copy = (await page.getByRole('button', {name: /クリップボードにコピー/}).boundingBox())!;
					const description = (await page.getByText('Debobigego API').boundingBox())!;

					return {copyButtonX: copy.x, descriptionOffset: description.y - heading.y};
				};
				await page.getByText('生成中…', {exact: true}).waitFor();
				const generating = await measure();

				response.resolve(json({generated: 'デボビゲゴ'}));
				await page.getByRole('link', {name: 'Xでデボビゲゴを共有します'}).waitFor();

				expect(await measure()).toEqual(generating);
			},
		);

		test('10秒たっても応答がなければ、待つのをやめて失敗を伝える', async () => {
			const page = await site.open('/', {
				responses: {[debobi]: new Promise(() => {})},
			});
			const generating = page.getByText('生成中…', {exact: true});
			await generating.waitFor();

			await page.getByRole('alert').filter({hasText: '生成できませんでした'}).waitFor({timeout: 13_000});
			expect(await generating.count()).toBe(0);
		});
	});

	suite('おしらせのリンク', () => {
		const openNotice = async () => {
			const page = await site.open('/', {
				responses: {
					[notifications]: json([
						{
							id: 1,
							title: 'サイト内のおしらせ',
							url: '/blog?start=1#fixture',
							published_at: '2020-01-01T00:00:00.000Z',
						},
					]),
				},
			});
			const notice = page.getByRole('link', {name: /サイト内のおしらせ/});
			await notice.waitFor();

			return {page, notice};
		};

		test('クエリとフラグメントを保って、画面を切り替える', async () => {
			const {page, notice} = await openNotice();

			await notice.click();
			await page.waitForURL('**/blog?start=1#fixture');
		});

		test.each(['Control', 'Meta', 'Shift', 'Alt'] as const)(
			'%sキーを押している間は、ブラウザー本来の動作に任せる',
			async modifier => {
				const {page, notice} = await openNotice();
				// NOTE: 同じタブで開き直すOSもあるので、ページが替わっても残る場所に記録する
				await page.evaluate(() =>
					addEventListener('click', event => {
						sessionStorage.setItem('handledByApp', String(event.defaultPrevented));
					}),
				);

				await notice.click({modifiers: [modifier]});
				expect(await page.evaluate(() => sessionStorage.getItem('handledByApp'))).toBe('false');
			},
		);
	});
});

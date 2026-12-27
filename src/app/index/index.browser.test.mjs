import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {useSite} from '../../test-support/browser.mjs';
import {json} from '../../test-support/fixtures.mjs';

const debobi = 'https://api.thinaticsystem.com/v1/debobigego';
const notifications = 'https://cms.thinaticsystem.com/notifications';

describe('トップページ', () => {
	const site = useSite();

	describe('デボビゲゴの生成', () => {
		test('生成した文字列を、投稿画面へそのまま渡す', async () => {
			const page = await site.open('/', {responses: {[debobi]: json({generated: '日本語 & # ? + %'})}});

			const share = page.getByRole('link', {name: 'Xでデボビゲゴを共有します'});
			await share.waitFor();
			assert.equal(new URL(await share.getAttribute('href')).searchParams.get('text'), '「日本語 & # ? + %」\n');
		});

		test('10秒たっても応答がなければ、待つのをやめて失敗を伝える', {timeout: 20_000}, async () => {
			const page = await site.open('/', {responses: {[debobi]: new Promise(() => {})}});
			await page.getByText('生成中…', {exact: true}).waitFor();

			await page.getByRole('alert').filter({hasText: '生成できませんでした'}).waitFor({timeout: 13_000});
			assert.equal(await page.getByText('生成中…', {exact: true}).count(), 0);
		});
	});

	describe('おしらせのリンク', () => {
		const openNotice = async () => {
			const page = await site.open('/', {
				responses: {
					[notifications]: json([
						{title: 'サイト内のおしらせ', url: '/blog?start=1#fixture', published_at: '2020-01-01T00:00:00.000Z'},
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

		for (const modifier of ['Control', 'Meta', 'Shift', 'Alt']) {
			test(`${modifier}キーを押している間は、ブラウザー本来の動作に任せる`, async () => {
				const {page, notice} = await openNotice();
				// NOTE: 同じタブで開き直すOSもあるので、ページが替わっても残る場所に記録する
				await page.evaluate(() =>
					addEventListener('click', event => {
						sessionStorage.setItem('handledByApp', event.defaultPrevented);
					}),
				);

				await notice.click({modifiers: [modifier]});
				assert.equal(await page.evaluate(() => sessionStorage.getItem('handledByApp')), 'false');
			});
		}
	});
});

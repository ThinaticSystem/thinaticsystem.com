import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {styleOf, useSite} from '../../test-support/browser.mjs';

describe('404の画面', () => {
	const site = useSite();

	test('サイトトップへのリンクをボタンの形で見せる', async () => {
		const page = await site.open('/not-a-page', {
			responses: {
				'https://cms.thinaticsystem.com/uploads/notfound_bg_26bcd2fa11.png': {
					status: 200,
					contentType: 'image/png',
					body: '',
				},
			},
		});
		const link = page.getByRole('link', {name: 'サイトトップに戻る', exact: true});
		await link.waitFor();

		assert.deepEqual(await styleOf(link, ['padding', 'borderRadius', 'backgroundColor']), {
			padding: '16px 40px',
			borderRadius: '6px',
			backgroundColor: 'rgb(183, 221, 194)',
		});

		await link.hover();
		await page.waitForFunction(
			element => getComputedStyle(element).backgroundColor === 'rgb(163, 215, 178)',
			await link.elementHandle(),
		);

		await link.click();
		await page.getByRole('heading', {name: 'しなちくシステム', exact: true}).waitFor();
	});
});

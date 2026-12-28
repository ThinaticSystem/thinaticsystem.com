import {styleOf, useSite, waitForStyle} from '../../test-support/browser';

suite('404の画面', () => {
	const site = useSite();

	test('サイトトップへのリンクをボタンの形で見せる', async () => {
		const page = await site.open('/not-a-page');
		const link = page.getByRole('link', {name: 'サイトトップに戻る', exact: true});
		await link.waitFor();

		expect(await styleOf(link, ['padding', 'borderRadius', 'backgroundColor'])).toEqual({
			padding: '16px 40px',
			borderRadius: '6px',
			backgroundColor: 'rgb(183, 221, 194)',
		});

		await link.hover();
		await waitForStyle(link, 'backgroundColor', 'rgb(163, 215, 178)');

		await link.click();
		await page.getByRole('heading', {name: 'しなちくシステム', exact: true}).waitFor();
	});
});

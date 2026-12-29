import {useSite} from '../../test-support/browser';

suite('ThemeService', () => {
	const site = useSite();

	test('OSと同じ側に戻したあとは、開いたままでもOSの設定に合わせる', async () => {
		const page = await site.open('/', {theme: 'dark', colorScheme: 'light'});
		const isDark = () => page.evaluate(() => document.documentElement.classList.contains('dark'));

		await page.getByRole('button', {name: 'ライトモードとダークモードを切り替えます'}).click();
		await expect.poll(isDark).toBe(false);

		await page.emulateMedia({colorScheme: 'dark'});
		await expect.poll(isDark).toBe(true);
	});
});

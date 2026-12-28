import {provideRouter} from '@angular/router';
import {render, screen} from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import {AppComponent} from './app.component';

const themeButton = () => screen.getByRole('button', {name: 'ライトモードとダークモードを切り替えます'});
const isDark = () => document.documentElement.classList.contains('dark');

suite('サイト全体の枠', () => {
	afterEach(() => {
		localStorage.clear();
		vi.restoreAllMocks();
	});

	suite('テーマ', () => {
		test('切り替えた結果を、次に開いたときのために保存する', async () => {
			await render(AppComponent);
			expect(themeButton().getAttribute('aria-pressed')).toBe('false');

			await userEvent.click(themeButton());
			expect(themeButton().getAttribute('aria-pressed')).toBe('true');
			expect(isDark()).toBe(true);
			expect(localStorage.getItem('theme')).toBe('dark');

			await userEvent.click(themeButton());
			expect(isDark()).toBe(false);
			expect(localStorage.getItem('theme')).toBe('light');
		});

		test.each([
			[null, true, true],
			[null, false, false],
			['light', true, false],
			['dark', false, true],
		] satisfies readonly [stored: string | null, osPrefersDark: boolean, dark: boolean][])(
			'保存した設定が%s、OSのダーク設定が%sなら、ダークモードは%s',
			async (stored, osPrefersDark, dark) => {
				if (stored !== null) localStorage.setItem('theme', stored);
				vi.spyOn(window, 'matchMedia').mockReturnValue({matches: osPrefersDark} as MediaQueryList);

				await render(AppComponent);

				expect(isDark()).toBe(dark);
			},
		);
	});

	suite('モバイルメニュー', () => {
		test('開いて、閉じられる', async () => {
			await render(AppComponent);
			const menuButton = screen.getByRole('button', {name: 'メニューを開きます'});
			expect(menuButton.getAttribute('aria-expanded')).toBe('false');

			await userEvent.click(menuButton);
			expect(menuButton.getAttribute('aria-expanded')).toBe('true');
			expect(screen.getByRole('navigation', {name: 'モバイルナビゲーション'})).toBeTruthy();

			await userEvent.click(screen.getByRole('button', {name: 'メニューを閉じます'}));
			expect(screen.queryByRole('navigation', {name: 'モバイルナビゲーション'})).toBeNull();
		});
	});

	suite('インバウンド用のロゴ', () => {
		const inboundLogo = () => screen.queryByRole('img', {name: 'しなちくシステム'});

		test('URLの指定で切り替え、次に開いたときも引き継ぐ', async () => {
			const {navigate} = await render(AppComponent, {
				providers: [provideRouter([])],
				routes: [{path: '', children: []}],
			});
			expect(inboundLogo()).toBeNull();

			await navigate('/?inbound=1');
			expect(inboundLogo()).toBeTruthy();
			expect(localStorage.getItem('isInboundMode')).toBe('true');

			await navigate('/');
			expect(inboundLogo()).toBeTruthy();

			await navigate('/?inbound=0');
			expect(inboundLogo()).toBeNull();
		});
	});
});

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

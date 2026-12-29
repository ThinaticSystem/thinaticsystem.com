import {provideRouter} from '@angular/router';
import {render, screen} from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import {stubOsColorScheme} from '../test-support/color-scheme';
import {AppComponent} from './app.component';

const themeButton = () => screen.getByRole('button', {name: 'ライトモードとダークモードを切り替えます'});
const isDark = () => document.documentElement.classList.contains('dark');

suite('サイト全体の枠', () => {
	beforeEach(() => {
		stubOsColorScheme();
	});

	afterEach(() => {
		localStorage.clear();
		document.documentElement.classList.remove('dark');
		vi.unstubAllGlobals();
	});

	suite('テーマ', () => {
		test('OSと違う側に切り替えると、次に開いたときのために保存する', async () => {
			await render(AppComponent);
			expect(themeButton().getAttribute('aria-pressed')).toBe('false');

			await userEvent.click(themeButton());
			expect(themeButton().getAttribute('aria-pressed')).toBe('true');
			expect(isDark()).toBe(true);
			expect(localStorage.getItem('theme')).toBe('dark');
		});

		test('OSと同じ側に戻すと保存を消し、OSの設定の変更に合わせる', async () => {
			const changeOsColorScheme = stubOsColorScheme('light');
			const {fixture} = await render(AppComponent);
			await userEvent.click(themeButton());

			await userEvent.click(themeButton());
			expect(isDark()).toBe(false);
			expect(localStorage.getItem('theme')).toBeNull();

			changeOsColorScheme('dark');
			await fixture.whenStable();
			expect(isDark()).toBe(true);
			expect(localStorage.getItem('theme')).toBeNull();
		});

		test('OSと違う側を選んでいる間は、OSの設定が変わっても選んだテーマのままにする', async () => {
			const changeOsColorScheme = stubOsColorScheme('light');
			const {fixture} = await render(AppComponent);
			await userEvent.click(themeButton());

			changeOsColorScheme('dark');
			changeOsColorScheme('light');
			await fixture.whenStable();

			expect(themeButton().getAttribute('aria-pressed')).toBe('true');
			expect(isDark()).toBe(true);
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

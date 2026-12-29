import {provideRouter} from '@angular/router';
import {render, screen} from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import {stubOsColorScheme} from '../test-support/color-scheme';
import {AppComponent} from './app.component';

suite('サイト全体の枠', () => {
	beforeEach(() => {
		stubOsColorScheme();
	});

	afterEach(() => {
		localStorage.clear();
		document.documentElement.classList.remove('dark');
		vi.unstubAllGlobals();
	});

	test('ボタンでテーマを切り替え、今の状態を支援技術へ伝える', async () => {
		await render(AppComponent);
		const themeButton = screen.getByRole('button', {name: 'ライトモードとダークモードを切り替えます'});
		expect(themeButton.getAttribute('aria-pressed')).toBe('false');

		await userEvent.click(themeButton);

		expect(themeButton.getAttribute('aria-pressed')).toBe('true');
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

import {TestBed} from '@angular/core/testing';
import {vi} from 'vitest';
import {stubOsColorScheme} from '../../test-support/color-scheme';
import {ThemeService} from './theme.service';

type ColorScheme = 'light' | 'dark';

/** OSと同じテーマで開いた直後の状態から始める */
function openWith(os: ColorScheme) {
	const changeOsColorScheme = stubOsColorScheme(os);
	document.documentElement.classList.toggle('dark', os === 'dark');

	return {theme: TestBed.inject(ThemeService), changeOsColorScheme};
}

function appliedTheme() {
	TestBed.tick();

	return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

suite('ThemeService', () => {
	afterEach(() => {
		localStorage.clear();
		document.documentElement.classList.remove('dark');
		vi.unstubAllGlobals();
	});

	suite.each([
		{os: 'light', other: 'dark'},
		{os: 'dark', other: 'light'},
	] satisfies readonly {os: ColorScheme; other: ColorScheme}[])('OSの設定が$osのとき', ({os, other}) => {
		test(`${other}に切り替えると、次に開いたときのために保存する`, () => {
			const {theme} = openWith(os);

			theme.toggle();

			expect(theme.darkMode()).toBe(other === 'dark');
			expect(appliedTheme()).toBe(other);
			expect(localStorage.getItem('theme')).toBe(other);
		});

		test(`${other}を選んでいる間は、OSの設定が変わっても選んだテーマのままにする`, () => {
			const {theme, changeOsColorScheme} = openWith(os);
			theme.toggle();

			changeOsColorScheme(other);
			changeOsColorScheme(os);

			expect(appliedTheme()).toBe(other);
			expect(localStorage.getItem('theme')).toBe(other);
		});

		test(`${os}に戻すと保存を消し、OSの設定の変更に合わせる`, () => {
			const {theme, changeOsColorScheme} = openWith(os);
			theme.toggle();

			theme.toggle();
			expect(appliedTheme()).toBe(os);
			expect(localStorage.getItem('theme')).toBeNull();

			changeOsColorScheme(other);
			expect(appliedTheme()).toBe(other);
			expect(localStorage.getItem('theme')).toBeNull();
		});
	});
});

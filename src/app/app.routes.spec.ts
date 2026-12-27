import {TestBed} from '@angular/core/testing';
import {Title} from '@angular/platform-browser';
import {Router} from '@angular/router';
import {screen} from '@testing-library/angular';
import {openPage} from '../test-support/page';

describe('通信しない画面', () => {
	it.each([
		{path: '/glossary', title: '用語集 | しなちくシステム'},
		{path: '/glossary/honi', title: 'ほに-用語集 | しなちくシステム'},
		{path: '/glossary/gomamayo', title: 'ゴママヨ-用語集 | しなちくシステム'},
	])('$path は題名を付け、読み込みを待たずに表示する', async ({path, title}) => {
		const page = await openPage(path);

		expect(TestBed.inject(Title).getTitle()).toBe(title);
		expect(page.isLoading()).toBe(false);
	});

	it('存在しないURLでは、サイトトップへ戻れる404の画面を表示する', async () => {
		const page = await openPage('/no-such-page');

		expect(TestBed.inject(Router).url).toBe('/404');
		expect(screen.getByRole('link', {name: 'サイトトップに戻る'}).getAttribute('href')).toBe('/');
		expect(page.isLoading()).toBe(false);
	});
});

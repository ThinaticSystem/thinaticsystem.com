import {TestBed} from '@angular/core/testing';
import {Title} from '@angular/platform-browser';
import {screen} from '@testing-library/angular';
import {cms, openPage} from '../../test-support/page';

suite('サイト紹介の画面', () => {
	test('CMSの紹介文を表示する', async () => {
		const page = await openPage('/about');
		expect(page.isLoading()).toBe(true);

		await page.respond(cms('/about'), {title: 'しなちくシステムとは', body: '**自己紹介**'});

		expect(TestBed.inject(Title).getTitle()).toBe('しなちくシステムについて | しなちくシステム');
		expect(screen.getByRole('heading', {name: 'しなちくシステムとは'})).toBeTruthy();
		expect((await screen.findByText('自己紹介')).tagName).toBe('STRONG');
		expect(page.isLoading()).toBe(false);
	});

	test('取得に失敗したことを伝え、読み込み中を終える', async () => {
		const page = await openPage('/about');

		await page.fail(cms('/about'));

		expect(screen.getByRole('alert').textContent).toContain('紹介文を読み込めませんでした');
		expect(page.isLoading()).toBe(false);
	});

	test('取得中に別の画面へ移ると、通信を取り消す', async () => {
		const page = await openPage('/about');
		const request = page.http.expectOne(cms('/about'));

		await page.visit('/glossary');

		expect(request.cancelled).toBe(true);
		expect(page.isLoading()).toBe(false);
	});
});

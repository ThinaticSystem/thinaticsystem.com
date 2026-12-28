import {TestBed} from '@angular/core/testing';
import {Title} from '@angular/platform-browser';
import {Router} from '@angular/router';
import {screen} from '@testing-library/angular';
import {vi} from 'vitest';
import {cms, openPage} from '../../../test-support/page';

const RELEASE = cms('/discographies/1');

const release = (overrides = {}) => ({
	id: 1,
	title: '作品1',
	detail: '**紹介文**',
	release: '2024-01-02',
	artwork: {url: '/uploads/cover.png', alternativeText: '作品1のジャケット'},
	detailComponent: [],
	buyComponent: [],
	dlComponent: [],
	demoComponent: [],
	...overrides,
});

suite('作品の詳細', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test('作品の情報と入手先を表示する', async () => {
		const page = await openPage('/discography/1');
		expect(TestBed.inject(Title).getTitle()).toBe('Discography | しなちくシステム');
		expect(page.isLoading()).toBe(true);

		await page.respond(
			RELEASE,
			release({
				detailComponent: [{id: 1, title: 'ジャンル', body: 'ハウス', url: null}],
				buyComponent: [{id: 1, store: 'BOOTH', url: 'https://example.test/buy'}],
				dlComponent: [{id: 1, name: 'Spotify', url: 'https://example.test/stream'}],
			}),
		);

		expect(TestBed.inject(Title).getTitle()).toBe('作品1 | しなちくシステム');
		expect(screen.getByRole('heading', {level: 1, name: '作品1'})).toBeTruthy();
		expect((await screen.findByText('紹介文')).tagName).toBe('STRONG');
		expect(screen.getByRole('img', {name: '作品1のジャケット'}).getAttribute('src')).toBe(cms('/uploads/cover.png'));
		expect(screen.getByText('ハウス')).toBeTruthy();
		expect(screen.getByRole('link', {name: 'BOOTH'}).getAttribute('href')).toBe('https://example.test/buy');
		expect(screen.getByRole('link', {name: 'Spotify'}).getAttribute('href')).toBe('https://example.test/stream');
	});

	test('ジャケットがなければ、代わりの画像を表示する', async () => {
		const page = await openPage('/discography/1');

		await page.respond(RELEASE, release({artwork: null}));

		expect(screen.getByRole('img', {name: '画像がありません'}).getAttribute('src')).toBe(
			cms('/uploads/noimage_f16114bd25.png'),
		);
	});

	test('ジャケットの読み込みを待たずに、読み込み中を終える', async () => {
		const page = await openPage('/discography/1');

		await page.respond(RELEASE, release());

		expect(page.isLoading()).toBe(false);
	});

	test('作品を取得できなければ、記録を残して一覧へ移る', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const page = await openPage('/discography/1');

		await page.fail(RELEASE);

		await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/discography'));
		expect(logged).toHaveBeenCalledOnce();
	});

	test('取得中に別の画面へ移ると、通信を取り消す', async () => {
		const page = await openPage('/discography/1');
		const request = page.http.expectOne(RELEASE);

		await page.visit('/glossary');

		expect(request.cancelled).toBe(true);
		expect(page.isLoading()).toBe(false);
	});
});

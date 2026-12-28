import {screen} from '@testing-library/angular';
import {cms, openPage} from '../../test-support/page';

const RELEASES = cms('/discographies');

const release = (id: number, overrides = {}) => ({
	id,
	title: `作品${id}`,
	release: '2024-01-01',
	artwork: {
		url: `/uploads/${id}.png`,
		alternativeText: `作品${id}のジャケット`,
		formats: {small: {url: `/uploads/small_${id}.png`}},
	},
	...overrides,
});

const artwork = (name: string) => screen.getByRole('img', {name});

suite('作品一覧', () => {
	test('発売日の新しい順に並べ、作品の詳細へリンクする', async () => {
		const page = await openPage('/discography');

		await page.respond(RELEASES, [release(1, {release: '2024-01-01'}), release(2, {release: '2025-01-01'})]);

		expect(screen.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([
			'/discography/2',
			'/discography/1',
		]);
		expect(artwork('作品1のジャケット').getAttribute('src')).toBe(cms('/uploads/small_1.png'));
		expect(artwork('作品1のジャケット').classList.contains('w-full')).toBe(true);
	});

	test('ジャケットのない作品には、代わりの画像を表示する', async () => {
		const page = await openPage('/discography');

		await page.respond(RELEASES, [release(1, {artwork: null})]);

		expect(artwork('画像がありません').getAttribute('src')).toBe(cms('/uploads/noimage_f16114bd25.png'));
		expect(artwork('画像がありません').classList.contains('w-full')).toBe(false);
	});

	test('縮小した画像がなければ、元の画像を表示する', async () => {
		const page = await openPage('/discography');
		const artworkInCms = {url: '/uploads/1.png', alternativeText: '小さなジャケット', formats: null};

		await page.respond(RELEASES, [release(1, {artwork: artworkInCms})]);

		expect(artwork('小さなジャケット').getAttribute('src')).toBe(cms('/uploads/1.png'));
	});

	suite('読み込み中の終わり', () => {
		test('読み込めなかった画像も含め、すべてのジャケットが揃うまで続ける', async () => {
			const page = await openPage('/discography');
			await page.respond(RELEASES, [release(1), release(2)]);

			artwork('作品1のジャケット').dispatchEvent(new Event('load'));
			expect(page.isLoading()).toBe(true);

			artwork('作品2のジャケット').dispatchEvent(new Event('error'));
			expect(page.isLoading()).toBe(false);
		});

		test('同じ画像の結果を重ねて数えない', async () => {
			const page = await openPage('/discography');
			await page.respond(RELEASES, [release(1), release(2)]);

			artwork('作品1のジャケット').dispatchEvent(new Event('error'));
			artwork('作品1のジャケット').dispatchEvent(new Event('load'));

			expect(page.isLoading()).toBe(true);
		});

		test('作品がなければ、画像を待たずに終える', async () => {
			const page = await openPage('/discography');

			await page.respond(RELEASES, []);

			expect(screen.getByText('まだ作品がありません')).toBeTruthy();
			expect(page.isLoading()).toBe(false);
		});

		test('画像を待っている間に別の画面へ移ると終える', async () => {
			const page = await openPage('/discography');
			await page.respond(RELEASES, [release(1)]);

			await page.visit('/glossary');

			expect(page.isLoading()).toBe(false);
		});
	});

	test('取得に失敗したら、作品がない場合と区別して再試行を案内する', async () => {
		const page = await openPage('/discography');

		await page.fail(RELEASES);
		expect(screen.getByRole('alert').textContent).toContain('作品を読み込めませんでした');
		expect(screen.queryByText('まだ作品がありません')).toBeNull();
		expect(page.isLoading()).toBe(false);

		screen.getByRole('button', {name: '再試行'}).click();
		await page.render();
		await page.respond(RELEASES, []);
		expect(screen.queryByRole('alert')).toBeNull();
		expect(screen.getByText('まだ作品がありません')).toBeTruthy();
	});

	test('取得中に別の画面へ移ると、通信を取り消す', async () => {
		const page = await openPage('/discography');
		const request = page.http.expectOne(RELEASES);

		await page.visit('/glossary');

		expect(request.cancelled).toBe(true);
	});
});

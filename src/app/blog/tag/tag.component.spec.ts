import {TestBed} from '@angular/core/testing';
import {Title} from '@angular/platform-browser';
import {screen} from '@testing-library/angular';
import {articlesAfter, articleTitles, blogWith, respondWithAllArticles} from '../../../test-support/blog';
import {openPage} from '../../../test-support/page';

const taggedArticle = (id: number, tag: string) =>
	blogWith({
		id,
		title: `記事${id}`,
		blogTags: [{id, tag}],
		created_at: new Date(2024, 0, id).toISOString(),
	});

suite('タグの付いた記事の一覧', () => {
	test('タグの付いた記事だけを、新しい順に並べる', async () => {
		const page = await openPage('/blog/tag/音楽');

		await respondWithAllArticles(page, [taggedArticle(1, '音楽'), taggedArticle(2, '日記'), taggedArticle(3, '音楽')]);

		expect(TestBed.inject(Title).getTitle()).toBe('音楽 | ブログ | しなちくシステム');
		expect(screen.getByRole('heading', {level: 1, name: '音楽'})).toBeTruthy();
		expect(articleTitles()).toEqual(['記事3', '記事1']);
		expect(page.isLoading()).toBe(false);
	});

	test('取得中は、見た目を変えずに支援技術へ伝える', async () => {
		await openPage('/blog/tag/音楽');

		const status = screen.getByRole('status');
		expect(status.textContent).toBe('記事を読み込み中…');
		expect(status.classList.contains('sr-only')).toBe(true);
		expect(screen.queryByText('記事が見つかりませんでした')).toBeNull();
	});

	test('記事がなければ、一覧へ戻る方法を残して伝える', async () => {
		const page = await openPage('/blog/tag/音楽');

		await respondWithAllArticles(page, []);

		expect(screen.getByText('記事が見つかりませんでした')).toBeTruthy();
		expect(screen.getByRole('link', {name: '記事一覧へ'}).getAttribute('href')).toBe('/blog');
	});

	test('URLで特別な意味を持つ文字も、タグの一部として扱う', async () => {
		const tag = 'C++ / A&B?#日本';
		const page = await openPage(`/blog/tag/${encodeURIComponent(tag)}`);

		await respondWithAllArticles(page, [taggedArticle(1, tag)]);

		expect(screen.getByRole('heading', {level: 1, name: tag})).toBeTruthy();
		expect(articleTitles()).toEqual(['記事1']);
	});

	test('ページや別のタグへ移るときは、取得済みの記事を使う', async () => {
		const page = await openPage('/blog/tag/音楽?page=2');
		await respondWithAllArticles(page, [
			taggedArticle(8, '日記'),
			...[1, 2, 3, 4, 5, 6, 7].map(id => taggedArticle(id, '音楽')),
		]);
		expect(articleTitles()).toEqual(['記事1']);

		await page.visit('/blog/tag/音楽');
		expect(articleTitles()).toHaveLength(6);

		await page.visit('/blog/tag/日記');
		expect(articleTitles()).toEqual(['記事8']);
		page.http.expectNone(articlesAfter(0));
	});

	test('ほかの画面から戻ったときも、取得済みの記事を使う', async () => {
		const page = await openPage('/blog/tag/音楽');
		await respondWithAllArticles(page, [taggedArticle(1, '音楽'), taggedArticle(2, '日記')]);

		await page.visit('/glossary');
		await page.visit('/blog/tag/日記');
		await page.render();

		expect(articleTitles()).toEqual(['記事2']);
		page.http.expectNone(articlesAfter(0));
	});

	test('記事が1回で返る件数を超えたら、足りない分だけ続きを取得する', async () => {
		const page = await openPage('/blog/tag/音楽');
		const articles = Array.from({length: 193}, (_, index) => taggedArticle(index + 1, '音楽'));

		expect(await respondWithAllArticles(page, articles, 100)).toEqual([0, 100]);
	});

	test('取得に失敗したら、記事がない場合と区別して再試行を案内する', async () => {
		const page = await openPage('/blog/tag/音楽');

		await page.fail(articlesAfter(0));
		expect(screen.getByRole('alert').textContent).toContain('記事を読み込めませんでした');
		expect(screen.queryByRole('status')).toBeNull();
		expect(screen.queryByText('記事が見つかりませんでした')).toBeNull();
		expect(page.isLoading()).toBe(false);

		screen.getByRole('button', {name: '再試行'}).click();
		await page.render();
		await respondWithAllArticles(page, [taggedArticle(1, '音楽')]);
		expect(articleTitles()).toEqual(['記事1']);
	});

	test('続きの取得に失敗したら、途中までの記事を出さずに再試行を案内する', async () => {
		const page = await openPage('/blog/tag/音楽');

		await page.respond(articlesAfter(0), [taggedArticle(1, '音楽')]);
		expect(screen.getByRole('status').textContent).toBe('記事を読み込み中…');

		await page.fail(articlesAfter(1));
		expect(screen.getByRole('alert').textContent).toContain('記事を読み込めませんでした');
		expect(articleTitles()).toEqual([]);
	});

	test('取得中に別の画面へ移ると、通信を取り消す', async () => {
		const page = await openPage('/blog/tag/音楽');
		const request = page.http.expectOne(articlesAfter(0));

		await page.visit('/glossary');

		expect(request.cancelled).toBe(true);
		expect(page.isLoading()).toBe(false);
	});
});

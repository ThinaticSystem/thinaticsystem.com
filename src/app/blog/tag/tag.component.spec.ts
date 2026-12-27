import {TestBed} from '@angular/core/testing';
import {Title} from '@angular/platform-browser';
import {screen} from '@testing-library/angular';
import {blogWith} from '../../../test-support/blog';
import {cms, openPage} from '../../../test-support/page';

const ALL_ARTICLES = cms('/blogs');

const articleTitles = () => screen.queryAllByRole('link', {name: /^記事\d+$/}).map(link => link.textContent);

const taggedArticle = (id: number, tag: string) =>
	blogWith({id, title: `記事${id}`, blogTags: [{tag}], created_at: new Date(2024, 0, id).toISOString()});

describe('タグの付いた記事の一覧', () => {
	it('タグの付いた記事だけを、新しい順に並べる', async () => {
		const page = await openPage('/blog/tag/音楽');

		await page.respond(ALL_ARTICLES, [taggedArticle(1, '音楽'), taggedArticle(2, '日記'), taggedArticle(3, '音楽')]);

		expect(TestBed.inject(Title).getTitle()).toBe('音楽 | ブログ | しなちくシステム');
		expect(screen.getByRole('heading', {level: 1, name: '音楽'})).toBeTruthy();
		expect(articleTitles()).toEqual(['記事3', '記事1']);
		expect(page.isLoading()).toBe(false);
	});

	it('取得中は、見た目を変えずに支援技術へ伝える', async () => {
		await openPage('/blog/tag/音楽');

		const status = screen.getByRole('status');
		expect(status.textContent).toBe('記事を読み込み中…');
		expect(status.classList.contains('sr-only')).toBe(true);
		expect(screen.queryByText('記事が見つかりませんでした')).toBeNull();
	});

	it('記事がなければ、一覧へ戻る方法を残して伝える', async () => {
		const page = await openPage('/blog/tag/音楽');

		await page.respond(ALL_ARTICLES, []);

		expect(screen.getByText('記事が見つかりませんでした')).toBeTruthy();
		expect(screen.getByRole('link', {name: '記事一覧へ'}).getAttribute('href')).toBe('/blog');
	});

	it('URLで特別な意味を持つ文字も、タグの一部として扱う', async () => {
		const tag = 'C++ / A&B?#日本';
		const page = await openPage(`/blog/tag/${encodeURIComponent(tag)}`);

		await page.respond(ALL_ARTICLES, [taggedArticle(1, tag)]);

		expect(screen.getByRole('heading', {level: 1, name: tag})).toBeTruthy();
		expect(articleTitles()).toEqual(['記事1']);
	});

	it('ページや別のタグへ移るときは、取得済みの記事を使う', async () => {
		const page = await openPage('/blog/tag/音楽?page=2');
		await page.respond(ALL_ARTICLES, [
			taggedArticle(8, '日記'),
			...[1, 2, 3, 4, 5, 6, 7].map(id => taggedArticle(id, '音楽')),
		]);
		expect(articleTitles()).toEqual(['記事1']);

		await page.visit('/blog/tag/音楽');
		expect(articleTitles()).toHaveLength(6);

		await page.visit('/blog/tag/日記');
		expect(articleTitles()).toEqual(['記事8']);
		page.http.expectNone(ALL_ARTICLES);
	});

	it('取得に失敗したら、記事がない場合と区別して再試行を案内する', async () => {
		const page = await openPage('/blog/tag/音楽');

		await page.fail(ALL_ARTICLES);
		expect(screen.getByRole('alert').textContent).toContain('記事を読み込めませんでした');
		expect(screen.queryByRole('status')).toBeNull();
		expect(screen.queryByText('記事が見つかりませんでした')).toBeNull();
		expect(page.isLoading()).toBe(false);

		screen.getByRole('button', {name: '再試行'}).click();
		await page.render();
		await page.respond(ALL_ARTICLES, [taggedArticle(1, '音楽')]);
		expect(articleTitles()).toEqual(['記事1']);
	});

	it('取得中に別の画面へ移ると、通信を取り消す', async () => {
		const page = await openPage('/blog/tag/音楽');
		const request = page.http.expectOne(ALL_ARTICLES);

		await page.visit('/glossary');

		expect(request.cancelled).toBe(true);
		expect(page.isLoading()).toBe(false);
	});
});

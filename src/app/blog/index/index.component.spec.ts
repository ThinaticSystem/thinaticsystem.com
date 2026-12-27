import {TestBed} from '@angular/core/testing';
import {Router} from '@angular/router';
import {screen} from '@testing-library/angular';
import {blogWith} from '../../../test-support/blog';
import {cms, openPage} from '../../../test-support/page';

const articlesOnPage = (page: number) => cms(`/blogs?_sort=published_at:desc&_limit=6&_start=${6 * (page - 1)}`);
const ARTICLE_COUNT = cms('/blogs/count');

const articleTitles = () => screen.queryAllByRole('link', {name: /^記事\d+$/}).map(link => link.textContent);

describe('ブログ一覧', () => {
	it('CMSが返した順に記事を並べる', async () => {
		const page = await openPage('/blog');
		expect(page.isLoading()).toBe(true);

		await page.respond(ARTICLE_COUNT, 2);
		await page.respond(articlesOnPage(1), [blogWith({id: 2, title: '記事2'}), blogWith({id: 1, title: '記事1'})]);

		expect(articleTitles()).toEqual(['記事2', '記事1']);
		expect(page.isLoading()).toBe(false);
	});

	it('記事がないことを、取得が終わってから伝える', async () => {
		const page = await openPage('/blog');
		await page.respond(ARTICLE_COUNT, 0);
		expect(screen.queryByText('まだ記事がありません')).toBeNull();

		await page.respond(articlesOnPage(1), []);

		expect(screen.getByText('まだ記事がありません')).toBeTruthy();
		expect(screen.getByRole('link', {name: 'サイトトップへ戻る'}).getAttribute('href')).toBe('/');
	});

	describe('ページの切り替え', () => {
		it('URLで指定したページを開き、履歴の移動に合わせて切り替える', async () => {
			const page = await openPage('/blog?page=2');
			await page.respond(ARTICLE_COUNT, 12);
			await page.respond(articlesOnPage(2), [blogWith({title: '記事7'})]);
			expect(articleTitles()).toEqual(['記事7']);

			await page.visit('/blog');
			await page.respond(articlesOnPage(1), [blogWith({title: '記事1'})]);
			expect(articleTitles()).toEqual(['記事1']);
		});

		it('ページ番号を押すと、ほかのクエリを残したままURLを変える', async () => {
			const page = await openPage('/blog?utm_source=sns');
			await page.respond(ARTICLE_COUNT, 12);
			await page.respond(articlesOnPage(1), [blogWith()]);

			screen.getByText('2').click();
			await page.render();

			expect(TestBed.inject(Router).url).toBe('/blog?utm_source=sns&page=2');
			page.http.expectOne(articlesOnPage(2));
		});

		it('不正なページ番号は、先頭ページのURLへ置き換える', async () => {
			const page = await openPage('/blog?page=NaN&utm_source=sns');
			await page.render();

			expect(TestBed.inject(Router).url).toBe('/blog?utm_source=sns');
			page.http.expectOne(articlesOnPage(1));
		});

		it('前のページの取得を取り消し、新しいページが揃うまで読み込み中とする', async () => {
			const page = await openPage('/blog');
			const first = page.http.expectOne(articlesOnPage(1));

			await page.visit('/blog?page=2');
			expect(first.cancelled).toBe(true);
			expect(page.isLoading()).toBe(true);

			await page.respond(articlesOnPage(2), [blogWith({title: '記事7'})]);
			expect(page.isLoading()).toBe(false);
		});
	});

	describe('取得の失敗', () => {
		it('記事を取得できなければ、空の一覧と区別して再試行を案内する', async () => {
			const page = await openPage('/blog');
			await page.respond(ARTICLE_COUNT, 1);

			await page.fail(articlesOnPage(1));
			expect(screen.getByRole('alert').textContent).toContain('記事を読み込めませんでした');
			expect(screen.queryByText('まだ記事がありません')).toBeNull();
			expect(page.isLoading()).toBe(false);

			screen.getByRole('button', {name: '再試行'}).click();
			await page.render();
			expect(page.isLoading()).toBe(true);

			await page.respond(articlesOnPage(1), [blogWith()]);
			expect(screen.queryByRole('alert')).toBeNull();
			expect(articleTitles()).toEqual(['記事1']);
		});

		it('件数だけ取得できなければ、記事を残したまま件数の再試行を案内する', async () => {
			const page = await openPage('/blog');
			await page.respond(articlesOnPage(1), [blogWith()]);

			await page.fail(ARTICLE_COUNT);
			expect(screen.getByRole('alert').textContent).toContain('件数を読み込めませんでした');
			expect(articleTitles()).toEqual(['記事1']);
			expect(page.isLoading()).toBe(false);

			screen.getByRole('button', {name: '件数を再試行'}).click();
			await page.render();
			await page.respond(ARTICLE_COUNT, 12);
			expect(screen.queryByRole('alert')).toBeNull();
			expect(screen.getByText('2')).toBeTruthy();
		});
	});

	it('取得中に別の画面へ移ると、通信を取り消す', async () => {
		const page = await openPage('/blog');
		const requests = [page.http.expectOne(articlesOnPage(1)), page.http.expectOne(ARTICLE_COUNT)];

		await page.visit('/glossary');

		expect(requests.map(request => request.cancelled)).toEqual([true, true]);
		expect(page.isLoading()).toBe(false);
	});
});

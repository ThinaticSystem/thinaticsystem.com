import {TestBed} from '@angular/core/testing';
import {Title} from '@angular/platform-browser';
import {Router} from '@angular/router';
import {screen} from '@testing-library/angular';
import {vi} from 'vitest';
import {blogWith} from '../../../test-support/blog';
import {cms, openPage} from '../../../test-support/page';

const title = () => TestBed.inject(Title).getTitle();

suite('記事の画面', () => {
	test('題名、日付、本文、タグを表示する', async () => {
		const page = await openPage('/blog/article/1');
		expect(title()).toBe('ブログ | しなちくシステム');
		expect(page.isLoading()).toBe(true);

		await page.respond(
			cms('/blogs/1'),
			blogWith({
				title: '新曲を公開',
				created_at: '2024-01-02T12:00:00Z',
				body: '[試聴](https://example.test/listen)',
				blogTags: [{id: 1, tag: '音楽'}],
			}),
		);

		expect(title()).toBe('新曲を公開 | しなちくシステム');
		expect(screen.getByRole('heading', {level: 1, name: '新曲を公開'})).toBeTruthy();
		expect(screen.getByText('2024年01月02日')).toBeTruthy();
		expect((await screen.findByRole('link', {name: '試聴'})).getAttribute('href')).toBe('https://example.test/listen');
		expect(screen.getByRole('link', {name: '音楽'}).getAttribute('href')).toBe(
			`/blog/tag/${encodeURIComponent('音楽')}`,
		);
		expect(page.isLoading()).toBe(false);
	});

	test('共有の見出しを、記事の題名の1つ下に置く', async () => {
		const page = await openPage('/blog/article/1');

		await page.respond(cms('/blogs/1'), blogWith());

		const headings = screen.getAllByRole('heading').map(({tagName, textContent}) => `${tagName} ${textContent}`);
		expect(headings).toEqual(['H1 記事1', 'H2 Share']);
	});

	test('取得中も、一覧へ戻る方法を残し、支援技術へ読み込み中と伝える', async () => {
		await openPage('/blog/article/1');

		const status = screen.getByRole('status');
		expect(status.textContent).toBe('記事を読み込み中…');
		expect(status.classList.contains('sr-only')).toBe(true);
		expect(screen.getByRole('link', {name: '記事一覧へ'}).getAttribute('href')).toBe('/blog');
	});

	suite('タグ', () => {
		test('URLで特別な意味を持つ文字も、タグの一部としてリンクする', async () => {
			const tag = 'C++ / A&B?#日本';
			const page = await openPage('/blog/article/1');

			await page.respond(cms('/blogs/1'), blogWith({blogTags: [{id: 1, tag}]}));

			const {pathname, search, hash} = new URL(
				screen.getByRole('link', {name: tag}).getAttribute('href')!,
				location.origin,
			);
			const segment = pathname.slice('/blog/tag/'.length);
			expect(segment).not.toContain('/');
			expect(decodeURIComponent(segment)).toBe(tag);
			expect(search + hash).toBe('');
		});

		test('CMSに残った空のタグは表示しない', async () => {
			const page = await openPage('/blog/article/1');

			await page.respond(cms('/blogs/1'), {
				...blogWith(),
				blogTags: [null, {id: 1}, {id: 2, tag: null}, {id: 3, tag: ''}, {id: 4, tag: ' \t\n'}, {id: 5, tag: 'LXC'}],
			});

			expect(screen.queryAllByRole('link', {name: ''})).toEqual([]);
			expect(screen.getByRole('link', {name: 'LXC'}).getAttribute('href')).toBe('/blog/tag/LXC');
		});
	});

	suite('別の記事への移動', () => {
		test('前の記事を消し、題名と共有するURLも新しい記事へ切り替える', async () => {
			const page = await openPage('/blog/article/1');
			await page.respond(cms('/blogs/1'), blogWith({title: '記事1'}));

			await page.visit('/blog/article/2');
			expect(screen.queryByRole('heading', {name: '記事1'})).toBeNull();
			expect(title()).toBe('ブログ | しなちくシステム');
			expect(page.isLoading()).toBe(true);

			await page.respond(cms('/blogs/2'), blogWith({title: '記事2'}));
			expect(title()).toBe('記事2 | しなちくシステム');
			const share = new URL(screen.getByRole('link', {name: 'Twitterでこのページを共有します'}).getAttribute('href')!);
			expect(share.searchParams.get('url')).toBe(`${location.origin}/blog/article/2`);
		});

		test('前の記事の通信を取り消す', async () => {
			const page = await openPage('/blog/article/1');
			const first = page.http.expectOne(cms('/blogs/1'));

			await page.visit('/blog/article/2');
			const second = page.http.expectOne(cms('/blogs/2'));
			expect(first.cancelled).toBe(true);

			await page.visit('/glossary');
			expect(second.cancelled).toBe(true);
			expect(page.isLoading()).toBe(false);
		});
	});

	suite('取得の失敗', () => {
		test('記事が存在しなければ、404の画面へ移る', async () => {
			const page = await openPage('/blog/article/1');

			await page.fail(cms('/blogs/1'), 404);

			await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/404'));
			expect(page.isLoading()).toBe(false);
		});

		test('一時的な失敗なら、その場で再試行を案内する', async () => {
			const page = await openPage('/blog/article/1');

			await page.fail(cms('/blogs/1'), 500);
			expect(TestBed.inject(Router).url).toBe('/blog/article/1');
			expect(screen.getByRole('alert').textContent).toContain('記事を読み込めませんでした');
			expect(screen.queryByRole('status')).toBeNull();
			expect(screen.getByRole('link', {name: '記事一覧へ'})).toBeTruthy();

			screen.getByRole('button', {name: '再試行'}).click();
			await page.render();
			await page.respond(cms('/blogs/1'), blogWith());
			expect(screen.queryByRole('alert')).toBeNull();
			expect(screen.getByRole('heading', {name: '記事1'})).toBeTruthy();
		});
	});
});

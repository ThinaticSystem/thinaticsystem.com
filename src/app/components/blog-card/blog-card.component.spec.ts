import {render, screen} from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import {blogWith} from '../../../test-support/blog';
import {cms} from '../../../test-support/page';
import type {Blog} from '../../interfaces/blog';
import {BlogCardComponent} from './blog-card.component';

const renderCard = (article: Partial<Blog>) => render(BlogCardComponent, {inputs: {article: blogWith(article)}});

const links = () => screen.queryAllByRole('link').map(link => [link.textContent, link.getAttribute('href')]);

suite('記事のカード', () => {
	test('記事とタグへ、それぞれ独立したリンクを置く', async () => {
		await renderCard({title: '新曲を公開', blogTags: [{id: 1, tag: 'music'}]});

		expect(links()).toEqual([
			['新曲を公開', '/blog/article/1'],
			['music', '/blog/tag/music'],
		]);
		expect(screen.getByRole('link', {name: '新曲を公開'}).contains(screen.getByRole('link', {name: 'music'}))).toBe(
			false,
		);
	});

	test('Tabキーで、記事からタグの順に移れる', async () => {
		await renderCard({title: '新曲を公開', blogTags: [{id: 1, tag: 'music'}]});

		await userEvent.tab();
		expect(document.activeElement?.textContent).toBe('新曲を公開');

		await userEvent.tab();
		expect(document.activeElement?.textContent).toBe('music');
	});

	test('公開日を、見ている人のタイムゾーンで表示する', async () => {
		const createdAt = new Date(2024, 11, 31, 23, 30);

		await renderCard({created_at: createdAt.toISOString()});

		expect(screen.getByText('2024/12/31')).toBeTruthy();
	});

	test('タグのない記事には、記事へのリンクだけを置く', async () => {
		await renderCard({blogTags: []});

		expect(links()).toEqual([['記事1', '/blog/article/1']]);
	});

	suite('アイキャッチ', () => {
		const image = () => document.querySelector('img')!;

		test('縮小した画像を候補に加え、表示する幅に合うものを選ばせる', async () => {
			await renderCard({
				eyecatch: {
					url: '/uploads/original.png',
					width: 1920,
					alternativeText: '',
					formats: {
						small: {url: '/uploads/small.png', width: 500},
						medium: {url: '/uploads/medium.png', width: 750},
					},
				},
			});

			expect(image().srcset.split(', ')).toEqual([
				`${cms('/uploads/small.png')} 500w`,
				`${cms('/uploads/medium.png')} 750w`,
				`${cms('/uploads/original.png')} 1920w`,
			]);
		});

		test('縮小した画像がなければ、元の画像だけを使う', async () => {
			await renderCard({eyecatch: {url: '/uploads/original.png', width: 300, alternativeText: '', formats: null}});

			expect(image().srcset).toBe(`${cms('/uploads/original.png')} 300w`);
		});

		test('なければ、代わりの画像を敷く', async () => {
			await renderCard({eyecatch: null});

			expect(image().src).toBe(cms('/uploads/small_noimage_f16114bd25.png'));
		});
	});

	test('CMSに残った空のタグは表示しない', async () => {
		await renderCard({blogTags: [null, {id: 1, tag: ''}, {id: 2, tag: ' \t\n'}, {id: 3, tag: 'LXC'}]});

		expect(links()).toEqual([
			['記事1', '/blog/article/1'],
			['LXC', '/blog/tag/LXC'],
		]);
	});
});

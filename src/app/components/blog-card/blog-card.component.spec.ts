import {render, screen} from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import {blogWith} from '../../../test-support/blog';
import type {Blog} from '../../interfaces/blog';
import {BlogCardComponent} from './blog-card.component';

const renderCard = (article: Partial<Blog>) => render(BlogCardComponent, {inputs: {article: blogWith(article)}});

const links = () => screen.queryAllByRole('link').map(link => [link.textContent, link.getAttribute('href')]);

describe('記事のカード', () => {
	it('記事とタグへ、それぞれ独立したリンクを置く', async () => {
		await renderCard({title: '新曲を公開', blogTags: [{tag: 'music'}]});

		expect(links()).toEqual([
			['新曲を公開', '/blog/article/1'],
			['music', '/blog/tag/music'],
		]);
		expect(screen.getByRole('link', {name: '新曲を公開'}).contains(screen.getByRole('link', {name: 'music'}))).toBe(
			false,
		);
	});

	it('Tabキーで、記事からタグの順に移れる', async () => {
		await renderCard({title: '新曲を公開', blogTags: [{tag: 'music'}]});

		await userEvent.tab();
		expect(document.activeElement?.textContent).toBe('新曲を公開');

		await userEvent.tab();
		expect(document.activeElement?.textContent).toBe('music');
	});

	it('公開日を、見ている人のタイムゾーンで表示する', async () => {
		const createdAt = new Date(2024, 11, 31, 23, 30);

		await renderCard({created_at: createdAt.toISOString()});

		expect(screen.getByText('2024/12/31')).toBeTruthy();
	});

	it('タグのない記事には、記事へのリンクだけを置く', async () => {
		await renderCard({blogTags: []});

		expect(links()).toEqual([['記事1', '/blog/article/1']]);
	});

	it('CMSに残った空のタグは表示しない', async () => {
		await renderCard({blogTags: [null, {tag: ''}, {tag: ' \t\n'}, {tag: 'LXC'}]});

		expect(links()).toEqual([
			['記事1', '/blog/article/1'],
			['LXC', '/blog/tag/LXC'],
		]);
	});
});

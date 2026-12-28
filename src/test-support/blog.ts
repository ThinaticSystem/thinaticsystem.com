import {screen} from '@testing-library/angular';
import type {Blog} from '../app/interfaces/blog';

/** テストで注目する項目だけを上書きして使う記事 */
export function blogWith(overrides: Partial<Blog> = {}): Blog {
	return {
		id: 1,
		title: '記事1',
		body: '',
		created_at: '2024-01-02T12:00:00Z',
		blogTags: [],
		eyecatch: null,
		...overrides,
	};
}

/** 一覧に並んでいる「記事1」のような題名を、上から順に集める */
export const articleTitles = () => screen.queryAllByRole('link', {name: /^記事\d+$/}).map(link => link.textContent);

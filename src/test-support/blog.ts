import type {Blog} from '../app/interfaces/blog';

/** テストで注目する項目だけを上書きして使う記事 */
export function blogWith(overrides: Partial<Blog> = {}): Blog {
	return {
		id: 1,
		title: '記事1',
		body: '',
		published_at: '2024-01-02T12:00:00Z',
		created_at: '2024-01-02T12:00:00Z',
		updated_at: '2024-01-02T12:00:00Z',
		blogTags: [],
		eyecatch: null,
		...overrides,
	};
}

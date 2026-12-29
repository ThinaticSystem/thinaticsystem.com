import {screen} from '@testing-library/angular';
import type {Blog} from '../app/interfaces/blog';
import {cms} from './page';
import type {openPage} from './page';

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

const allArticlesUrl = cms('/blogs?_sort=published_at:desc&_limit=100&_start=');

/** すべての記事を順に取得するときの、`start`件目より後を求めるURL */
export const articlesAfter = (start: number) => `${allArticlesUrl}${start}`;

/**
 * CMSと同じように、1回に`limit`件までの記事を、求められなくなるまで返す
 * @returns 求められた開始位置。通信した回数だけ並ぶ
 */
export async function respondWithAllArticles(
	page: Awaited<ReturnType<typeof openPage>>,
	articles: readonly Blog[],
	limit = 100,
): Promise<readonly number[]> {
	const starts: number[] = [];

	for (;;) {
		const [request] = page.http.match(({url}) => url.startsWith(allArticlesUrl));
		if (!request) return starts;

		const start = Number(request.request.url.slice(allArticlesUrl.length));
		starts.push(start);
		request.flush(articles.slice(start, start + limit));
		await page.render();
	}
}

/** 一覧に並んでいる「記事1」のような題名を、上から順に集める */
export const articleTitles = () => screen.queryAllByRole('link', {name: /^記事\d+$/}).map(link => link.textContent);

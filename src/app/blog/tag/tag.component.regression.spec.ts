import {articleTitles, blogWith, respondWithAllArticles} from '../../../test-support/blog';
import {openPage} from '../../../test-support/page';

suite('タグの付いた記事の一覧の回帰テスト', () => {
	test.each([
		{total: 100, limit: 100},
		{total: 101, limit: 100},
		{total: 250, limit: 100},
		{total: 250, limit: 30},
	] satisfies readonly {total: number; limit: number}[])(
		'CMSが1回に$limit件までしか返さなくても、全$total件から最初と最後の記事を見つける',
		async ({total, limit}) => {
			const articles = Array.from({length: total}, (_, index) =>
				blogWith({
					id: index + 1,
					title: `記事${index + 1}`,
					blogTags: index === 0 || index === total - 1 ? [{id: index + 1, tag: '音楽'}] : [],
					created_at: new Date(2024, 0, index + 1).toISOString(),
				}),
			);
			const page = await openPage('/blog/tag/音楽');

			await respondWithAllArticles(page, articles, limit);

			expect(articleTitles()).toEqual([`記事${total}`, '記事1']);
		},
	);
});

import {itemsOnPage, lastPageOf, startOf} from './page-range';

suite('ページに並べる範囲', () => {
	test.each([
		{page: 1, start: 0, items: [1, 2, 3, 4, 5, 6]},
		{page: 2, start: 6, items: [7, 8, 9, 10, 11, 12]},
		{page: 3, start: 12, items: [13]},
		{page: 4, start: 18, items: []},
	] satisfies readonly {page: number; start: number; items: readonly number[]}[])(
		'全13件の$pageページ目には、$start件を飛ばした$itemsを並べる',
		({page, start, items}) => {
			const all = Array.from({length: 13}, (_, index) => index + 1);

			expect(startOf(page)).toBe(start);
			expect(itemsOnPage(all, page)).toEqual(items);
		},
	);

	test.each([
		{count: 1, last: 1},
		{count: 6, last: 1},
		{count: 7, last: 2},
		{count: 193, last: 33},
	] satisfies readonly {count: number; last: number}[])('$count件なら、最後は$lastページ目になる', ({count, last}) => {
		expect(lastPageOf(count)).toBe(last);
	});
});

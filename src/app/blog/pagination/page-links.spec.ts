import {pageLinks} from './page-links';

const labels = (current: number, last: number) =>
	pageLinks(current, last).map(({page, isEllipsis}) => (isEllipsis ? `(${page})` : `${page}`));

suite('ページ番号の並び', () => {
	test.each([
		{current: 1, last: 1, expected: ['1']},
		{current: 2, last: 3, expected: ['1', '2', '3']},
		{current: 4, last: 7, expected: ['1', '2', '3', '4', '5', '6', '7']},
	] satisfies readonly {current: number; last: number; expected: readonly string[]}[])(
		'全$lastページなら、省かずに並べる',
		({current, last, expected}) => {
			expect(labels(current, last)).toEqual(expected);
		},
	);

	test.each([
		{current: 1, expected: ['1', '2', '3', '4', '5', '(6)', '33']},
		{current: 4, expected: ['1', '2', '3', '4', '5', '(6)', '33']},
		{current: 5, expected: ['1', '(3)', '4', '5', '6', '(7)', '33']},
		{current: 29, expected: ['1', '(27)', '28', '29', '30', '(31)', '33']},
		{current: 30, expected: ['1', '(28)', '29', '30', '31', '32', '33']},
		{current: 33, expected: ['1', '(28)', '29', '30', '31', '32', '33']},
	] satisfies readonly {current: number; expected: readonly string[]}[])(
		'全33ページの$currentページ目では、離れたページを省く',
		({current, expected}) => {
			expect(labels(current, 33)).toEqual(expected);
		},
	);

	test('最後より後のページを開いていても、あるページだけを並べる', () => {
		expect(labels(9, 3)).toEqual(['1', '2', '3']);
	});
});

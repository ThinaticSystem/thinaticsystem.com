import {parsePage} from './page';

suite('URLのページ番号', () => {
	test.each([
		{value: null, page: 1},
		{value: '1', page: 1},
		{value: '100', page: 100},
	] satisfies readonly {value: string | null; page: number}[])('$value を$pageページ目として読む', ({value, page}) => {
		expect(parsePage(value)).toBe(page);
	});

	test.each(['', '0', '-1', '2.5', 'NaN', 'Infinity', '02', '2e1', ' 2 ', '9007199254740991'])(
		'「%s」はページ番号として認めない',
		value => {
			expect(parsePage(value)).toBeNull();
		},
	);
});

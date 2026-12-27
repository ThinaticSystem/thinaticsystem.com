import {parsePage} from './page';

describe('URLのページ番号', () => {
	it.each([
		{value: null, page: 1},
		{value: '1', page: 1},
		{value: '100', page: 100},
	])('$value を$pageページ目として読む', ({value, page}) => {
		expect(parsePage(value)).toBe(page);
	});

	it.each(['', '0', '-1', '2.5', 'NaN', 'Infinity', '02', '2e1', ' 2 ', '9007199254740991'])(
		'「%s」はページ番号として認めない',
		value => {
			expect(parsePage(value)).toBeNull();
		},
	);
});

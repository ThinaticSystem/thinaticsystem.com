import {descendingBy} from './descending-by';

suite('descendingBy', () => {
	test('日付の新しい順に並べる', () => {
		const items = [{date: '2024-01-01'}, {date: '2025-01-01'}, {date: '2024-06-01'}];

		expect(descendingBy(items, item => item.date)).toEqual([
			{date: '2025-01-01'},
			{date: '2024-06-01'},
			{date: '2024-01-01'},
		]);
	});

	test('数値は大きさで比べる', () => {
		expect(descendingBy([9, 100, 20], value => value)).toEqual([100, 20, 9]);
	});

	test('同じ値の項目は、元と逆の順に並べる', () => {
		const items = [
			{id: 1, date: '2024-01-01'},
			{id: 2, date: '2024-01-01'},
		];

		expect(descendingBy(items, item => item.date).map(item => item.id)).toEqual([2, 1]);
	});

	test('渡された配列を変えない', () => {
		const items = Object.freeze([1, 2, 3]);

		expect(descendingBy(items, value => value)).toEqual([3, 2, 1]);
		expect(items).toEqual([1, 2, 3]);
	});
});

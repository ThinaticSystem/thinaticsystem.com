/**
 * 新しい順や大きい順に並べた配列を作る
 * @param key 比べる値を取り出す。ISO 8601の日付は文字列のまま比べられる
 * @returns 新しい配列。同じ値の項目は、元と逆の順に並ぶ
 */
export function descendingBy<TItem>(items: readonly TItem[], key: (item: TItem) => string | number): readonly TItem[] {
	return [...items].reverse().sort((a, b) => {
		const left = key(a);
		const right = key(b);
		if (left > right) return -1;

		return left < right ? 1 : 0;
	});
}

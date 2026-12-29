const MAX_LINKS = 7;

interface PageLink {
	readonly page: number;
	/** 番号の代わりに「...」と表示し、間のページを省いたことを示す */
	readonly isEllipsis: boolean;
}

/**
 * ページ番号の並びを作る
 * @returns ページが多ければ、最初と最後、今のページの前後だけを残した7件
 */
export function pageLinks(current: number, last: number): readonly PageLink[] {
	const length = Math.min(last, MAX_LINKS);
	const start = Math.max(1, Math.min(current - Math.floor(MAX_LINKS / 2), last - length + 1));
	const end = start + length - 1;

	return Array.from({length}, (_, index) => {
		if (index === 0) return {page: 1, isEllipsis: false};
		if (index === length - 1) return {page: last, isEllipsis: false};

		return {
			page: start + index,
			isEllipsis: (index === 1 && start > 1) || (index === length - 2 && end < last),
		};
	});
}

import {ARTICLES_PER_PAGE} from '../page';

/** ページの最初の項目が、全体の何番目か。先頭は0 */
export const startOf = (page: number) => ARTICLES_PER_PAGE * (page - 1);

/** すべての項目から、ページに並べる分を取り出す */
export const itemsOnPage = <T>(items: readonly T[], page: number): readonly T[] =>
	items.slice(startOf(page), startOf(page + 1));

/** 項目の件数から、最後のページの番号を求める */
export const lastPageOf = (count: number) => Math.ceil(count / ARTICLES_PER_PAGE);

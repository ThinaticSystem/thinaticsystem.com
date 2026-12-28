import {computed, effect, inject} from '@angular/core';
import type {Signal} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {ActivatedRoute, Router} from '@angular/router';

export const ARTICLES_PER_PAGE = 6;

/**
 * URLの`page`からページ番号を読む
 * @returns 省略されていれば1。正の整数でないか、大きすぎれば`null`
 */
export function parsePage(value: string | null): number | null {
	if (value === null) return 1;

	const page = Number(value);
	// NOTE: CMSへ渡す取得位置が、正確に表せる整数に収まる範囲だけを認める
	const isAddressable = Number.isSafeInteger(page * ARTICLES_PER_PAGE);

	return /^[1-9]\d*$/.test(value) && isAddressable ? page : null;
}

/**
 * 記事一覧のページ番号を、URLと同期させる
 * @remarks 不正なページ番号のURLは、履歴を増やさずに先頭ページのURLへ置き換える
 */
export function injectPage(): {readonly current: Signal<number>; readonly go: (page: number) => void} {
	const route = inject(ActivatedRoute);
	const router = inject(Router);
	const query = toSignal(route.queryParamMap, {requireSync: true});
	const requested = computed(() => parsePage(query().get('page')));

	const navigate = (page: number, replaceUrl: boolean) =>
		void router.navigate([], {
			relativeTo: route,
			queryParams: {page: page === 1 ? null : page},
			queryParamsHandling: 'merge',
			preserveFragment: true,
			replaceUrl,
		});

	effect(() => {
		if (requested() === null) navigate(1, true);
	});

	return {
		current: computed(() => requested() ?? 1),
		go: page => navigate(page, false),
	};
}

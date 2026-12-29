import {HttpClient} from '@angular/common/http';
import {inject, Service} from '@angular/core';
import {map, of, switchMap, tap} from 'rxjs';
import type {Observable} from 'rxjs';
import {environment} from '../../../environments/environment';
import type {Blog} from '../../interfaces/blog';

const ARTICLES_PER_REQUEST = 100;

/**
 * タグで絞り込むための、すべての記事
 *
 * @remarks
 * CMSの負荷を抑えるため、一度揃った記事は、サイトを読み込み直すまで使い回す
 */
@Service()
export class AllArticlesService {
	readonly #http = inject(HttpClient);
	#loaded: readonly Blog[] | null = null;

	load(): Observable<readonly Blog[]> {
		if (this.#loaded) return of(this.#loaded);

		return this.#fetchFrom(0, 1).pipe(tap(articles => (this.#loaded = articles)));
	}

	/**
	 * CMSが1回に返す件数には上限があり、求めた件数より少ないこともあるので、最後の記事まで続けて取得する
	 * @param previousCount 前の回に返ってきた件数。これより少なければ、続きはない
	 */
	#fetchFrom(start: number, previousCount: number): Observable<readonly Blog[]> {
		// NOTE: 並び順を指定しないと順序が決まらず、続きを取得したときに記事が抜けたり重なったりする
		const query = `_sort=published_at:desc&_limit=${ARTICLES_PER_REQUEST}&_start=${start}`;

		return this.#http.get<readonly Blog[]>(`${environment.cmsUrl}/blogs?${query}`).pipe(
			switchMap(articles => {
				if (articles.length < previousCount) return of(articles);

				return this.#fetchFrom(start + articles.length, articles.length).pipe(map(rest => [...articles, ...rest]));
			}),
		);
	}
}

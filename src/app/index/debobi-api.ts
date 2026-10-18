import type {HttpClient} from '@angular/common/http';
import {catchError, map, of, timeout, TimeoutError} from 'rxjs';
import type {Observable} from 'rxjs';

export const DEBOBI_ENDPOINT = 'https://api.thinaticsystem.com/v1/debobigego';
export type DebobiResult =
	| {readonly type: 'success'; readonly value: string}
	| {readonly type: 'error'; readonly reason: 'invalid-response' | 'unavailable' | 'timeout'};

/** Frontend admission policy: a nonblank string, at most 256 UTF-16 units. */
export function parseDebobi(input: unknown): DebobiResult {
	if (input === null || typeof input !== 'object' || !('generated' in input))
		return {type: 'error', reason: 'invalid-response'};
	const value = input.generated;
	if (typeof value !== 'string' || value.trim().length === 0 || value.length > 256)
		return {type: 'error', reason: 'invalid-response'};
	return {type: 'success', value};
}

/** One cancellable GET; transport, JSON parsing and deadline failures are values. */
export function requestDebobi(http: HttpClient): Observable<DebobiResult> {
	return http.get<unknown>(DEBOBI_ENDPOINT).pipe(
		timeout({first: 10_000}),
		map(parseDebobi),
		catchError((error: unknown) =>
			of<DebobiResult>({type: 'error', reason: error instanceof TimeoutError ? 'timeout' : 'unavailable'}),
		),
	);
}

import {TestBed} from '@angular/core/testing';
import {provideHttpClient, HttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {vi} from 'vitest';
import {DEBOBI_ENDPOINT, parseDebobi, requestDebobi} from './debobi-api';

describe('Debobi response admission', () => {
	it('preserves a normal generated value without adding a local fallback', () => {
		expect(parseDebobi({generated: 'デボビゲゴ'})).toEqual({type: 'success', value: 'デボビゲゴ'});
	});

	it.each([1, 256])('accepts a nonempty value of %s UTF-16 units', length => {
		expect(parseDebobi({generated: 'あ'.repeat(length)})).toEqual({type: 'success', value: 'あ'.repeat(length)});
	});

	it.each([
		{scenario: 'null response', input: null},
		{scenario: 'omitted response', input: undefined},
		{scenario: 'array response', input: []},
		{scenario: 'missing generated', input: {}},
		{scenario: 'null generated', input: {generated: null}},
		{scenario: 'numeric generated', input: {generated: 1}},
		{scenario: 'empty generated', input: {generated: ''}},
		{scenario: 'whitespace generated', input: {generated: ' \n\t'}},
		{scenario: '257 BMP units', input: {generated: 'あ'.repeat(257)}},
		{scenario: '258 surrogate units', input: {generated: '😀'.repeat(129)}},
	])('rejects malformed or oversized response: $scenario', ({input}) => {
		expect(parseDebobi(input)).toEqual({type: 'error', reason: 'invalid-response'});
	});
});

describe('Debobi HTTP boundary', () => {
	beforeEach(() => {
		TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
	});

	afterEach(() => {
		TestBed.inject(HttpTestingController).verify();
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	it('issues one credential-free exact GET and admits the generated result', () => {
		const values: unknown[] = [];
		requestDebobi(TestBed.inject(HttpClient)).subscribe(value => values.push(value));
		const request = TestBed.inject(HttpTestingController).expectOne(DEBOBI_ENDPOINT);
		expect(request.request.method).toBe('GET');
		expect(request.request.withCredentials).toBe(false);
		expect(request.request.headers.keys()).toEqual([]);
		request.flush({generated: '公開APIの形式'});
		expect(values).toEqual([{type: 'success', value: '公開APIの形式'}]);
	});

	it('normalizes a transport failure instead of rejecting the component subscription', () => {
		const values: unknown[] = [];
		requestDebobi(TestBed.inject(HttpClient)).subscribe(value => values.push(value));
		TestBed.inject(HttpTestingController)
			.expectOne(DEBOBI_ENDPOINT)
			.flush({}, {status: 503, statusText: 'Unavailable'});
		expect(values).toEqual([{type: 'error', reason: 'unavailable'}]);
	});

	it('cancels at exactly ten seconds and returns a timeout value', () => {
		vi.useFakeTimers();
		const values: unknown[] = [];
		requestDebobi(TestBed.inject(HttpClient)).subscribe(value => values.push(value));
		const request = TestBed.inject(HttpTestingController).expectOne(DEBOBI_ENDPOINT);
		vi.advanceTimersByTime(9_999);
		expect(values).toEqual([]);
		expect(request.cancelled).toBe(false);
		vi.advanceTimersByTime(1);
		expect(request.cancelled).toBe(true);
		expect(values).toEqual([{type: 'error', reason: 'timeout'}]);
	});
});

import {createEnvironmentInjector, EnvironmentInjector, runInInjectionContext, signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import type {Navigation} from '@angular/router';
import {Router} from '@angular/router';
import {vi} from 'vitest';
import {LoadingService} from './loading.service';

describe('LoadingService', () => {
	let loading: LoadingService;
	const navigation = signal<Navigation | null>(null);
	const content = signal(false);

	/** 時計を進め、その間に起きた状態の変化を反映する */
	async function wait(durationInMs: number) {
		TestBed.tick();
		await vi.advanceTimersByTimeAsync(durationInMs);
		TestBed.tick();
	}

	const feedback = () => ({visible: loading.feedbackVisible(), exiting: loading.feedbackExiting()});

	beforeEach(() => {
		vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});
		navigation.set(null);
		content.set(false);

		TestBed.configureTestingModule({providers: [{provide: Router, useValue: {currentNavigation: navigation}}]});
		loading = TestBed.inject(LoadingService);
		TestBed.runInInjectionContext(() => loading.track(content));
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	describe('読み込み中かどうか', () => {
		it('画面遷移の開始から終了までを、読み込み中とする', () => {
			expect(loading.loading()).toBe(false);

			navigation.set({} as Navigation);
			expect(loading.loading()).toBe(true);

			navigation.set(null);
			expect(loading.loading()).toBe(false);
		});

		it('画面遷移が終わっても、本文が揃うまで読み込み中のままにする', () => {
			navigation.set({} as Navigation);
			content.set(true);

			navigation.set(null);
			expect(loading.loading()).toBe(true);

			content.set(false);
			expect(loading.loading()).toBe(false);
		});

		it('破棄された画面の読み込みは数えない', () => {
			const page = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
			runInInjectionContext(page, () => loading.track(signal(true)));
			expect(loading.loading()).toBe(true);

			page.destroy();
			expect(loading.loading()).toBe(false);
		});
	});

	describe('読み込み表示', () => {
		it('200ミリ秒待ってから表示する', async () => {
			content.set(true);

			await wait(199);
			expect(feedback()).toEqual({visible: false, exiting: false});

			await wait(1);
			expect(feedback()).toEqual({visible: true, exiting: false});
		});

		it('すぐ終わる読み込みでは表示しない', async () => {
			content.set(true);
			await wait(199);

			content.set(false);
			await wait(1_000);

			expect(feedback()).toEqual({visible: false, exiting: false});
		});

		it('表示した直後に読み込みが終わっても、240ミリ秒は残してから消す', async () => {
			content.set(true);
			await wait(200);
			content.set(false);

			await wait(239);
			expect(feedback()).toEqual({visible: true, exiting: false});

			await wait(1);
			await wait(1);
			expect(feedback()).toEqual({visible: true, exiting: true});

			await wait(180);
			expect(feedback()).toEqual({visible: false, exiting: false});
		});

		it('消えている途中で次の読み込みが始まったら、表示へ戻す', async () => {
			content.set(true);
			await wait(1_000);
			content.set(false);
			await wait(1);
			expect(feedback()).toEqual({visible: true, exiting: true});

			content.set(true);
			await wait(1);
			expect(feedback()).toEqual({visible: true, exiting: false});
		});

		it('読み込みが続く間は、消さずに残す', async () => {
			content.set(true);
			await wait(60_000);

			expect(feedback()).toEqual({visible: true, exiting: false});
		});
	});

	it('アプリの終了後にタイマーを残さない', async () => {
		content.set(true);
		await wait(100);

		TestBed.resetTestingModule();

		expect(vi.getTimerCount()).toBe(0);
	});
});

import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {render, screen} from '@testing-library/angular';
import {vi} from 'vitest';
import {environment} from '../environments/environment';
import {stubOsColorScheme} from '../test-support/color-scheme';
import {elapse, useFakeTimeouts} from '../test-support/timers';
import {AppComponent} from './app.component';
import {LoadingService} from './services/loading.service';

/** 読み込み表示が出た状態で、サイトの枠を描画する */
async function renderWhileLoading() {
	useFakeTimeouts();
	const {container} = await render(AppComponent);
	const content = signal(true);
	TestBed.runInInjectionContext(() => TestBed.inject(LoadingService).track(content));
	await elapse(200);

	return {container, content};
}

suite('読み込み中の表示', () => {
	beforeEach(() => {
		stubOsColorScheme();
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	test('アニメーションだけを見せ、状態は支援技術へ伝える', async () => {
		const {container} = await renderWhileLoading();

		const status = screen.getByRole('status', {name: 'ページを読み込み中'});
		expect(status.textContent?.trim()).toBe('');

		const image = container.querySelector('picture img')!;
		expect(image.getAttribute('src')).toBe(`${environment.cmsUrl}/uploads/loading_2c53045083.gif`);
		expect(image.getAttribute('alt')).toBe('');
	});

	test('動きを減らす設定では、静止画を使う', async () => {
		const {container} = await renderWhileLoading();

		const source = container.querySelector('picture source')!;
		expect(source.getAttribute('media')).toBe('(prefers-reduced-motion: reduce)');
		expect(source.getAttribute('srcset')).toBe('/assets/site_logo.svg');
	});

	test('画像を読み込めなくても、読み込み中であることは示し続ける', async () => {
		const {container} = await renderWhileLoading();

		container.querySelector('picture img')!.dispatchEvent(new Event('error'));
		await elapse(1);

		expect(container.querySelector('picture')).toBeNull();
		expect(container.querySelector('.loading-fallback')).toBeTruthy();
		expect(screen.getByRole('status', {name: 'ページを読み込み中'})).toBeTruthy();
	});

	test('読み込みが終わると、操作を妨げずに消える', async () => {
		const {container, content} = await renderWhileLoading();
		const themeButton = screen.getByRole('button', {name: 'ライトモードとダークモードを切り替えます'});
		themeButton.focus();

		content.set(false);
		await elapse(1);
		expect(screen.queryByRole('status')).toBeNull();
		expect(container.querySelector('picture')).toBeTruthy();

		await elapse(1_000);
		await elapse(1_000);
		expect(container.querySelector('picture')).toBeNull();
		expect(document.activeElement).toBe(themeButton);
	});
});

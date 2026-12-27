import {TestBed} from '@angular/core/testing';
import {render, screen} from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import {stubClipboard} from '../test-support/clipboard';
import {AppComponent} from './app.component';
import {ShareComponent} from './components/share/share.component';
import {NotificationService} from './services/notification.service';

const closeButton = () => screen.queryByRole('button', {name: '通知を閉じる'});
const copyButton = () => screen.getByRole('button', {name: 'このページのURLをコピーします'});

async function renderCopyButton() {
	await render(
		`<app-root /> <app-share [share]="{text: '記事', url: 'https://example.test/', copyMsg: 'コピーしました'}" />`,
		{
			imports: [AppComponent, ShareComponent],
		},
	);
}

describe('コピーの完了を伝える通知', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it('サイトを開いた直後は表示しない', async () => {
		await render(AppComponent);

		expect(closeButton()).toBeNull();
	});

	it.each(['{Enter}', ' '])('キーボードの「%s」でコピーすると、フォーカスを動かさずに表示する', async key => {
		await renderCopyButton();
		stubClipboard();
		copyButton().focus();

		await userEvent.keyboard(key);

		expect(screen.getByText('コピーしました')).toBeTruthy();
		expect(document.activeElement).toBe(copyButton());
	});

	it('コピーに失敗したときは表示しない', async () => {
		await renderCopyButton();
		const copy = stubClipboard().mockReturnValue(false);

		await userEvent.click(copyButton());

		expect(copy).toHaveBeenCalledOnce();
		expect(closeButton()).toBeNull();
	});

	it('閉じるボタンで消せる', async () => {
		await renderCopyButton();
		stubClipboard();
		await userEvent.click(copyButton());

		await userEvent.click(closeButton()!);

		expect(closeButton()).toBeNull();
	});

	it('操作しなくても、時間が来れば画面から消える', async () => {
		await render(AppComponent);
		vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});

		TestBed.inject(NotificationService).show('コピーしました');
		// NOTE: 表示と消去の描画は、状態が変わった次の1ミリ秒で行われる
		await vi.advanceTimersByTimeAsync(1);
		expect(screen.getByText('コピーしました')).toBeTruthy();

		await vi.advanceTimersByTimeAsync(3_000);
		expect(closeButton()).toBeNull();
	});
});

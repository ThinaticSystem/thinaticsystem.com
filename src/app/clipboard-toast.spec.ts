import {TestBed} from '@angular/core/testing';
import {render, screen} from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import {stubClipboard} from '../test-support/clipboard';
import {stubOsColorScheme} from '../test-support/color-scheme';
import {elapse, useFakeTimeouts} from '../test-support/timers';
import {AppComponent} from './app.component';
import {ShareComponent} from './components/share/share.component';
import {NotificationService} from './services/notification.service';

const closeButton = () => screen.queryByRole('button', {name: '通知を閉じる'});
const copyButton = () => screen.getByRole('button', {name: 'このページのURLをコピーします'});

async function renderCopyButton() {
	await render('<app-root/> <app-share [share]="share"/>', {
		imports: [AppComponent, ShareComponent],
		componentProperties: {
			share: {text: '記事', url: 'https://example.test/', copyMsg: 'コピーしました'},
		},
	});
}

suite('コピーの結果を伝える通知', () => {
	beforeEach(() => {
		stubOsColorScheme();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	test('サイトを開いた直後は表示しない', async () => {
		await render(AppComponent);

		expect(closeButton()).toBeNull();
	});

	test.each(['{Enter}', ' '])('キーボードの「%s」でコピーすると、フォーカスを動かさずに表示する', async key => {
		await renderCopyButton();
		stubClipboard();
		copyButton().focus();

		await userEvent.keyboard(key);

		expect(await screen.findByText('コピーしました')).toBeTruthy();
		expect(document.activeElement).toBe(copyButton());
	});

	test('コピーに失敗したときは、できなかったことを表示する', async () => {
		await renderCopyButton();
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const copy = stubClipboard().mockRejectedValue(new DOMException('許可されていない', 'NotAllowedError'));

		await userEvent.click(copyButton());

		expect(copy).toHaveBeenCalledOnce();
		expect(await screen.findByText('コピーできませんでした')).toBeTruthy();
		expect(screen.queryByText('コピーしました')).toBeNull();
	});

	test('閉じるボタンで消せる', async () => {
		await renderCopyButton();
		stubClipboard();
		await userEvent.click(copyButton());

		await userEvent.click(closeButton()!);

		expect(closeButton()).toBeNull();
	});

	test('操作しなくても、時間が来れば画面から消える', async () => {
		await render(AppComponent);
		useFakeTimeouts();

		TestBed.inject(NotificationService).show('コピーしました');
		await elapse(0);
		expect(screen.getByText('コピーしました')).toBeTruthy();

		await elapse(3_000);
		expect(closeButton()).toBeNull();
	});
});

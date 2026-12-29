import {vi} from 'vitest';
import {NotificationService} from './notification.service';

suite('NotificationService', () => {
	let notification: NotificationService;

	beforeEach(() => {
		vi.useFakeTimers();
		notification = new NotificationService();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	test('最初は何も表示しない', () => {
		expect(notification.message()).toBeNull();
	});

	test('渡された文言を3秒間表示する', () => {
		notification.show('記事のリンクをコピーしました');

		vi.advanceTimersByTime(2_999);
		expect(notification.message()).toBe('記事のリンクをコピーしました');

		vi.advanceTimersByTime(1);
		expect(notification.message()).toBeNull();
	});

	test('文言を省略すると、コピーの完了を伝える', () => {
		notification.show();

		expect(notification.message()).toBe('コピーしました！');
	});

	test('種類を省略すると成功、指定すると失敗として表示する', () => {
		notification.show('コピーしました');
		expect(notification.type()).toBe('success');

		notification.show('コピーできませんでした', 'failure');
		expect(notification.type()).toBe('failure');

		notification.close();
		expect(notification.type()).toBeNull();
	});

	test('閉じると、3秒を待たずに消える', () => {
		notification.show();
		notification.close();

		expect(notification.message()).toBeNull();
		expect(vi.getTimerCount()).toBe(0);
	});
});

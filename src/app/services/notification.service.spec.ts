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

	test.each([
		{name: '種類を省略する', args: ['コピーしました'], expected: 'success'},
		{name: '成功を指定する', args: ['コピーしました', 'success'], expected: 'success'},
		{name: '失敗を指定する', args: ['コピーできませんでした', 'failure'], expected: 'failure'},
	] satisfies readonly {
		name: string;
		args: Parameters<NotificationService['show']>;
		expected: ReturnType<NotificationService['type']>;
	}[])('$nameと、種類は$expectedになる', ({args, expected}) => {
		notification.show(...args);

		expect(notification.type()).toBe(expected);
	});

	test('閉じると、3秒を待たずに消える', () => {
		notification.show();
		notification.close();

		expect(notification.message()).toBeNull();
		expect(notification.type()).toBeNull();
		expect(vi.getTimerCount()).toBe(0);
	});
});

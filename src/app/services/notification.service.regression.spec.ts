import {vi} from 'vitest';
import {NotificationService} from './notification.service';

describe('NotificationServiceの回帰テスト', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('前の通知の期限が来ても、後から出した通知は消えない', () => {
		const notification = new NotificationService();
		notification.show('1件目');
		vi.advanceTimersByTime(2_999);

		notification.show('2件目');
		vi.advanceTimersByTime(2_999);
		expect(notification.message()).toBe('2件目');

		vi.advanceTimersByTime(1);
		expect(notification.message()).toBeNull();
	});
});

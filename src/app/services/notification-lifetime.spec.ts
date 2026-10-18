import {TestBed} from '@angular/core/testing';
import {NotificationService} from './notification.service';
import {vi} from 'vitest';
describe('NotificationService Given a fresh service with fake timers', () => {
	let service: NotificationService;
	beforeEach(() => {
		vi.useFakeTimers();
		service = new NotificationService();
	});
	afterEach(() => {
		vi.clearAllTimers();
		vi.useRealTimers();
	});
	it('When blank and omitted messages replace content Then one timer and the default message remain', () => {
		service.show('first');
		service.show('');
		service.show(undefined);
		expect(service.message).toBe('コピーしました！');
		expect(vi.getTimerCount()).toBe(1);
		vi.advanceTimersByTime(3000);
		expect(service.showNotification).toBe(false);
	});
	it('When the injector destroys the service Then its timer is released', async () => {
		const {TestBed} = await import('@angular/core/testing');
		TestBed.configureTestingModule({});
		const owned = TestBed.inject(NotificationService);
		owned.show('owned');
		TestBed.resetTestingModule();
		expect(vi.getTimerCount()).toBe(0);
		expect(owned.showNotification).toBe(false);
	});
});

// NOTE: Direct repeated destroy calls are idempotence probes, separate from Angular's normal single DI teardown.
describe('Notification timer ownership after disposal', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	it('has no timer before show and repeated disposal cannot create one', () => {
		const service = TestBed.inject(NotificationService);
		expect(vi.getTimerCount()).toBe(0);
		service.ngOnDestroy();
		service.ngOnDestroy();
		expect(vi.getTimerCount()).toBe(0);
		expect(service.showNotification).toBe(false);
	});

	it('releases an active timer and ignores a later show command', () => {
		const service = TestBed.inject(NotificationService);
		service.show('before disposal');
		expect(vi.getTimerCount()).toBe(1);
		service.ngOnDestroy();
		expect(vi.getTimerCount()).toBe(0);
		service.show('after disposal');
		expect(vi.getTimerCount()).toBe(0);
		expect(service.showNotification).toBe(false);
		vi.advanceTimersByTime(3_000);
		expect(service.showNotification).toBe(false);
	});
});

import {TestBed} from '@angular/core/testing';
import {vi} from 'vitest';

/**
 * 時計を、テストから進められるものに替える
 * @remarks Angularの描画まで止めないよう、`setTimeout`だけを替える
 */
export function useFakeTimeouts(): void {
	vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});
}

/** 時計を進め、その間に起きた状態の変化を画面へ反映する */
export async function elapse(durationInMs: number): Promise<void> {
	TestBed.tick();
	await vi.advanceTimersByTimeAsync(durationInMs);
	TestBed.tick();
}

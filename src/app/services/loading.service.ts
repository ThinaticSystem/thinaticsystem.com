import {computed, DestroyRef, effect, inject, Injectable, signal} from '@angular/core';
import type {Signal} from '@angular/core';
import {Router} from '@angular/router';

type Feedback = 'hidden' | 'entering' | 'visible' | 'exiting';

/**
 * 画面遷移と本文の取得を1つの読み込み中としてまとめ、表示の出し入れを決める
 *
 * @remarks
 * すぐ終わる読み込みではちらつかないよう、少し待ってから表示し、一度出したらしばらく残す
 */
@Injectable({providedIn: 'root'})
export class LoadingService {
	readonly #router = inject(Router);
	readonly #contents = signal<readonly Signal<boolean>[]>([]);
	readonly #feedback = signal<Feedback>('hidden');

	readonly loading = computed(() => {
		const isNavigating = this.#router.currentNavigation() !== null;

		return isNavigating || this.#contents().some(pending => pending());
	});
	readonly feedbackVisible = computed(() => this.#feedback() !== 'hidden');
	readonly feedbackExiting = computed(() => this.#feedback() === 'exiting');

	constructor() {
		effect(onCleanup => {
			const transition = this.#nextFeedback();
			if (transition === null) return;

			const timer = setTimeout(() => this.#feedback.set(transition.to), transition.afterInMs);
			onCleanup(() => clearTimeout(timer));
		});
	}

	/**
	 * 画面の本文が揃うまでを、読み込み中に含める
	 * @remarks コンポーネントの初期化中に呼ぶ。そのコンポーネントが破棄されると対象から外れる
	 */
	track(pending: Signal<boolean>): void {
		this.#contents.update(contents => [...contents, pending]);
		inject(DestroyRef).onDestroy(() => {
			this.#contents.update(contents => contents.filter(content => content !== pending));
		});
	}

	#nextFeedback(): {readonly to: Feedback; readonly afterInMs: number} | null {
		switch (this.#feedback()) {
			case 'hidden':
				return this.loading() ? {to: 'entering', afterInMs: 200} : null;
			case 'entering':
				return {to: 'visible', afterInMs: 240};
			case 'visible':
				return this.loading() ? null : {to: 'exiting', afterInMs: 0};
			case 'exiting':
				// NOTE: 180ミリ秒は、loading-feedback.scssの消えるアニメーションに合わせている
				return this.loading() ? {to: 'visible', afterInMs: 0} : {to: 'hidden', afterInMs: 180};
		}
	}
}

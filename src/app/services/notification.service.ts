import {computed, Service, signal} from '@angular/core';

type NotificationType = 'success' | 'failure';

/** 画面右上に、短い通知を1件だけ表示する */
@Service()
export class NotificationService {
	readonly #current = signal<{readonly message: string; readonly type: NotificationType} | null>(null);
	#timer: ReturnType<typeof setTimeout> | null = null;

	/** 表示中の文言。表示していないときは`null` */
	readonly message = computed(() => this.#current()?.message ?? null);
	/** 表示中の通知の種類。表示していないときは`null` */
	readonly type = computed(() => this.#current()?.type ?? null);

	/** 表示中の通知を置き換え、3秒後に消す */
	show(message = 'コピーしました！', type: NotificationType = 'success'): void {
		this.close();
		this.#current.set({message, type});
		this.#timer = setTimeout(() => this.close(), 3_000);
	}

	close(): void {
		if (this.#timer !== null) {
			clearTimeout(this.#timer);
			this.#timer = null;
		}

		this.#current.set(null);
	}
}

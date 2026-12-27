import {Injectable, signal} from '@angular/core';

/** 画面右上に、短い通知を1件だけ表示する */
@Injectable({providedIn: 'root'})
export class NotificationService {
	readonly #message = signal<string | null>(null);
	#timer: ReturnType<typeof setTimeout> | null = null;

	/** 表示中の文言。表示していないときは`null` */
	readonly message = this.#message.asReadonly();

	/** 表示中の通知を置き換え、3秒後に消す */
	show(message = 'コピーしました！'): void {
		this.close();
		this.#message.set(message);
		this.#timer = setTimeout(() => this.close(), 3_000);
	}

	close(): void {
		if (this.#timer !== null) {
			clearTimeout(this.#timer);
			this.#timer = null;
		}

		this.#message.set(null);
	}
}

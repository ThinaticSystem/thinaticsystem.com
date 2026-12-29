import {inject, Service} from '@angular/core';
import {NotificationService} from './notification.service';

@Service()
export class ClipboardService {
	readonly #notification = inject(NotificationService);

	/** 文字列をコピーし、できたかどうかを通知で伝える */
	async copy(text: string, message?: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			this.#notification.show('コピーできませんでした', 'failure');
			return;
		}

		this.#notification.show(message);
	}
}

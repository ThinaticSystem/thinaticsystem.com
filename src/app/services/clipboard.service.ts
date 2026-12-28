import {inject, Service} from '@angular/core';
import {NotificationService} from './notification.service';

@Service()
export class ClipboardService {
	readonly #notification = inject(NotificationService);

	/**
	 * 文字列をコピーし、終わったら通知で伝える
	 * @remarks ブラウザーに許可されなかったときは、何も表示しない
	 */
	async copy(text: string, message?: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			return;
		}

		this.#notification.show(message);
	}
}

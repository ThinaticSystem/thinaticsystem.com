import {Component, computed, inject, input} from '@angular/core';
import {ClipboardService} from '../../services/clipboard.service';
import {tweetUrl} from '../../shared/tweet-url';

interface Share {
	readonly text: string;
	readonly url: string;
	readonly copyMsg?: string;
}

@Component({
	selector: 'app-share',
	templateUrl: './share.component.html',
})
export class ShareComponent {
	readonly #clipboard = inject(ClipboardService);
	readonly share = input.required<Share>();
	protected readonly tweetUrl = computed(() => tweetUrl({text: `${this.share().text}\n`, url: this.share().url}));

	protected copy(): void {
		const {text, url, copyMsg} = this.share();

		void this.#clipboard.copy(`${text}\n${url}`, copyMsg);
	}
}

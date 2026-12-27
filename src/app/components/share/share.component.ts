import {Component, computed, inject, input} from '@angular/core';
import {ClipboardModule} from 'ngx-clipboard';
import {NotificationService} from '../../services/notification.service';

interface Share {
	readonly text: string;
	readonly url: string;
	readonly copyMsg?: string;
}

@Component({
	selector: 'app-share',
	templateUrl: './share.component.html',
	imports: [ClipboardModule],
})
export class ShareComponent {
	readonly notification = inject(NotificationService);
	readonly share = input.required<Share>();
	readonly tweetUrl = computed(() => {
		const {text, url} = this.share();

		return `https://twitter.com/intent/tweet?${new URLSearchParams({text: `${text}\n`, url})}`;
	});
}

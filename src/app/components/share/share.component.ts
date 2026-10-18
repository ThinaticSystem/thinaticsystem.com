import {Component, Input, ChangeDetectionStrategy} from '@angular/core';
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
	styleUrls: ['./share.component.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	imports: [ClipboardModule],
})
export class ShareComponent {
	@Input() share!: Share;

	get tweetUrl(): string {
		return (
			'https://twitter.com/intent/tweet?' + new URLSearchParams({text: this.share.text + '\n', url: this.share.url})
		);
	}

	constructor(public readonly Notification: NotificationService) {}
}

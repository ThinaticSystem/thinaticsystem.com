import {NgTemplateOutlet} from '@angular/common';
import {httpResource} from '@angular/common/http';
import {Component, computed, inject, linkedSignal, signal} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {ClipboardModule} from 'ngx-clipboard';
import {environment} from '../../environments/environment';
import {LoadingService} from '../services/loading.service';
import {NotificationService} from '../services/notification.service';
import {descendingBy} from '../shared/descending-by';
import {tweetUrl} from '../shared/tweet-url';
import {DEBOBI_ENDPOINT, parseDebobi} from './debobi-api';
import {notificationLink} from './notification-link';

interface Notice {
	readonly id: number;
	readonly title: string;
	readonly url: string;
	readonly published_at: string;
}

interface Patron {
	readonly data: {
		readonly attributes: {
			readonly full_name: string;
			readonly lifetime_support_cents: number;
			readonly patron_status?: string | null;
		};
	};
}

@Component({
	selector: 'app-index',
	templateUrl: './index.component.html',
	styleUrl: './index.component.scss',
	imports: [ClipboardModule, NgTemplateOutlet, RouterLink],
})
export default class IndexComponent {
	readonly #router = inject(Router);
	readonly notification = inject(NotificationService);
	readonly url = location.href;

	readonly noticesResponse = httpResource<readonly Notice[]>(() => `${environment.cmsUrl}/notifications`);
	readonly notices = computed(() => {
		if (!this.noticesResponse.hasValue()) return [];

		return descendingBy(this.noticesResponse.value(), notice => notice.published_at).map(({id, title, url}) => {
			const link = notificationLink(url, location.origin);

			return {
				id,
				title,
				link: link.type === 'internal' ? {...link, tree: this.#router.parseUrl(link.url)} : link,
			};
		});
	});

	readonly #patronsResponse = httpResource<readonly Patron[]>(() => environment.patronsUrl);
	readonly patrons = computed(() => {
		if (!this.#patronsResponse.hasValue()) return [];
		const patrons = this.#patronsResponse
			.value()
			.map(patron => patron.data.attributes)
			.filter(({patron_status}) => patron_status === 'active_patron' || patron_status === 'former_patron');

		return descendingBy(patrons, patron => patron.lifetime_support_cents);
	});

	readonly debobiEndpoint = DEBOBI_ENDPOINT;
	readonly #generation = signal(0);
	readonly generated = httpResource(
		() => {
			this.#generation();

			return {url: DEBOBI_ENDPOINT, timeout: 10_000};
		},
		{parse: parseDebobi},
	);

	/** 最後に生成できた文字列。作り直しに失敗しても、前の結果を残す */
	readonly debobi = linkedSignal<string | null, string | null>({
		source: () => (this.generated.hasValue() ? this.generated.value() : null),
		computation: (generated, previous) => generated ?? previous?.value ?? null,
	});
	readonly debobiShareUrl = computed(() =>
		tweetUrl({
			text: `「${this.debobi()}」\n`,
			url: `${this.url}\n`,
			hashtags: 'しなちくシステム無料ガチャ',
		}),
	);

	constructor() {
		inject(LoadingService).track(this.noticesResponse.isLoading);
	}

	/** 生成中に呼ぶと、前の通信を取り消して作り直す */
	generateDebobi(): void {
		this.#generation.update(count => count + 1);
	}
}

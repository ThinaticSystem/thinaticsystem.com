import {HttpClient} from '@angular/common/http';
import {Component, DestroyRef, inject, signal, computed, ChangeDetectionStrategy} from '@angular/core';
import type {OnInit} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {NgTemplateOutlet} from '@angular/common';
import {Title} from '@angular/platform-browser';
import {Router, RouterLink} from '@angular/router';
import type {UrlTree} from '@angular/router';
import {ClipboardModule} from 'ngx-clipboard';
import {NgPipesModule} from 'ngx-pipes';
import {defer, finalize, map, Subject, switchMap, tap} from 'rxjs';
import {DEBOBI_ENDPOINT, requestDebobi} from './debobi-api';
import {notificationLink} from './notification-link';
import {environment} from 'src/environments/environment';
import {LoadingService} from '../services/loading.service';
import {NotificationService} from '../services/notification.service';

export interface Notifications {
	readonly title: string;
	readonly url: string;
	readonly published_at: string;
	readonly link:
		| {readonly type: 'internal'; readonly tree: UrlTree}
		| {readonly type: 'external'; readonly url: string}
		| {readonly type: 'unlinked'};
}

export interface Patrons {
	readonly data: {readonly attributes: Attributes};
}

export interface Attributes {
	readonly full_name: string;
	readonly lifetime_support_cents: number;
	readonly patron_status?: string | null;
}

@Component({
	selector: 'app-index',
	templateUrl: './index.component.html',
	styleUrls: ['./index.component.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	imports: [ClipboardModule, NgPipesModule, RouterLink, NgTemplateOutlet],
})
export default class IndexComponent implements OnInit {
	readonly debobiEndpoint = DEBOBI_ENDPOINT;
	readonly #destroyRef = inject(DestroyRef);
	readonly #router = inject(Router);
	readonly #generate = new Subject<void>();
	readonly #debobiState = signal<string | null>(null);
	readonly debobi = this.#debobiState.asReadonly();
	readonly #debobiPendingState = signal(false);
	readonly debobiPending = this.#debobiPendingState.asReadonly();
	readonly #debobiErrorState = signal(false);
	readonly debobiError = this.#debobiErrorState.asReadonly();
	readonly debobiShareUrl = computed(() =>
		this.debobi() === null
			? null
			: 'https://twitter.com/intent/tweet?' +
				new URLSearchParams({
					text: '「' + this.debobi() + '」\n',
					url: this.url + '\n',
					hashtags: 'しなちくシステム無料ガチャ',
				}),
	);

	readonly #notificationsState = signal<readonly Notifications[] | null>(null);
	readonly notifications = this.#notificationsState.asReadonly();
	readonly #notificationsErrorState = signal(false);
	readonly notificationsError = this.#notificationsErrorState.asReadonly();
	readonly url = location.href;
	readonly origin = location.origin;

	readonly #patronsState = signal<readonly Patrons[] | null>(null);
	readonly patrons = this.#patronsState.asReadonly();

	constructor(
		private readonly httpClient: HttpClient,
		private readonly titleService: Title,
		public readonly loadingService: LoadingService,
		public readonly notification: NotificationService,
	) {}

	ngOnInit(): void {
		const finishLoading = this.loadingService.beginContentLoad();
		this.titleService.setTitle('しなちくシステム');
		this.#generate
			.pipe(
				// NOTE: Previous request finalizes before the next pending owner starts.
				switchMap(() =>
					defer(() => {
						this.#debobiPendingState.set(true);
						this.#debobiErrorState.set(false);
						return requestDebobi(this.httpClient).pipe(finalize(() => this.#debobiPendingState.set(false)));
					}),
				),
				takeUntilDestroyed(this.#destroyRef),
			)
			.subscribe(result => {
				if (result.type === 'success') this.#debobiState.set(result.value);
				else this.#debobiErrorState.set(true);
			});
		this.genDebobi();

		this.httpClient
			.get<readonly Omit<Notifications, 'link'>[]>(`${environment.cmsUrl}/notifications`)
			.pipe(
				map(data =>
					data.map(each => {
						const link = notificationLink(each.url, this.origin);
						return {
							...each,
							link:
								link.type === 'internal' ? {type: 'internal' as const, tree: this.#router.parseUrl(link.url)} : link,
						};
					}),
				),
				tap(urlReplacedNotifications => {
					this.#notificationsState.set(urlReplacedNotifications);
				}),
				takeUntilDestroyed(this.#destroyRef),
				finalize(finishLoading),
			)
			.subscribe({error: () => this.#notificationsErrorState.set(true)});

		this.httpClient
			.get<readonly Patrons[]>(environment.patronsUrl)
			.pipe(
				map(data =>
					data.filter(patron =>
						['active_patron', 'former_patron'].includes(patron.data.attributes.patron_status ?? ''),
					),
				),
				tap(activePatron => {
					this.#patronsState.set(activePatron);
				}),
				takeUntilDestroyed(this.#destroyRef),
			)
			.subscribe();
	}

	genDebobi(): void {
		this.#generate.next();
	}
}

import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, DestroyRef, inject, OnInit, signal, ChangeDetectionStrategy} from '@angular/core';
import {DomSanitizer, Title} from '@angular/platform-browser';
import {ActivatedRoute, Router} from '@angular/router';
import {ClipboardService} from 'ngx-clipboard';
import {MarkdownPipe} from 'ngx-markdown';
import {finalize, tap} from 'rxjs';
import {ShareComponent} from 'src/app/components/share/share.component';
import {MediaEmbedComponent} from '../embed/media-embed.component';
import {environment} from '../../../environments/environment';
import {Discography} from '../../interfaces/discography';
import {LoadingService} from '../../services/loading.service';
import {NotificationService} from '../../services/notification.service';

@Component({
	selector: 'app-detail',
	templateUrl: './detail.component.html',
	styleUrls: ['./detail.component.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	imports: [CommonModule, MediaEmbedComponent, ShareComponent, MarkdownPipe],
})
export default class DetailComponent implements OnInit {
	readonly #destroyRef = inject(DestroyRef);

	readonly #discographyState = signal<Discography | null>(null);
	readonly discography = this.#discographyState.asReadonly();
	readonly environment = environment;
	readonly url = location.href;
	id?: string | null;

	constructor(
		private readonly titleService: Title,
		private readonly route: ActivatedRoute,
		private readonly httpClient: HttpClient,
		private readonly sanitizer: DomSanitizer,
		private readonly router: Router,
		private readonly clipboard: ClipboardService,
		public readonly loadingService: LoadingService,
		public readonly Notification: NotificationService,
	) {}

	ngOnInit(): void {
		const finishLoading = this.loadingService.beginContentLoad();
		// 仮タイトル設定
		this.titleService.setTitle('Discography | しなちくシステム');
		// URLからIDを取得
		this.id = this.route.snapshot.paramMap.get('id');

		// IDからDiscographyを取得
		this.httpClient
			.get<Discography>(`${environment.cmsUrl}/discographies/${this.id}`)
			.pipe(
				tap(data => {
					this.#discographyState.set(data);
					// タイトル設定
					this.titleService.setTitle(`${data.title} | しなちくシステム`);
				}),
				takeUntilDestroyed(this.#destroyRef),
				finalize(finishLoading),
			)
			.subscribe({
				error: error => {
					console.error(error);
					// 詳細情報が存在しない場合はDiscography一覧にリダイレクト
					this.router.navigate(['/discography']);
				},
			});
	}
}

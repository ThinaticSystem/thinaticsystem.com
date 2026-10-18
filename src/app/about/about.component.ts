import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {HttpClient} from '@angular/common/http';
import {Component, DestroyRef, inject, OnInit, signal, ChangeDetectionStrategy} from '@angular/core';
import {Title} from '@angular/platform-browser';
import {MarkdownComponent} from 'ngx-markdown';
import {finalize, tap} from 'rxjs';
import {environment} from '../../environments/environment';
import {LoadingService} from '../services/loading.service';

export interface About {
	readonly id: number;
	readonly title: string;
	readonly body: string;
	readonly published_at: string;
	readonly created_at: string;
	readonly updated_at: string;
}

@Component({
	selector: 'app-about',
	templateUrl: './about.component.html',
	styleUrls: ['./about.component.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	imports: [MarkdownComponent],
})
export default class AboutComponent implements OnInit {
	readonly #destroyRef = inject(DestroyRef);

	readonly #errorState = signal(false);
	readonly error = this.#errorState.asReadonly();
	readonly #titleState = signal('');
	readonly title = this.#titleState.asReadonly();
	readonly #bodyState = signal('');
	readonly body = this.#bodyState.asReadonly();

	constructor(
		private readonly titleService: Title,
		private readonly httpClient: HttpClient,
		public readonly loadingService: LoadingService,
	) {}

	ngOnInit(): void {
		const finishLoading = this.loadingService.beginContentLoad();
		this.titleService.setTitle('しなちくシステムについて | しなちくシステム');

		this.httpClient
			.get<About>(`${environment.cmsUrl}/about`)
			.pipe(
				tap(data => {
					this.#titleState.set(data.title);
					this.#bodyState.set(data.body);
				}),
				takeUntilDestroyed(this.#destroyRef),
				finalize(finishLoading),
			)
			.subscribe({error: () => this.#errorState.set(true)});
	}
}

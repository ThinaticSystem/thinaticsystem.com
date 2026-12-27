import {AsyncPipe, DatePipe} from '@angular/common';
import {HttpErrorResponse, httpResource} from '@angular/common/http';
import {Component, computed, effect, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {Title} from '@angular/platform-browser';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {MarkdownPipe} from 'ngx-markdown';
import {map} from 'rxjs';
import {environment} from '../../../environments/environment';
import {ShareComponent} from '../../components/share/share.component';
import type {Blog} from '../../interfaces/blog';
import {LoadingService} from '../../services/loading.service';

@Component({
	selector: 'app-article',
	templateUrl: './article.component.html',
	styleUrl: './article.component.scss',
	imports: [AsyncPipe, DatePipe, RouterLink, ShareComponent, MarkdownPipe],
})
export default class ArticleComponent {
	readonly environment = environment;

	readonly #id = toSignal(
		inject(ActivatedRoute).paramMap.pipe(map(params => encodeURIComponent(params.get('id') ?? ''))),
		{requireSync: true},
	);
	readonly url = computed(() => new URL(`/blog/article/${this.#id()}`, location.origin).href);

	readonly article = httpResource<Blog>(() => `${environment.cmsUrl}/blogs/${this.#id()}`);
	readonly #missing = computed(() => {
		const error = this.article.error();

		return error instanceof HttpErrorResponse && error.status === 404;
	});
	readonly failed = computed(() => this.article.status() === 'error' && !this.#missing());

	constructor() {
		inject(LoadingService).track(this.article.isLoading);

		const title = inject(Title);
		effect(() => {
			const subject = this.article.hasValue() ? this.article.value().title : 'ブログ';
			title.setTitle(`${subject} | しなちくシステム`);
		});

		const router = inject(Router);
		effect(() => {
			if (this.#missing()) void router.navigate(['/404']);
		});
	}
}

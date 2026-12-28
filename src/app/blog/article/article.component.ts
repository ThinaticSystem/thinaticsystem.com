import {AsyncPipe, DatePipe} from '@angular/common';
import {HttpErrorResponse, httpResource} from '@angular/common/http';
import {Component, computed, effect, inject, input} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {MarkdownPipe} from 'ngx-markdown';
import {environment} from '../../../environments/environment';
import {ShareComponent} from '../../components/share/share.component';
import {TagLinksComponent} from '../../components/tag-links/tag-links.component';
import type {Blog} from '../../interfaces/blog';
import {siteMarkdown} from '../../providers/markdown/options';
import {LoadingService} from '../../services/loading.service';
import {syncPageTitle} from '../../shared/page-title';

@Component({
	selector: 'app-article',
	templateUrl: './article.component.html',
	styleUrl: './article.component.scss',
	providers: [siteMarkdown],
	imports: [AsyncPipe, DatePipe, RouterLink, ShareComponent, TagLinksComponent, MarkdownPipe],
})
export default class ArticleComponent {
	readonly id = input.required<string>();

	protected readonly environment = environment;
	readonly #path = computed(() => encodeURIComponent(this.id()));
	protected readonly url = computed(() => new URL(`/blog/article/${this.#path()}`, location.origin).href);

	protected readonly article = httpResource<Blog>(() => `${environment.cmsUrl}/blogs/${this.#path()}`);
	readonly #missing = computed(() => {
		const error = this.article.error();

		return error instanceof HttpErrorResponse && error.status === 404;
	});
	protected readonly failed = computed(() => this.article.status() === 'error' && !this.#missing());

	constructor() {
		inject(LoadingService).track(this.article.isLoading);

		syncPageTitle(() => (this.article.hasValue() ? this.article.value().title : 'ブログ'));

		const router = inject(Router);
		effect(() => {
			if (this.#missing()) void router.navigate(['/404']);
		});
	}
}

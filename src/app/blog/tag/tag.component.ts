import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {HttpClient} from '@angular/common/http';
import {Component, DestroyRef, inject, signal, ChangeDetectionStrategy} from '@angular/core';
import type {OnDestroy, OnInit} from '@angular/core';
import {Title} from '@angular/platform-browser';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {NgxPaginationModule} from 'ngx-pagination';
import {NgPipesModule} from 'ngx-pipes';
import {combineLatest, finalize, Subscription} from 'rxjs';
import {BlogCardComponent} from 'src/app/components/blog-card/blog-card.component';
import {environment} from '../../../environments/environment';
import type {Blog} from '../../interfaces/blog';
import {LoadingService} from '../../services/loading.service';
import {NavigateService} from '../../services/navigate.service';
import {readBlogPage} from '../index/page';

@Component({
	selector: 'app-index',
	templateUrl: './tag.component.html',
	styleUrls: ['./tag.component.scss'],
	changeDetection: ChangeDetectionStrategy.Eager,
	imports: [NgPipesModule, BlogCardComponent, NgxPaginationModule, RouterLink],
})
export default class TagComponent implements OnInit, OnDestroy {
	readonly #destroyRef = inject(DestroyRef);
	readonly #route = inject(ActivatedRoute);
	readonly #router = inject(Router);
	readonly #http = inject(HttpClient);
	readonly #title = inject(Title);
	readonly #navigate = inject(NavigateService);
	readonly #loading = inject(LoadingService);
	#request: Subscription | null = null;
	#destroyed = false;
	readonly #blogsState = signal<readonly Blog[] | null>(null);
	readonly blogs = this.#blogsState.asReadonly();
	readonly #errorState = signal(false);
	readonly error = this.#errorState.asReadonly();
	readonly #tagState = signal<string | null>(null);
	readonly tag = this.#tagState.asReadonly();
	readonly #pageState = signal(1);
	readonly page = this.#pageState.asReadonly();

	ngOnInit(): void {
		combineLatest([this.#route.paramMap, this.#route.queryParamMap])
			.pipe(takeUntilDestroyed(this.#destroyRef))
			.subscribe(([params, query]) => {
				const state = readBlogPage(query.get('page'));
				this.#pageState.set(state.page);
				if (state.invalid) this.changePage(1, true);
				const tag = params.get('tag');
				if (tag === this.tag()) return;
				this.#tagState.set(tag);
				this.loadTag();
			});
		if (this.tag() === null) this.#navigate.go('/blog');
	}

	/** Query-only history reuses the loaded tag data; a new tag cancels the outgoing owner. */
	loadTag(): void {
		if (this.#destroyed) return;
		this.#request?.unsubscribe();
		this.#blogsState.set(null);
		this.#errorState.set(false);
		const tag = this.tag();
		if (tag === null) return;
		this.#title.setTitle(`${tag} | ブログ | しなちくシステム`);
		this.#loading.loading = true;
		this.#request = this.#http
			.get<readonly Blog[]>(`${environment.cmsUrl}/blogs`)
			.pipe(
				takeUntilDestroyed(this.#destroyRef),
				finalize(() => {
					if (!this.#destroyed) this.#loading.loading = false;
				}),
			)
			.subscribe({
				next: articles =>
					this.#blogsState.set(
						articles.filter(article => article.blogTags?.some(entry => entry?.tag === tag) ?? false),
					),
				error: () => this.#errorState.set(true),
			});
	}

	changePage(page: number, replaceUrl = false): void {
		if (this.#destroyed || readBlogPage(String(page)).invalid) return;
		// NOTE: the router owns history; rejection remains an actionable local failure.
		void this.#router
			.navigate([], {
				relativeTo: this.#route,
				queryParams: {page: page === 1 ? null : page},
				queryParamsHandling: 'merge',
				preserveFragment: true,
				replaceUrl,
			})
			.catch(() => this.#errorState.set(true));
	}

	ngOnDestroy(): void {
		this.#destroyed = true;
		this.#request?.unsubscribe();
	}
}

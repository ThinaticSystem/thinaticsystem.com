import {httpResource} from '@angular/common/http';
import {Component, computed, inject, input} from '@angular/core';
import {RouterLink} from '@angular/router';
import {environment} from '../../../environments/environment';
import {BlogCardComponent} from '../../components/blog-card/blog-card.component';
import type {Blog} from '../../interfaces/blog';
import {LoadingService} from '../../services/loading.service';
import {descendingBy} from '../../shared/descending-by';
import {syncPageTitle} from '../../shared/page-title';
import {ARTICLES_PER_PAGE, injectPage} from '../page';
import {PaginationComponent} from '../pagination/pagination.component';

@Component({
	selector: 'app-tag',
	templateUrl: './tag.component.html',
	imports: [BlogCardComponent, PaginationComponent, RouterLink],
})
export default class TagComponent {
	readonly tag = input.required<string>();

	protected readonly page = injectPage();

	protected readonly allArticles = httpResource<readonly Blog[]>(() => `${environment.cmsUrl}/blogs`);
	protected readonly articles = computed(() => {
		if (!this.allArticles.hasValue()) return null;
		const tagged = this.allArticles
			.value()
			.filter(article => article.blogTags?.some(entry => entry?.tag === this.tag()));

		return descendingBy(tagged, article => article.created_at);
	});
	protected readonly articlesOnPage = computed(() =>
		(this.articles() ?? []).slice(ARTICLES_PER_PAGE * (this.page() - 1), ARTICLES_PER_PAGE * this.page()),
	);
	protected readonly lastPage = computed(() => Math.ceil((this.articles() ?? []).length / ARTICLES_PER_PAGE));

	constructor() {
		inject(LoadingService).track(this.allArticles.isLoading);
		syncPageTitle(() => `${this.tag()} | ブログ`);
	}
}

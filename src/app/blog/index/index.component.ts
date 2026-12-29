import {httpResource} from '@angular/common/http';
import {Component, computed, inject} from '@angular/core';
import {RouterLink} from '@angular/router';
import {environment} from '../../../environments/environment';
import {BlogCardComponent} from '../../components/blog-card/blog-card.component';
import type {Blog} from '../../interfaces/blog';
import {LoadingService} from '../../services/loading.service';
import {ARTICLES_PER_PAGE, injectPage} from '../page';
import {PaginationComponent} from '../pagination/pagination.component';

@Component({
	selector: 'app-index',
	templateUrl: './index.component.html',
	styleUrl: '../../content-actions.css',
	imports: [BlogCardComponent, PaginationComponent, RouterLink],
})
export default class IndexComponent {
	protected readonly page = injectPage();

	protected readonly articles = httpResource<readonly Blog[]>(() => {
		const start = ARTICLES_PER_PAGE * (this.page() - 1);

		return `${environment.cmsUrl}/blogs?_sort=published_at:desc&_limit=${ARTICLES_PER_PAGE}&_start=${start}`;
	});
	protected readonly articleCount = httpResource<number>(() => `${environment.cmsUrl}/blogs/count`);
	/** 件数が分かるまでは、今のページを最後とみなす */
	protected readonly lastPage = computed(() =>
		this.articleCount.hasValue() ? Math.ceil(this.articleCount.value() / ARTICLES_PER_PAGE) : this.page(),
	);

	constructor() {
		inject(LoadingService).track(this.articles.isLoading);
	}
}

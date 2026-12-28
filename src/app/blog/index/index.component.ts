import {httpResource} from '@angular/common/http';
import {Component, inject} from '@angular/core';
import {RouterLink} from '@angular/router';
import {NgxPaginationModule} from 'ngx-pagination';
import {environment} from '../../../environments/environment';
import {BlogCardComponent} from '../../components/blog-card/blog-card.component';
import type {Blog} from '../../interfaces/blog';
import {LoadingService} from '../../services/loading.service';
import {ARTICLES_PER_PAGE, injectPage} from '../page';

@Component({
	selector: 'app-index',
	templateUrl: './index.component.html',
	styleUrl: '../../content-actions.css',
	imports: [BlogCardComponent, NgxPaginationModule, RouterLink],
})
export default class IndexComponent {
	protected readonly page = injectPage();
	protected readonly articlesPerPage = ARTICLES_PER_PAGE;

	protected readonly articles = httpResource<readonly Blog[]>(() => {
		const start = ARTICLES_PER_PAGE * (this.page.current() - 1);

		return `${environment.cmsUrl}/blogs?_sort=published_at:desc&_limit=${ARTICLES_PER_PAGE}&_start=${start}`;
	});
	protected readonly articleCount = httpResource<number>(() => `${environment.cmsUrl}/blogs/count`);

	constructor() {
		inject(LoadingService).track(this.articles.isLoading);
	}
}

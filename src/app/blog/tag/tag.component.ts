import {Component, computed, inject, input} from '@angular/core';
import {rxResource} from '@angular/core/rxjs-interop';
import {RouterLink} from '@angular/router';
import {BlogCardComponent} from '../../components/blog-card/blog-card.component';
import {LoadingService} from '../../services/loading.service';
import {descendingBy} from '../../shared/descending-by';
import {syncPageTitle} from '../../shared/page-title';
import {injectPage} from '../page';
import {itemsOnPage, lastPageOf} from '../pagination/page-range';
import {PaginationComponent} from '../pagination/pagination.component';
import {AllArticlesService} from './all-articles.service';

@Component({
	selector: 'app-tag',
	templateUrl: './tag.component.html',
	imports: [BlogCardComponent, PaginationComponent, RouterLink],
})
export default class TagComponent {
	readonly #allArticlesService = inject(AllArticlesService);

	readonly tag = input.required<string>();

	protected readonly page = injectPage();

	protected readonly allArticles = rxResource({stream: () => this.#allArticlesService.load()});
	protected readonly articles = computed(() => {
		if (!this.allArticles.hasValue()) return null;
		const tagged = this.allArticles
			.value()
			.filter(article => article.blogTags?.some(entry => entry?.tag === this.tag()));

		return descendingBy(tagged, article => article.created_at);
	});
	protected readonly articlesOnPage = computed(() => itemsOnPage(this.articles() ?? [], this.page()));
	protected readonly lastPage = computed(() => lastPageOf(this.articles()?.length ?? 0));

	constructor() {
		inject(LoadingService).track(this.allArticles.isLoading);
		syncPageTitle(() => `${this.tag()} | ブログ`);
	}
}

import {httpResource} from '@angular/common/http';
import {Component, computed, effect, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {Title} from '@angular/platform-browser';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {NgxPaginationModule} from 'ngx-pagination';
import {map} from 'rxjs';
import {environment} from '../../../environments/environment';
import {BlogCardComponent} from '../../components/blog-card/blog-card.component';
import type {Blog} from '../../interfaces/blog';
import {LoadingService} from '../../services/loading.service';
import {descendingBy} from '../../shared/descending-by';
import {ARTICLES_PER_PAGE, injectPage} from '../index/page';

@Component({
	selector: 'app-tag',
	templateUrl: './tag.component.html',
	imports: [BlogCardComponent, NgxPaginationModule, RouterLink],
})
export default class TagComponent {
	readonly page = injectPage();
	readonly articlesPerPage = ARTICLES_PER_PAGE;
	readonly tag = toSignal(inject(ActivatedRoute).paramMap.pipe(map(params => params.get('tag'))), {requireSync: true});

	readonly allArticles = httpResource<readonly Blog[]>(() => `${environment.cmsUrl}/blogs`);
	readonly articles = computed(() => {
		if (!this.allArticles.hasValue()) return null;
		const tagged = this.allArticles
			.value()
			.filter(article => article.blogTags?.some(entry => entry?.tag === this.tag()));

		return descendingBy(tagged, article => article.created_at);
	});

	constructor() {
		inject(LoadingService).track(this.allArticles.isLoading);

		const title = inject(Title);
		effect(() => title.setTitle(`${this.tag()} | ブログ | しなちくシステム`));
	}
}

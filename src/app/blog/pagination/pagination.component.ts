import {Component, computed, input} from '@angular/core';
import {RouterLink} from '@angular/router';
import {pageLinks} from './page-links';

/** 今のURLの`page`だけを変えるリンクで、ページを切り替える */
@Component({
	selector: 'app-pagination',
	templateUrl: './pagination.component.html',
	styleUrl: './pagination.component.css',
	imports: [RouterLink],
})
export class PaginationComponent {
	readonly current = input.required<number>();
	readonly last = input.required<number>();

	protected readonly links = computed(() => pageLinks(this.current(), this.last()));
	protected readonly previous = computed(() => (this.current() > 1 ? Math.min(this.current() - 1, this.last()) : null));
	protected readonly next = computed(() => (this.current() < this.last() ? this.current() + 1 : null));

	/** 先頭のページは、`page`のないURLにする */
	protected queryParams(page: number): {readonly page: number | null} {
		return {page: page === 1 ? null : page};
	}
}

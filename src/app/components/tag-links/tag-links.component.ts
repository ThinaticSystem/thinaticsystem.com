import {Component, input} from '@angular/core';
import {RouterLink} from '@angular/router';
import type {Blog} from '../../interfaces/blog';

/** 記事のタグから、同じタグの記事一覧へのリンクを並べる。上下の余白は、置く側が決める */
@Component({
	selector: 'app-tag-links',
	host: {class: 'flex flex-wrap gap-x-2 gap-y-1.5 min-w-0 max-w-full'},
	template: `
		@for (tag of tags(); track tag?.id) {
			@if (tag?.tag?.trim() && tag?.tag; as name) {
				<a [routerLink]="['/blog/tag', name]">{{ name }}</a>
			}
		}
	`,
	styles: `
		@reference '../../../styles.css';

		a {
			/* NOTE: 記事のカードでは、カード全体を覆うリンクより手前に置く */
			@apply relative z-1;
			@apply inline-flex items-center min-w-0 max-w-full px-3 py-0.5 rounded-full;
			@apply text-sm font-medium bg-eclair-100 text-gray-900;
			overflow-wrap: anywhere;
		}
	`,
	imports: [RouterLink],
})
export class TagLinksComponent {
	readonly tags = input.required<Blog['blogTags']>();
}

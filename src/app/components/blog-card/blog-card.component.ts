import {DatePipe} from '@angular/common';
import {Component, computed, input} from '@angular/core';
import {RouterLink} from '@angular/router';
import {environment} from '../../../environments/environment';
import type {Blog} from '../../interfaces/blog';
import {TagLinksComponent} from '../tag-links/tag-links.component';

@Component({
	selector: 'app-blog-card',
	templateUrl: './blog-card.component.html',
	styleUrl: './blog-card.component.scss',
	imports: [DatePipe, RouterLink, TagLinksComponent],
})
export class BlogCardComponent {
	readonly article = input.required<Blog>();

	/** 元の画像は数MBになることがあるので、縮小した画像も候補に入れ、表示する幅に合うものをブラウザーに選ばせる */
	protected readonly eyecatch = computed(() => {
		const image = this.article().eyecatch;
		if (!image) return {src: `${environment.cmsUrl}/uploads/small_noimage_f16114bd25.png`, srcset: ''};

		const candidates = [...Object.values(image.formats ?? {}), image];
		return {
			src: environment.cmsUrl + image.url,
			srcset: candidates.map(({url, width}) => `${environment.cmsUrl}${url} ${width}w`).join(', '),
		};
	});
}

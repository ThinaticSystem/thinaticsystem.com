import {AsyncPipe, DatePipe} from '@angular/common';
import {httpResource} from '@angular/common/http';
import {Component, effect, inject, input} from '@angular/core';
import {Router} from '@angular/router';
import {MarkdownPipe} from 'ngx-markdown';
import {environment} from '../../../environments/environment';
import {ShareComponent} from '../../components/share/share.component';
import type {Discography} from '../../interfaces/discography';
import {siteMarkdown} from '../../providers/markdown/options';
import {LoadingService} from '../../services/loading.service';
import {syncPageTitle} from '../../shared/page-title';
import {MediaEmbedComponent} from '../embed/media-embed.component';

@Component({
	selector: 'app-detail',
	templateUrl: './detail.component.html',
	styleUrl: './detail.component.scss',
	providers: [siteMarkdown],
	imports: [AsyncPipe, DatePipe, MarkdownPipe, MediaEmbedComponent, ShareComponent],
})
export default class DetailComponent {
	readonly id = input.required<string>();

	protected readonly environment = environment;
	protected readonly url = location.href;

	protected readonly discography = httpResource<Discography>(() => `${environment.cmsUrl}/discographies/${this.id()}`);

	constructor() {
		inject(LoadingService).track(this.discography.isLoading);
		syncPageTitle(() => (this.discography.hasValue() ? this.discography.value().title : 'Discography'));

		// 詳細情報が存在しない場合はDiscography一覧にリダイレクト
		const router = inject(Router);
		effect(() => {
			const error = this.discography.error();
			if (error === undefined) return;

			console.error(error);
			void router.navigate(['/discography']);
		});
	}
}

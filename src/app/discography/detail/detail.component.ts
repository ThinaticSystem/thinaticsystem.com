import {AsyncPipe, DatePipe} from '@angular/common';
import {httpResource} from '@angular/common/http';
import {Component, effect, inject} from '@angular/core';
import {Title} from '@angular/platform-browser';
import {ActivatedRoute, Router} from '@angular/router';
import {MarkdownPipe} from 'ngx-markdown';
import {environment} from '../../../environments/environment';
import {ShareComponent} from '../../components/share/share.component';
import type {Discography} from '../../interfaces/discography';
import {LoadingService} from '../../services/loading.service';
import {MediaEmbedComponent} from '../embed/media-embed.component';

@Component({
	selector: 'app-detail',
	templateUrl: './detail.component.html',
	styleUrl: './detail.component.scss',
	imports: [AsyncPipe, DatePipe, MarkdownPipe, MediaEmbedComponent, ShareComponent],
})
export default class DetailComponent {
	readonly environment = environment;
	readonly url = location.href;

	readonly #id = inject(ActivatedRoute).snapshot.paramMap.get('id');
	readonly discography = httpResource<Discography>(() => `${environment.cmsUrl}/discographies/${this.#id}`);

	constructor() {
		inject(LoadingService).track(this.discography.isLoading);

		const title = inject(Title);
		effect(() => {
			const subject = this.discography.hasValue() ? this.discography.value().title : 'Discography';
			title.setTitle(`${subject} | しなちくシステム`);
		});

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

import {DatePipe} from '@angular/common';
import {httpResource} from '@angular/common/http';
import {Component, computed, inject, linkedSignal} from '@angular/core';
import {RouterLink} from '@angular/router';
import {environment} from '../../environments/environment';
import type {CmsImage} from '../interfaces/cms-image';
import type {Discography} from '../interfaces/discography';
import {LoadingService} from '../services/loading.service';
import {descendingBy} from '../shared/descending-by';

@Component({
	selector: 'app-discography',
	templateUrl: './discography.component.html',
	styleUrl: './discography.component.scss',
	imports: [DatePipe, RouterLink],
})
export default class DiscographyComponent {
	protected readonly environment = environment;

	protected readonly response = httpResource<readonly Discography[]>(() => `${environment.cmsUrl}/discographies`);
	protected readonly releases = computed(() => {
		if (!this.response.hasValue()) return [];

		return descendingBy(this.response.value(), release => release.release);
	});

	readonly #settledArtworks = linkedSignal<readonly Discography[], ReadonlySet<Discography>>({
		source: this.releases,
		computation: () => new Set(),
	});

	constructor() {
		// NOTE: ジャケット画像が並びきるまで、読み込み中の表示を続ける
		const pending = computed(() => this.response.isLoading() || this.#settledArtworks().size < this.releases().length);
		inject(LoadingService).track(pending);
	}

	protected artworkUrl(artwork: CmsImage | null): string {
		if (artwork === null) return '/uploads/noimage_f16114bd25.png';

		return (artwork.formats?.small ?? artwork).url;
	}

	/** 読み込めなかった画像も、揃ったものとして数える */
	protected artworkSettled(release: Discography): void {
		this.#settledArtworks.update(settled => new Set(settled).add(release));
	}
}

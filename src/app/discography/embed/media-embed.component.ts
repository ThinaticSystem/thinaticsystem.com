import {afterNextRender, Component, computed, DestroyRef, ElementRef, inject, input, signal} from '@angular/core';
import {DomSanitizer} from '@angular/platform-browser';
import {readEmbedHtml} from './embed-html';

@Component({
	selector: 'app-media-embed',
	template: `
		@let player = admission();
		@if (player.type === 'media') {
			@switch (player.media.provider) {
				@case ('soundcloud') {
					<iframe
						[src]="player.src"
						[title]="title() ? title() + ' — SoundCloud' : 'SoundCloudで試聴'"
						[height]="player.media.height"
						sandbox="allow-scripts allow-same-origin"
						allow="autoplay"
						loading="lazy"
						referrerpolicy="strict-origin-when-cross-origin"
					></iframe>
				}
				@case ('spotify') {
					<iframe
						[src]="player.src"
						[title]="title() ? title() + ' — Spotify' : 'Spotifyで試聴'"
						[height]="player.media.height"
						sandbox="allow-scripts allow-same-origin"
						allow="autoplay; encrypted-media"
						loading="lazy"
						referrerpolicy="strict-origin-when-cross-origin"
					></iframe>
				}
				@case ('youtube') {
					@if ((widthInPixels() ?? 0) >= 200) {
						<iframe
							[src]="player.src"
							[title]="title() ? title() + ' — YouTube' : 'YouTubeで試聴'"
							class="video"
							sandbox="allow-scripts allow-same-origin"
							allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
							allowfullscreen
							loading="lazy"
							referrerpolicy="strict-origin-when-cross-origin"
						></iframe>
					} @else {
						<a [href]="player.media.watchUrl" target="_blank" rel="noopener noreferrer">YouTubeで開く</a>
					}
				}
				@default never(player.media);
			}
		} @else if (player.type === 'blocked') {
			<p role="status">この試聴プレイヤーは表示できません</p>
		}
	`,
	styles: `
		:host {
			display: block;
		}

		iframe {
			display: block;
			width: 100%;
			border: 0;
			/* NOTE: 埋め込み先と配色が違うと、透明な部分が塗りつぶされる */
			color-scheme: light;
		}

		.video {
			aspect-ratio: 16 / 9;
			min-height: 200px;
		}
	`,
})
export class MediaEmbedComponent {
	readonly html = input<unknown>(null);
	readonly title = input<string | null>(null);
	readonly #sanitizer = inject(DomSanitizer);
	readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);
	readonly #destroy = inject(DestroyRef);
	protected readonly widthInPixels = signal<number | null>(null);

	constructor() {
		afterNextRender(() => {
			// NOTE: 隠すだけだと、操作できない音声が残る。幅が足りなければプレーヤーごと外す
			const observer = new ResizeObserver(entries => {
				const entry = entries[0];
				if (entry && !this.#destroy.destroyed) this.widthInPixels.set(entry.contentRect.width);
			});
			observer.observe(this.#host.nativeElement);
			this.#destroy.onDestroy(() => observer.disconnect());
		});
	}

	protected readonly admission = computed(() => {
		const parsed = readEmbedHtml(this.html());
		if (parsed.type !== 'media') return parsed;
		// NOTE: readEmbedHtmlが許可し、組み直したURLだけを信頼する
		return {...parsed, src: this.#sanitizer.bypassSecurityTrustResourceUrl(parsed.media.src)};
	});
}

import {loadingArtwork} from './loading-artwork';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {CommonModule} from '@angular/common';
import {Component, DestroyRef, inject, OnInit, ChangeDetectionStrategy, signal} from '@angular/core';
import {ActivatedRoute, RouterLink, RouterOutlet} from '@angular/router';
import {NgClickOutsideDelayOutsideDirective} from 'ng-click-outside2';
import {ClipboardService} from 'ngx-clipboard';
import {filter, map} from 'rxjs';
import {environment} from '../environments/environment';
import {LoadingService} from './services/loading.service';
import {NavigateService} from './services/navigate.service';
import {NotificationService} from './services/notification.service';

@Component({
	selector: 'app-root',
	templateUrl: './app.component.html',
	styleUrls: ['./app.component.scss'],
	// COMPAT: Eager retains pre-v22 Default semantics; async state still requires notification.
	changeDetection: ChangeDetectionStrategy.Eager,
	imports: [CommonModule, RouterLink, RouterOutlet, NgClickOutsideDelayOutsideDirective],
})
export class AppComponent implements OnInit {
	readonly #destroyRef = inject(DestroyRef);

	// Footerコピーライト表示用西暦取得
	readonly year = new Date().getFullYear();
	readonly environment = environment;
	readonly loadingArtwork = loadingArtwork;
	readonly #loadingArtworkFailed = signal(false);
	readonly loadingArtworkFailed = this.#loadingArtworkFailed.asReadonly();

	// テーマ切り替え
	darkMode = false;
	inboundMode = false;

	// モバイルメニュー開閉用
	openMenu = false;

	// Navbar用リンク一覧
	readonly headerLinks = [
		{
			name: 'Home',
			url: '/',
		},
		{
			name: 'About',
			url: '/about',
		},
		{
			name: 'Blog',
			url: '/blog',
		},
		{
			name: 'Discography',
			url: '/discography',
		},
		{
			name: 'Vocabulary',
			url: '/glossary',
		},
	] as const;

	// Footerリンク一覧
	readonly footerLinks = [
		{
			name: 'ActivityPub',
			url: 'https://honi.club/@ThinaticSystem',
		},
		{
			name: 'SoundCloud',
			url: 'https://soundcloud.com/thinaticsystem',
		},
		{
			name: 'Discord',
			url: 'https://discord.com/users/260449322183819264',
		},
		{
			name: 'Twitter',
			url: 'https://twitter.com/ThinaticSystem',
		},
		{
			name: 'Instagram',
			url: 'https://www.instagram.com/thinaticsystem/',
		},
		{
			name: 'Patreon',
			url: 'https://www.patreon.com/ThinaticSystem',
		},
		{
			name: 'エサをやる',
			url: 'http://amzn.asia/d8Q1ib7',
		},
	] as const;

	constructor(
		private readonly route: ActivatedRoute,
		private readonly _clipboardService: ClipboardService,
		public readonly loadingService: LoadingService,
		public readonly navigate: NavigateService,
		public readonly notification: NotificationService,
	) {}

	ngOnInit(): void {
		if (
			localStorage.getItem('theme') === 'dark' ||
			(!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches)
		) {
			document.documentElement.classList.add('dark');
			this.darkMode = true;
		}
		if (localStorage.getItem('isInboundMode') === 'true') {
			this.inboundMode = true;
		}

		this.route.queryParamMap
			.pipe(
				filter(map => map.has('inbound')),
				map(map => map.get('inbound')!),
				takeUntilDestroyed(this.#destroyRef),
			)
			.subscribe(paramValue => {
				switch (paramValue) {
					case '1':
						localStorage.setItem('isInboundMode', 'true');
						this.inboundMode = true;
						break;
					case '0':
						localStorage.setItem('isInboundMode', 'false');
						this.inboundMode = false;
						break;
				}
			});
	}

	loadingArtworkDidFail(): void {
		this.#loadingArtworkFailed.set(true);
	}

	toggleTheme(): void {
		if (document.documentElement.classList.contains('dark')) {
			document.documentElement.classList.remove('dark');
			localStorage.setItem('theme', 'light');
			this.darkMode = false;
		} else {
			document.documentElement.classList.add('dark');
			localStorage.setItem('theme', 'dark');
			this.darkMode = true;
		}
	}

	share(): void {
		this._clipboardService.copy(document.title + '\n' + location.href);
		alert('コピーしました');
	}
}

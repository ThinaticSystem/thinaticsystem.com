import {Component, effect, inject, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute, RouterLink, RouterOutlet} from '@angular/router';
import {NgClickOutsideDelayOutsideDirective} from 'ng-click-outside2';
import {SiteLogoComponent} from './components/site-logo/site-logo.component';
import {loadingArtwork} from './loading-artwork';
import {LoadingService} from './services/loading.service';
import {NotificationService} from './services/notification.service';

@Component({
	selector: 'app-root',
	templateUrl: './app.component.html',
	styleUrl: './app.component.scss',
	imports: [RouterLink, RouterOutlet, SiteLogoComponent, NgClickOutsideDelayOutsideDirective],
})
export class AppComponent {
	readonly loadingService = inject(LoadingService);
	readonly notification = inject(NotificationService);

	// Footerコピーライト表示用西暦取得
	readonly year = new Date().getFullYear();
	readonly loadingArtwork = loadingArtwork;
	readonly loadingArtworkFailed = signal(false);

	// テーマ切り替え
	readonly darkMode = signal(prefersDark());
	readonly inboundMode = signal(localStorage.getItem('isInboundMode') === 'true');

	// モバイルメニュー開閉用
	readonly openMenu = signal(false);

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

	constructor() {
		effect(() => document.documentElement.classList.toggle('dark', this.darkMode()));

		inject(ActivatedRoute)
			.queryParamMap.pipe(takeUntilDestroyed())
			.subscribe(params => {
				const inbound = params.get('inbound');
				if (inbound !== '1' && inbound !== '0') return;

				this.inboundMode.set(inbound === '1');
				localStorage.setItem('isInboundMode', String(inbound === '1'));
			});
	}

	toggleTheme(): void {
		this.darkMode.update(dark => !dark);
		localStorage.setItem('theme', this.darkMode() ? 'dark' : 'light');
	}
}

/** 利用者が選んだテーマを優先し、未選択ならOSの設定に従う */
function prefersDark(): boolean {
	const theme = localStorage.getItem('theme');

	return theme === null ? matchMedia('(prefers-color-scheme: dark)').matches : theme === 'dark';
}

import {Component, effect, inject, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {fromEvent} from 'rxjs';
import {SiteLogoComponent} from './components/site-logo/site-logo.component';
import {loadingArtwork} from './loading-artwork';
import {LoadingService} from './services/loading.service';
import {NotificationService} from './services/notification.service';

@Component({
	selector: 'app-root',
	templateUrl: './app.component.html',
	styleUrls: ['./loading-feedback.css', './app.component.css'],
	imports: [RouterLink, RouterLinkActive, RouterOutlet, SiteLogoComponent],
})
export class AppComponent {
	protected readonly loadingService = inject(LoadingService);
	protected readonly notification = inject(NotificationService);

	// Footerコピーライト表示用西暦取得
	protected readonly year = new Date().getFullYear();
	protected readonly loadingArtwork = loadingArtwork;
	protected readonly loadingArtworkFailed = signal(false);

	// テーマ切り替え。最初のテーマは、描画の前にindex.htmlで決めている
	readonly #osDarkMode = matchMedia('(prefers-color-scheme: dark)');
	protected readonly darkMode = signal(document.documentElement.classList.contains('dark'));
	protected readonly inboundMode = signal(localStorage.getItem('isInboundMode') === 'true');

	// Navbar用リンク一覧
	protected readonly headerLinks = [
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
	protected readonly footerLinks = [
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

		fromEvent(this.#osDarkMode, 'change')
			.pipe(takeUntilDestroyed())
			.subscribe(() => {
				if (localStorage.getItem('theme') === null) this.darkMode.set(this.#osDarkMode.matches);
			});

		inject(ActivatedRoute)
			.queryParamMap.pipe(takeUntilDestroyed())
			.subscribe(params => {
				const inbound = params.get('inbound');
				if (inbound !== '1' && inbound !== '0') return;

				this.inboundMode.set(inbound === '1');
				localStorage.setItem('isInboundMode', String(inbound === '1'));
			});
	}

	/** テーマを切り替える。OSと同じ側に戻したら保存を消し、またOSの設定に合わせて変わるようにする */
	protected toggleTheme(): void {
		this.darkMode.update(dark => !dark);

		if (this.darkMode() === this.#osDarkMode.matches) localStorage.removeItem('theme');
		else localStorage.setItem('theme', this.darkMode() ? 'dark' : 'light');
	}
}

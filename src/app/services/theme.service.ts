import {effect, Service, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {fromEvent} from 'rxjs';

const STORAGE_KEY = 'theme';

/**
 * サイトの配色を、ライトとダークで切り替える
 *
 * @remarks
 * OSと違う側を選んだときだけ保存し、選んでいない間はOSの設定に合わせる
 */
@Service()
export class ThemeService {
	readonly #osDarkMode = matchMedia('(prefers-color-scheme: dark)');
	// NOTE: 最初のテーマは、描画の前にindex.htmlで決めている
	readonly #darkMode = signal(document.documentElement.classList.contains('dark'));

	readonly darkMode = this.#darkMode.asReadonly();

	constructor() {
		effect(() => document.documentElement.classList.toggle('dark', this.#darkMode()));

		fromEvent(this.#osDarkMode, 'change')
			.pipe(takeUntilDestroyed())
			.subscribe(() => {
				if (localStorage.getItem(STORAGE_KEY) === null) this.#darkMode.set(this.#osDarkMode.matches);
			});
	}

	/** テーマを切り替える。OSと同じ側に戻したら保存を消し、またOSの設定に合わせて変わるようにする */
	toggle(): void {
		this.#darkMode.update(dark => !dark);

		if (this.#darkMode() === this.#osDarkMode.matches) localStorage.removeItem(STORAGE_KEY);
		else localStorage.setItem(STORAGE_KEY, this.#darkMode() ? 'dark' : 'light');
	}
}

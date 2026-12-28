import {effect, inject} from '@angular/core';
import {Title} from '@angular/platform-browser';

/**
 * 取得した内容に合わせて、サイト名を付けた題名を保つ
 * @param subject 題名を返す。中で読んだsignalが変わると、題名も変わる
 * @remarks コンポーネントの初期化中に呼ぶ。内容によらない題名は、ルートの`title`に書く
 */
export function syncPageTitle(subject: () => string): void {
	const title = inject(Title);
	effect(() => title.setTitle(`${subject()} | しなちくシステム`));
}

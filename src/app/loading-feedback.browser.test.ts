import type {Locator} from 'playwright';
import {styleOf, useSite} from '../test-support/browser';
import type {OpenOptions} from '../test-support/browser';
import {json} from '../test-support/public-api';
import type {ApiResponse} from '../test-support/public-api';

const notifications = 'https://cms.thinaticsystem.com/notifications';
const loadingImage = 'https://cms.thinaticsystem.com/uploads/loading_2c53045083.gif';

suite('読み込み表示', () => {
	const site = useSite();

	/** トップページのお知らせを待たせて、読み込み表示が出た状態にする */
	async function openLoading(responses: OpenOptions['responses'] = {}) {
		const notice = Promise.withResolvers<ApiResponse>();
		const page = await site.open('/', {
			reducedMotion: 'no-preference',
			responses: {[notifications]: notice.promise, ...responses},
		});
		const status = page.getByRole('status', {name: 'ページを読み込み中'});
		await status.waitFor();

		return {
			page,
			status,
			finish: () => notice.resolve(json([])),
		};
	}

	/** アニメーションを指定の時刻で止めて、画面の端からの距離、大きさ、向きを調べる */
	const stopAt = (status: Locator, timeInMs: number) =>
		status.evaluate((element, timeInMs) => {
			for (const animation of element.getAnimations()) {
				animation.pause();
				animation.currentTime = timeInMs;
			}

			const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
			// NOTE: スクロールバーの幅は環境で変わるので、除いた範囲の端から測る
			const {clientWidth, clientHeight} = document.documentElement;
			return {
				left: Math.round(left),
				right: Math.round(clientWidth - right),
				top: Math.round(top),
				bottom: Math.round(clientHeight - bottom),
				width: Math.round(width),
				height: Math.round(height),
				heading: parseFloat(getComputedStyle(element.firstElementChild!).rotate) || 0,
			};
		}, timeInMs);

	const imageSource = (status: Locator) =>
		status.locator('img').evaluate((image: HTMLImageElement) => image.currentSrc);

	suite('画面の縁を回る動き', () => {
		interface Corner {
			readonly name: string;
			readonly timeInMs: number;
			readonly edges: Readonly<Partial<Record<'left' | 'right' | 'top' | 'bottom', number>>>;
			readonly heading: number;
		}

		test.each([
			{name: '左下', timeInMs: 0, edges: {left: 16, bottom: 16}, heading: 0},
			{name: '右下', timeInMs: 16_000, edges: {right: 16, bottom: 16}, heading: -90},
			{name: '右上', timeInMs: 32_000, edges: {right: 16, top: 16}, heading: -180},
			{name: '左上', timeInMs: 48_000, edges: {left: 16, top: 16}, heading: -270},
			{name: '1周した左下', timeInMs: 64_000, edges: {left: 16, bottom: 16}, heading: 0},
		] satisfies readonly Corner[])('角で向きを変える: $name', async ({timeInMs, edges, heading}) => {
			const {status} = await openLoading();

			expect(await stopAt(status, timeInMs)).toMatchObject({...edges, width: 48, height: 48, heading});
		});

		test('角を曲がるまでは、同じ向きを保つ', async () => {
			const {status} = await openLoading();

			expect(await stopAt(status, 8_000)).toMatchObject({heading: 0});
			expect(await stopAt(status, 15_999)).toMatchObject({heading: 0});
			expect(await stopAt(status, 24_000)).toMatchObject({heading: -90});
			expect(await stopAt(status, 63_999)).toMatchObject({heading: -270});
		});

		test('動きを減らす設定では、その場で静止画を見せる', async () => {
			const {page, status} = await openLoading();
			await expect.poll(() => imageSource(status)).toBe(loadingImage);

			await page.emulateMedia({reducedMotion: 'reduce'});
			await expect.poll(() => imageSource(status)).toMatch(/\/assets\/site_logo\.svg$/);

			expect(await status.evaluate(element => element.getAnimations().length)).toBe(0);
			expect(await styleOf(status, ['transform'])).toEqual({transform: 'none'});
		});
	});

	suite('画像を読み込めないとき', () => {
		test('代わりの印を、同じ大きさで縁に沿って動かす', async () => {
			const {status} = await openLoading({[loadingImage]: {status: 503}});
			const fallback = status.locator('.loading-fallback');
			await fallback.waitFor();

			expect(await stopAt(status, 48_000)).toMatchObject({width: 48, height: 48, heading: -270});
			expect(await styleOf(fallback, ['borderStyle'])).toEqual({borderStyle: 'solid'});
			expect(await fallback.getAttribute('aria-hidden')).toBe('true');
		});

		test('途中で画像が消えても、動きを最初からやり直さない', async () => {
			const {status} = await openLoading();
			await stopAt(status, 48_000);

			await status.locator('img').evaluate(element => element.dispatchEvent(new Event('error')));
			await status.locator('.loading-fallback').waitFor();

			const times = await status.evaluate(element => element.getAnimations().map(({currentTime}) => currentTime));
			expect(times).toEqual([48_000, 48_000]);
		});
	});

	suite('読み込み中の操作', () => {
		test('表示の下にある要素も操作でき、終わってもフォーカスを奪わない', async () => {
			const {page, status, finish} = await openLoading();
			const themeButton = page.getByRole('button', {name: 'ライトモードとダークモードを切り替えます'});
			expect(await styleOf(status, ['pointerEvents'])).toEqual({pointerEvents: 'none'});

			await themeButton.focus();
			await themeButton.press('Enter');
			await expect.poll(() => themeButton.getAttribute('aria-pressed')).toBe('true');

			finish();
			await status.waitFor({state: 'detached'});
			expect(await themeButton.evaluate(element => element === document.activeElement)).toBe(true);
		});
	});
});

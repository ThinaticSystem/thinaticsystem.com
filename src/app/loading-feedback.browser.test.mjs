import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {useSite} from '../test-support/browser.mjs';
import {json} from '../test-support/fixtures.mjs';

const notifications = 'https://cms.thinaticsystem.com/notifications';
const loadingImage = 'https://cms.thinaticsystem.com/uploads/loading_2c53045083.gif';

describe('読み込み表示', () => {
	const site = useSite();

	/** トップページのお知らせを待たせて、読み込み表示が出た状態にする */
	async function openLoading({responses, ...options} = {}) {
		const notice = Promise.withResolvers();
		const page = await site.open('/', {
			reducedMotion: 'no-preference',
			responses: {[notifications]: notice.promise, ...responses},
			...options,
		});
		const status = page.getByRole('status', {name: 'ページを読み込み中'});
		await status.waitFor();

		return {
			page,
			status,
			finish: () => notice.resolve(json([])),
		};
	}

	/** アニメーションを指定の時刻で止めて、画像の位置と向きを調べる */
	const stopAt = (status, timeInMs) =>
		status.evaluate((element, timeInMs) => {
			for (const animation of element.getAnimations()) {
				animation.pause();
				animation.currentTime = timeInMs;
			}

			const {x, y, width, height} = element.getBoundingClientRect();
			return {
				x: Math.round(x),
				y: Math.round(y),
				width: Math.round(width),
				height: Math.round(height),
				heading: parseFloat(getComputedStyle(element.firstElementChild).rotate) || 0,
			};
		}, timeInMs);

	describe('画面の縁を回る動き', () => {
		for (const {corner, timeInMs, x, y, heading} of [
			{corner: '左下', timeInMs: 0, x: 16, y: 836, heading: 0},
			{corner: '右下', timeInMs: 16_000, x: 1216, y: 836, heading: -90},
			{corner: '右上', timeInMs: 32_000, x: 1216, y: 16, heading: -180},
			{corner: '左上', timeInMs: 48_000, x: 16, y: 16, heading: -270},
			{corner: '1周した左下', timeInMs: 64_000, x: 16, y: 836, heading: 0},
		]) {
			test(`${corner}の角で向きを変える`, async () => {
				const {status} = await openLoading();

				assert.deepEqual(await stopAt(status, timeInMs), {x, y, width: 48, height: 48, heading});
			});
		}

		test('角を曲がるまでは、同じ向きを保つ', async () => {
			const {status} = await openLoading();

			assert.equal((await stopAt(status, 8_000)).heading, 0);
			assert.equal((await stopAt(status, 15_999)).heading, 0);
			assert.equal((await stopAt(status, 24_000)).heading, -90);
			assert.equal((await stopAt(status, 63_999)).heading, -270);
		});

		test('動きを減らす設定では、その場で静止画を見せる', async () => {
			const {page, status} = await openLoading();
			const image = status.locator('img');
			await page.waitForFunction(
				([element, source]) => element.currentSrc === source,
				[await image.elementHandle(), loadingImage],
			);

			await page.emulateMedia({reducedMotion: 'reduce'});
			await page.waitForFunction(
				element => element.currentSrc.endsWith('/assets/site_logo.svg'),
				await image.elementHandle(),
			);

			assert.equal(await status.evaluate(element => element.getAnimations().length), 0);
			assert.equal(await status.evaluate(element => getComputedStyle(element).transform), 'none');
		});
	});

	describe('画像を読み込めないとき', () => {
		const responses = {[loadingImage]: {status: 503}};

		test('代わりの印を、同じ大きさで縁に沿って動かす', async () => {
			const {status} = await openLoading({responses});
			const fallback = status.locator('.loading-fallback');
			await fallback.waitFor();

			const {width, height, heading} = await stopAt(status, 48_000);
			assert.deepEqual({width, height, heading}, {width: 48, height: 48, heading: -270});
			assert.equal(await fallback.evaluate(element => getComputedStyle(element).borderStyle), 'solid');
			assert.equal(await fallback.getAttribute('aria-hidden'), 'true');
		});

		test('途中で画像が消えても、動きを最初からやり直さない', async () => {
			const {status} = await openLoading();
			await stopAt(status, 48_000);

			await status.locator('img').evaluate(element => element.dispatchEvent(new Event('error')));
			await status.locator('.loading-fallback').waitFor();

			assert.deepEqual(
				await status.evaluate(element => element.getAnimations().map(({currentTime}) => currentTime)),
				[48_000, 48_000],
			);
		});
	});

	describe('読み込み中の操作', () => {
		test('表示の下にある要素も操作でき、終わってもフォーカスを奪わない', async () => {
			const {page, status, finish} = await openLoading();
			const themeButton = page.getByRole('button', {name: 'ライトモードとダークモードを切り替えます'});
			assert.equal(await status.evaluate(element => getComputedStyle(element).pointerEvents), 'none');

			await themeButton.focus();
			await themeButton.press('Enter');
			await page.getByRole('button', {name: 'ライトモードとダークモードを切り替えます', pressed: true}).waitFor();

			finish();
			await status.waitFor({state: 'detached'});
			assert.equal(await themeButton.evaluate(element => element === document.activeElement), true);
		});
	});
});

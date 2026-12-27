import assert from 'node:assert/strict';
import {createReadStream, existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname, join, resolve} from 'node:path';
import {after, afterEach, before} from 'node:test';
import {chromium} from 'playwright';
import {fixtureFor} from './fixtures.mjs';

const root = resolve('dist/app/browser');
const contentTypes = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml'};

/** SPAとして配信する。ファイルのないURLにはindex.htmlを返す */
function serve(request, response) {
	// NOTE: URLが「..」を取り除くので、公開先の外には出ない
	const {pathname} = new URL(request.url, 'http://localhost');
	const asset = join(root, pathname);
	const file = extname(pathname) && existsSync(asset) ? asset : join(root, 'index.html');

	response.setHeader('content-type', contentTypes[extname(file)] ?? 'application/octet-stream');
	createReadStream(file).pipe(response);
}

/**
 * ビルドしたサイトをChromiumで開けるようにする
 *
 * 各テストの後に、用意していない通信と、ページやコンソールのエラーがなかったことも確かめる
 */
export function useSite() {
	let server;
	let browser;
	let sessions = [];

	before(async () => {
		assert.ok(existsSync(join(root, 'index.html')), '先にビルドする');

		server = createServer(serve);
		await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
		browser = await chromium.launch({
			args: ['--no-sandbox', '--disable-dev-shm-usage'],
			executablePath: process.env.BROWSER_EXECUTABLE_PATH,
		});
	});

	after(async () => {
		await browser?.close();
		server?.close();
	});

	afterEach(async () => {
		const finished = sessions;
		sessions = [];
		await Promise.all(
			finished.map(async ({context}) => {
				await context.unrouteAll({behavior: 'ignoreErrors'});
				await context.close();
			}),
		);

		for (const {unexpectedRequests, errors} of finished) {
			assert.deepEqual(unexpectedRequests, []);
			assert.deepEqual(errors, []);
		}
	});

	return {
		/**
		 * @param {string} path 開くページ
		 * @param {object} options 表示の設定と、URLごとの応答。応答にPromiseを渡すと、解決するまで待たせる
		 */
		async open(path, {theme = 'light', responses = {}, ...contextOptions} = {}) {
			const origin = `http://127.0.0.1:${server.address().port}`;
			const context = await browser.newContext({
				viewport: {width: 1280, height: 900},
				reducedMotion: 'reduce',
				timezoneId: 'Asia/Tokyo',
				storageState: {cookies: [], origins: [{origin, localStorage: [{name: 'theme', value: theme}]}]},
				...contextOptions,
			});
			const session = {context, unexpectedRequests: [], errors: []};
			sessions.push(session);

			context.on('weberror', error => session.errors.push(String(error.error())));
			context.on('console', message => {
				// NOTE: わざと失敗させた通信は、ブラウザーが必ず記録する
				if (message.type() === 'error' && !message.text().startsWith('Failed to load resource'))
					session.errors.push(message.text());
			});
			await context.route(
				url => url.origin !== origin,
				async (route, request) => {
					const response =
						(await responses[request.url()]) ?? (request.method() === 'GET' ? fixtureFor(request.url()) : null);
					if (response) return route.fulfill(response);

					session.unexpectedRequests.push(`${request.method()} ${request.url()}`);
					return route.abort();
				},
			);

			const page = await context.newPage();
			await page.goto(origin + path, {waitUntil: 'domcontentloaded'});

			return page;
		},
	};
}

/** 指定したCSSプロパティの、実際に適用されている値を調べる */
export const styleOf = (locator, properties, pseudoElement = null) =>
	locator.evaluate(
		(element, [properties, pseudoElement]) => {
			const style = getComputedStyle(element, pseudoElement);
			return Object.fromEntries(properties.map(property => [property, style[property]]));
		},
		[properties, pseudoElement],
	);

/** Tabキーだけで、目的の要素までフォーカスを移す */
export async function tabTo(page, locator) {
	for (let count = 0; count < 100; count++) {
		await page.keyboard.press('Tab');
		if (await locator.evaluate(element => element === document.activeElement)) return;
	}

	assert.fail('Tabキーで移動できない');
}

import {createReadStream, existsSync} from 'node:fs';
import {createServer} from 'node:http';
import type {RequestListener, Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {extname, join, resolve} from 'node:path';
import {chromium} from 'playwright';
import type {Browser, BrowserContext, BrowserContextOptions, Locator, Page} from 'playwright';
import {responseFor} from './public-api';
import type {ApiResponse} from './public-api';

export type Theme = 'light' | 'dark';

export interface OpenOptions extends BrowserContextOptions {
	/** サイトで選んだテーマ。`null`なら、まだ選んでいない */
	readonly theme?: Theme | null;
	/** サイトのJavaScriptファイルを読み込ませない。HTMLに直接書いたスクリプトは動く */
	readonly blocksJavaScriptFiles?: boolean;
	/** 失敗を試すときに、コンソールに出てもよいエラーの文字列 */
	readonly expectedError?: string;
	/** URLごとの応答。Promiseを渡すと、解決するまで待たせる */
	readonly responses?: Readonly<Record<string, ApiResponse | Promise<ApiResponse>>>;
}

interface Session {
	readonly context: BrowserContext;
	readonly unexpectedRequests: string[];
	readonly errors: string[];
}

const root = resolve('dist/app/browser');

const contentTypes: Readonly<Record<string, string>> = {
	'.html': 'text/html',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.svg': 'image/svg+xml',
};

/** SPAとして配信する。ファイルのないURLにはindex.htmlを返す */
const serve: RequestListener = (request, response) => {
	// NOTE: URLが「..」を取り除くので、公開先の外には出ない
	const {pathname} = new URL(request.url ?? '/', 'http://localhost');
	const asset = join(root, pathname);
	const file = extname(pathname) && existsSync(asset) ? asset : join(root, 'index.html');

	response.setHeader('content-type', contentTypes[extname(file)] ?? 'application/octet-stream');
	createReadStream(file).pipe(response);
};

/**
 * ビルドしたサイトをChromiumで開けるようにする
 *
 * 各テストの後に、用意していない通信と、ページやコンソールのエラーがなかったことも確かめる
 */
export function useSite() {
	let server: Server;
	let browser: Browser | undefined;
	let sessions: Session[] = [];

	beforeAll(async () => {
		expect(existsSync(join(root, 'index.html')), '先にビルドする').toBe(true);

		server = createServer(serve);
		await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
		browser = await chromium.launch({
			args: ['--no-sandbox', '--disable-dev-shm-usage'],
			// NOTE: Playwrightは既定でスクロールバーを隠すので、利用者の画面と同じように表示させる
			ignoreDefaultArgs: ['--hide-scrollbars'],
			executablePath: process.env['BROWSER_EXECUTABLE_PATH'],
		});
	});

	afterAll(async () => {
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

		expect(
			finished.flatMap(({unexpectedRequests}) => unexpectedRequests),
			'用意していない通信',
		).toEqual([]);
		expect(
			finished.flatMap(({errors}) => errors),
			'ページとコンソールのエラー',
		).toEqual([]);
	});

	return {
		async open(path: string, options: OpenOptions = {}): Promise<Page> {
			const {
				theme = 'light',
				blocksJavaScriptFiles = false,
				expectedError,
				responses = {},
				...contextOptions
			} = options;
			const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
			const context = await browser!.newContext({
				viewport: {width: 1280, height: 900},
				reducedMotion: 'reduce',
				timezoneId: 'Asia/Tokyo',
				storageState: {
					cookies: [],
					origins: [{origin, localStorage: theme === null ? [] : [{name: 'theme', value: theme}]}],
				},
				...contextOptions,
			});
			const session: Session = {context, unexpectedRequests: [], errors: []};
			sessions.push(session);

			context.on('weberror', error => session.errors.push(String(error.error())));
			context.on('console', message => {
				// NOTE: わざと失敗させた通信は、ブラウザーが必ず記録する
				const isFailedRequest = message.text().startsWith('Failed to load resource');
				const isExpected = expectedError !== undefined && message.text().includes(expectedError);
				if (message.type() === 'error' && !isFailedRequest && !isExpected) session.errors.push(message.text());
			});

			await context.route(
				url => url.origin !== origin,
				async (route, request) => {
					const prepared = await responses[request.url()];
					const response = prepared ?? (request.method() === 'GET' ? responseFor(request.url()) : null);
					if (response) return route.fulfill(response);

					session.unexpectedRequests.push(`${request.method()} ${request.url()}`);
					return route.abort();
				},
			);

			if (blocksJavaScriptFiles) await context.route(`${origin}/**/*.js`, route => route.abort());

			const page = await context.newPage();
			await page.goto(origin + path, {waitUntil: 'domcontentloaded'});

			return page;
		},
	};
}

type CssProperty = Extract<
	{
		[Key in keyof CSSStyleDeclaration]: CSSStyleDeclaration[Key] extends string ? Key : never;
	}[keyof CSSStyleDeclaration],
	string
>;

/** 指定したCSSプロパティの、実際に適用されている値を調べる */
export function styleOf<TProperty extends CssProperty>(
	locator: Locator,
	properties: readonly TProperty[],
	pseudoElement: string | null = null,
): Promise<Record<TProperty, string>> {
	return locator.evaluate(
		(element, {properties, pseudoElement}) => {
			const style = getComputedStyle(element, pseudoElement);

			return Object.fromEntries(properties.map(property => [property, style[property]])) as Record<TProperty, string>;
		},
		{properties, pseudoElement},
	);
}

/** 要素のCSSプロパティが、指定した値へ変わるまで待つ */
export async function waitForStyle(locator: Locator, property: CssProperty, value: string): Promise<void> {
	await expect.poll(async () => (await styleOf(locator, [property]))[property]).toBe(value);
}

/** Tabキーだけで、目的の要素までフォーカスを移す */
export async function tabTo(page: Page, locator: Locator): Promise<void> {
	for (let count = 0; count < 100; count++) {
		await page.keyboard.press('Tab');
		if (await locator.evaluate(element => element === document.activeElement)) return;
	}

	expect.fail('Tabキーで移動できない');
}

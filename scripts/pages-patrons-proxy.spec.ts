import {createServer} from 'node:http';
import type {IncomingMessage, RequestListener, Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {vi} from 'vitest';
import worker from './pages-patrons-proxy.mjs';

const PROXY_URL = 'https://preview.example/workers/patrons';

const patron = {
	data: {
		id: 'private-id',
		attributes: {
			full_name: '支援者A',
			lifetime_support_cents: 2_400,
			patron_status: 'active_patron',
			currently_entitled_amount_cents: 1_200,
		},
	},
};

const assets = {fetch: vi.fn<(request: Request) => Promise<Response>>(async () => new Response('静的なファイル'))};
const callProxy = (url = PROXY_URL, init?: RequestInit) => worker.fetch(new Request(url, init), {ASSETS: assets});

suite('支援者APIの中継', () => {
	let upstream: Server;
	let received: IncomingMessage[];
	let requestedUrls: string[];

	/** 支援者APIの代わりに、手元のサーバーが応答する */
	const respondWith = (listener: RequestListener) => {
		upstream.removeAllListeners('request');
		upstream.on('request', (request, response) => {
			received.push(request);
			listener(request, response);
		});
	};

	beforeAll(async () => {
		upstream = createServer();
		await new Promise<void>(resolve => upstream.listen(0, '127.0.0.1', resolve));
	});

	afterAll(() => {
		upstream.closeAllConnections();
		upstream.close();
	});

	beforeEach(() => {
		received = [];
		requestedUrls = [];

		const {port} = upstream.address() as AddressInfo;
		const originalFetch = globalThis.fetch;
		vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
			requestedUrls.push(url);

			return originalFetch(`http://127.0.0.1:${port}`, init);
		});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		assets.fetch.mockClear();
	});

	suite('中継するとき', () => {
		test('公開してよい項目だけを返す', async () => {
			respondWith((_, response) => response.end(JSON.stringify([patron])));

			const response = await callProxy();

			expect(response.status).toBe(200);
			expect(response.headers.get('content-type')).toMatch(/^application\/json/);
			expect(response.headers.get('cache-control')).toBe('no-store');
			expect(await response.json()).toEqual([
				{
					data: {
						attributes: {
							full_name: '支援者A',
							lifetime_support_cents: 2_400,
							patron_status: 'active_patron',
						},
					},
				},
			]);
		});

		test('受け取ったクエリやヘッダーを渡さず、決まったURLだけを呼ぶ', async () => {
			respondWith((_, response) => response.end('[]'));

			await callProxy(`${PROXY_URL}?url=https://attacker.test&token=secret`, {
				headers: {Authorization: 'Bearer secret', 'X-Extra': 'private'},
			});

			expect(requestedUrls).toEqual(['https://thinaticsystem.com/workers/patrons']);
			expect(received).toHaveLength(1);
			expect(received[0]?.headers).not.toHaveProperty('authorization');
			expect(received[0]?.headers).not.toHaveProperty('x-extra');
		});
	});

	suite('中継しないとき', () => {
		test('ほかのURLは、静的なファイルの配信に任せる', async () => {
			const response = await callProxy(`${PROXY_URL}/extra`);

			expect(await response.text()).toBe('静的なファイル');
			expect(assets.fetch.mock.lastCall?.[0].url).toBe(`${PROXY_URL}/extra`);
			expect(requestedUrls).toEqual([]);
		});

		test('GET以外は受け付けない', async () => {
			const response = await callProxy(PROXY_URL, {method: 'POST'});

			expect(response.status).toBe(405);
			expect(response.headers.get('allow')).toBe('GET');
			expect(requestedUrls).toEqual([]);
			expect(assets.fetch).not.toHaveBeenCalled();
		});
	});

	suite('支援者APIの応答に問題があるとき', () => {
		test('転送先を追わない', async () => {
			respondWith((_, response) => response.writeHead(302, {Location: '/elsewhere'}).end());

			const response = await callProxy();

			expect(response.status).toBe(502);
			expect(await response.json()).toEqual({error: 'patrons_upstream_unavailable'});
			expect(received).toHaveLength(1);
		});

		test('失敗の詳しい内容は返さない', async () => {
			respondWith((_, response) => response.writeHead(503).end('内部のエラー'));

			const response = await callProxy();

			expect(response.status).toBe(502);
			expect(await response.json()).toEqual({error: 'patrons_upstream_unavailable'});
		});

		test.each([
			['JSONでない応答', 'not-json'],
			['配列でない応答', '{"data":[]}'],
			['名前のない支援者', '[{"data":{"attributes":{}}}]'],
			['項目のない支援者', '[null]'],
			['64KBを超える応答', JSON.stringify([{...patron, padding: 'x'.repeat(64 * 1_024)}])],
		] satisfies readonly [name: string, body: string][])('%sは、返さない', async (_, body) => {
			respondWith((_, response) => response.end(body));

			const response = await callProxy();

			expect(response.status).toBe(502);
			expect(await response.json()).toEqual({error: 'patrons_upstream_invalid'});
		});

		test.each([
			['応答が始まらない', () => undefined],
			['本文が途中で止まる', (_, response) => response.write('[')],
		] satisfies readonly [name: string, listener: RequestListener][])(
			'%sときは、待つのをやめる',
			async (_, listener) => {
				const originalTimeout = AbortSignal.timeout;
				const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => originalTimeout(50));
				respondWith(listener);

				const response = await callProxy();

				expect(timeout).toHaveBeenCalledWith(8_000);
				expect(response.status).toBe(504);
				expect(await response.json()).toEqual({error: 'patrons_upstream_timeout'});
			},
		);
	});
});

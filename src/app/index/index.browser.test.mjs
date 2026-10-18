import {readEndpoint, installPageRecorder, initializeTheme} from '../../../scripts/performance/recorder.mjs';
import {endpoints} from '../../../scripts/performance/collector.mjs';
import {htmlSecurityCases} from '../../test-support/html-security-cases.mjs';
import assert from 'node:assert/strict';
import {test, before, after} from 'node:test';
import {createServer} from 'node:http';
import {readFileSync, existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {resolve, extname, join} from 'node:path';
import {chromium} from 'playwright';
import {fixtureFor} from '../../../scripts/performance/fixtures.mjs';

const endpoint = 'https://api.thinaticsystem.com/v1/debobigego';
const build = resolve(process.env.PR83_BROWSER_BUILD ?? 'dist/app/browser');
const evidence = resolve(process.env.PR83_BROWSER_EVIDENCE_DIR ?? '.artifacts/app-browser');
let server;
let browser;
let origin;

before(async () => {
	assert(existsSync(join(build, 'index.html')), 'Build the application before native QA');
	mkdirSync(evidence, {recursive: true});
	server = createServer((request, response) => {
		const pathname = decodeURIComponent(new URL(request.url, 'http://local').pathname);
		const candidate = resolve(build, '.' + pathname);
		if (!candidate.startsWith(build + '/') && candidate !== build) {
			response.writeHead(403).end();
			return;
		}
		const file = existsSync(candidate) && extname(candidate) ? candidate : join(build, 'index.html');
		const types = {
			'.html': 'text/html',
			'.js': 'text/javascript',
			'.css': 'text/css',
			'.svg': 'image/svg+xml',
			'.ico': 'image/x-icon',
		};
		response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
		response.end(readFileSync(file));
	});
	await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
	origin = 'http://127.0.0.1:' + server.address().port;
	browser = await chromium.launch({headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']});
});

after(async () => {
	await browser?.close();
	if (server) await new Promise((resolve, reject) => server.close(error => (error ? reject(error) : resolve())));
});

async function home(responses, options = {}) {
	const {
		recorder = false,
		path = '/',
		notificationHold = null,
		failImages = false,
		article = null,
		noticeLinks = null,
		...contextOptions
	} = options;
	const pendingResponses = [...responses];
	const context = await browser.newContext({
		viewport: {width: 1280, height: 900},
		reducedMotion: 'reduce',
		...contextOptions,
	});
	await context.addInitScript(() => {
		window.__htmlSentinel = 0;
	});
	if (recorder) {
		await context.addInitScript(initializeTheme);
		await context.addInitScript(installPageRecorder, {
			id: 'desktop.home',
			spec: endpoints.home,
			clockOrigin: 'navigation',
		});
	}
	const observed = {requests: [], unknown: [], pageErrors: [], consoleErrors: []};
	context.on('weberror', error => observed.pageErrors.push(String(error.error())));
	context.on('console', message => {
		if (message.type() === 'error') observed.consoleErrors.push(message.text());
	});
	await context.route('**/*', async route => {
		const request = route.request();
		if (request.url() === endpoint && request.method() === 'GET') {
			observed.requests.push(request);
			const response = pendingResponses.shift();
			assert(response, 'Every Debobi request has an explicit response owner');
			if (response.hold) await response.hold;
			if (response.abort) return route.abort('failed');
			return route
				.fulfill({
					status: response.status ?? 200,
					contentType: 'application/json',
					headers: {'access-control-allow-origin': '*'},
					body: response.body ?? JSON.stringify({generated: response.value ?? 'ブラウザーデボビ'}),
				})
				.catch(() => {});
		}
		if (noticeLinks !== null && request.url() === 'https://cms.thinaticsystem.com/notifications')
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				headers: {'access-control-allow-origin': '*'},
				body: JSON.stringify(noticeLinks),
			});
		if (failImages && request.resourceType() === 'image') return route.fulfill({status: 503, body: ''});
		if (notificationHold && request.url() === 'https://cms.thinaticsystem.com/notifications') await notificationHold;
		if (article !== null && request.url() === 'https://cms.thinaticsystem.com/blogs/1')
			return route.fulfill({
				status: 200,
				contentType: 'application/json',
				headers: {'access-control-allow-origin': '*'},
				body: JSON.stringify({
					id: 1,
					title: 'Security fixture article',
					body: 'Security sink ready\n\n' + article,
					created_at: '2024-01-01T00:00:00.000Z',
					blogTags: [],
				}),
			});
		const fixture = fixtureFor(request.url(), request.method());
		if (fixture) return route.fulfill(fixture);
		if (new URL(request.url()).origin === origin) return route.continue();
		observed.unknown.push(request.url());
		return route.abort('blockedbyclient');
	});
	const page = await context.newPage();
	await page.goto(origin + path, {waitUntil: 'domcontentloaded'});
	await page
		.getByRole('heading', {name: article === null ? 'しなちくシステム' : 'Security fixture article', exact: true})
		.waitFor();
	return {context, page, observed};
}

async function settledValue(page, value) {
	await page.getByLabel('生成されたデボビゲゴ').filter({hasText: value}).waitFor();
	assert.equal((await page.getByLabel('生成されたデボビゲゴ').textContent()).trim(), value);
}

test('initial GET, regeneration and native sharing retain encoded content', async () => {
	const {context, page, observed} = await home([{value: '最初の成功'}, {value: '日本語 & # ? + %'}]);
	try {
		await settledValue(page, '最初の成功');
		await page.getByRole('button', {name: 'デボビゲゴを生成します', exact: true}).click();
		await settledValue(page, '日本語 & # ? + %');
		const share = page.getByRole('link', {name: 'Xでデボビゲゴを共有します'});
		const url = new URL(await share.getAttribute('href'));
		assert.equal(url.searchParams.get('text'), '「日本語 & # ? + %」\n');
		assert.equal(await share.getAttribute('rel'), 'noopener noreferrer');
		assert.equal(await page.getByRole('button', {name: 'デボビゲゴをクリップボードにコピーします'}).isEnabled(), true);
		assert.equal(observed.requests.length, 2);
		assert.deepEqual(observed.unknown, []);
		assert.deepEqual(observed.pageErrors, []);
		assert.deepEqual(observed.consoleErrors, []);
		await page.screenshot({path: join(evidence, 'debobi-success.png'), fullPage: true});
	} finally {
		await context.close();
	}
});

for (const [name, response] of [
	['503', {status: 503, body: '{}'}],
	['network', {abort: true}],
	['invalid JSON', {body: '{broken'}],
	['invalid schema', {body: '{"generated": ""}'}],
]) {
	test('initial ' + name + ' shows a dash without enabling copy/share', async () => {
		const {context, page, observed} = await home([response]);
		try {
			await page.getByRole('alert').filter({hasText: '生成できませんでした'}).waitFor();
			await settledValue(page, '—');
			assert.equal(
				await page.getByRole('button', {name: 'デボビゲゴをクリップボードにコピーします'}).isDisabled(),
				true,
			);
			assert.equal(await page.getByRole('link', {name: 'Xでデボビゲゴを共有します'}).count(), 0);
			assert.deepEqual(observed.pageErrors, []);
			assert.deepEqual(observed.unknown, []);
		} finally {
			await context.close();
		}
	});
}

test('held initial request is superseded, late response cannot replace latest success', async () => {
	let release;
	const hold = new Promise(resolve => {
		release = resolve;
	});
	const {context, page, observed} = await home([{hold, value: '古い成功'}, {value: '最新の成功'}, {status: 503}]);
	try {
		await page.getByText('生成中…', {exact: true}).waitFor();
		assert.equal(await page.getByRole('button', {name: 'デボビゲゴをクリップボードにコピーします'}).isDisabled(), true);
		await page.getByRole('button', {name: 'デボビゲゴを生成します', exact: true}).click();
		await settledValue(page, '最新の成功');
		release();
		await page.getByRole('button', {name: 'デボビゲゴを生成します', exact: true}).click();
		await page.getByRole('alert').filter({hasText: '生成できませんでした'}).waitFor();
		await settledValue(page, '最新の成功');
		assert.equal(observed.requests.length, 3);
		assert.equal(await page.getByRole('button', {name: 'デボビゲゴをクリップボードにコピーします'}).isEnabled(), true);
		assert.deepEqual(observed.pageErrors, []);
		assert.deepEqual(observed.unknown, []);
	} finally {
		release();
		await context.close();
	}
});

test('actual FetchBackend enforces the ten-second deadline', {timeout: 20_000}, async () => {
	let release;
	const hold = new Promise(resolve => {
		release = resolve;
	});
	const {context, page} = await home([{hold}]);
	try {
		await page.getByRole('alert').filter({hasText: '生成できませんでした'}).waitFor({timeout: 13_000});
		await settledValue(page, '—');
	} finally {
		release();
		await context.close();
	}
});

test('N5 old readiness can finish while the initial generation GET is still pending', async () => {
	let release;
	const hold = new Promise(resolve => {
		release = resolve;
	});
	const {context, page, observed} = await home([{hold}], {recorder: true});
	try {
		const endpoint = await readEndpoint(page, 'desktop.home');
		assert.equal(endpoint.ready, true);
		assert.equal(await page.getByText('生成中…', {exact: true}).isVisible(), true);
		assert.equal(
			await page
				.getByLabel('生成されたデボビゲゴ')
				.textContent()
				.then(value => value.trim()),
			'—',
		);
		assert.equal(observed.requests.length, 1);
		assert.equal(await page.getByRole('status', {name: 'ページを読み込み中'}).count(), 0);
		writeFileSync(
			join(evidence, 'pending-get-readiness.json'),
			JSON.stringify({endpoint, initialGetPending: true, observedRequests: observed.requests.length}, null, 2) + '\n',
			{flag: 'wx'},
		);
		await page.screenshot({path: join(evidence, 'pending-get-ready.png'), fullPage: true});
	} finally {
		release();
		await context.close();
	}
});

test('shell artwork uses native motion switching and pending completion never steals focus', async () => {
	let release;
	const hold = new Promise(resolve => {
		release = resolve;
	});
	const {context, page, observed} = await home([{value: '試験用デボビ'}], {
		notificationHold: hold,
		reducedMotion: 'no-preference',
	});
	try {
		const status = page.getByRole('status', {name: 'ページを読み込み中'});
		await status.waitFor();
		const theme = page.getByRole('button', {name: 'ライトモードとダークモードを切り替えます'});
		const previousTheme = await theme.getAttribute('aria-pressed');
		await theme.focus();
		await theme.press('Enter');
		await page
			.getByRole('button', {name: 'ライトモードとダークモードを切り替えます', pressed: previousTheme !== 'true'})
			.waitFor();
		assert.notEqual(await theme.getAttribute('aria-pressed'), previousTheme);
		const normal = await status.evaluate(element => {
			const image = element.getElementsByTagName('img')[0];
			const rect = element.getBoundingClientRect();
			return {
				source: image.currentSrc,
				width: rect.width,
				height: rect.height,
				animations: element.getAnimations().length,
				pointerEvents: getComputedStyle(element.parentElement).pointerEvents,
			};
		});
		assert(normal.source.endsWith('/uploads/loading_2c53045083.gif'));
		assert(Math.abs(normal.width - 48) < 0.0001);
		assert(Math.abs(normal.height - 48) < 0.0001);
		assert.equal(normal.animations, 2);
		assert.equal(normal.pointerEvents, 'none');
		await page.emulateMedia({reducedMotion: 'reduce'});
		const reduced = await status.evaluate(async element => {
			const image = element.getElementsByTagName('img')[0];
			for (let frame = 0; frame < 120 && !image.currentSrc.endsWith('/assets/site_logo.svg'); frame++)
				await new Promise(resolve => requestAnimationFrame(resolve));
			return {
				source: image.currentSrc,
				animations: element.getAnimations().length,
				transform: getComputedStyle(element).transform,
			};
		});
		assert(reduced.source.endsWith('/assets/site_logo.svg'));
		assert.equal(reduced.animations, 0);
		assert.equal(reduced.transform, 'none');
		await page.screenshot({path: join(evidence, 'loading-reduced.png'), fullPage: true});
		release();
		await page.getByText('Synthetic notice', {exact: true}).waitFor();
		await status.waitFor({state: 'detached'});
		assert.equal(await theme.evaluate(element => document.activeElement === element), true);
		assert.deepEqual(observed.pageErrors, []);
		writeFileSync(
			join(evidence, 'loading-motion.json'),
			JSON.stringify({normal, reduced, focusRetained: true}, null, 2) + '\n',
			{flag: 'wx'},
		);
	} finally {
		release();
		await context.close();
	}
});

for (const reducedMotion of ['no-preference', 'reduce']) {
	test(
		'failed decorative image keeps real pending truth and a small static fallback under ' + reducedMotion,
		async () => {
			let release;
			const hold = new Promise(resolve => {
				release = resolve;
			});
			const {context, page, observed} = await home([{value: '試験用デボビ'}], {
				notificationHold: hold,
				failImages: true,
				reducedMotion,
			});
			try {
				const status = page.getByRole('status', {name: 'ページを読み込み中'});
				await status.waitFor();
				const fallback = await status.evaluate(async element => {
					for (let frame = 0; frame < 120 && element.getElementsByTagName('picture').length; frame++)
						await new Promise(resolve => requestAnimationFrame(resolve));
					const child = element.firstElementChild;
					const rect = child.getBoundingClientRect();
					return {
						tag: child.tagName,
						hidden: child.getAttribute('aria-hidden'),
						width: rect.width,
						height: rect.height,
						border: getComputedStyle(child).borderStyle,
						childAnimations: child.getAnimations().length,
						ownerAnimations: element.getAnimations().length,
					};
				});
				assert.equal(fallback.tag, 'SPAN');
				assert.equal(fallback.hidden, 'true');
				assert(Math.abs(fallback.width - 48) < 0.0001);
				assert(Math.abs(fallback.height - 48) < 0.0001);
				assert.equal(fallback.border, 'solid');
				assert.equal(fallback.childAnimations, 0);
				assert.equal(fallback.ownerAnimations, reducedMotion === 'reduce' ? 0 : 2);
				assert.equal(await status.isVisible(), true);
				await page.screenshot({path: join(evidence, 'loading-failure-' + reducedMotion + '.png'), fullPage: true});
				release();
				await page.getByText('Synthetic notice', {exact: true}).waitFor();
				await status.waitFor({state: 'detached'});
				assert.deepEqual(observed.pageErrors, []);
			} finally {
				release();
				await context.close();
			}
		},
	);
}

test('isolated hostile CMS Markdown remains inert in the built article sink', async () => {
	for (const {name, html} of htmlSecurityCases) {
		const {context, page, observed} = await home([], {path: '/blog/article/1', article: html});
		try {
			const article = page.getByRole('article', {name: '記事本文'});
			await article.getByText('Security sink ready', {exact: true}).waitFor();
			const state = await article.evaluate(root => {
				const elements = Array.from(root.getElementsByTagName('*'));
				return {
					text: root.textContent,
					active: elements
						.filter(element =>
							['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE'].includes(
								element.tagName.toUpperCase(),
							),
						)
						.map(element => element.tagName),
					unsafeAttributes: elements
						.flatMap(element => Array.from(element.attributes))
						.filter(
							attribute =>
								attribute.name.toLowerCase().startsWith('on') ||
								attribute.name.toLowerCase() === 'srcdoc' ||
								(['href', 'src', 'xlink:href'].includes(attribute.name.toLowerCase()) &&
									attribute.value
										.replace(/[\u0000-\u0020]/g, '')
										.toLowerCase()
										.startsWith('javascript:')),
						)
						.map(attribute => attribute.name),
				};
			});
			assert.deepEqual(state.active, [], name);
			assert.deepEqual(state.unsafeAttributes, [], name);
			assert.equal(await page.evaluate(() => window.__htmlSentinel), 0, name);
			if (html.includes('{{')) assert(state.text.includes('{{ 7 * 7 }}'), name);
			assert.deepEqual(observed.pageErrors, [], name);
			assert.deepEqual(observed.unknown, [], name);
		} finally {
			await context.close();
		}
	}
});

test('N3 the browser route rejects every non-exact Debobi request without live passthrough', async () => {
	const {context, page, observed} = await home([{value: 'canary'}]);
	try {
		await settledValue(page, 'canary');
		const inputs = [
			['http://api.thinaticsystem.com/v1/debobigego', 'GET'],
			['https://unreviewed.invalid/v1/debobigego', 'GET'],
			[endpoint + '?extra=1', 'GET'],
			[endpoint + '/', 'GET'],
			['https://user@api.thinaticsystem.com/v1/debobigego', 'GET'],
			[endpoint, 'POST'],
			[endpoint, 'HEAD'],
		];
		const rejections = [];
		for (const [url, method] of inputs) {
			const result = await page.evaluate(
				async ({url, method}) => {
					try {
						await fetch(url, {method});
						return {type: 'unexpected-success'};
					} catch (error) {
						return {type: 'rejected', name: error.name};
					}
				},
				{url, method},
			);
			assert.equal(result.type, 'rejected', method + ' ' + url);
			rejections.push({url, method, ...result});
		}
		// COMPAT: Fetch rejects URL credentials before issuing a request; all other probes reach the aborting route.
		assert.equal(observed.unknown.length, inputs.length - 1);
		assert.equal(observed.requests.length, 1);
		assert.deepEqual(observed.pageErrors, []);
		writeFileSync(
			join(evidence, 'unknown-request-canary.json'),
			JSON.stringify({rejections, aborted: observed.unknown}, null, 2) + '\n',
			{flag: 'wx'},
		);
	} finally {
		await context.close();
	}
});

test('native router destruction aborts the old GET and its late completion cannot affect a new home owner', async () => {
	let release;
	const hold = new Promise(resolve => {
		release = resolve;
	});
	const {context, page, observed} = await home([{hold, value: '破棄された値'}, {value: '新しい所有者'}]);
	try {
		await page.getByText('生成中…', {exact: true}).waitFor();
		const aborted = page.waitForEvent('requestfailed', {
			predicate: request => request.url() === endpoint,
			timeout: 5_000,
		});
		await page.getByRole('link', {name: 'Blog', exact: true}).click();
		await page.getByRole('heading', {name: 'Blog', exact: true}).waitFor();
		const failure = await aborted;
		assert(failure.failure());
		await page.getByRole('link', {name: 'Home', exact: true}).click();
		await settledValue(page, '新しい所有者');
		release();
		await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
		await settledValue(page, '新しい所有者');
		assert.equal(observed.requests.length, 2);
		assert.deepEqual(observed.pageErrors, []);
		assert.deepEqual(observed.unknown, []);
	} finally {
		release();
		await context.close();
	}
});

test('Notification anchors keep query and fragment and native modifier behavior', async () => {
	const notices = [
		{id: 1, title: 'Internal fixture notice', url: '/blog?start=1#fixture', published_at: '2020-01-01T00:00:00.000Z'},
		{
			id: 2,
			title: 'External fixture notice',
			url: 'https://external.invalid/path?x=1#fixture',
			published_at: '2020-01-02T00:00:00.000Z',
		},
	];
	const records = [];
	for (const modifier of [null, 'Control', 'Meta', 'Shift', 'Alt']) {
		const {context, page} = await home([{value: 'リンク確認'}], {noticeLinks: notices});
		try {
			const internal = page.getByRole('link', {name: /Internal fixture notice/});
			const external = page.getByRole('link', {name: /External fixture notice/});
			assert.equal(await internal.getAttribute('href'), '/blog?start=1#fixture');
			assert.equal(await external.getAttribute('href'), 'https://external.invalid/path?x=1#fixture');
			assert.equal(await external.getAttribute('target'), '_blank');
			assert.match(await external.getAttribute('rel'), /noopener/);
			await internal.evaluate(element =>
				element.addEventListener(
					'click',
					event => {
						sessionStorage.setItem(
							'__fixtureLinkClick',
							JSON.stringify({
								defaultPrevented: event.defaultPrevented,
								ctrl: event.ctrlKey,
								meta: event.metaKey,
								shift: event.shiftKey,
								alt: event.altKey,
							}),
						);
					},
					{once: true},
				),
			);
			await internal.click({modifiers: modifier ? [modifier] : []});
			const witness = await page.evaluate(() => JSON.parse(sessionStorage.getItem('__fixtureLinkClick')));
			assert.equal(witness.defaultPrevented, modifier === null);
			if (modifier === null) {
				await page.waitForURL(url => url.pathname === '/blog' && url.search === '?start=1' && url.hash === '#fixture');
				const destination = new URL(page.url());
				assert.equal(destination.pathname, '/blog');
				assert.equal(destination.search, '?start=1');
				assert.equal(destination.hash, '#fixture');
			}
			records.push({modifier, ...witness, sourcePageUrl: page.url()});
		} finally {
			await context.close();
		}
	}
	writeFileSync(join(evidence, 'notification-modifiers.json'), JSON.stringify(records, null, 2), {flag: 'wx'});
});

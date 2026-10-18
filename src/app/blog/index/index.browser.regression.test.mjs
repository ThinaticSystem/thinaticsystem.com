import assert from 'node:assert/strict';
import {test, before, after} from 'node:test';
import {createServer} from 'node:http';
import {readFileSync, existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {resolve, extname, join} from 'node:path';
import {chromium} from 'playwright';
import {fixtureFor, article, articleTitle} from '../../../../scripts/performance/fixtures.mjs';

const build = resolve('dist/app/browser');
const evidence = resolve(process.env.BLOG_INDEX_EVIDENCE_DIR ?? '.artifacts/blog-index');
let server;
let browser;
let origin;

before(async () => {
	assert(existsSync(join(build, 'index.html')), 'Build before browser regressions');
	mkdirSync(evidence, {recursive: true});
	server = createServer((request, response) => {
		const pathname = new URL(request.url, 'http://local').pathname;
		const candidate = resolve(build, '.' + pathname);
		if (!candidate.startsWith(build + '/')) {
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

async function openBlog({empty, theme, motion = 'reduce'}) {
	const context = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: motion});
	await context.addInitScript(
		({theme, origin}) => {
			if (location.origin === origin) localStorage.setItem('theme', theme);
		},
		{theme, origin},
	);
	const observed = {unknown: [], pageErrors: [], consoleErrors: [], pages: []};
	context.on('weberror', error => observed.pageErrors.push(String(error.error())));
	context.on('console', message => {
		if (message.type() === 'error') observed.consoleErrors.push(message.text());
	});
	await context.route('**/*', async route => {
		const request = route.request();
		const url = new URL(request.url());
		const json = value =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				headers: {'access-control-allow-origin': '*'},
				body: JSON.stringify(value),
			});
		if (
			request.method() === 'GET' &&
			url.origin === 'https://cms.thinaticsystem.com' &&
			url.pathname === '/blogs/count' &&
			!url.search
		)
			return json(empty ? 0 : 12);
		if (
			request.method() === 'GET' &&
			url.origin === 'https://cms.thinaticsystem.com' &&
			url.pathname === '/blogs' &&
			url.searchParams.get('_limit') === '6' &&
			url.searchParams.get('_sort') === 'published_at:desc' &&
			['0', '6'].includes(url.searchParams.get('_start')) &&
			[...url.searchParams].length === 3
		) {
			const start = Number(url.searchParams.get('_start'));
			observed.pages.push(start);
			return json(
				empty
					? []
					: Array.from({length: 6}, (_, index) => ({
							...article,
							id: start + index + 1,
							title: 'Article ' + (start + index + 1),
						})),
			);
		}
		if (
			request.method() === 'GET' &&
			request.url() === 'https://cms.thinaticsystem.com/uploads/notfound_bg_26bcd2fa11.png'
		)
			return route.fulfill(fixtureFor('https://cms.thinaticsystem.com/uploads/noimage_f16114bd25.png'));
		const fixture = fixtureFor(request.url(), request.method());
		if (fixture) return route.fulfill(fixture);
		if (url.origin === origin) return route.continue();
		observed.unknown.push(request.url());
		return route.abort('blockedbyclient');
	});
	const page = await context.newPage();
	await page.goto(origin + '/blog');
	return {context, page, observed};
}

for (const theme of ['light', 'dark']) {
	test(
		'Given an empty blog in ' + theme + ' theme When it renders Then its home link retains spacing, color and shape',
		async () => {
			const {context, page, observed} = await openBlog({empty: true, theme});
			try {
				const text = page.getByText('まだ記事がありません', {exact: true});
				await text.waitFor();
				const link = page.getByRole('link', {name: 'サイトトップへ戻る', exact: true});
				const style = await link.evaluate(element => {
					const css = getComputedStyle(element);
					return {
						display: css.display,
						padding: [css.paddingTop, css.paddingRight, css.paddingBottom, css.paddingLeft],
						background: css.backgroundColor,
						radius: css.borderRadius,
						margin: css.marginTop,
					};
				});
				const messageBox = await text.boundingBox();
				const linkBox = await link.boundingBox();
				const gapInPx = linkBox.y - messageBox.y - messageBox.height;
				const pressed = await page
					.getByRole('button', {name: 'ライトモードとダークモードを切り替えます'})
					.getAttribute('aria-pressed');
				writeFileSync(
					join(evidence, 'empty-' + theme + '.json'),
					JSON.stringify({style, gapInPx, pressed, observed}, null, 2),
				);
				await page.screenshot({path: join(evidence, 'empty-' + theme + '.png'), fullPage: true});
				assert.equal(pressed, theme === 'dark' ? 'true' : 'false');
				assert.equal(style.display, 'flex');
				assert.deepEqual(style.padding, ['16px', '40px', '16px', '40px']);
				assert.equal(style.background, 'rgb(183, 221, 194)');
				assert.equal(style.radius, '6px');
				assert.equal(gapInPx, 24);
				assert.equal(await link.getAttribute('href'), '/');
				assert.deepEqual(observed.unknown, []);
				assert.deepEqual(observed.pageErrors, []);
				assert.deepEqual(observed.consoleErrors, []);
			} finally {
				await context.close();
			}
		},
	);

	for (const motion of ['no-preference', 'reduce']) {
		test(
			'Given ordinary blog content in ' +
				theme +
				' with ' +
				motion +
				' motion When paging and reading Then navigation and related content styles remain',
			async () => {
				const {context, page, observed} = await openBlog({empty: false, theme, motion});
				try {
					await page.getByRole('link', {name: 'Article 1', exact: true}).waitFor();
					await page.getByRole('navigation', {name: 'Pagination'}).getByText('2', {exact: true}).click();
					await page.getByRole('link', {name: 'Article 7', exact: true}).waitFor();
					assert.equal(new URL(page.url()).searchParams.get('page'), '2');
					assert.deepEqual(observed.pages, [0, 6]);
					await page.goto(origin + '/blog/article/1');
					await page.getByRole('heading', {name: articleTitle, exact: true}).waitFor();
					const tag = page.getByRole('link', {name: 'fixture', exact: true});
					assert.equal(await tag.evaluate(element => getComputedStyle(element).display), 'flex');
					assert.equal(await page.getByRole('link', {name: 'Reader reference', exact: true}).count(), 1);
					await page.goto(origin + '/not-a-page');
					const back = page.getByRole('link', {name: 'サイトトップに戻る', exact: true});
					await back.waitFor();
					assert.equal(await back.evaluate(element => getComputedStyle(element).paddingTop), '16px');
					assert.deepEqual(observed.unknown, []);
					assert.deepEqual(observed.pageErrors, []);
					assert.deepEqual(observed.consoleErrors, []);
					writeFileSync(join(evidence, 'related-' + theme + '-' + motion + '.json'), JSON.stringify(observed, null, 2));
				} finally {
					await context.close();
				}
			},
		);
	}
}

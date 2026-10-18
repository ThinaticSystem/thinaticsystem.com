import assert from 'node:assert/strict';
import {test, before, after} from 'node:test';
import {createServer} from 'node:http';
import {readFileSync, existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {resolve, extname, join} from 'node:path';
import {chromium} from 'playwright';
import {fixtureFor, article, articleTitle} from '../../../../scripts/performance/fixtures.mjs';

const build = resolve(process.env.BLOG_INDEX_BUILD ?? 'dist/app/browser');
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

async function openBlog({
	empty,
	theme,
	motion = 'reduce',
	viewport = {width: 1280, height: 900},
	tagText = null,
	extraTag = false,
	withEyecatch = false,
}) {
	const context = await browser.newContext({
		viewport,
		reducedMotion: motion,
		locale: 'ja-JP',
		timezoneId: 'UTC',
		colorScheme: 'light',
		serviceWorkers: 'block',
	});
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
							...(tagText && index === 0
								? {blogTags: [{id: 99, tag: tagText}, ...(extraTag ? [{id: 100, tag: 'Second tag'}] : [])]}
								: {}),
						})),
			);
		}
		if (
			request.method() === 'GET' &&
			request.url() === 'https://cms.thinaticsystem.com/uploads/notfound_bg_26bcd2fa11.png'
		)
			return route.fulfill(fixtureFor('https://cms.thinaticsystem.com/uploads/noimage_f16114bd25.png'));
		if (withEyecatch && request.method() === 'GET' && request.url() === 'https://cms.thinaticsystem.com/blogs/1')
			return json({...article, eyecatch: {url: '/uploads/performance-artwork.svg'}});
		const fixture = fixtureFor(request.url(), request.method());
		if (fixture) return route.fulfill(fixture);
		if (url.origin === origin) return route.continue();
		observed.unknown.push(request.url());
		return route.abort('blockedbyclient');
	});
	const page = await context.newPage();
	await page.clock.setFixedTime(new Date('2024-01-02T00:00:00.000Z'));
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
				assert.deepEqual(observed.unknown, []);
				assert.deepEqual(observed.pageErrors, []);
				assert.deepEqual(observed.consoleErrors, []);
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
					assert.deepEqual(observed.unknown, []);
					assert.deepEqual(observed.pageErrors, []);
					assert.deepEqual(observed.consoleErrors, []);
				}
			},
		);
	}
}

test('Given a long blog tag on mobile When hovering and tabbing Then native card, wrap, and focus styles remain', async () => {
	const tagText = 'LongTag-'.repeat(20);
	const {context, page, observed} = await openBlog({
		empty: false,
		theme: 'light',
		motion: 'no-preference',
		viewport: {width: 375, height: 812},
		tagText,
	});
	try {
		const articleLink = page.getByRole('link', {name: 'Article 1', exact: true});
		const tagLink = page.getByRole('link', {name: tagText, exact: true});
		await articleLink.waitFor();
		await tagLink.waitFor();
		const tagMetrics = await tagLink.evaluate(element => {
			const css = getComputedStyle(element);
			return {
				display: css.display,
				overflowWrap: css.overflowWrap,
				maxWidth: css.maxWidth,
				radius: css.borderRadius,
				lineHeight: css.lineHeight,
			};
		});
		const tagBox = await tagLink.boundingBox();
		assert.equal(tagMetrics.display, 'flex');
		assert.equal(tagMetrics.overflowWrap, 'anywhere');
		assert.equal(tagMetrics.radius, '9999px');
		assert.ok(tagMetrics.maxWidth.endsWith('%'));
		assert.ok(tagBox.height > 24, 'long tag wraps instead of overflowing');
		assert.ok(tagBox.width <= 375, 'tag stays within the mobile viewport');
		assert.ok(
			await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
			'page has no horizontal overflow',
		);

		const normalImage = await page.screenshot({path: join(evidence, 'css-card-normal-mobile.png'), fullPage: true});
		await articleLink.hover();
		await page.waitForTimeout(250);
		const hoverImage = await page.screenshot({path: join(evidence, 'css-card-hover-mobile.png'), fullPage: true});
		const pixelComparison = await page.evaluate(
			async ({normal, hovered}) => {
				const decode = async value => {
					const image = new Image();
					image.src = 'data:image/png;base64,' + value;
					await image.decode();
					return image;
				};
				const [before, after] = await Promise.all([decode(normal), decode(hovered)]);
				if (before.width !== after.width || before.height !== after.height)
					throw new Error('mobile screenshot dimensions differ');
				const canvas = document.createElement('canvas');
				canvas.width = before.width;
				canvas.height = before.height;
				const context = canvas.getContext('2d', {willReadFrequently: true});
				context.drawImage(before, 0, 0);
				const first = context.getImageData(0, 0, canvas.width, canvas.height).data;
				context.clearRect(0, 0, canvas.width, canvas.height);
				context.drawImage(after, 0, 0);
				const second = context.getImageData(0, 0, canvas.width, canvas.height).data;
				let changedPixels = 0;
				for (let pixel = 0; pixel < first.length; pixel += 4) {
					if (
						Math.abs(first[pixel] - second[pixel]) > 2 ||
						Math.abs(first[pixel + 1] - second[pixel + 1]) > 2 ||
						Math.abs(first[pixel + 2] - second[pixel + 2]) > 2
					)
						changedPixels += 1;
				}
				return {width: before.width, height: before.height, changedPixels};
			},
			{normal: normalImage.toString('base64'), hovered: hoverImage.toString('base64')},
		);
		assert.ok(pixelComparison.changedPixels > 0, 'hover produces a real visual change');

		await page.mouse.move(0, 0);
		let keyboardFocused = false;
		for (let attempt = 0; attempt < 100; attempt += 1) {
			await page.keyboard.press('Tab');
			keyboardFocused = await articleLink.evaluate(element => element === document.activeElement);
			if (keyboardFocused) break;
		}
		assert.ok(keyboardFocused, 'article link remains reachable by keyboard');
		const focusStyle = await articleLink.evaluate(element => {
			const css = getComputedStyle(element, '::after');
			return {
				outlineWidth: css.outlineWidth,
				outlineStyle: css.outlineStyle,
				outlineOffset: css.outlineOffset,
				radius: css.borderRadius,
			};
		});
		assert.equal(focusStyle.outlineWidth, '3px');
		assert.equal(focusStyle.outlineStyle, 'solid');
		assert.equal(focusStyle.outlineOffset, '-3px');
		await page.screenshot({path: join(evidence, 'css-card-focus-mobile.png'), fullPage: true});
		assert.deepEqual(observed.unknown, []);
		assert.deepEqual(observed.pageErrors, []);
		assert.deepEqual(observed.consoleErrors, []);
		writeFileSync(
			join(evidence, 'css-card-mobile.json'),
			JSON.stringify({tagMetrics, tagBox, pixelComparison, focusStyle, observed}, null, 2),
		);
	} finally {
		await context.close();
		assert.deepEqual(observed.unknown, []);
		assert.deepEqual(observed.pageErrors, []);
		assert.deepEqual(observed.consoleErrors, []);
	}
});

for (const theme of ['light', 'dark']) {
	for (const motion of ['no-preference', 'reduce']) {
		test(
			'C01 Given a ' + theme + ' blog with ' + motion + ' motion When titles render Then all six titles remain white',
			async () => {
				const {context, page, observed} = await openBlog({
					empty: false,
					theme,
					motion,
					viewport: {width: 375, height: 812},
				});
				try {
					await page.getByRole('link', {name: 'Article 6', exact: true}).waitFor();
					await page.evaluate(() => document.fonts.ready);
					const colors = [];
					for (let articleId = 1; articleId <= 6; articleId += 1) {
						const link = page.getByRole('link', {name: 'Article ' + articleId, exact: true});
						colors.push(await link.evaluate(element => getComputedStyle(element).color));
					}
					writeFileSync(join(evidence, 'C01-' + theme + '-' + motion + '.json'), JSON.stringify({colors}, null, 2));
					await page.screenshot({path: join(evidence, 'C01-' + theme + '-' + motion + '.png'), fullPage: true});
					assert.deepEqual(colors, Array(6).fill('rgb(255, 255, 255)'));
				} finally {
					await context.close();
					assert.deepEqual(observed.unknown, []);
					assert.deepEqual(observed.pageErrors, []);
					assert.deepEqual(observed.consoleErrors, []);
				}
			},
		);
	}
}

/** Wait for the real shell/loading and native finite motion, without hiding UI. */
async function settleCssCapture(page) {
	await page.getByRole('status', {name: 'ページを読み込み中', exact: true}).waitFor({state: 'detached'});
	await page.evaluate(() => document.fonts.ready);
	await page.waitForFunction(
		() =>
			!document
				.getAnimations()
				.some(
					animation =>
						animation.effect?.getTiming().iterations !== Infinity &&
						(animation.pending || animation.playState === 'running'),
				),
	);
	await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

/** CSS-only inspection from a semantic link, not a behavioral locator for decorative nodes. */
async function inspectCardCss(link) {
	return link.evaluate(element => {
		const info = element.parentElement;
		const card = info.parentElement;
		const gradient = Array.from(card.children).find(child => child.getAttribute('aria-hidden') === 'true');
		const date = Array.from(info.children).find(child => child.textContent === '2024/01/01');
		const tags = Array.from(info.children).find(child =>
			Array.from(child.children).some(child => child.getAttribute('href')?.startsWith('/blog/tag/')),
		);
		if (!gradient || !date || !tags) throw new Error('Expected card decoration/date/tag CSS inspection targets');
		const inspect = target => {
			const css = getComputedStyle(target);
			const properties = [
				'display',
				'position',
				'color',
				'background-color',
				'background-image',
				'opacity',
				'box-shadow',
				'border-radius',
				'font-size',
				'font-weight',
				'line-height',
				'margin-top',
				'margin-right',
				'margin-bottom',
				'margin-left',
				'padding-top',
				'padding-right',
				'padding-bottom',
				'padding-left',
				'transition-property',
				'transition-duration',
				'transition-timing-function',
				'z-index',
				'pointer-events',
				'height',
				'width',
				'aspect-ratio',
				'background-size',
				'background-position',
				'row-gap',
				'column-gap',
				'flex-wrap',
				'overflow-wrap',
				'max-width',
			];
			const box = target.getBoundingClientRect();
			return {
				style: Object.fromEntries(properties.map(property => [property, css.getPropertyValue(property)])),
				box: {x: box.x, y: box.y, width: box.width, height: box.height},
			};
		};
		return {
			card: inspect(card),
			gradient: inspect(gradient),
			title: inspect(element),
			date: inspect(date),
			tags: inspect(tags),
		};
	});
}

async function inspectLinkCss(link) {
	return link.evaluate(element => {
		const css = getComputedStyle(element);
		const box = element.getBoundingClientRect();
		const properties = [
			'display',
			'color',
			'background-color',
			'border-radius',
			'font-size',
			'font-weight',
			'line-height',
			'padding-top',
			'padding-right',
			'padding-bottom',
			'padding-left',
			'margin-top',
			'border-top-width',
			'border-top-color',
			'transition-property',
			'transition-duration',
			'transition-timing-function',
			'outline-width',
			'outline-style',
			'outline-color',
			'outline-offset',
			'overflow-wrap',
			'max-width',
			'z-index',
		];
		return {
			style: Object.fromEntries(properties.map(property => [property, css.getPropertyValue(property)])),
			box: {x: box.x, y: box.y, width: box.width, height: box.height},
		};
	});
}

async function keyboardFocus(page, link) {
	for (let attempt = 0; attempt < 100; attempt += 1) {
		await page.keyboard.press('Tab');
		if (await link.evaluate(element => element === document.activeElement)) return;
	}
	assert.fail('The semantic link must remain keyboard reachable');
}

for (const theme of ['light', 'dark']) {
	for (const motion of ['no-preference', 'reduce']) {
		for (const width of [375, 767, 768, 1023, 1024, 1280]) {
			test(
				'C02 Given ' +
					theme +
					' ' +
					motion +
					' at ' +
					width +
					'px When card, home links and eyecatch render Then scoped CSS observables remain',
				async () => {
					const id = 'C02-' + theme + '-' + motion + '-' + width;
					const records = {theme, motion, viewport: {width, height: 900}};
					const {context, page, observed} = await openBlog({
						empty: false,
						theme,
						motion,
						viewport: records.viewport,
						withEyecatch: true,
					});
					const shot = async state => {
						await settleCssCapture(page);
						await page.screenshot({path: join(evidence, id + '-' + state + '.png'), fullPage: true});
					};
					try {
						const link = page.getByRole('link', {name: 'Article 1', exact: true});
						const tag = page.getByRole('link', {name: 'fixture', exact: true}).first();
						await link.waitFor();
						await settleCssCapture(page);
						records.cardNormal = await inspectCardCss(link);
						assert.equal(records.cardNormal.title.style.color, 'rgb(255, 255, 255)');
						assert.equal(records.cardNormal.date.style.color, 'rgb(229, 231, 235)');
						assert.equal(records.cardNormal.gradient.style['pointer-events'], 'none');
						await shot('card-normal');
						await link.hover();
						await settleCssCapture(page);
						records.cardHover = await inspectCardCss(link);
						assert.notEqual(records.cardHover.card.style['box-shadow'], records.cardNormal.card.style['box-shadow']);
						await shot('card-hover');
						await page.mouse.move(0, 0);
						await keyboardFocus(page, link);
						await settleCssCapture(page);
						records.cardFocus = await link.evaluate(element => {
							const css = getComputedStyle(element, '::after');
							return {
								outlineWidth: css.outlineWidth,
								outlineStyle: css.outlineStyle,
								outlineColor: css.outlineColor,
								outlineOffset: css.outlineOffset,
								radius: css.borderRadius,
							};
						});
						assert.equal(records.cardFocus.outlineWidth, '3px');
						assert.equal(records.cardFocus.outlineOffset, '-3px');
						await shot('card-focus');
						await keyboardFocus(page, tag);
						records.tagFocus = await inspectLinkCss(tag);
						assert.equal(await tag.evaluate(element => element === document.activeElement), true);
						await shot('tag-focus');

						await page.goto(origin + '/blog/article/1');
						const heading = page.getByRole('heading', {name: articleTitle, exact: true});
						await heading.waitFor();
						await settleCssCapture(page);
						// NOTE: eyecatch is decorative, with no semantic role; inspect the unique fixture artwork only.
						records.eyecatch = await heading.evaluate(element => {
							const decorations = Array.from(element.ownerDocument.getElementsByTagName('div')).filter(node =>
								node.style.backgroundImage.includes('/uploads/performance-artwork.svg'),
							);
							if (decorations.length !== 1) throw new Error('Expected one fixture eyecatch');
							const css = getComputedStyle(decorations[0]);
							const box = decorations[0].getBoundingClientRect();
							const properties = [
								'height',
								'left',
								'right',
								'z-index',
								'background-size',
								'background-position',
								'background-color',
								'border-radius',
							];
							return {
								style: Object.fromEntries(properties.map(property => [property, css.getPropertyValue(property)])),
								box: {x: box.x, y: box.y, width: box.width, height: box.height},
							};
						});
						assert.equal(records.eyecatch.style.height, width >= 1024 ? '384px' : width >= 768 ? '288px' : '192px');
						await shot('article');

						await page.goto(origin + '/not-a-page');
						const back = page.getByRole('link', {name: 'サイトトップに戻る', exact: true});
						await back.waitFor();
						await settleCssCapture(page);
						records.notfoundNormal = await inspectLinkCss(back);
						await shot('notfound-normal');
						await back.hover();
						await settleCssCapture(page);
						records.notfoundHover = await inspectLinkCss(back);
						assert.equal(records.notfoundHover.style['background-color'], 'rgb(163, 215, 178)');
						await shot('notfound-hover');
						assert.equal(await back.getAttribute('href'), '/');
					} finally {
						await context.close();
						assert.deepEqual(observed.unknown, []);
						assert.deepEqual(observed.pageErrors, []);
						assert.deepEqual(observed.consoleErrors, []);
						records.observed = observed;
						writeFileSync(join(evidence, id + '-ordinary.json'), JSON.stringify(records, null, 2));
					}

					const empty = await openBlog({empty: true, theme, motion, viewport: records.viewport});
					try {
						const message = empty.page.getByText('まだ記事がありません', {exact: true});
						const link = empty.page.getByRole('link', {name: 'サイトトップへ戻る', exact: true});
						await link.waitFor();
						await settleCssCapture(empty.page);
						records.emptyNormal = await inspectLinkCss(link);
						const messageBox = await message.boundingBox();
						records.emptyGapInPx = records.emptyNormal.box.y - messageBox.y - messageBox.height;
						assert.equal(records.emptyGapInPx, 24);
						assert.equal(records.emptyNormal.style['padding-top'], width >= 768 ? '16px' : '12px');
						assert.equal(records.emptyNormal.style['padding-right'], width >= 768 ? '40px' : '32px');
						assert.equal(records.emptyNormal.style['background-color'], 'rgb(183, 221, 194)');
						assert.equal(records.emptyNormal.style['border-radius'], '6px');
						await empty.page.screenshot({path: join(evidence, id + '-empty-normal.png'), fullPage: true});
						await link.hover();
						await settleCssCapture(empty.page);
						records.emptyHover = await inspectLinkCss(link);
						assert.equal(records.emptyHover.style['background-color'], 'rgb(163, 215, 178)');
						await empty.page.screenshot({path: join(evidence, id + '-empty-hover.png'), fullPage: true});
					} finally {
						await empty.context.close();
						assert.deepEqual(empty.observed.unknown, []);
						assert.deepEqual(empty.observed.pageErrors, []);
						assert.deepEqual(empty.observed.consoleErrors, []);
						records.emptyObserved = empty.observed;
						writeFileSync(join(evidence, id + '.json'), JSON.stringify(records, null, 2));
					}
				},
			);
		}
	}
}

for (const theme of ['light', 'dark']) {
	for (const width of [375, 1280]) {
		test(
			'C02 Given two long tags in ' +
				theme +
				' at ' +
				width +
				'px When wrapping and focusing Then independent tag links retain gap and hit targets',
			async () => {
				const id = 'C02-wrap-' + theme + '-' + width;
				const tagText = 'LongTag-'.repeat(20);
				const {context, page, observed} = await openBlog({
					empty: false,
					theme,
					viewport: {width, height: 900},
					tagText,
					extraTag: true,
				});
				try {
					const title = page.getByRole('link', {name: 'Article 1', exact: true});
					const first = page.getByRole('link', {name: tagText, exact: true});
					const second = page.getByRole('link', {name: 'Second tag', exact: true});
					await second.waitFor();
					await settleCssCapture(page);
					const card = await inspectCardCss(title);
					const firstTag = await inspectLinkCss(first);
					const secondTag = await inspectLinkCss(second);
					assert.equal(card.tags.style['row-gap'], '6px');
					assert.equal(card.tags.style['column-gap'], '8px');
					assert.equal(firstTag.style['overflow-wrap'], 'anywhere');
					assert.ok(firstTag.box.height > 24);
					assert.ok(firstTag.box.width <= width);
					assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
					await keyboardFocus(page, second);
					const focusedTag = await inspectLinkCss(second);
					await page.screenshot({path: join(evidence, id + '.png'), fullPage: true});
					writeFileSync(join(evidence, id + '.json'), JSON.stringify({card, firstTag, secondTag, focusedTag}, null, 2));
				} finally {
					await context.close();
					assert.deepEqual(observed.unknown, []);
					assert.deepEqual(observed.pageErrors, []);
					assert.deepEqual(observed.consoleErrors, []);
				}
			},
		);
	}
}

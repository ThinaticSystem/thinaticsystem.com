import type {Page} from 'playwright';
import {findProblems} from '../test-support/accessibility';
import type {KnownViolation} from '../test-support/accessibility';
import {useSite} from '../test-support/browser';
import type {OpenOptions, Theme} from '../test-support/browser';
import {article, json, release} from '../test-support/public-api';
import type {ApiResponse} from '../test-support/public-api';

const cms = 'https://cms.thinaticsystem.com';
const notifications = `${cms}/notifications`;
const articleCount = `${cms}/blogs/count`;
const firstArticles = `${cms}/blogs?_sort=published_at:desc&_limit=6&_start=0`;
const articlesAfter = (start: number) => `${cms}/blogs?_sort=published_at:desc&_limit=100&_start=${start}`;
const debobi = 'https://api.thinaticsystem.com/v1/debobigego';
const patrons = 'https://thinaticsystem.com/workers/patrons';
const player = 'https://open.spotify.com/embed/track/5OkcBpFUdMIVYpjc88RMC6';
const gomamayoPlayer = 'https://open.spotify.com/embed/track/5ddhOCq4h7VEH8V9UerOtS';

const failure: ApiResponse = {status: 503, headers: {'access-control-allow-origin': '*'}};
const pending = new Promise<ApiResponse>(() => {});
const playerPage: ApiResponse = {
	status: 200,
	contentType: 'text/html; charset=utf-8',
	body: '<!doctype html><html lang="ja"><title>プレーヤー</title></html>',
};

const picture = {url: '/uploads/picture.svg', width: 96, alternativeText: 'ジャケット', formats: null};

/** 2ページに分かれる数の記事 */
const articles = Array.from({length: 7}, (_, index) => ({...article, id: index + 1, title: `記事${index + 1}`}));

/** タグ別の一覧が、続きがなくなるまで取得するときの応答 */
const allArticles = {[articlesAfter(0)]: json(articles), [articlesAfter(articles.length)]: json([])};

const markdown = `
書き出し

# 見出し

本文の途中には、**太字**や\`コード\`のほかに、[外部](https://example.invalid/reader)や[サイト内](/blog)へのリンクも置ける

> 引用と[リンク](https://example.invalid/quote)

- [x] 済んだこと
- [ ] これからのこと

| 曲名 | 年 |
| --- | --- |
| 新曲 | 2024 |

\`\`\`ts
const answer = 42;
\`\`\`

![挿絵](/uploads/picture.svg)
`;

const LINK_COLOR = 'link-in-text-block';
const CONTRAST = 'color-contrast';

interface Scene {
	readonly name: string;
	readonly path: string;
	/** 表示されたら検査を始める文字列 */
	readonly ready: string;
	readonly options?: OpenOptions;
	/** 検査する状態になるまでの操作 */
	readonly prepare?: (page: Page) => Promise<void>;
	readonly isLoading?: boolean;
	/** 直すと見た目が変わるので残している違反。ほかの違反が増えても、直っても失敗する */
	readonly known?: Readonly<Partial<Record<Theme, KnownViolation>>>;
}

/** 移動できる画面と、中身がひと通りそろったときの表示 */
const screens: readonly Scene[] = [
	{
		name: 'トップ',
		path: '/',
		ready: '外部のおしらせ',
		options: {
			responses: {
				[notifications]: json([
					{id: 1, title: '内部のおしらせ', url: '/blog', published_at: article.created_at},
					{id: 2, title: '外部のおしらせ', url: 'https://example.invalid/', published_at: article.created_at},
					{id: 3, title: 'リンクのないおしらせ', url: '', published_at: article.created_at},
				]),
				[patrons]: json([
					{
						data: {
							attributes: {full_name: '支援者', lifetime_support_cents: 1, patron_status: 'active_patron'},
						},
					},
				]),
			},
		},
		prepare: page => page.getByRole('link', {name: 'Xでデボビゲゴを共有します'}).waitFor(),
	},
	{name: 'About', path: '/about', ready: 'サイトの紹介文'},
	{
		name: 'ブログ',
		path: '/blog',
		ready: '記事1',
		options: {responses: {[articleCount]: json(articles.length), [firstArticles]: json(articles.slice(0, 6))}},
	},
	{
		name: 'タグ別の記事一覧',
		path: '/blog/tag/音楽',
		ready: '記事7',
		options: {responses: allArticles},
	},
	{
		name: '記事',
		path: '/blog/article/1',
		ready: '書き出し',
		options: {responses: {[`${cms}/blogs/1`]: json({...article, body: markdown, eyecatch: picture})}},
		known: {light: [LINK_COLOR, '.markdown-body a'], dark: [LINK_COLOR, '.markdown-body a']},
	},
	{
		name: '作品一覧',
		path: '/discography',
		ready: '画像のない作品',
		options: {
			responses: {
				[`${cms}/discographies`]: json([release, {...release, id: 2, title: '画像のない作品', artwork: null}]),
			},
		},
		known: {light: [CONTRAST, 'time']},
	},
	{
		name: '作品',
		path: '/discography/1',
		ready: '作品の紹介文',
		options: {
			responses: {
				[`${cms}/discographies/1`]: json({
					...release,
					detailComponent: [
						{id: 1, title: '作曲', body: 'しなちくシステム', url: null},
						{id: 2, title: '特設サイト', body: '最初の作品', url: 'https://example.invalid/'},
					],
					buyComponent: [{id: 1, store: '通販', url: 'https://example.invalid/'}],
					dlComponent: [{id: 1, name: '配信', url: 'https://example.invalid/'}],
					demoComponent: [
						{id: 1, title: '試聴', iframe: `<iframe src="${player}"></iframe>`},
						{id: 2, title: '許可していない試聴', iframe: '<iframe src="https://example.invalid/"></iframe>'},
					],
				}),
				[player]: playerPage,
			},
		},
	},
	{name: '用語集', path: '/glossary', ready: 'ゴママヨサラダ'},
	{name: 'ほに', path: '/glossary/honi', ready: '『ほに』とは'},
	{
		name: 'ゴママヨ',
		path: '/glossary/gomamayo',
		ready: '『ゴママヨサラダ』とは',
		options: {responses: {[gomamayoPlayer]: playerPage}},
	},
	{name: '404', path: '/404', ready: 'サイトトップに戻る'},
];

/** 操作や通信の結果で、一時的に現れる表示 */
const states: readonly Scene[] = [
	{
		name: 'ページを読み込み中',
		path: '/',
		ready: 'おしらせ',
		options: {responses: {[notifications]: pending}},
		isLoading: true,
	},
	{
		name: 'モバイルメニューを開いたとき',
		path: '/',
		ready: '最初のおしらせ',
		options: {viewport: {width: 375, height: 812}},
		prepare: async page => {
			await page.getByRole('button', {name: 'メニューを開きます'}).click();
			await page.getByRole('button', {name: 'メニューを閉じます'}).waitFor();
		},
	},
	{
		name: '本文へ移動するボタンが現れたとき',
		path: '/',
		ready: '最初のおしらせ',
		prepare: async page => {
			await page.getByRole('button', {name: '本文へ移動'}).focus();
		},
	},
	{
		name: 'コピーを通知したとき',
		path: '/discography/1',
		ready: '楽曲情報をコピーしました!',
		options: {permissions: ['clipboard-write']},
		prepare: page => page.getByRole('button', {name: 'このページのURLをコピーします'}).click(),
	},
	{
		name: 'コピーの失敗を通知したとき',
		path: '/discography/1',
		ready: 'コピーできませんでした',
		options: {expectedError: '許可されていない'},
		prepare: async page => {
			await page.evaluate(() => {
				navigator.clipboard.writeText = () => Promise.reject(new DOMException('許可されていない', 'NotAllowedError'));
			});
			await page.getByRole('button', {name: 'このページのURLをコピーします'}).click();
		},
	},
	{name: 'デボビゲゴを生成中', path: '/', ready: '生成中…', options: {responses: {[debobi]: pending}}},
	{
		name: 'トップの通信に失敗したとき',
		path: '/',
		ready: 'おしらせを読み込めませんでした',
		options: {responses: {[notifications]: failure, [debobi]: failure}},
		prepare: page => page.getByText('生成できませんでした').waitFor(),
	},
	{
		name: 'Aboutの通信に失敗したとき',
		path: '/about',
		ready: '紹介文を読み込めませんでした',
		options: {responses: {[`${cms}/about`]: failure}},
	},
	{
		name: 'ブログの記事がないとき',
		path: '/blog',
		ready: 'まだ記事がありません',
		options: {responses: {[articleCount]: json(0), [firstArticles]: json([])}},
	},
	{
		name: 'ブログの通信に失敗したとき',
		path: '/blog',
		ready: '記事を読み込めませんでした',
		options: {responses: {[articleCount]: failure, [firstArticles]: failure}},
		prepare: page => page.getByText('件数を読み込めませんでした').waitFor(),
	},
	{
		name: 'タグの記事がないとき',
		path: '/blog/tag/ない',
		ready: '記事が見つかりませんでした',
		options: {responses: allArticles},
	},
	{
		name: 'タグの通信に失敗したとき',
		path: '/blog/tag/音楽',
		ready: '記事を読み込めませんでした',
		options: {responses: {[articlesAfter(0)]: failure}},
	},
	{
		name: '記事の通信に失敗したとき',
		path: '/blog/article/1',
		ready: '記事を読み込めませんでした',
		options: {responses: {[`${cms}/blogs/1`]: failure}},
	},
	{
		name: '作品がないとき',
		path: '/discography',
		ready: 'まだ作品がありません',
		options: {responses: {[`${cms}/discographies`]: json([])}},
	},
	{
		name: '作品一覧の通信に失敗したとき',
		path: '/discography',
		ready: '作品を読み込めませんでした',
		options: {responses: {[`${cms}/discographies`]: failure}},
	},
];

suite('アクセシビリティの自動検査', () => {
	const site = useSite();

	async function scan(scene: Scene, theme: Theme, width: number) {
		const {path, ready, options, prepare, isLoading = false} = scene;
		const page = await site.open(path, {theme, viewport: {width, height: 900}, ...options});
		await prepare?.(page);
		await page.getByText(ready, {exact: true}).waitFor();
		await page.getByRole('status', {name: 'ページを読み込み中'}).waitFor({state: isLoading ? 'visible' : 'detached'});

		const problems = await findProblems(page, scene.known?.[theme]);
		return problems.map(problem => `${theme}テーマの幅${page.viewportSize()?.width}px: ${problem}`);
	}

	// NOTE: 1つの画面の検査を同時に進めて、CIの待ち時間を短くする
	test.each(screens)('画面: $name', async scene => {
		const problems = await Promise.all([
			scan(scene, 'light', 1280),
			scan(scene, 'light', 375),
			scan(scene, 'dark', 1280),
			scan(scene, 'dark', 375),
		]);

		expect(problems.flat()).toEqual([]);
	});

	test.each(states)('状態: $name', async scene => {
		const problems = await Promise.all([scan(scene, 'light', 1280), scan(scene, 'dark', 1280)]);

		expect(problems.flat()).toEqual([]);
	});
});

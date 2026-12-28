import {Marked} from 'marked';
import {environment} from '../../../environments/environment';
import {markedOptionsFactory} from './options';

const render = (markdown: string) => new Marked({renderer: markedOptionsFactory().renderer}).parseInline(markdown);

suite('記事のMarkdownの回帰テスト', () => {
	test.each([`${location.protocol}//${location.hostname}.evil.test/`, '//other.invalid/path'])(
		'サイト内と似た書き方でも、外部のサイトは別のタブで開く: %s',
		url => {
			expect(render(`[資料](${url})`)).toContain('target="_blank"');
		},
	);

	test('ページ内の見出しへのリンクは、別のタブで開かない', () => {
		expect(render('[目次](#section)')).not.toContain('target=');
	});

	test('スキームを省略した外部の画像を、CMSの画像として扱わない', () => {
		const html = render('![写真](//other.invalid/photo.png)');

		expect(html).toContain('src="//other.invalid/photo.png"');
		expect(html).not.toContain(environment.cmsUrl);
	});
});

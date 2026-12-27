import {observedEmbeds} from '../../../../test/fixtures/observed-media-embeds';
import {readEmbedHtml} from './embed-html';

const youtube = 'https://www.youtube.com/embed/EDfYEwWGhlg';
const read = (html: unknown) => readEmbedHtml(html, document);

describe('CMSの埋め込みHTML', () => {
	it('プレーヤーのURLだけを取り出し、CMSの属性は引き継がない', () => {
		const html = `<iframe src="${youtube}" style="position:fixed;inset:0" allow="camera;microphone" sandbox="allow-top-navigation" title="untrusted" class="fixed"></iframe>`;

		expect(read(html)).toEqual({
			type: 'media',
			media: {provider: 'youtube', src: youtube, height: null, watchUrl: 'https://www.youtube.com/watch?v=EDfYEwWGhlg'},
		});
	});

	it.each(
		observedEmbeds.flatMap(({releaseId, demoId, html}) => (html === null ? [] : [[releaseId, demoId, html] as const])),
	)('公開済みの作品%iの試聴%iを、これまで通り表示できる', (_releaseId, _demoId, html) => {
		const embed = read(html);
		if (embed.type !== 'media') throw new Error('プレーヤーとして扱われていない');

		const published = new URL(/\bsrc="([^"]+)"/.exec(html)![1]!);
		const admitted = new URL(embed.media.src);
		expect(admitted.origin + admitted.pathname).toBe(published.origin + published.pathname);
		expect(admitted.searchParams.get('url')).toBe(published.searchParams.get('url'));
	});

	it.each([
		['null', null],
		['undefined', undefined],
		['空文字', ''],
		['空白だけ', ' \n '],
	])('%sは、試聴なしとして扱う', (_, html) => {
		expect(read(html)).toEqual({type: 'empty'});
	});

	it.each([
		['スクリプト付き', `<script>unsafe()</script><iframe src="${youtube}"></iframe>`],
		['画像付き', `<img src="https://evil.test/probe"><iframe src="${youtube}"></iframe>`],
		['イベント属性付き', `<iframe src="${youtube}" onload="unsafe()"></iframe>`],
		['srcdoc付き', `<iframe src="${youtube}" srcdoc="<script>unsafe()</script>"></iframe>`],
		['SVGの中のiframe', `<svg><iframe src="${youtube}"></iframe></svg>`],
		['templateの中のiframe', `<template><iframe src="${youtube}"></iframe></template>`],
		['段落の中のiframe', `<p>説明<iframe src="${youtube}"></iframe></p>`],
		['複数のiframe', `<iframe src="${youtube}"></iframe><iframe src="${youtube}"></iframe>`],
		['URLのないiframe', '<iframe></iframe>'],
		['未対応のプレーヤー', '<iframe src="https://player.example.test/embed/1"></iframe>'],
		['JavaScriptのURL', '<iframe src="javascript:unsafe()"></iframe>'],
		['コメント', '<!-- iframe -->'],
		['object', '<object data="https://evil.test"></object>'],
		['長すぎるHTML', 'x'.repeat(16_385)],
		['数値', 123],
		['オブジェクト', {}],
	])('%sは、表示しない', (_, html) => {
		expect(read(html)).toEqual({type: 'blocked'});
	});
});

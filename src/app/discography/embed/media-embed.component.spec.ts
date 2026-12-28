import {render, screen} from '@testing-library/angular';
import {vi} from 'vitest';
import {FakeResizeObserver} from '../../../test-support/resize-observer';
import {MediaEmbedComponent} from './media-embed.component';

const players = {
	SoundCloud:
		'<iframe src="https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/911614594"></iframe>',
	Spotify: '<iframe src="https://open.spotify.com/embed/track/5OkcBpFUdMIVYpjc88RMC6?utm_source=generator"></iframe>',
	YouTube: '<iframe src="https://www.youtube.com/embed/EDfYEwWGhlg" width="560" height="315"></iframe>',
};

const renderEmbed = (html: string | null, title: string | null = null) =>
	render(MediaEmbedComponent, {inputs: {html, title}});

suite('試聴プレーヤー', () => {
	beforeEach(() => {
		FakeResizeObserver.reset(375);
		vi.stubGlobal('ResizeObserver', FakeResizeObserver);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	suite('プレーヤーの名前', () => {
		test.each(Object.entries(players))('%sの名前に、曲名とサービス名を並べる', async (provider, html) => {
			await renderEmbed(html, '曲名');

			expect(screen.getByTitle(`曲名 — ${provider}`)).toBeInstanceOf(HTMLIFrameElement);
		});

		test.each([null, ''])('曲名が%jなら、サービス名だけで伝える', async title => {
			await renderEmbed(players.YouTube, title);

			expect(screen.getByTitle('YouTubeで試聴')).toBeTruthy();
		});

		test('曲名に含まれるHTMLは、ただの文字として扱う', async () => {
			await renderEmbed(players.YouTube, '<img onerror="unsafe()">');

			expect(screen.getByTitle('<img onerror="unsafe()"> — YouTube')).toBeTruthy();
			expect(screen.queryByRole('img')).toBeNull();
		});
	});

	suite('プレーヤーの権限', () => {
		test.each([
			['SoundCloud', players.SoundCloud, 'autoplay', '166'],
			['Spotify', players.Spotify, 'autoplay; encrypted-media', '80'],
			['YouTube', players.YouTube, 'autoplay; encrypted-media; fullscreen; picture-in-picture', null],
		] satisfies readonly [provider: string, html: string, allow: string, height: string | null][])(
			'%sに必要なものだけを、サイト側で決めて与える',
			async (provider, html, allow, height) => {
				const untrusted = 'allow="camera" sandbox="allow-top-navigation" style="position:fixed"';
				await renderEmbed(html.replace('<iframe', `<iframe ${untrusted}`));

				const frame = screen.getByTitle(`${provider}で試聴`);
				expect(frame.getAttribute('allow')).toBe(allow);
				expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin');
				expect(frame.getAttribute('height')).toBe(height);
				expect(frame.getAttribute('style')).toBeNull();
				expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
				expect(frame.getAttribute('loading')).toBe('lazy');
			},
		);
	});

	suite('内容の切り替え', () => {
		test('別のサービスへ替わると、前のプレーヤーを残さない', async () => {
			const {rerender} = await renderEmbed(players.YouTube);

			await rerender({inputs: {html: players.Spotify, title: null}});

			expect(screen.queryByTitle('YouTubeで試聴')).toBeNull();
			expect(screen.getByTitle('Spotifyで試聴')).toBeTruthy();
		});

		test('表示できない埋め込みは、そのことを伝える', async () => {
			const {rerender} = await renderEmbed(players.YouTube);

			await rerender({inputs: {html: '<iframe src="https://evil.test/"></iframe>', title: null}});
			expect(screen.queryByTitle('YouTubeで試聴')).toBeNull();
			expect(screen.getByRole('status').textContent).toContain('表示できません');

			await rerender({inputs: {html: null, title: null}});
			expect(screen.queryByRole('status')).toBeNull();
		});
	});

	suite('YouTubeが求める最小の幅', () => {
		test('下回る間は、プレーヤーを外して動画ページへのリンクにする', async () => {
			FakeResizeObserver.width = 199;
			const {fixture} = await renderEmbed(players.YouTube);

			expect(screen.queryByTitle('YouTubeで試聴')).toBeNull();
			const link = screen.getByRole('link', {name: 'YouTubeで開く'});
			expect(link.getAttribute('href')).toBe('https://www.youtube.com/watch?v=EDfYEwWGhlg');
			expect(link.getAttribute('rel')).toBe('noopener noreferrer');

			FakeResizeObserver.resize(200);
			await fixture.whenStable();
			expect(screen.getByTitle('YouTubeで試聴')).toBeTruthy();
			expect(screen.queryByRole('link')).toBeNull();

			FakeResizeObserver.resize(199);
			await fixture.whenStable();
			expect(screen.queryByTitle('YouTubeで試聴')).toBeNull();
			expect(screen.getByRole('link', {name: 'YouTubeで開く'})).toBeTruthy();
		});

		test('画面から外れると、幅の監視をやめる', async () => {
			const {fixture} = await renderEmbed(players.YouTube);
			expect(FakeResizeObserver.observing.size).toBe(1);

			fixture.destroy();
			expect(FakeResizeObserver.observing.size).toBe(0);
		});
	});
});

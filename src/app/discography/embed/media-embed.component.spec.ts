import {render, screen} from '@testing-library/angular';
import {vi} from 'vitest';
import {MediaEmbedComponent} from './media-embed.component';

const players = {
	SoundCloud:
		'<iframe src="https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/911614594"></iframe>',
	Spotify: '<iframe src="https://open.spotify.com/embed/track/5OkcBpFUdMIVYpjc88RMC6?utm_source=generator"></iframe>',
	YouTube: '<iframe src="https://www.youtube.com/embed/EDfYEwWGhlg" width="560" height="315"></iframe>',
};

/** JSDOMにないResizeObserverの代わりに、要素の幅をテストから決める */
class FakeResizeObserver {
	static width = 375;
	static readonly observing = new Set<FakeResizeObserver>();

	static resize(width: number) {
		FakeResizeObserver.width = width;
		FakeResizeObserver.observing.forEach(observer => observer.#deliver());
	}

	constructor(readonly callback: (entries: readonly Pick<ResizeObserverEntry, 'contentRect'>[]) => void) {}

	observe() {
		FakeResizeObserver.observing.add(this);
		this.#deliver();
	}

	disconnect() {
		FakeResizeObserver.observing.delete(this);
	}

	#deliver() {
		this.callback([{contentRect: new DOMRectReadOnly(0, 0, FakeResizeObserver.width, 0)}]);
	}
}

const renderEmbed = (html: string | null, title: string | null = null) =>
	render(MediaEmbedComponent, {inputs: {html, title}});

describe('試聴プレーヤー', () => {
	beforeEach(() => {
		FakeResizeObserver.width = 375;
		FakeResizeObserver.observing.clear();
		vi.stubGlobal('ResizeObserver', FakeResizeObserver);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	describe('プレーヤーの名前', () => {
		it.each(Object.entries(players))('%sの名前に、曲名とサービス名を並べる', async (provider, html) => {
			await renderEmbed(html, '曲名');

			expect(screen.getByTitle(`曲名 — ${provider}`)).toBeInstanceOf(HTMLIFrameElement);
		});

		it.each([null, ''])('曲名が%jなら、サービス名だけで伝える', async title => {
			await renderEmbed(players.YouTube, title);

			expect(screen.getByTitle('YouTubeで試聴')).toBeTruthy();
		});

		it('曲名に含まれるHTMLは、ただの文字として扱う', async () => {
			await renderEmbed(players.YouTube, '<img onerror="unsafe()">');

			expect(screen.getByTitle('<img onerror="unsafe()"> — YouTube')).toBeTruthy();
			expect(screen.queryByRole('img')).toBeNull();
		});
	});

	describe('プレーヤーの権限', () => {
		it.each([
			['SoundCloud', players.SoundCloud, 'autoplay', '166'],
			['Spotify', players.Spotify, 'autoplay; encrypted-media', '80'],
			['YouTube', players.YouTube, 'autoplay; encrypted-media; fullscreen; picture-in-picture', null],
		])('%sに必要なものだけを、サイト側で決めて与える', async (provider, html, allow, height) => {
			await renderEmbed(
				html.replace('<iframe', '<iframe allow="camera" sandbox="allow-top-navigation" style="position:fixed"'),
			);

			const frame = screen.getByTitle(`${provider}で試聴`);
			expect(frame.getAttribute('allow')).toBe(allow);
			expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin');
			expect(frame.getAttribute('height')).toBe(height);
			expect(frame.getAttribute('style')).toBeNull();
			expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
			expect(frame.getAttribute('loading')).toBe('lazy');
		});
	});

	describe('内容の切り替え', () => {
		it('別のサービスへ替わると、前のプレーヤーを残さない', async () => {
			const {rerender} = await renderEmbed(players.YouTube);

			await rerender({inputs: {html: players.Spotify, title: null}});

			expect(screen.queryByTitle('YouTubeで試聴')).toBeNull();
			expect(screen.getByTitle('Spotifyで試聴')).toBeTruthy();
		});

		it('表示できない埋め込みは、そのことを伝える', async () => {
			const {rerender} = await renderEmbed(players.YouTube);

			await rerender({inputs: {html: '<iframe src="https://evil.test/"></iframe>', title: null}});
			expect(screen.queryByTitle('YouTubeで試聴')).toBeNull();
			expect(screen.getByRole('status').textContent).toContain('表示できません');

			await rerender({inputs: {html: null, title: null}});
			expect(screen.queryByRole('status')).toBeNull();
		});
	});

	describe('YouTubeが求める最小の幅', () => {
		it('下回る間は、プレーヤーを外して動画ページへのリンクにする', async () => {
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

		it('画面から外れると、幅の監視をやめる', async () => {
			const {fixture} = await renderEmbed(players.YouTube);
			expect(FakeResizeObserver.observing.size).toBe(1);

			fixture.destroy();
			expect(FakeResizeObserver.observing.size).toBe(0);
		});
	});
});

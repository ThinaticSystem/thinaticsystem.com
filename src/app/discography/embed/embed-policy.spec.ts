import {admitPlayerUrl} from './embed-policy';

const youtube = 'https://www.youtube.com/embed/EDfYEwWGhlg';
const spotify = 'https://open.spotify.com/embed/track/5OkcBpFUdMIVYpjc88RMC6';
const track = 'https://api.soundcloud.com/tracks/911614594';
const soundcloud = `https://w.soundcloud.com/player/?url=${encodeURIComponent(track)}`;

suite('試聴プレーヤーのURL', () => {
	suite('許可するもの', () => {
		test('YouTubeは、動画ページへのリンクも合わせて返す', () => {
			expect(admitPlayerUrl(youtube)).toEqual({
				provider: 'youtube',
				src: youtube,
				height: null,
				watchUrl: 'https://www.youtube.com/watch?v=EDfYEwWGhlg',
			});
		});

		test('YouTubeのCookieを使わないホストは、そのまま保つ', () => {
			const nocookie = youtube.replace('www.youtube.com', 'www.youtube-nocookie.com');

			expect(admitPlayerUrl(nocookie)?.src).toBe(nocookie);
		});

		test('Spotifyは、計測用のパラメーターを取り除く', () => {
			expect(admitPlayerUrl(`${spotify}?utm_source=generator`)).toEqual({
				provider: 'spotify',
				src: spotify,
				height: 80,
			});
		});

		test('SoundCloudは、見た目の指定を残し、自動再生を止める', () => {
			const player = admitPlayerUrl(`${soundcloud}&color=%23ABCDEF&show_comments=false`)!;

			expect(player.provider).toBe('soundcloud');
			expect(Object.fromEntries(new URL(player.src).searchParams)).toEqual({
				url: track,
				auto_play: 'false',
				color: '#abcdef',
				show_comments: 'false',
			});
		});

		test('SoundCloudの高さは、画像を大きく見せる指定に合わせる', () => {
			expect(admitPlayerUrl(soundcloud)?.height).toBe(166);
			expect(admitPlayerUrl(`${soundcloud}&visual=true`)?.height).toBe(300);
		});
	});

	suite('許可しないもの', () => {
		test.each([
			['HTTP', 'http://www.youtube.com/embed/EDfYEwWGhlg'],
			['JavaScript', 'javascript:alert(1)'],
			['データURL', 'data:text/html,unsafe'],
			['相対URL', '/embed/EDfYEwWGhlg'],
			['よく似たYouTubeのホスト', 'https://www.youtube.com.evil.test/embed/EDfYEwWGhlg'],
			['よく似たSoundCloudのホスト', soundcloud.replace('w.soundcloud.com', 'w.soundcloud.com.evil.test')],
			['利用者情報に見せかけた別のホスト', 'https://www.youtube.com@evil.test/embed/EDfYEwWGhlg'],
			['バックスラッシュで見せかけた別のホスト', 'https://www.youtube.com\\@evil.test/embed/EDfYEwWGhlg'],
			['YouTubeの利用者情報', 'https://user:password@www.youtube.com/embed/EDfYEwWGhlg'],
			['Spotifyの利用者情報', spotify.replace('https://', 'https://user:password@')],
			['既定以外のポート', 'https://www.youtube.com:8443/embed/EDfYEwWGhlg'],
			['フラグメント', `${youtube}#fragment`],
		] satisfies readonly [name: string, url: string][])('%sは、許可しない', (_, url) => {
			expect(admitPlayerUrl(url)).toBeNull();
		});

		test.each([
			['YouTubeの自動再生', `${youtube}?autoplay=1`],
			['YouTubeの転送先', `${youtube}?redirect=https://evil.test`],
			['YouTubeの動画ページ', 'https://www.youtube.com/watch?v=EDfYEwWGhlg'],
			['YouTubeの短すぎるID', 'https://www.youtube.com/embed/short'],
			['YouTubeの余分なパス', `${youtube}/extra`],
			['Spotifyの短すぎるID', 'https://open.spotify.com/embed/track/short'],
			['Spotifyのアルバム', spotify.replace('track', 'album')],
			['Spotifyの重複したパラメーター', `${spotify}?utm_source=x&utm_source=y`],
			['SoundCloud以外の曲', 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fevil.test%2Ftracks%2F123'],
			['SoundCloudのプレイリスト', soundcloud.replace('tracks', 'playlists')],
			['SoundCloudの重複した曲', `${soundcloud}&url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F2`],
			['SoundCloudの自動再生', `${soundcloud}&auto_play=true`],
			['SoundCloudの不正な色', `${soundcloud}&color=red`],
			['SoundCloudの不正な真偽値', `${soundcloud}&visual=1`],
			['SoundCloudの未知の指定', `${soundcloud}&unknown=true`],
		] satisfies readonly [name: string, url: string][])('%sは、許可しない', (_, url) => {
			expect(admitPlayerUrl(url)).toBeNull();
		});

		test.each([
			['末尾の改行', `${youtube}\n`],
			['曲のURLに続く、符号化した改行', `${soundcloud}%0A`],
			['色に続く、符号化した改行', `${soundcloud}&color=%23ABCDEF%0A`],
			['NUL文字', `${youtube}\u0000`],
			['長すぎるURL', 'x'.repeat(4_097)],
		] satisfies readonly [name: string, url: string][])('%sは、許可しない', (_, url) => {
			expect(admitPlayerUrl(url)).toBeNull();
		});
	});
});

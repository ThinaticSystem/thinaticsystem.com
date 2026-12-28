export type MediaEmbed =
	| {
			readonly provider: 'soundcloud' | 'spotify';
			readonly src: string;
			readonly height: number;
	  }
	| {
			readonly provider: 'youtube';
			readonly src: string;
			readonly height: null;
			readonly watchUrl: string;
	  };

const soundCloudFlags = ['hide_related', 'show_comments', 'show_user', 'show_reposts', 'show_teaser', 'visual'];

/**
 * 許可したプレーヤーのURLだけを受け付ける
 * @returns 受け取ったURLではなく、検査した値から組み直したURL。許可しない場合は`null`
 */
export function admitPlayerUrl(value: string): MediaEmbed | null {
	// NOTE: URLは制御文字や空白を黙って取り除き、バックスラッシュを区切りとして扱うので、先に拒否する
	if (value.length > 4_096 || /[\s\\\p{Cc}]/u.test(value) || !URL.canParse(value)) return null;

	const url = new URL(value);
	if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return null;

	const names = [...url.searchParams.keys()];
	if (new Set(names).size !== names.length) return null;

	switch (url.hostname) {
		case 'w.soundcloud.com':
			return admitSoundCloud(url);
		case 'open.spotify.com':
			return admitSpotify(url);
		case 'www.youtube.com':
		case 'www.youtube-nocookie.com':
			return admitYouTube(url);
		default:
			return null;
	}
}

function admitSoundCloud({pathname, searchParams}: URL): MediaEmbed | null {
	if (pathname !== '/player/' || !searchParams.has('url')) return null;

	const player = new URL('https://w.soundcloud.com/player/');
	player.searchParams.set('auto_play', 'false');

	for (const [name, value] of searchParams) {
		if (name === 'url' && /^https:\/\/api\.soundcloud\.com\/tracks\/\d+$/.test(value))
			player.searchParams.set(name, value);
		else if (name === 'color' && /^#[\da-f]{6}$/i.test(value)) player.searchParams.set(name, value.toLowerCase());
		else if (soundCloudFlags.includes(name) && /^(true|false)$/.test(value)) player.searchParams.set(name, value);
		else if (name !== 'auto_play' || value !== 'false') return null;
	}

	return {provider: 'soundcloud', src: player.href, height: player.searchParams.get('visual') === 'true' ? 300 : 166};
}

function admitSpotify({pathname, searchParams}: URL): MediaEmbed | null {
	const [, track] = /^\/embed\/track\/([a-z\d]{22})$/i.exec(pathname) ?? [];
	if (!track || [...searchParams.keys()].some(name => name !== 'utm_source')) return null;

	return {provider: 'spotify', src: `https://open.spotify.com/embed/track/${track}`, height: 80};
}

function admitYouTube({hostname, pathname, searchParams}: URL): MediaEmbed | null {
	const [, video] = /^\/embed\/([\w-]{11})$/.exec(pathname) ?? [];
	if (!video || searchParams.size > 0) return null;

	return {
		provider: 'youtube',
		src: `https://${hostname}/embed/${video}`,
		height: null,
		watchUrl: `https://www.youtube.com/watch?v=${video}`,
	};
}

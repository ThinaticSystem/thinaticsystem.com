import type {Blog} from '../app/interfaces/blog';
import type {Discography} from '../app/interfaces/discography';

export interface ApiResponse {
	readonly status: number;
	readonly contentType?: string;
	readonly headers?: Record<string, string>;
	readonly body?: string;
}

const date = '2024-01-01T00:00:00.000Z';

const picture = `
  <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96">
    <rect width="96" height="96" fill="#82b38e"/>
  </svg>
`;

export const article: Blog = {
	id: 1,
	title: '最初の記事',
	body: '記事の本文\n\n**太字**と[資料](https://example.invalid/reader)\n\n![挿絵](/uploads/picture.svg)',
	created_at: date,
	blogTags: [{id: 1, tag: '音楽'}],
	eyecatch: null,
};

export const release: Discography = {
	id: 1,
	title: '最初の作品',
	release: date,
	detail: '作品の紹介文',
	detailComponent: [{id: 1, title: '作曲', body: 'しなちくシステム', url: null}],
	buyComponent: [],
	dlComponent: [],
	demoComponent: [],
	artwork: {
		alternativeText: '最初の作品のジャケット',
		url: '/uploads/picture.svg',
		width: 96,
		formats: {small: {url: '/uploads/picture.svg', width: 96}},
	},
};

const cms: Readonly<Record<string, unknown>> = {
	'/notifications': [{id: 1, title: '最初のおしらせ', url: '/', published_at: date}],
	'/blogs/count': 1,
	'/blogs/1': article,
	'/blogs?_sort=published_at:desc&_limit=6&_start=0': [article],
	'/discographies': [release],
	'/discographies/1': release,
	'/about': {title: 'About', body: '# サイトについて\n\nサイトの紹介文'},
};

export const json = (value: unknown): ApiResponse => ({
	status: 200,
	contentType: 'application/json',
	headers: {'access-control-allow-origin': '*'},
	body: JSON.stringify(value),
});

/** 公開APIの代わりに返す、既定の応答。用意していないURLには`null`を返す */
export function responseFor(url: string): ApiResponse | null {
	const {host, pathname, search} = new URL(url);

	if (host === 'cms.thinaticsystem.com') {
		if (pathname.startsWith('/uploads/')) return {status: 200, contentType: 'image/svg+xml', body: picture};

		const value = cms[pathname + search];
		return value === undefined ? null : json(value);
	}

	switch (url) {
		case 'https://thinaticsystem.com/workers/patrons':
			return json([]);
		case 'https://api.thinaticsystem.com/v1/debobigego':
			return json({generated: 'テストデボビ'});
		default:
			return null;
	}
}

import {notificationLink} from './notification-link';

const ORIGIN = 'https://site.invalid';

describe('お知らせのリンク先', () => {
	it.each(['/blog?q=a%26b#fragment', 'https://site.invalid/blog?q=a%26b#fragment'])(
		'サイト内のURLは、パスだけを取り出す: %s',
		url => {
			expect(notificationLink(url, ORIGIN)).toEqual({type: 'internal', url: '/blog?q=a%26b#fragment'});
		},
	);

	it.each(['https://other.invalid/path', '//other.invalid/path', 'https://site.invalid.evil/path'])(
		'別のサイトは、外部リンクとして扱う: %s',
		url => {
			expect(notificationLink(url, ORIGIN).type).toBe('external');
		},
	);

	it.each([null, '', 'javascript:alert(1)', 'data:text/html,evil', 'https://[broken', 'https://user@site.invalid/'])(
		'危険なURLや壊れたURLは、リンクにしない: %s',
		url => {
			expect(notificationLink(url, ORIGIN)).toEqual({type: 'unlinked'});
		},
	);
});

import {notificationLink} from './notification-link';

describe('Notification URL policy', () => {
	it.each(['/blog?q=a%26b#fragment', 'https://site.invalid/blog?q=a%26b#fragment'])(
		'keeps an internal path, query and fragment for %s',
		url => {
			expect(notificationLink(url, 'https://site.invalid')).toEqual({type: 'internal', url: '/blog?q=a%26b#fragment'});
		},
	);

	it.each(['https://other.invalid/path', '//other.invalid/path', 'https://site.invalid.evil/path'])(
		'retains native external navigation for %s',
		url => {
			expect(notificationLink(url, 'https://site.invalid').type).toBe('external');
		},
	);

	it.each([null, '', 'javascript:alert(1)', 'data:text/html,evil', 'https://[broken', 'https://user@site.invalid/'])(
		'does not link unsafe or malformed value %s',
		url => {
			expect(notificationLink(url, 'https://site.invalid')).toEqual({type: 'unlinked'});
		},
	);
});

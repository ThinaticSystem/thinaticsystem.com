export type NotificationLink =
	| {readonly type: 'internal'; readonly url: string}
	| {readonly type: 'external'; readonly url: string}
	| {readonly type: 'unlinked'};

/** Untrusted CMS URLs become safe native links, not imperative click handlers. */
export function notificationLink(value: unknown, origin: string): NotificationLink {
	if (typeof value !== 'string' || value.trim() === '') return {type: 'unlinked'};
	let url: URL;
	try {
		url = new URL(value, origin);
	} catch {
		return {type: 'unlinked'};
	}
	if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return {type: 'unlinked'};
	return url.origin === origin
		? {type: 'internal', url: url.pathname + url.search + url.hash}
		: {type: 'external', url: url.href};
}

export type NotificationLink =
	| {readonly type: 'internal'; readonly url: string}
	| {readonly type: 'external'; readonly url: string}
	| {readonly type: 'unlinked'};

/** お知らせのURLを、サイト内の画面、外部のページ、リンクにしないものに分ける */
export function notificationLink(value: unknown, origin: string): NotificationLink {
	if (typeof value !== 'string' || value.trim() === '' || !URL.canParse(value, origin)) return {type: 'unlinked'};

	const url = new URL(value, origin);
	if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return {type: 'unlinked'};

	return url.origin === origin
		? {type: 'internal', url: url.pathname + url.search + url.hash}
		: {type: 'external', url: url.href};
}

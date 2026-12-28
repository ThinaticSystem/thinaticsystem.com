/**
 * プレビュー専用のWorker
 *
 * 支援者APIは本番のサイトからしか呼べないので、プレビューでは同じオリジンで中継する
 */

const UPSTREAM_URL = 'https://thinaticsystem.com/workers/patrons';
const TIMEOUT_IN_MS = 8_000;
const MAX_SIZE_IN_BYTES = 64 * 1_024;

export default {
	/**
	 * @param {Request} request
	 * @param {{readonly ASSETS: {readonly fetch: (request: Request) => Promise<Response>}}} env
	 * @returns {Promise<Response>}
	 */
	async fetch(request, env) {
		if (new URL(request.url).pathname !== '/workers/patrons') return env.ASSETS.fetch(request);
		if (request.method !== 'GET') return respond(405, {error: 'method_not_allowed'}, {Allow: 'GET'});

		try {
			// NOTE: 受け取ったクエリやCookieは、支援者APIへ渡さない
			const upstream = await fetch(UPSTREAM_URL, {
				headers: {Accept: 'application/json'},
				redirect: 'manual',
				signal: AbortSignal.timeout(TIMEOUT_IN_MS),
			});
			if (!upstream.ok) return respond(502, {error: 'patrons_upstream_unavailable'});

			return respond(200, pickPublicFields(await readJson(upstream)));
		} catch (error) {
			return error instanceof DOMException && error.name === 'TimeoutError'
				? respond(504, {error: 'patrons_upstream_timeout'})
				: respond(502, {error: 'patrons_upstream_invalid'});
		}
	},
};

/**
 * @param {number} status
 * @param {unknown} body
 * @param {Readonly<Record<string, string>>} [headers]
 */
function respond(status, body, headers) {
	return Response.json(body, {
		status,
		headers: {
			'Cache-Control': 'no-store',
			'X-Content-Type-Options': 'nosniff',
			...headers,
		},
	});
}

/**
 * @param {Response} response
 * @returns {Promise<unknown>}
 * @throws JSONでないか、大きすぎるとき
 */
async function readJson({body}) {
	if (body === null) throw new TypeError('支援者APIの応答に本文がない');

	const chunks = [];
	let sizeInBytes = 0;

	// NOTE: 途中で抜けると、残りの受信も取り消される
	for await (const chunk of body) {
		sizeInBytes += chunk.byteLength;
		if (sizeInBytes > MAX_SIZE_IN_BYTES) throw new RangeError('支援者APIの応答が大きすぎる');

		chunks.push(chunk);
	}

	return JSON.parse(await new Blob(chunks).text());
}

/**
 * 画面で使う項目だけを取り出す
 * @param {any} patrons
 * @throws 画面で使える形でないとき
 */
function pickPublicFields(patrons) {
	if (!Array.isArray(patrons)) throw new TypeError('支援者の一覧が配列でない');

	return patrons.map(patron => {
		const {full_name, lifetime_support_cents, patron_status} = patron.data.attributes;

		const isValid =
			typeof full_name === 'string' &&
			Number.isSafeInteger(lifetime_support_cents) &&
			lifetime_support_cents >= 0 &&
			(patron_status == null || typeof patron_status === 'string');
		if (!isValid) throw new TypeError('支援者の項目が想定と違う');

		return {data: {attributes: {full_name, lifetime_support_cents, patron_status}}};
	});
}

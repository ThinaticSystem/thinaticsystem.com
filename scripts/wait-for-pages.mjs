import {setInterval} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';

/** GitHub上での、Cloudflareの連携アプリの番号 */
const CLOUDFLARE_APP_ID = 85_455;
const INTERVAL_IN_MS = 10_000;

/** ブランチごとの配信先 */
const SITES = {
	develop: {environment: 'Staging(develop)', url: 'https://develop.thinaticsystem-com.pages.dev'},
	master: {environment: 'Production', url: 'https://thinaticsystem.com'},
};

/**
 * @typedef {object} CheckRun
 * @property {number} id
 * @property {string | null} conclusion 終わっていないときは`null`
 * @property {{readonly summary: string | null}} output
 */

/**
 * コミットに付いたCloudflare Pagesのチェックから、ブランチの配信の結果を選ぶ
 * @param {readonly CheckRun[]} checkRuns
 * @param {keyof typeof SITES} branch
 * @returns {string | null} 配信が終わっていないときは`null`
 */
export function findConclusion(checkRuns, branch) {
	// NOTE: 本番の配信には、ブランチのURLが付かない
	const expectedUrl = branch === 'master' ? undefined : SITES[branch].url;

	const [latest] = checkRuns
		.filter(({conclusion, output}) => {
			// NOTE: 同じコミットを指す別のブランチの配信を除く。URLが付くのは成功したときだけ
			return conclusion !== 'success' || findBranchUrl(output.summary ?? '') === expectedUrl;
		})
		.toSorted((a, b) => b.id - a.id);

	return latest?.conclusion ?? null;
}

/** @param {string} summary */
function findBranchUrl(summary) {
	return /Branch Preview URL:.*?href='([^']+)'/s.exec(summary)?.[1];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const {GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_REF_NAME, GITHUB_TOKEN} = process.env;
	if (GITHUB_REF_NAME !== 'develop' && GITHUB_REF_NAME !== 'master') {
		throw new Error(`配信を記録しないブランチ: ${GITHUB_REF_NAME}`);
	}

	const endpoint = `${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/commits/${GITHUB_SHA}/check-runs`;
	const query = new URLSearchParams({app_id: String(CLOUDFLARE_APP_ID), filter: 'all', per_page: '100'});

	for await (const _ of setInterval(INTERVAL_IN_MS)) {
		const response = await fetch(`${endpoint}?${query}`, {headers: {Authorization: `Bearer ${GITHUB_TOKEN}`}});
		if (!response.ok) throw new Error(`チェックを読み込めない: ${response.status}`);

		const {check_runs} = await response.json();
		const conclusion = findConclusion(check_runs, GITHUB_REF_NAME);
		if (conclusion === null) continue;

		const {environment, url} = SITES[GITHUB_REF_NAME];
		console.log(`environment=${environment}\nurl=${url}\nconclusion=${conclusion}`);
		break;
	}
}

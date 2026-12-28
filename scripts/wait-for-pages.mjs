import {setInterval} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';

/** GitHub上での、Cloudflareの連携アプリの番号 */
const CLOUDFLARE_APP_ID = 85_455;
const INTERVAL_IN_MS = 10_000;

const DEVELOP_URL = 'https://develop.thinaticsystem-com.pages.dev';

/**
 * 決まったURLで開くブランチ。ほかはPRのプレビューとして扱う
 *
 * `branchUrl`は、チェックに書かれるブランチごとのURL。本番の配信には付かない
 * @type {Readonly<Record<string, {readonly url: string, readonly branchUrl: string | undefined} | undefined>>}
 */
const SITES = {
	develop: {url: DEVELOP_URL, branchUrl: DEVELOP_URL},
	master: {url: 'https://thinaticsystem.com', branchUrl: undefined},
};

/**
 * @typedef {object} CheckRun
 * @property {number} id
 * @property {string | null} conclusion 終わっていないときは`null`
 * @property {{readonly summary: string | null}} output
 */

/**
 * コミットに付いたCloudflare Pagesのチェックから、配信の結果を選ぶ
 * @param {readonly CheckRun[]} checkRuns
 * @param {string} refName
 * @returns {{readonly conclusion: string, readonly url: string | undefined} | null} 配信が終わっていないときは`null`
 */
export function findDeployment(checkRuns, refName) {
	const site = SITES[refName];

	const [latest] = checkRuns
		.map(({id, conclusion, output}) => ({id, conclusion, ...readUrls(output.summary ?? '')}))
		.filter(({conclusion, branchUrl}) => {
			// NOTE: 同じコミットを指す別のブランチの配信を除く。URLが付くのは成功したときだけ
			return site === undefined || conclusion !== 'success' || branchUrl === site.branchUrl;
		})
		.toSorted((a, b) => b.id - a.id);
	if (!latest?.conclusion) return null;

	return {conclusion: latest.conclusion, url: site?.url ?? latest.previewUrl};
}

/** @param {string} summary */
function readUrls(summary) {
	return {
		previewUrl: /<strong>Preview URL:.*?href='(https:\/\/\w+\.thinaticsystem-com\.pages\.dev)'/s.exec(summary)?.[1],
		branchUrl: /<strong>Branch Preview URL:.*?href='([^']+)'/s.exec(summary)?.[1],
	};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const {GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_REF_NAME = '', GITHUB_TOKEN, COMMIT_SHA} = process.env;

	const endpoint = `${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/commits/${COMMIT_SHA}/check-runs`;
	const query = new URLSearchParams({app_id: String(CLOUDFLARE_APP_ID), filter: 'all', per_page: '100'});

	for await (const _ of setInterval(INTERVAL_IN_MS)) {
		const response = await fetch(`${endpoint}?${query}`, {headers: {Authorization: `Bearer ${GITHUB_TOKEN}`}});
		if (!response.ok) throw new Error(`チェックを読み込めない: ${response.status}`);

		const {check_runs} = await response.json();
		const deployment = findDeployment(check_runs, GITHUB_REF_NAME);
		if (deployment === null) continue;

		console.log(`conclusion=${deployment.conclusion}\nurl=${deployment.url ?? ''}`);
		break;
	}
}

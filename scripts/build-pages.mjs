import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';

const PREVIEW_BRANCH = 'chore/modernization-renovate';
const OUTPUT_ROOT = 'dist/app';

/** プレビューから支援者APIを同一オリジンで呼べるよう、中継用のWorkerを置く */
function writePatronsProxy() {
	const proxy = readFileSync('scripts/pages-patrons-proxy.mjs', 'utf8');
	const routes = {version: 1, include: ['/workers/patrons'], exclude: []};

	writeFileSync(
		`${OUTPUT_ROOT}/_worker.js`,
		`${proxy}\nexport default {fetch: (request, env) => handlePagesRequest(request, env)};\n`,
	);
	writeFileSync(`${OUTPUT_ROOT}/_routes.json`, `${JSON.stringify(routes)}\n`);
}

const isPages = process.env.CF_PAGES === '1';
const isPreview = isPages && process.env.CF_PAGES_BRANCH === PREVIEW_BRANCH;

// NOTE: Pagesのビルドコマンドは本番とプレビューで共通なので、設定はブランチから決める
const args = isPages ? [`--configuration=production,${isPreview ? 'preview,' : ''}pages`] : process.argv.slice(2);

const {status} = spawnSync('ng', ['build', ...args], {stdio: 'inherit'});
process.exitCode = status ?? 1;

if (status === 0 && isPages) {
	writeFileSync(`${OUTPUT_ROOT}/pages-commit-sha.txt`, execFileSync('git', ['rev-parse', 'HEAD']));
	if (isPreview) writePatronsProxy();
}

import {execFileSync, spawnSync} from 'node:child_process';
import {copyFileSync, writeFileSync} from 'node:fs';

const PREVIEW_BRANCH = 'chore/modernization-renovate';
const OUTPUT_ROOT = 'dist/app';

/** プレビューから支援者APIを同一オリジンで呼べるよう、中継用のWorkerを置く */
function placePatronsProxy() {
	const routes = {
		version: 1,
		include: ['/workers/patrons'],
		exclude: [],
	};

	copyFileSync('scripts/pages-patrons-proxy.mjs', `${OUTPUT_ROOT}/_worker.js`);
	writeFileSync(`${OUTPUT_ROOT}/_routes.json`, JSON.stringify(routes));
}

const {CF_PAGES, CF_PAGES_BRANCH} = process.env;
const isPages = CF_PAGES === '1';
const isPreview = isPages && CF_PAGES_BRANCH === PREVIEW_BRANCH;

// NOTE: Pagesのビルドコマンドは本番とプレビューで共通なので、設定はブランチから決める
const args = isPages ? [`--configuration=production,${isPreview ? 'preview,' : ''}pages`] : process.argv.slice(2);

const {status} = spawnSync('ng', ['build', ...args], {stdio: 'inherit'});
process.exitCode = status ?? 1;

if (status === 0 && isPages) {
	writeFileSync(`${OUTPUT_ROOT}/pages-commit-sha.txt`, execFileSync('git', ['rev-parse', 'HEAD']));
	if (isPreview) placePatronsProxy();
}

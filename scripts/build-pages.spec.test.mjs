import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, globSync, readFileSync} from 'node:fs';
import {describe, test} from 'node:test';

const PATRONS_API = 'https://thinaticsystem.com/workers/patrons';

function build(branch) {
	const pages = branch ? {CF_PAGES: '1', CF_PAGES_BRANCH: branch} : {CF_PAGES: '', CF_PAGES_BRANCH: ''};

	execFileSync('corepack', ['pnpm', 'build', '--configuration=production'], {env: {...process.env, ...pages}});
}

const readBundles = root =>
	globSync(`${root}/{main,chunk}-*.js`)
		.map(file => readFileSync(file, 'utf8'))
		.join('\n');

// NOTE: 前のビルドの出力が次に残らないことも確かめるため、この順に同じ出力先へビルドする
describe('サイトのビルド', () => {
	describe('Cloudflare Pagesのプレビュー', () => {
		test('公開先の直下に、支援者APIの中継を含むサイトを出力する', () => {
			build('chore/modernization-renovate');

			assert.ok(existsSync('dist/app/index.html'));
			assert.match(readFileSync('dist/app/_worker.js', 'utf8'), /export default \{fetch:/);
			assert.deepEqual(JSON.parse(readFileSync('dist/app/_routes.json', 'utf8')).include, ['/workers/patrons']);
			assert.ok(!readBundles('dist/app').includes(PATRONS_API), '支援者APIは中継を通して呼ぶ');
		});
	});

	describe('Cloudflare Pagesの本番', () => {
		test('公開先の直下に、支援者APIを直接呼ぶサイトを出力する', () => {
			build('master');

			assert.ok(existsSync('dist/app/index.html'));
			assert.ok(!existsSync('dist/app/_worker.js'), '中継を置くと、本番のAPIが自分自身を呼び続ける');
			assert.ok(readBundles('dist/app').includes(PATRONS_API));
		});

		test('深いURLでも読み込めるよう、アセットをルートからのパスで参照する', () => {
			const index = readFileSync('dist/app/index.html', 'utf8');
			const references = [...index.matchAll(/<(?:link|script)\b[^>]*\b(?:href|src)="([^"]+)"/g)].map(match => match[1]);

			assert.ok(references.length > 0);
			assert.deepEqual(
				references.filter(reference => !reference.startsWith('/')),
				[],
			);
		});

		test('ビルドしたコミットを公開先で確認できる', () => {
			const head = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'});

			assert.equal(readFileSync('dist/app/pages-commit-sha.txt', 'utf8'), head);
		});
	});

	describe('手元とCI', () => {
		test('Pages用のファイルを含めず、browserディレクトリへ出力する', () => {
			build(null);

			assert.ok(existsSync('dist/app/browser/index.html'));
			assert.deepEqual(
				['index.html', '_worker.js', 'pages-commit-sha.txt'].filter(file => existsSync(`dist/app/${file}`)),
				[],
			);
		});
	});
});

import {execFileSync} from 'node:child_process';
import {existsSync, globSync, readFileSync} from 'node:fs';

const PATRONS_API = 'https://thinaticsystem.com/workers/patrons';

function build(branch: string | null) {
	const pages = branch === null ? {CF_PAGES: '', CF_PAGES_BRANCH: ''} : {CF_PAGES: '1', CF_PAGES_BRANCH: branch};

	execFileSync('corepack', ['pnpm', 'build', '--configuration=production'], {
		env: {...process.env, ...pages},
	});
}

const read = (file: string) => readFileSync(`dist/app/${file}`, 'utf8');
const exists = (file: string) => existsSync(`dist/app/${file}`);
const readBundles = () => globSync('{main,chunk}-*.js', {cwd: 'dist/app'}).map(read).join('\n');

// NOTE: 前のビルドの出力が次に残らないことも確かめるため、この順に同じ出力先へビルドする
suite('サイトのビルド', () => {
	suite('Cloudflare Pagesのプレビュー', () => {
		test('公開先の直下に、支援者APIの中継を含むサイトを出力する', () => {
			build('chore/modernization-renovate');

			expect(exists('index.html')).toBe(true);
			expect(read('_worker.js')).toBe(readFileSync('scripts/pages-patrons-proxy.mjs', 'utf8'));
			expect(JSON.parse(read('_routes.json')).include).toEqual(['/workers/patrons']);
			expect(readBundles().includes(PATRONS_API), '支援者APIは中継を通して呼ぶ').toBe(false);
		});
	});

	suite('Cloudflare Pagesの本番', () => {
		test('公開先の直下に、支援者APIを直接呼ぶサイトを出力する', () => {
			build('master');

			expect(exists('index.html')).toBe(true);
			expect(exists('_worker.js'), '中継を置くと、本番のAPIが自分自身を呼び続ける').toBe(false);
			expect(readBundles().includes(PATRONS_API)).toBe(true);
		});

		test('深いURLでも読み込めるよう、アセットをルートからのパスで参照する', () => {
			const references = [...read('index.html').matchAll(/<(?:link|script)\b[^>]*\b(?:href|src)="([^"]+)"/g)]
				.map(match => match[1])
				.filter(reference => !URL.canParse(reference ?? '')); // ほかのサイトのURLを除く

			expect(references).not.toEqual([]);
			expect(references.filter(reference => !reference?.startsWith('/'))).toEqual([]);
		});

		test('ビルドしたコミットを公開先で確認できる', () => {
			const head = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'});

			expect(read('pages-commit-sha.txt')).toBe(head);
		});
	});

	suite('手元とCI', () => {
		test('Pages用のファイルを含めず、browserディレクトリへ出力する', () => {
			build(null);

			expect(exists('browser/index.html')).toBe(true);
			expect(['index.html', '_worker.js', 'pages-commit-sha.txt'].filter(exists)).toEqual([]);
		});
	});
});

import {findConclusion} from './wait-for-pages.mjs';

const DEVELOP_URL = 'https://develop.thinaticsystem-com.pages.dev';
const FEATURE_URL = 'https://feature.thinaticsystem-com.pages.dev';

const building = (id: number) => ({id, conclusion: null, output: {summary: 'Build in progress...'}});
const failed = (id: number) => ({id, conclusion: 'failure', output: {summary: 'Build failed.'}});
const deployed = (id: number, branchUrl?: string) => ({
	id,
	conclusion: 'success',
	output: {
		summary: [
			`<td><strong>Preview URL:</strong></td><td>\n<a href='https://0a1b2c3d.thinaticsystem-com.pages.dev'></a></td>`,
			...(branchUrl ? [`<td><strong>Branch Preview URL:</strong></td><td>\n<a href='${branchUrl}'></a></td>`] : []),
		].join('\n'),
	},
});

suite('Cloudflare Pagesの配信の結果', () => {
	test('developの配信が成功したら、成功とみなす', () => {
		expect(findConclusion([deployed(2, DEVELOP_URL), building(1)], 'develop')).toBe('success');
	});

	test('masterの配信が成功したら、成功とみなす', () => {
		expect(findConclusion([deployed(2), building(1)], 'master')).toBe('success');
	});

	test('失敗したら、失敗とみなす', () => {
		expect(findConclusion([failed(2), building(1)], 'develop')).toBe('failure');
	});

	test('やり直した配信があれば、新しいほうの結果を使う', () => {
		const checkRuns = [building(1), failed(2), building(3), deployed(4, DEVELOP_URL)];

		expect(findConclusion(checkRuns, 'develop')).toBe('success');
	});

	test.each([
		['チェックがまだ付いていない', []],
		['ビルドしている', [building(1)]],
		['失敗のあとにやり直している', [building(3), failed(2), building(1)]],
	] satisfies readonly [name: string, checkRuns: Parameters<typeof findConclusion>[0]][])(
		'%s間は、結果を決めない',
		(_, checkRuns) => {
			expect(findConclusion(checkRuns, 'develop')).toBeNull();
		},
	);

	suite('同じコミットが別のブランチからも配信されたとき', () => {
		test('PRのブランチの成功を、developの成功とみなさない', () => {
			expect(findConclusion([deployed(2, FEATURE_URL), building(1)], 'develop')).toBeNull();
		});

		test('developの成功を、masterの成功とみなさない', () => {
			expect(findConclusion([deployed(2, DEVELOP_URL), building(1)], 'master')).toBeNull();
		});

		test('masterの成功を、developの成功とみなさない', () => {
			expect(findConclusion([deployed(2), building(1)], 'develop')).toBeNull();
		});
	});
});

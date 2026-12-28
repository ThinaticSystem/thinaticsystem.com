import {findProblems} from './check-docs.mjs';

const documentWith = (body: string) => `---\ndescription: 文書の用途\ntags: [docs]\n---\n\n${body}\n`;

suite('文書の書式', () => {
	test('frontmatterがあり、リンク先が実在する文書を受け入れる', () => {
		const body = '# 見出し\n\n[手順](README.md#開発環境)と[公式](https://angular.dev)を参照';

		expect(findProblems('README.md', documentWith(body))).toEqual([]);
	});

	test('エージェント向けの文書には、frontmatterを求めない', () => {
		expect(findProblems('AGENTS.md', '# 見出し\n')).toEqual([]);
	});

	test('コードと引用の中の句点は対象にしない', () => {
		expect(findProblems('README.md', documentWith('`。`\n\n```txt\n句点。\n```'))).toEqual([]);
	});

	test.each([
		['frontmatterのない文書', '# 見出し\n', 'descriptionがない'],
		['descriptionのない文書', '---\ntags: [docs]\n---\n本文\n', 'descriptionがない'],
		['tagsのない文書', '---\ndescription: 用途\n---\n本文\n', 'tagsがない'],
		['地の文の句点', documentWith('- **項目**\n\n  説明を書いた。'), '句点がある'],
		['表の中の句点', documentWith('| 列 |\n| --- |\n| 説明。 |'), '句点がある'],
		['末尾に余分な空行がある文書', documentWith('本文\n'), '末尾が改行1つで終わっていない'],
		['存在しない相対リンク', documentWith('[手順](missing.md)'), 'リンク先がない'],
	] satisfies readonly [name: string, text: string, problem: string][])('%sを報告する', (_, text, problem) => {
		expect(findProblems('README.md', text).join('\n')).toContain(problem);
	});
});

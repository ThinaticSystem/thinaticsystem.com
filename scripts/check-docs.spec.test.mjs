import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {findProblems} from './check-docs.mjs';

const documentWith = body => `---\ndescription: 文書の用途\ntags: [docs]\n---\n\n${body}\n`;

describe('文書の書式', () => {
	test('frontmatterがあり、リンク先が実在する文書を受け入れる', () => {
		const body = '# 見出し\n\n[手順](README.md#開発環境)と[公式](https://angular.dev)を参照';

		assert.deepEqual(findProblems('AGENTS.md', documentWith(body)), []);
	});

	for (const [name, text, problem] of [
		['frontmatterのない文書', '# 見出し\n', /frontmatterがない/],
		['descriptionのない文書', '---\ntags: [docs]\n---\n本文\n', /descriptionがない/],
		['tagsのない文書', '---\ndescription: 用途\n---\n本文\n', /tagsがない/],
		['地の文の句点', documentWith('- **項目**\n\n  説明を書いた。'), /句点がある/],
		['表の中の句点', documentWith('| 列 |\n| --- |\n| 説明。 |'), /句点がある/],
		['存在しない相対リンク', documentWith('[手順](missing.md)'), /リンク先がない/],
	]) {
		test(`${name}を報告する`, () => {
			assert.match(findProblems('README.md', text).join('\n'), problem);
		});
	}

	test('コードと引用の中の句点は対象にしない', () => {
		assert.deepEqual(findProblems('README.md', documentWith('`。`\n\n```txt\n句点。\n```')), []);
	});
});

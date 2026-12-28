import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {lexer, walkTokens} from 'marked';
import {parse} from 'yaml';

/**
 * 人が読む文書の書式を調べる
 * @param {string} file 相対リンクの起点にする、文書のパス
 * @param {string} text 文書の内容
 * @returns {string[]} 見つかった問題
 */
export function findProblems(file, text) {
	const [, frontmatter, body] = /^---\n(.*?)\n---\n(.*)$/s.exec(text) ?? [];
	if (frontmatter === undefined || body === undefined) return ['frontmatterがない'];

	const problems = [];
	const {description, tags} = parse(frontmatter) ?? {};
	if (!description) problems.push('descriptionがない');
	if (!tags?.length) problems.push('tagsがない');

	if (!/[^\n]\n$/.test(body)) problems.push('末尾が改行1つで終わっていない');

	walkTokens(lexer(body), token => {
		if (token.type === 'text' && !token.tokens && token.text.includes('。')) {
			problems.push(`句点がある: ${token.text}`);
		}

		if (token.type === 'link' && !/^(?:[a-z]+:|#)/.test(token.href)) {
			const [path] = token.href.split('#');
			if (!existsSync(resolve(dirname(file), path))) problems.push(`リンク先がない: ${token.href}`);
		}
	});

	return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const list = execFileSync('git', ['ls-files', '*.md', ':!*AGENTS.md'], {encoding: 'utf8'});
	const files = list.trim().split('\n');
	const problems = files.flatMap(file => {
		return findProblems(file, readFileSync(file, 'utf8')).map(problem => `${file}: ${problem}`);
	});

	if (problems.length > 0) {
		console.error(problems.join('\n'));
		process.exitCode = 1;
	}
}

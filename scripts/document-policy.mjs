import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const yaml = require('yaml');
const marked = require('marked');

export const markdownFiles = [
	'README.md',
	'docs/architecture.md',
	'docs/current-performance.md',
	'docs/dependency-updates.md',
	'docs/functional-performance-budget.md',
	'docs/media-embed.md',
	'docs/quality.md',
	'scripts/performance/README.md',
	'src/app/services/README.md',
];

function parseFrontmatter(file, text, errors) {
	const lines = text.split(/\r?\n/);
	if (lines[0] !== '---') {
		errors.push(`${file}: missing YAML frontmatter`);
		return null;
	}
	const end = lines.indexOf('---', 1);
	if (end < 0) {
		errors.push(`${file}: unterminated YAML frontmatter`);
		return null;
	}
	let values;
	try {
		values = yaml.parse(lines.slice(1, end).join('\n'), {uniqueKeys: true});
	} catch (error) {
		errors.push(`${file}: invalid frontmatter YAML: ${error.message}`);
		return null;
	}
	if (!values || typeof values !== 'object' || Array.isArray(values)) {
		errors.push(`${file}: frontmatter must be a mapping`);
		return null;
	}
	const keys = Object.keys(values);
	if (keys.length !== 2 || keys.some(key => !['description', 'tags'].includes(key))) {
		errors.push(`${file}: frontmatter may contain only description and tags`);
	}
	if (typeof values.description !== 'string' || !values.description.trim()) {
		errors.push(`${file}: description must be non-empty string`);
	}
	const tags = values.tags;
	if (
		!Array.isArray(tags) ||
		!tags.length ||
		tags.some(tag => typeof tag !== 'string' || !tag.trim()) ||
		new Set(tags).size !== tags.length
	) {
		errors.push(`${file}: tags must be a non-empty array of unique non-empty strings`);
	}
	return lines.slice(end + 1).join('\n');
}

function checkLink(file, href, repoRoot, errors) {
	if (!href || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) return;
	let pathname;
	try {
		pathname = decodeURIComponent(href.split(/[?#]/, 1)[0]);
	} catch {
		errors.push(`${file}: malformed link encoding: ${href}`);
		return;
	}
	if (!pathname) return;
	const base = path.resolve(repoRoot);
	const target = path.resolve(base, path.dirname(file), pathname);
	if (target !== base && !target.startsWith(base + path.sep)) {
		errors.push(`${file}: relative link escapes repository: ${href}`);
		return;
	}
	if (!fs.existsSync(target)) errors.push(`${file}: broken relative link: ${href}`);
}

function checkProse(file, tokens, errors) {
	for (const token of tokens) {
		// NOTE: Literal/code/quote/URL syntax is not authored prose; the parser owns its boundaries.
		if (['code', 'codespan', 'blockquote', 'html', 'link', 'image', 'def'].includes(token.type)) continue;
		if (token.tokens) {
			checkProse(file, token.tokens, errors);
		} else if (token.type === 'text' || token.type === 'escape') {
			for (const line of token.text.split(/\r?\n/)) {
				if (line.includes('。')) errors.push(`${file}: Japanese full stop is not allowed in prose`);
				if (line.length > 240) errors.push(`${file}: prose line exceeds 240 characters; split at a meaning boundary`);
			}
		}
		if (token.items) checkProse(file, token.items, errors);
		if (token.type === 'table') {
			for (const cell of [...token.header, ...token.rows.flat()]) checkProse(file, cell.tokens, errors);
		}
	}
}

/** Format and local-link guard only; natural language readability requires editorial review. */
export function validateMarkdown(file, text, repoRoot = root) {
	const errors = [];
	const body = parseFrontmatter(file, text, errors);
	if (body === null) return errors;
	let tokens;
	try {
		tokens = marked.lexer(body);
	} catch (error) {
		errors.push(`${file}: Markdown parse failed: ${error.message}`);
		return errors;
	}
	marked.walkTokens(tokens, token => {
		if (token.type === 'link' || token.type === 'image') checkLink(file, token.href, repoRoot, errors);
	});
	checkProse(file, tokens, errors);
	return [...new Set(errors)];
}

export function check() {
	const errors = [];
	for (const file of markdownFiles) {
		const absolute = path.join(root, file);
		if (!fs.existsSync(absolute)) {
			errors.push(`${file}: required document missing`);
			continue;
		}
		errors.push(...validateMarkdown(file, fs.readFileSync(absolute, 'utf8')));
	}
	if (errors.length) throw new Error(errors.join('\n'));
	console.log(`Document format policy passed for ${markdownFiles.length} Markdown files`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	try {
		if (process.argv[2] !== 'check') throw new Error(`unknown command: ${process.argv[2] ?? ''}`);
		check();
	} catch (error) {
		console.error(error.message);
		process.exitCode = 1;
	}
}

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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
export function validateMarkdown(file, text, repoRoot = root) {
	const errors = [];
	const lines = text.split(/\r?\n/);
	if (lines[0] !== '---') return [`${file}: missing YAML frontmatter`];
	const end = lines.indexOf('---', 1);
	if (end < 2) return [`${file}: unterminated YAML frontmatter`];
	const metadata = lines.slice(1, end);
	const keys = metadata.map(line => line.match(/^([A-Za-z][A-Za-z0-9_-]*):/)?.[1] ?? null);
	if (keys.some(key => !key || !['description', 'tags'].includes(key)))
		errors.push(`${file}: frontmatter may contain only description and tags`);
	if (!metadata.some(line => /^description:\s*\S/.test(line))) errors.push(`${file}: description must be non-empty`);
	if (!metadata.some(line => /^tags:\s*\[[^\]]+\]\s*$/.test(line)))
		errors.push(`${file}: tags must be a non-empty inline list`);
	const body = lines.slice(end + 1).join('\n');
	let inFence = false;
	for (const [index, line] of lines.slice(end + 1).entries()) {
		if (line.startsWith('\`\`\`')) {
			inFence = !inFence;
			continue;
		}
		if (!inFence && line.length > 240)
			errors.push(`${file}:${end + index + 2}: prose line exceeds 240 characters; split at a meaning boundary`);
	}
	const withoutCode = body.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
	if (/。/.test(withoutCode)) errors.push(`${file}: Japanese full stop is not allowed in prose`);
	for (const match of body.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
		const target = match[1].split('#')[0].trim();
		if (!target || /^(?:https?:|mailto:|data:|\/\/)/i.test(target)) continue;
		const resolved = path.resolve(repoRoot, path.dirname(file), decodeURIComponent(target));
		if (!resolved.startsWith(path.resolve(repoRoot) + path.sep) && resolved !== path.resolve(repoRoot))
			errors.push(`${file}: relative link escapes repository: ${target}`);
		else if (!fs.existsSync(resolved)) errors.push(`${file}: broken relative link: ${target}`);
	}
	return errors;
}
export function check() {
	const errors = [];
	for (const file of markdownFiles) {
		if (!fs.existsSync(path.join(root, file))) {
			errors.push(`${file}: required document missing`);
			continue;
		}
		errors.push(...validateMarkdown(file, fs.readFileSync(path.join(root, file), 'utf8')));
	}
	if (errors.length) throw new Error(errors.join('\n'));
	console.log(`Document policy passed for ${markdownFiles.length} Markdown files`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	if (process.argv[2] !== 'check') throw new Error(`unknown command: ${process.argv[2] ?? ''}`);
	try {
		check();
	} catch (error) {
		console.error(error.message);
		process.exitCode = 1;
	}
}

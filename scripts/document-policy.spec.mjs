import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {describe, test} from 'node:test';
import {validateMarkdown} from './document-policy.mjs';

const frontmatter = '---\ndescription: Guide\ntags: [docs, guide]\n---\n';
function createGuideDirectory(t) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'document-policy-'));
	t.after(() => fs.rmSync(root, {recursive: true, force: true}));
	fs.writeFileSync(path.join(root, 'target.md'), '# target\n');
	return root;
}

describe('Given a guide, when its metadata and Markdown are checked', () => {
	test('ordinary unquoted metadata and a local link pass', t => {
		const root = createGuideDirectory(t);
		const text = frontmatter + '# Guide\n\nSee [target](target.md#part)\n';

		const errors = validateMarkdown('guide.md', text, root);

		assert.deepEqual(errors, []);
	});

	test('quoted metadata and query/fragment links resolve the file path only', t => {
		const root = createGuideDirectory(t);
		const text =
			'---\ndescription: "Guide"\ntags: ["docs", "guide"]\n---\n' +
			'[inline](target.md?mode=read#part)\n\n[reference][target]\n\n[target]: target.md#part\n';

		const errors = validateMarkdown('guide.md', text, root);

		assert.deepEqual(errors, []);
	});

	for (const [name, body] of [
		['backtick fence', '```md\n句点。\n[example](absent.md)\n```\n'],
		['tilde fence', '~~~md\n句点。\n[example](absent.md)\n~~~\n'],
		['indented code', '    句点。\n    [example](absent.md)\n'],
		['inline code', '`句点。[example](absent.md)`\n'],
		['explicit quotation', '> 引用原文。\n'],
		['indivisible URL', '[link](https://example.com/' + 'x'.repeat(260) + ')\n'],
		['long literal code', '```text\n' + 'x'.repeat(300) + '\n```\n'],
	]) {
		test(name + ' remains protected from prose formatting rules', t => {
			const root = createGuideDirectory(t);

			const errors = validateMarkdown('guide.md', frontmatter + body, root);

			assert.deepEqual(errors, []);
		});
	}

	test('missing and escaping links yield separate diagnostics', t => {
		const root = createGuideDirectory(t);
		const body = '[missing](missing.md) [escape](../../outside.md)\n';

		const errors = validateMarkdown('docs/guide.md', frontmatter + body, root);

		assert.ok(errors.some(error => error.includes('broken relative link')));
		assert.ok(errors.some(error => error.includes('escapes repository')));
	});

	test('a broken reference-style target is rejected', t => {
		const root = createGuideDirectory(t);
		const body = '[missing][target]\n\n[target]: absent.md?mode=read#part\n';

		const errors = validateMarkdown('guide.md', frontmatter + body, root);

		assert.ok(errors.some(error => error.includes('broken relative link')));
	});

	test('unsupported keys, empty description, and empty tags retain all three diagnostics', t => {
		const root = createGuideDirectory(t);
		const text = '---\ndescription:\ntags: []\nextra: true\n---\n# Guide\n';

		const errors = validateMarkdown('guide.md', text, root);

		assert.ok(errors.some(error => error.includes('only description and tags')));
		assert.ok(errors.some(error => error.includes('description must be non-empty')));
		assert.ok(errors.some(error => error.includes('tags must be a non-empty')));
	});

	for (const [name, metadata, diagnostic] of [
		['empty quoted description', 'description: ""\ntags: [docs]', /description must be non-empty/],
		['array description', 'description: [wrong]\ntags: [docs]', /description must be non-empty/],
		['non-string tags', 'description: Guide\ntags: [42, false, null]', /tags must be a non-empty/],
		['duplicate YAML keys', 'description: First\ndescription: Second\ntags: [docs]', /invalid frontmatter YAML/],
		['duplicate tags', 'description: Guide\ntags: [docs, docs]', /unique non-empty strings/],
		['empty tag', 'description: Guide\ntags: [docs, " "]', /unique non-empty strings/],
	]) {
		test(name + ' is rejected with a field-specific diagnostic', t => {
			const root = createGuideDirectory(t);
			const text = '---\n' + metadata + '\n---\n# Guide\n';

			const errors = validateMarkdown('guide.md', text, root);

			assert.ok(errors.some(error => diagnostic.test(error)));
		});
	}

	test('Japanese prose punctuation is rejected outside protected contexts', t => {
		const root = createGuideDirectory(t);

		const errors = validateMarkdown('guide.md', frontmatter + '本文。\n', root);

		assert.ok(errors.some(error => error.includes('Japanese full stop')));
	});

	test('overlong prose fails the format guard without claiming semantic unreadability', t => {
		const root = createGuideDirectory(t);

		const errors = validateMarkdown('guide.md', frontmatter + '説明'.repeat(121) + '\n', root);

		assert.ok(errors.some(error => error.includes('240 characters')));
	});
});

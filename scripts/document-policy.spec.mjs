import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {validateMarkdown} from './document-policy.mjs';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'document-policy-'));
test('accepts frontmatter, local relative links, and code examples', () => {
	fs.writeFileSync(path.join(root, 'target.md'), '# target');
	const body =
		'---\ndescription: Guide\ntags: [docs, guide]\n---\n# Guide\n\nSee [target](target.md#part)\n\n```text\n句点。code is exempt\n```\n';
	assert.deepEqual(validateMarkdown('guide.md', body, root), []);
});
test('rejects unsupported frontmatter keys and empty metadata', () => {
	const body = '---\ndescription:\ntags: []\nextra: true\n---\n# Guide\n';
	const errors = validateMarkdown('guide.md', body, root);
	assert.ok(errors.some(error => error.includes('only description and tags')));
	assert.ok(errors.some(error => error.includes('description must be non-empty')));
	assert.ok(errors.some(error => error.includes('tags must be a non-empty')));
});
test('rejects broken links and repository escapes', () => {
	const body = '---\ndescription: Guide\ntags: [docs]\n---\n[missing](missing.md) [escape](../../outside.md)\n';
	const errors = validateMarkdown('docs/guide.md', body, root);
	assert.ok(errors.some(error => error.includes('broken relative link')));
	assert.ok(errors.some(error => error.includes('escapes repository')));
});
test('rejects a prose line that hides multiple meaning units', () => {
	const long = '説明'.repeat(121);
	const body = `---\ndescription: Guide\ntags: [docs]\n---\n${long}\n`;
	assert.ok(validateMarkdown('guide.md', body, root).some(error => error.includes('meaning boundary')));
});

test('rejects Japanese full stop in prose', () => {
	const body = '---\ndescription: Guide\ntags: [docs]\n---\n本文。\n';
	assert.ok(validateMarkdown('guide.md', body, root).some(error => error.includes('Japanese full stop')));
});

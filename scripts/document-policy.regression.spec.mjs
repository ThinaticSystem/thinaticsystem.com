import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import test, {describe} from 'node:test';
import {fileURLToPath} from 'node:url';

const fixtureRoots = [];
test.after(() => {
	for (const root of fixtureRoots) fs.rmSync(root, {recursive: true, force: true});
});

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceCli = path.join(repository, 'scripts/document-policy.mjs');
const require = createRequire(import.meta.url);
const markdownPaths = [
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

function copyDocumentPolicyFixture() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'document-policy-cli-'));
	fixtureRoots.push(root);
	fs.mkdirSync(path.join(root, 'scripts'), {recursive: true});
	fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({name: 'document-policy-fixture', type: 'module'}));
	fs.copyFileSync(sourceCli, path.join(root, 'scripts/document-policy.mjs'));
	const modules = path.join(root, 'node_modules');
	fs.mkdirSync(modules);
	for (const name of ['marked', 'yaml']) {
		const packageJson = require.resolve(`${name}/package.json`);
		fs.symlinkSync(path.dirname(packageJson), path.join(modules, name), 'dir');
	}
	for (const relative of [
		...markdownPaths,
		'scripts/performance/fixtures/performance-policy-v4.json',
		'renovate.json',
		'scripts/functional-budget-evidence.mjs',
		'test/functional-budget-v1.json',
		'scripts/functional-budget.mjs',
	]) {
		const destination = path.join(root, relative);
		fs.mkdirSync(path.dirname(destination), {recursive: true});
		fs.copyFileSync(path.join(repository, relative), destination);
	}
	return root;
}

function runDocumentCli(root) {
	return spawnSync(process.execPath, [path.join(root, 'scripts/document-policy.mjs'), 'check'], {
		cwd: root,
		encoding: 'utf8',
	});
}

describe('Document policy CLI/filesystem regressions', () => {
	test('Given the nine checked-in guides copied to a temporary tree, When the real docs CLI runs, Then all files pass', () => {
		const root = copyDocumentPolicyFixture();
		const result = runDocumentCli(root);
		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /9 Markdown files/);
	});

	test('Given a shorter fence inside a longer literal code block, When the actual CLI checks it, Then literal punctuation and links stay protected', () => {
		const root = copyDocumentPolicyFixture();
		fs.appendFileSync(path.join(root, 'README.md'), '\n~~~~text\n~~~\n引用原文。\n[example](absent-code.md)\n~~~~\n');

		const result = runDocumentCli(root);

		assert.equal(result.status, 0, result.stderr);
	});

	test('Given duplicate YAML keys in a copied guide, When the real docs CLI runs, Then it rejects the filesystem fixture', () => {
		const root = copyDocumentPolicyFixture();
		const file = path.join(root, 'README.md');
		const source = fs.readFileSync(file, 'utf8');
		fs.writeFileSync(file, source.replace('description:', 'description: first\ndescription:', 1));
		const result = runDocumentCli(root);
		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /invalid frontmatter YAML/);
	});

	test('Given a missing reference target in a copied guide, When the real docs CLI runs, Then it rejects the unresolved link', () => {
		const root = copyDocumentPolicyFixture();
		const file = path.join(root, 'README.md');
		fs.appendFileSync(file, '\n[broken][missing-target]\n\n[missing-target]: absent-target.md\n');
		const result = runDocumentCli(root);
		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /broken relative link/);
	});

	test('Given a missing link inside a Markdown table, When the actual CLI checks the copied guide, Then it rejects the cell target', () => {
		const root = copyDocumentPolicyFixture();
		fs.appendFileSync(
			path.join(root, 'README.md'),
			'\n| Resource | Link |\n| --- | --- |\n| Example | [missing](absent-cell.md) |\n',
		);

		const result = runDocumentCli(root);

		assert.equal(result.status, 1);
		assert.match(result.stderr, /broken relative link: absent-cell.md/);
	});
});

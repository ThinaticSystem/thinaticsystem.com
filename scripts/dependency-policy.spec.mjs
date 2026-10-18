import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {describe, test} from 'node:test';
import semver from 'semver';
import {
	intersectRanges,
	metadataMatchesDirectDependency,
	peerResolutionIsAcceptable,
	rangesEquivalent,
	validateGroups,
} from './dependency-policy.mjs';

const angularSelectors = [
	'/^@angular\\//',
	'/^@angular-devkit\\//',
	'/^@schematics\\//',
	'/^@angular-eslint\\//',
	'angular-eslint',
];
const eslintSelectors = ['/^@typescript-eslint\\//', 'typescript-eslint'];
const supportedGroups = [
	{groupName: 'Angular framework and tooling', matchPackageNames: angularSelectors},
	{groupName: 'TypeScript ESLint', matchPackageNames: eslintSelectors},
];
const familyPackages = [
	'@angular/core',
	'@angular-devkit/build',
	'@schematics/angular',
	'@angular-eslint/template-parser',
	'angular-eslint',
	'@typescript-eslint/parser',
	'typescript-eslint',
];

describe('Given peer ranges, when their intersection is derived', () => {
	test('ordinary overlapping ranges retain all lower and upper constraints', () => {
		const range = intersectRanges(['>=1.0.0 <4.0.0', '^2.2.0']);

		assert.equal(semver.satisfies('2.9.0', range), true);
		assert.equal(semver.satisfies('1.9.0', range), false);
		assert.equal(semver.satisfies('3.0.0', range), false);
	});

	test('unconstrained ordinary peers retain the universal range', () => {
		const range = intersectRanges(['*', '*']);

		assert.equal(semver.satisfies('0.0.0', range), true);
		assert.equal(semver.satisfies('99.0.0', range), true);
	});

	test('OR ranges retain only branches shared by all inputs', () => {
		const range = intersectRanges(['1.x || 3.x', '>=2.0.0 <4.0.0']);

		assert.equal(semver.satisfies('1.5.0', range), false);
		assert.equal(semver.satisfies('3.5.0', range), true);
		assert.equal(semver.satisfies('2.5.0', range), false);
	});

	for (const [name, ranges, diagnostic] of [
		['empty input', [], /empty/],
		['invalid input', ['not-a-range'], /invalid/],
		['disjoint ranges', ['>=1.0.0 <2.0.0', '>=2.0.0 <3.0.0'], /empty/],
		['prerelease admission', ['>=1.0.0-alpha <2.0.0', '>=0.0.0'], /prerelease.*unsupported/],
		['malformed shorthand prerelease', ['>=1.0-alpha <2', '>=0'], /invalid/],
	]) {
		test(name + ' fails closed instead of widening compatibility', () => {
			assert.throws(() => intersectRanges(ranges), diagnostic);
		});
	}
});

describe('Given declared pins and installed metadata, when compatibility is checked', () => {
	test('the same package identity and exact version match', () => {
		const matches = metadataMatchesDirectDependency('semver', '7.8.5', {name: 'semver', version: '7.8.5'});

		assert.equal(matches, true);
	});

	for (const [name, metadata] of [
		['version drift', {name: 'semver', version: '7.8.4'}],
		['identity drift', {name: 'other', version: '7.8.5'}],
	]) {
		test(name + ' does not match the declaration', () => {
			assert.equal(metadataMatchesDirectDependency('semver', '7.8.5', metadata), false);
		});
	}

	for (const [name, optional, present, compatible, expected] of [
		['absent optional peer', true, false, false, true],
		['absent required peer', false, false, false, false],
		['compatible required peer', false, true, true, true],
		['incompatible optional peer', true, true, false, false],
	]) {
		test(name + ' has an explicit compatibility outcome', () => {
			assert.equal(peerResolutionIsAcceptable(optional, present, compatible), expected);
		});
	}

	test('a present required peer defaults to its presence when compatibility is omitted', () => {
		assert.equal(peerResolutionIsAcceptable(false, true), true);
	});

	test('equal ranges are equivalent but a wider cap is not', () => {
		assert.equal(rangesEquivalent('>=1.0.0 <2.0.0', '>=1.0.0 <2.0.0'), true);
		assert.equal(rangesEquivalent('>=1 <3', '>=1 <2'), false);
	});
});

describe('Given installed family names, when local Renovate groups are checked', () => {
	test('one complete group for each family is accepted', () => {
		assert.doesNotThrow(() => validateGroups(supportedGroups, familyPackages));
	});

	for (const [name, rules, diagnostic] of [
		[
			'missing Angular members',
			[{...supportedGroups[0], matchPackageNames: angularSelectors.slice(0, -2)}, supportedGroups[1]],
			/Angular family group coverage mismatch/,
		],
		['duplicate canonical group', [...supportedGroups, supportedGroups[0]], /exactly one Renovate group rule/],
		[
			'unknown selector',
			[supportedGroups[0], {...supportedGroups[1], matchPackageNames: [...eslintSelectors, '*']}],
			/unsupported Renovate selector/,
		],
		[
			'mixed Angular membership',
			[supportedGroups[0], {...supportedGroups[1], matchPackageNames: [...eslintSelectors, '/^@angular\\//']}],
			/mixed into TypeScript ESLint group/,
		],
	]) {
		test(name + ' is rejected rather than silently omitted', () => {
			assert.throws(() => validateGroups(rules, familyPackages), diagnostic);
		});
	}
});

test('Given an empty cwd, when only the checker module is imported, then no repository context is loaded', t => {
	const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'dependency-import-'));
	t.after(() => fs.rmSync(empty, {recursive: true, force: true}));
	const modulePath = new URL('./dependency-policy.mjs', import.meta.url).href;

	const result = spawnSync(
		process.execPath,
		['--input-type=module', '-e', `await import(${JSON.stringify(modulePath)}); console.log('IMPORTED')`],
		{cwd: empty, encoding: 'utf8'},
	);

	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /IMPORTED/);
});

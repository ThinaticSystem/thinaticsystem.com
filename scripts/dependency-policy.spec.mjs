import assert from 'node:assert/strict';
import test from 'node:test';
import semver from 'semver';
import {intersectRanges} from './dependency-policy.mjs';
test('peer intersections enforce the complete overlap, not one current version', () => {
	const range = intersectRanges(['>=1.0.0 <4.0.0', '^2.2.0']);
	assert.equal(semver.satisfies('2.9.0', range), true);
	assert.equal(semver.satisfies('1.9.0', range), false);
	assert.equal(semver.satisfies('3.0.0', range), false);
});
test('OR peer ranges retain only overlapping branches', () => {
	const range = intersectRanges(['1.x || 3.x', '>=2.0.0 <4.0.0']);
	assert.equal(semver.satisfies('1.5.0', range), false);
	assert.equal(semver.satisfies('3.5.0', range), true);
	assert.equal(semver.satisfies('2.5.0', range), false);
});
test('empty intersections fail closed', () => {
	assert.throws(() => intersectRanges(['>=1.0.0 <2.0.0', '>=2.0.0 <3.0.0']), /empty/);
});
test('group fixtures enforce family coverage, separation, and selector allowlist', async () => {
	const {validateGroups} = await import('./dependency-policy.mjs');
	const angularSelectors = [
		'/^@angular\\//',
		'/^@angular-devkit\\//',
		'/^@schematics\\//',
		'/^@angular-eslint\\//',
		'angular-eslint',
	];
	const eslintSelectors = ['/^@typescript-eslint\\//', 'typescript-eslint'];
	const rules = [
		{groupName: 'Angular framework and tooling', matchPackageNames: angularSelectors},
		{groupName: 'TypeScript ESLint', matchPackageNames: eslintSelectors},
	];
	const packages = [
		'@angular/core',
		'@angular-devkit/build',
		'@schematics/angular',
		'@angular-eslint/template-parser',
		'angular-eslint',
		'@typescript-eslint/parser',
		'typescript-eslint',
	];
	assert.doesNotThrow(() => validateGroups(rules, packages));
	assert.throws(
		() => validateGroups([{...rules[0], matchPackageNames: angularSelectors.slice(0, -2)}, rules[1]], packages),
		/Angular family group coverage mismatch/,
	);
	assert.throws(() => validateGroups([...rules, rules[0]], packages), /expected exactly one Renovate group rule/);
	assert.throws(
		() =>
			validateGroups([rules[0], {...rules[1], matchPackageNames: [...eslintSelectors, '/^@angular\\//']}], packages),
		/mixed into TypeScript ESLint group/,
	);
	assert.throws(
		() => validateGroups([{...rules[0], matchPackageNames: ['*']}, rules[1]], packages),
		/unsupported Renovate selector/,
	);
});

test('peer metadata pins, optional absence, and semantic cap drift are explicit', async () => {
	const {metadataMatchesDirectDependency, peerResolutionIsAcceptable, rangesEquivalent} =
		await import('./dependency-policy.mjs');
	assert.equal(metadataMatchesDirectDependency('semver', '7.8.5', {name: 'semver', version: '7.8.5'}), true);
	assert.equal(metadataMatchesDirectDependency('semver', '7.8.5', {name: 'semver', version: '7.8.4'}), false);
	assert.equal(peerResolutionIsAcceptable(true, false), true);
	assert.equal(peerResolutionIsAcceptable(false, false), false);
	assert.equal(peerResolutionIsAcceptable(false, true), true);
	assert.equal(rangesEquivalent('>=1.0.0 <2.0.0', '>=1.0.0 <2.0.0'), true);
	assert.equal(rangesEquivalent('>=1 <3', '>=1 <2'), false);
});

test('invalid and missing ranges fail closed', () => {
	assert.throws(() => intersectRanges(['not-a-range']), /invalid/);
	assert.throws(() => intersectRanges([]), /empty/);
});

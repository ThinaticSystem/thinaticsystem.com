import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import semverDefault from 'semver';
const fail = message => {
	throw new Error(message);
};
export function intersectRanges(ranges, semverApi = semverDefault) {
	if (!semverApi) fail('intersectRanges requires explicit semver API');
	if (!Array.isArray(ranges) || !ranges.length) fail('peer range set is empty');
	if (ranges.some(r => typeof r !== 'string' || !semverApi.validRange(r))) fail('invalid peer range');
	const parsed = ranges.map(range => new semverApi.Range(range));
	// NOTE: Semver expands normal caret ranges to an exclusive next-version -0 upper bound.
	const admitsPrerelease = parsed.some(range =>
		range.set.some(set =>
			set.some(comparator => {
				const prerelease = comparator.semver.prerelease ?? [];
				return (
					prerelease.length > 0 && !(comparator.operator === '<' && prerelease.length === 1 && prerelease[0] === 0)
				);
			}),
		),
	);
	if (admitsPrerelease) fail('prerelease peer range intersections are unsupported');
	let products = [[]];
	for (const range of parsed) {
		const next = [];
		for (const a of products) for (const b of range.set) next.push([...a, ...b]);
		products = next;
	}
	const normalized = [];
	for (const set of products) {
		const candidate = set
			.map(c => c.value)
			.filter(Boolean)
			.join(' ');
		if (semverApi.minVersion(candidate) === null) continue;
		normalized.push(semverApi.validRange(candidate));
	}
	const unique = [...new Set(normalized.filter(Boolean))];
	if (!unique.length) fail(`peer range intersection is empty: ${ranges.join(' && ')}`);
	return unique.sort().join(' || ');
}
const packageAt = (root, name) => path.join(root, 'node_modules', ...name.split('/'), 'package.json');
function packageMetadataFrom(fromDirectory, name) {
	for (let directory = fromDirectory; ; directory = path.dirname(directory)) {
		const candidate = packageAt(directory, name);
		const packageDirectory = path.dirname(candidate);
		let present = false;
		try {
			fs.lstatSync(packageDirectory);
			present = true;
		} catch (error) {
			if (error.code !== 'ENOENT') throw error;
		}
		if (present) {
			const realPath = fs.realpathSync(candidate);
			const metadata = JSON.parse(fs.readFileSync(realPath, 'utf8'));
			if (metadata.name !== name || !semverDefault.valid(metadata.version))
				fail(`invalid installed peer metadata for ${name}: ${realPath}`);
			return {path: realPath, metadata};
		}
		if (path.dirname(directory) === directory) return null;
	}
}
// NOTE: This is a conservative npm-name grammar, not Renovate's general glob engine.
const npmPackageLiteral = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const prefixSelectors = new Map(
	['angular', 'angular-devkit', 'schematics', 'angular-eslint', 'typescript-eslint'].flatMap(scope => {
		const prefix = '@' + scope + '/';
		return [
			['/^' + prefix + '/', prefix],
			['/^@' + scope + String.raw`\//`, prefix],
		];
	}),
);
function isSupportedPackageName(name) {
	return (
		typeof name === 'string' &&
		name.length <= 214 &&
		npmPackageLiteral.exec(name)?.[0] === name &&
		name !== 'node_modules' &&
		name !== 'favicon.ico'
	);
}
/**
 * Admit only lowercase npm literals or the five family-scope prefixes above.
 * Returns an owned literal/prefix value; unknown syntax throws before membership or sync.
 * No regex flags, glob expansion, case folding or arbitrary regex evaluation is supported.
 */
function parsePackageSelector(selector) {
	if (isSupportedPackageName(selector)) return {type: 'literal', value: selector};
	const prefix = prefixSelectors.get(selector);
	if (prefix !== undefined) return {type: 'prefix', value: prefix};
	fail(
		`unsupported Renovate selector: ${selector}; expected a lowercase npm literal or an approved family prefix regex`,
	);
}
function selectorMatches(selector, packageName) {
	return selector.type === 'prefix' ? packageName.startsWith(selector.value) : selector.value === packageName;
}
/** Check local npm group membership; unsupported conditional matching fails closed. */
export function validateGroups(rules, packageNames) {
	const invalidPackage = packageNames.find(name => !isSupportedPackageName(name));
	if (invalidPackage !== undefined) fail('unsupported npm package name: ' + invalidPackage);
	const npmRules = [];
	for (const rule of rules) {
		for (const key of ['matchManagers', 'matchDatasources']) {
			if (
				rule[key] !== undefined &&
				(!Array.isArray(rule[key]) || !rule[key].length || rule[key].some(value => typeof value !== 'string'))
			) {
				fail('unsupported npm manager/datasource context');
			}
		}
		// NOTE: Explicit non-npm managers are a separate update universe, including Nix-only groups.
		if (rule.matchManagers && !rule.matchManagers.includes('npm')) continue;
		if (rule.matchDatasources && !rule.matchDatasources.includes('npm')) continue;
		if (rule.matchManagers?.some(value => value !== 'npm') || rule.matchDatasources?.some(value => value !== 'npm')) {
			fail('unsupported npm manager/datasource context');
		}
		const supportedConditions = ['matchManagers', 'matchDatasources', 'matchPackageNames'];
		const unknownCondition = Object.keys(rule).find(
			key => /^(match|exclude)/.test(key) && !supportedConditions.includes(key),
		);
		if (unknownCondition || rule.enabled === false || typeof rule.groupName !== 'string' || !rule.groupName) {
			fail('unsupported npm group condition: ' + (unknownCondition ?? 'disabled/empty group'));
		}
		if (!Array.isArray(rule.matchPackageNames) || !rule.matchPackageNames.length) {
			fail('npm groups require explicit package selectors');
		}
		const selectors = rule.matchPackageNames.map(parsePackageSelector);
		const members = packageNames.filter(name => selectors.some(selector => selectorMatches(selector, name)));
		npmRules.push({rule, members});
	}
	const angular = npmRules.filter(({rule}) => rule.groupName === 'Angular framework and tooling');
	const eslint = npmRules.filter(({rule}) => rule.groupName === 'TypeScript ESLint');
	if (angular.length !== 1 || eslint.length !== 1)
		fail('expected exactly one Renovate group rule for each supported family');
	const isAngular = name =>
		/^(?:@angular\/|@angular-devkit\/|@schematics\/|@angular-eslint\/)/.test(name) || name === 'angular-eslint';
	const isEslint = name => name.startsWith('@typescript-eslint/') || name === 'typescript-eslint';
	for (const name of angular[0].members) {
		if (isEslint(name)) fail('TypeScript ESLint family mixed into Angular group: ' + name);
		if (!isAngular(name)) fail('non-family member in Angular group: ' + name);
	}
	for (const name of eslint[0].members) {
		if (isAngular(name)) fail('Angular family mixed into TypeScript ESLint group: ' + name);
		if (!isEslint(name)) fail('non-family member in TypeScript ESLint group: ' + name);
	}
	for (const name of packageNames) {
		const memberships = npmRules.filter(({members}) => members.includes(name));
		if (isAngular(name) && (!angular[0].members.includes(name) || memberships.length !== 1)) {
			fail('Angular family group coverage mismatch: ' + name);
		}
		if (isEslint(name) && (!eslint[0].members.includes(name) || memberships.length !== 1)) {
			fail('TypeScript ESLint group coverage mismatch: ' + name);
		}
		if (!isAngular(name) && !isEslint(name) && memberships.length > 1) {
			fail('npm group coverage mismatch: duplicate membership for ' + name);
		}
	}
}
export const metadataMatchesDirectDependency = (name, request, metadata) =>
	metadata.name === name && metadata.version === request;
export const peerResolutionIsAcceptable = (optional, present, compatible = present) =>
	present ? compatible : optional;
export const rangesEquivalent = (left, right, semver = semverDefault) =>
	semver.subset(left, right) && semver.subset(right, left);
export function loadDependencyContext(root = process.cwd()) {
	const projectRoot = path.resolve(root);
	const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
	const renovatePath = path.join(projectRoot, 'renovate.json');
	const renovateText = fs.readFileSync(renovatePath, 'utf8');
	return {
		root: projectRoot,
		pkg,
		renovatePath,
		renovateText,
		renovate: JSON.parse(renovateText),
		semver: createRequire(path.join(projectRoot, 'package.json'))('semver'),
	};
}
export function deriveDependencyPolicy(context) {
	const direct = {...context.pkg.dependencies, ...context.pkg.devDependencies};
	const rules = context.renovate.packageRules ?? [];
	validateGroups(
		rules.filter(r => Object.hasOwn(r, 'groupName')),
		Object.keys(direct),
	);
	const derived = {};
	for (const rule of rules.filter(r => r.description?.includes('[peer-derived]'))) {
		const unsupportedCondition = Object.keys(rule).find(
			key => /^(match|exclude)/.test(key) && !['matchPackageNames', 'matchManagers', 'matchDatasources'].includes(key),
		);
		if (
			unsupportedCondition ||
			rule.enabled === false ||
			['matchManagers', 'matchDatasources'].some(
				key => rule[key] && (!Array.isArray(rule[key]) || rule[key].length !== 1 || rule[key][0] !== 'npm'),
			)
		)
			fail('unsupported peer-derived rule context');
		const selectors = (rule.matchPackageNames ?? []).map(parsePackageSelector);
		if (
			selectors.length !== 1 ||
			selectors[0].type !== 'literal' ||
			!['typescript', 'vitest', 'katex'].includes(selectors[0].value)
		)
			fail('peer-derived rule must select one supported literal package');
		const name = selectors[0].value;
		if (derived[name]) fail(`duplicate peer-derived rule: ${name}`);
		derived[name] = {rule, constraints: []};
	}
	if (Object.keys(derived).sort().join() !== 'katex,typescript,vitest')
		fail('peer-derived rules must cover exactly katex, typescript, and vitest');
	for (const [name, requested] of Object.entries(direct)) {
		const manifestPath = packageAt(context.root, name);
		if (!fs.existsSync(manifestPath)) fail(`installed package metadata missing: ${name}`);
		const realManifest = fs.realpathSync(manifestPath);
		const metadata = JSON.parse(fs.readFileSync(realManifest, 'utf8'));
		if (!metadataMatchesDirectDependency(name, requested, metadata))
			fail(`${name}: installed metadata ${metadata.version} differs from package.json ${requested}`);
		for (const [peerName, range] of Object.entries(metadata.peerDependencies ?? {})) {
			if (!context.semver.validRange(range)) fail(`${name}: invalid peer range for ${peerName}: ${range}`);
			const optional = metadata.peerDependenciesMeta?.[peerName]?.optional === true;
			const installed = packageMetadataFrom(path.dirname(realManifest), peerName);
			if (derived[peerName])
				derived[peerName].constraints.push({
					from: name,
					range,
					resolvedPeer: installed ? {version: installed.metadata.version, metadataPath: installed.path} : null,
				});
			const compatible = installed && context.semver.satisfies(installed.metadata.version, range);
			if (!peerResolutionIsAcceptable(optional, Boolean(installed), Boolean(compatible)))
				fail(
					`${name}: ${installed ? `installed peer ${peerName}@${installed.metadata.version} does not satisfy ${range}` : `required peer ${peerName} is missing`}`,
				);
		}
	}
	const errors = [];
	const nodePin = fs.readFileSync(path.join(context.root, '.node-version'), 'utf8').trim();
	const nix = fs.readFileSync(path.join(context.root, 'flake.nix'), 'utf8');
	const nixMajor = nix.match(/nodejs_(\d+)/)?.[1];
	if (!context.pkg.engines?.node || !context.semver.satisfies(nodePin, context.pkg.engines.node))
		errors.push(
			`Node pin drift: engines.node ${context.pkg.engines?.node ?? '(missing)'} does not include .node-version ${nodePin}`,
		);
	if (!nixMajor || Number(nixMajor) !== Number(nodePin.split('.')[0]))
		errors.push(`Node pin drift: flake Node ${nixMajor ?? '(missing)'} differs from .node-version ${nodePin}`);
	for (const [name, item] of Object.entries(derived)) {
		if (!item.constraints.length) fail(`${name}: no peer constraints`);
		item.range = intersectRanges(
			item.constraints.map(c => c.range),
			context.semver,
		);
		const local = packageMetadataFrom(context.root, name);
		item.root = {
			requested: direct[name] ?? null,
			installedVersion: local?.metadata.version ?? null,
			metadataPath: local?.path ?? null,
		};
		item.diagnostics = [];
		if (direct[name] && !context.semver.subset(direct[name], item.range))
			item.diagnostics.push(`root request ${direct[name]} is outside derived cap ${item.range}`);
		if (local && !context.semver.satisfies(local.metadata.version, item.range))
			item.diagnostics.push(`root installed ${local.metadata.version} is outside derived cap ${item.range}`);
		const cap = item.rule.allowedVersions;
		if (typeof cap !== 'string' || !cap.trim() || !context.semver.validRange(cap))
			item.diagnostics.push(`current Renovate cap is ${cap ? 'invalid' : 'missing'}`);
		else if (cap && !rangesEquivalent(cap, item.range, context.semver))
			item.diagnostics.push(`Renovate cap ${cap} differs from installed peer intersection ${item.range}`);
	}
	return {
		derived,
		errors,
		direct,
		groups: rules.filter(r => r.groupName).map(r => ({groupName: r.groupName, packages: r.matchPackageNames ?? []})),
	};
}
export function validate(context = loadDependencyContext()) {
	const result = deriveDependencyPolicy(context);
	const errors = [...result.errors];
	for (const [name, item] of Object.entries(result.derived)) {
		errors.push(...item.diagnostics.map(d => `${name}: ${d}`));
		console.log(`${name}: ${item.range} <- ${item.constraints.map(({from, range}) => `${from}:${range}`).join(', ')}`);
		console.log(
			`${name} root: requested=${item.root.requested ?? '(none)'} installed=${item.root.installedVersion ?? '(missing)'} path=${item.root.metadataPath ?? '(missing)'}`,
		);
	}
	if (errors.length) fail(errors.join('\n'));
	return result;
}
function main() {
	const command = process.argv[2] ?? 'check';
	const context = loadDependencyContext();
	const result = deriveDependencyPolicy(context);
	if (command === 'check') {
		validate(context);
		return;
	}
	if (command === 'report') {
		console.log(
			JSON.stringify(
				{
					references: ['package.json', 'pnpm-lock.yaml', 'renovate.json', 'installed package metadata'],
					groups: result.groups,
					caps: Object.fromEntries(
						Object.entries(result.derived).map(([n, x]) => [
							n,
							{
								allowedVersions: x.rule.allowedVersions ?? null,
								derivedIntersection: x.range,
								peerConstraints: x.constraints,
								root: x.root,
								diagnostics: x.diagnostics,
							},
						]),
					),
					diagnostics: result.errors,
				},
				null,
				2,
			),
		);
		if (result.errors.length || Object.values(result.derived).some(x => x.diagnostics.length)) process.exitCode = 1;
		return;
	}
	if (command === 'sync') {
		if (result.errors.length) fail(result.errors.join('\n'));
		for (const [name, item] of Object.entries(result.derived)) {
			if (!['typescript', 'vitest', 'katex'].includes(name)) fail(`unsafe identity ${name}`);
			const targets = context.renovate.packageRules.filter(
				r =>
					r.description?.includes('[peer-derived]') &&
					r.matchPackageNames?.length === 1 &&
					r.matchPackageNames[0] === name,
			);
			if (targets.length !== 1) fail(`unsafe target rule ${name}`);
			item.rule.allowedVersions = item.range;
		}
		const text = JSON.stringify(context.renovate, null, 2) + '\n';
		const candidate = JSON.parse(text);
		if (candidate.packageRules.filter(r => r.description?.includes('[peer-derived]')).length !== 3)
			fail('candidate identity validation failed');
		if (process.argv.includes('--dry-run')) process.stdout.write(text);
		else fs.writeFileSync(context.renovatePath, text);
		return;
	}
	fail(`unknown command: ${command}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	try {
		main();
	} catch (e) {
		console.error(e.message);
		process.exitCode = 1;
	}
}

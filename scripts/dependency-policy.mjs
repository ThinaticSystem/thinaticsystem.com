import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {realpathSync} from 'node:fs';
import semver from 'semver';

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const renovatePath = path.join(root, 'renovate.json');
const renovate = JSON.parse(fs.readFileSync(renovatePath, 'utf8'));
const semverPackagePath = realpathSync(path.join(root, 'node_modules/semver/package.json'));
const semverRequire = createRequire(semverPackagePath);
const semverApi = semverRequire('./');
const direct = {...pkg.dependencies, ...pkg.devDependencies};
const peerDerivedRules = (renovate.packageRules ?? []).filter(rule => rule.description?.includes('[peer-derived]'));
if (peerDerivedRules.length !== 3)
	throw new Error(`expected exactly three peer-derived Renovate rules, found ${peerDerivedRules.length}`);
const peerNames = peerDerivedRules.flatMap(rule => {
	if (
		!Array.isArray(rule.matchPackageNames) ||
		rule.matchPackageNames.length !== 1 ||
		typeof rule.matchPackageNames[0] !== 'string' ||
		rule.matchPackageNames[0].startsWith('/')
	)
		throw new Error('peer-derived rule must select exactly one literal package');
	return rule.matchPackageNames;
});
const supported = new Set(peerNames);
if (supported.size !== 3) throw new Error('peer-derived package selectors must be unique');
const fail = message => {
	throw new Error(message);
};

export function intersectRanges(ranges) {
	if (!Array.isArray(ranges) || ranges.length === 0) fail('peer range set is empty');
	let alternatives = [[]];
	for (const rangeText of ranges) {
		if (typeof rangeText !== 'string' || !semverApi.validRange(rangeText)) fail(`invalid peer range: ${rangeText}`);
		const comparatorSets = new semverApi.Range(rangeText).set;
		const next = [];
		for (const left of alternatives)
			for (const right of comparatorSets) {
				const candidate = [...left, ...right]
					.map(comparator => comparator.value)
					.filter(Boolean)
					.join(' ');
				if (candidate && semverApi.minVersion(candidate) === null) continue;
				next.push([...left, ...right].filter(comparator => comparator.value));
			}
		alternatives = next;
		if (!alternatives.length) fail(`peer range intersection is empty: ${ranges.join(' && ')}`);
	}
	const normalized = [
		...new Set(
			alternatives.map(
				set =>
					semverApi.validRange(
						set
							.map(comparator => comparator.value)
							.filter(Boolean)
							.join(' '),
					) || '*',
			),
		),
	];
	if (normalized.some(range => !range)) fail('peer intersection could not be normalized');
	return normalized.sort().join(' || ');
}
function ruleFor(packageName) {
	const matches = [];
	for (const rule of renovate.packageRules ?? []) {
		if (!rule.description?.includes('[peer-derived]')) continue;
		if (!Array.isArray(rule.matchPackageNames)) fail('peer-derived rule has no matchPackageNames');
		for (const selector of rule.matchPackageNames) {
			if (typeof selector !== 'string') fail('unsupported package selector type');
			if (selector === packageName) matches.push(rule);
			else if (selector.startsWith('/') && selector.endsWith('/')) {
				try {
					if (new RegExp(selector.slice(1, -1)).test(packageName)) matches.push(rule);
				} catch {
					fail(`invalid package selector: ${selector}`);
				}
			} else if (!selector.includes('*') && !selector.includes('?') && !selector.startsWith('!')) {
				// A literal selector for another package is supported and simply does not match.
			} else fail(`unsupported package selector: ${selector}`);
		}
	}
	if (matches.length !== 1) fail(`${packageName}: expected one peer-derived Renovate rule, found ${matches.length}`);
	return matches[0];
}

export function validateGroups(rules = renovate.packageRules ?? [], packageNames = Object.keys(direct)) {
	const selectorRegex = selector => {
		if (typeof selector !== 'string') fail('unsupported Renovate selector type');
		if (selector.startsWith('/') && selector.endsWith('/')) {
			try {
				return new RegExp(selector.slice(1, -1));
			} catch {
				fail(`invalid Renovate selector: ${selector}`);
			}
		}
		if (selector.includes('*') || selector.includes('?') || selector.startsWith('!'))
			fail(`unsupported Renovate selector: ${selector}`);
		let escaped = '';
		for (const character of selector) {
			if ('\\^$.*+?()[]{}|'.includes(character)) escaped += '\\';
			escaped += character;
		}
		return new RegExp('^' + escaped + '$');
	};
	const findGroup = name => {
		const found = rules.filter(rule => rule.groupName === name);
		if (found.length !== 1) fail(`expected exactly one Renovate group rule: ${name}`);
		for (const selector of found[0].matchPackageNames ?? []) selectorRegex(selector);
		return found[0];
	};
	const angular = findGroup('Angular framework and tooling');
	const eslint = findGroup('TypeScript ESLint');
	const matches = (rule, name) => (rule.matchPackageNames ?? []).some(selector => selectorRegex(selector).test(name));
	for (const name of packageNames) {
		const inAngularFamily =
			/^(?:@angular\/|@angular-devkit\/|@schematics\/|@angular-eslint\/)/.test(name) || name === 'angular-eslint';
		const inTypeScriptEslint = name.startsWith('@typescript-eslint/') || name === 'typescript-eslint';
		if (inAngularFamily && !matches(angular, name)) fail(`Angular family group coverage mismatch: ${name}`);
		if (inAngularFamily && matches(eslint, name)) fail(`Angular family mixed into TypeScript ESLint group: ${name}`);
		if (inTypeScriptEslint && (!matches(eslint, name) || matches(angular, name)))
			fail(`TypeScript ESLint group separation mismatch: ${name}`);
	}
}

function derive() {
	validateGroups();
	const incoming = new Map([...supported].map(name => [name, []]));
	const diagnostics = [];
	for (const [name, requested] of Object.entries(direct)) {
		const packageJsonPath = path.join(root, 'node_modules', name, 'package.json');
		if (!fs.existsSync(packageJsonPath)) fail(`installed package metadata missing: ${name}`);
		const realPackagePath = realpathSync(packageJsonPath);
		const packageRequire = createRequire(realPackagePath);
		const metadata = JSON.parse(fs.readFileSync(realPackagePath, 'utf8'));
		if (!metadataMatchesDirectDependency(name, requested, metadata))
			fail(`${name}: installed metadata ${metadata.version} differs from package.json ${requested}`);
		const peers = metadata.peerDependencies ?? {};
		const optional = metadata.peerDependenciesMeta ?? {};
		for (const [peerName, range] of Object.entries(peers)) {
			const isOptional = optional[peerName]?.optional === true;
			if (supported.has(peerName)) incoming.get(peerName).push({from: name, range});
			let peerEntry;
			try {
				peerEntry = packageRequire.resolve(peerName);
			} catch {
				if (!peerResolutionIsAcceptable(isOptional, false))
					fail(`${name}: required peer ${peerName} is not resolvable from its real package path`);
				else continue;
			}
			let cursor = path.dirname(realpathSync(peerEntry));
			let peerMetadataPath = null;
			while (cursor !== path.dirname(cursor)) {
				const candidate = path.join(cursor, 'package.json');
				if (fs.existsSync(candidate)) {
					const candidateMetadata = JSON.parse(fs.readFileSync(candidate, 'utf8'));
					if (candidateMetadata.name === peerName) {
						peerMetadataPath = candidate;
						break;
					}
				}
				cursor = path.dirname(cursor);
			}
			if (!peerMetadataPath) fail(`${name}: could not resolve metadata for peer ${peerName}`);
			const peerMetadata = JSON.parse(fs.readFileSync(peerMetadataPath, 'utf8'));
			if (!semverApi.satisfies(peerMetadata.version, range))
				fail(`${name}: installed peer ${peerName}@${peerMetadata.version} does not satisfy ${range}`);
		}
	}
	const derived = {};
	for (const name of supported) {
		const constraints = incoming.get(name);
		if (!constraints.length) fail(`${name}: no installed peer constraints found`);
		const range = intersectRanges(constraints.map(({range}) => range));
		const rule = ruleFor(name);
		if (typeof rule.allowedVersions !== 'string' || !semverApi.validRange(rule.allowedVersions))
			fail(`${name}: invalid allowedVersions`);
		derived[name] = {range, rule, constraints};
	}
	for (const rule of renovate.packageRules ?? []) {
		if (!rule.description?.includes('[peer-derived]')) continue;
		for (const selector of rule.matchPackageNames ?? []) {
			if (typeof selector === 'string' && !selector.startsWith('/') && supported.has(selector)) continue;
			if (
				typeof selector !== 'string' ||
				(!selector.startsWith('/') && selector !== 'typescript' && selector !== 'vitest' && selector !== 'katex')
			)
				fail(`unsupported peer-derived selector: ${selector}`);
		}
	}
	return {derived, diagnostics};
}

export function metadataMatchesDirectDependency(name, requested, metadata) {
	return metadata.name === name && metadata.version === requested;
}
export function peerResolutionIsAcceptable(optional, resolved) {
	return resolved || optional;
}
export function rangesEquivalent(left, right) {
	return semverApi.subset(left, right) && semverApi.subset(right, left);
}

export function validate() {
	const {derived, diagnostics} = derive();
	const errors = [];
	for (const [name, {range, rule, constraints}] of Object.entries(derived)) {
		const cap = rule.allowedVersions;
		if (!rangesEquivalent(range, cap))
			errors.push(`${name}: Renovate cap ${cap} differs from installed peer intersection ${range}`);
		console.log(`${name}: ${range} <- ${constraints.map(({from, range: r}) => `${from}:${r}`).join(', ')}`);
	}
	for (const diagnostic of diagnostics) console.warn(`warning: ${diagnostic}`);
	if (errors.length) fail(errors.join('\n'));
	return derived;
}

function main() {
	const command = process.argv[2] ?? 'check';
	if (command === 'check') {
		validate();
		return;
	}
	if (command === 'report') {
		const derived = validate();
		const groups = (renovate.packageRules ?? [])
			.filter(rule => rule.groupName)
			.map(rule => ({
				groupName: rule.groupName,
				packages: Object.keys(direct).filter(name =>
					(rule.matchPackageNames ?? []).some(
						selector =>
							selector === name ||
							(selector.startsWith('/') && selector.endsWith('/') && new RegExp(selector.slice(1, -1)).test(name)),
					),
				),
			}));
		const caps = Object.fromEntries(
			Object.entries(derived).map(([name, item]) => [
				name,
				{
					allowedVersions: item.rule.allowedVersions,
					derivedIntersection: item.range,
					peerConstraints: item.constraints,
				},
			]),
		);
		console.log(
			JSON.stringify(
				{references: ['package.json', 'pnpm-lock.yaml', 'renovate.json', 'installed package metadata'], groups, caps},
				null,
				2,
			),
		);
		return;
	}
	if (command === 'sync') {
		const derived = derive().derived;
		let text = fs.readFileSync(renovatePath, 'utf8');
		const expression =
			/(\"description\"\s*:\s*\"[^\"]*\[peer-derived\][^\"]*\"[\s\S]*?\"allowedVersions\"\s*:\s*)\"[^\"]*\"/g;
		let index = 0;
		text = text.replace(expression, (match, prefix) => {
			const name = Object.keys(derived)[index++];
			if (!name || !derived[name]) fail('unexpected number or order of peer-derived Renovate rules');
			return prefix + JSON.stringify(derived[name].range);
		});
		if (index !== Object.keys(derived).length)
			fail(`expected ${Object.keys(derived).length} peer-derived rules, found ${index}`);
		if (process.argv.includes('--dry-run')) process.stdout.write(text);
		else fs.writeFileSync(renovatePath, text);
		return;
	}

	fail(`unknown command: ${command}`);
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url).pathname)) {
	try {
		main();
	} catch (error) {
		console.error(error.message);
		process.exitCode = 1;
	}
}

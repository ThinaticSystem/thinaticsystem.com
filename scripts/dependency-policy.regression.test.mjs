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

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const policyCli = path.join(repoRoot, 'scripts/dependency-policy.mjs');
const require = createRequire(import.meta.url);
const semverDirectory = path.dirname(require.resolve('semver'));
const makeDirectory = (root, relativePath) => fs.mkdirSync(path.join(root, relativePath), {recursive: true});

function createProject({
	cap = '>=1.0.0 <2.0.0',
	engines = '24.19.0',
	providerPeers = {typescript: '>=1.0.0 <2.0.0', vitest: '>=1.0.0 <2.0.0', katex: '>=1.0.0 <2.0.0'},
} = {}) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dependency-policy-cli-'));
	fixtureRoots.push(root);
	const packages = {
		provider: '1.0.0',
		typescript: '1.5.0',
		vitest: '1.5.0',
		katex: '1.5.0',
		'@angular/core': '22.0.0',
		'@typescript-eslint/parser': '8.0.0',
	};
	fs.writeFileSync(
		path.join(root, 'package.json'),
		JSON.stringify(
			{
				name: 'policy-fixture',
				version: '1.0.0',
				engines: {node: engines},
				dependencies: Object.fromEntries(Object.entries(packages).map(([name, version]) => [name, version])),
			},
			null,
			2,
		) + '\n',
	);
	fs.writeFileSync(path.join(root, '.node-version'), '24.19.0\n');
	fs.writeFileSync(path.join(root, 'flake.nix'), 'nodejs_24\n');
	const targetRules = ['typescript', 'vitest', 'katex'].map(name => ({
		description: `[peer-derived] ${name}`,
		matchPackageNames: [name],
		allowedVersions: cap,
	}));
	const renovate = {
		packageRules: [
			{groupName: 'Angular framework and tooling', matchPackageNames: ['@angular/core']},
			{groupName: 'TypeScript ESLint', matchPackageNames: ['@typescript-eslint/parser']},
			...targetRules,
			{groupName: 'Nix-only tools', matchManagers: ['nix'], matchPackageNames: ['nixpkgs']},
			{
				groupName: 'Untouched policy',
				matchPackageNames: ['unrelated'],
				allowedVersions: '^9.0.0',
				description: 'preserve this rule',
			},
		],
	};
	fs.writeFileSync(path.join(root, 'renovate.json'), JSON.stringify(renovate, null, 2) + '\n');
	for (const [name, version] of Object.entries(packages)) {
		const packageDirectory = path.join(root, 'node_modules', ...name.split('/'));
		makeDirectory(root, path.relative(root, packageDirectory));
		const metadata = {name, version};
		if (name === 'provider') {
			metadata.peerDependencies = providerPeers;
			metadata.peerDependenciesMeta = Object.fromEntries(
				Object.keys(providerPeers).map(peer => [peer, {optional: false}]),
			);
		}
		fs.writeFileSync(path.join(packageDirectory, 'package.json'), JSON.stringify(metadata, null, 2));
	}
	fs.symlinkSync(semverDirectory, path.join(root, 'node_modules', 'semver'), 'dir');
	return root;
}

function runCli(root, command, ...args) {
	return spawnSync(process.execPath, [policyCli, command, ...args], {cwd: root, encoding: 'utf8'});
}

function readJson(file) {
	return JSON.parse(fs.readFileSync(file, 'utf8'));
}

describe('Dependency policy CLI/filesystem regressions', () => {
	test('Given reordered JSON properties and a neighboring unrelated rule, When sync runs, Then only target caps change and the second run is byte-idempotent', () => {
		const root = createProject();
		const configPath = path.join(root, 'renovate.json');
		const config = readJson(configPath);
		const targets = config.packageRules.filter(rule => rule.description?.includes('[peer-derived]'));
		for (const rule of targets) {
			const index = config.packageRules.indexOf(rule);
			config.packageRules[index] = {
				allowedVersions: rule.allowedVersions,
				matchPackageNames: [...rule.matchPackageNames],
				description: rule.description,
			};
		}
		config.packageRules.splice(4, 0, {
			groupName: 'Untouched neighbor',
			allowedVersions: '^9.0.0',
			description: 'must remain byte-equivalent',
			matchPackageNames: ['unrelated'],
		});
		fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
		const before = readJson(configPath);
		const first = runCli(root, 'sync');
		assert.equal(first.status, 0, first.stderr);
		const after = readJson(configPath);
		const untouchedBefore = before.packageRules.filter(rule => !rule.description?.includes('[peer-derived]'));
		const untouchedAfter = after.packageRules.filter(rule => !rule.description?.includes('[peer-derived]'));
		assert.deepEqual(untouchedAfter, untouchedBefore);
		const firstBytes = fs.readFileSync(configPath);
		assert.equal(runCli(root, 'check').status, 0);
		assert.equal(runCli(root, 'sync').status, 0);
		assert.deepEqual(fs.readFileSync(configPath), firstBytes);
	});

	test('Given an existing optional peer with incompatible metadata and no entrypoint, When check runs, Then its installed version is still validated', () => {
		const root = createProject({
			providerPeers: {typescript: '>=1.0.0 <2.0.0', vitest: '>=1.0.0 <2.0.0', katex: '>=1.0.0 <2.0.0', extra: '^1.0.0'},
		});
		const providerPath = path.join(root, 'node_modules/provider/package.json');
		const provider = readJson(providerPath);
		provider.peerDependenciesMeta.extra.optional = true;
		fs.writeFileSync(providerPath, JSON.stringify(provider));
		const packageDirectory = path.join(root, 'node_modules/extra');
		makeDirectory(root, 'node_modules/extra');
		fs.writeFileSync(
			path.join(packageDirectory, 'package.json'),
			JSON.stringify({name: 'extra', version: '2.0.0', types: 'index.d.ts'}),
		);
		fs.writeFileSync(path.join(packageDirectory, 'index.d.ts'), 'export {};\n');
		const result = runCli(root, 'check');
		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /installed peer extra@2.0.0 does not satisfy \^1.0.0/);
	});

	test('Given an invalid current cap but derivable installed peer metadata, When report and sync run, Then report keeps diagnostics and sync repairs the cap', () => {
		const root = createProject({cap: 'not-semver'});
		const report = runCli(root, 'report');
		assert.notEqual(report.status, 0);
		const output = JSON.parse(report.stdout);
		assert.equal(output.caps.typescript.allowedVersions, 'not-semver');
		assert.match(output.caps.typescript.derivedIntersection, /1\.0\.0/);
		assert.ok(output.caps.typescript.diagnostics.some(message => message.includes('invalid')));
		const sync = runCli(root, 'sync');
		assert.equal(sync.status, 0, sync.stderr);
		assert.equal(runCli(root, 'check').status, 0);
	});

	test('Given an absent optional peer or an import-only package with valid metadata, When check runs, Then only true absence is optional', () => {
		const root = createProject({
			providerPeers: {typescript: '>=1.0.0 <2.0.0', vitest: '>=1.0.0 <2.0.0', katex: '>=1.0.0 <2.0.0', extra: '^1.0.0'},
		});
		const providerPath = path.join(root, 'node_modules/provider/package.json');
		const provider = readJson(providerPath);
		provider.peerDependenciesMeta.extra.optional = true;
		fs.writeFileSync(providerPath, JSON.stringify(provider));
		assert.equal(runCli(root, 'check').status, 0);
		const extraDirectory = path.join(root, 'node_modules/extra');
		makeDirectory(root, 'node_modules/extra');
		fs.writeFileSync(
			path.join(extraDirectory, 'package.json'),
			JSON.stringify({name: 'extra', version: '1.2.0', exports: {'.': {import: './index.js'}}}),
		);
		fs.writeFileSync(path.join(extraDirectory, 'index.js'), 'export {};\n');
		provider.peerDependenciesMeta.extra.optional = false;
		fs.writeFileSync(providerPath, JSON.stringify(provider));
		assert.equal(runCli(root, 'check').status, 0);
	});

	test('Given a nested compatible peer differs from the root pin, When report runs, Then it exposes both versions and resolution paths', () => {
		const root = createProject();
		const nestedPackage = path.join(root, 'node_modules/provider/node_modules/typescript');
		makeDirectory(root, 'node_modules/provider/node_modules/typescript');
		fs.writeFileSync(path.join(nestedPackage, 'package.json'), JSON.stringify({name: 'typescript', version: '1.9.0'}));
		const report = runCli(root, 'report');
		assert.equal(report.status, 0, report.stderr);
		const output = JSON.parse(report.stdout);
		assert.equal(output.caps.typescript.root.installedVersion, '1.5.0');
		const providerConstraint = output.caps.typescript.peerConstraints.find(item => item.from === 'provider');
		assert.equal(providerConstraint.resolvedPeer.version, '1.9.0');
		assert.match(providerConstraint.resolvedPeer.metadataPath, /provider\/node_modules\/typescript\/package.json/);
	});

	test('Given a root outside the derived cap and a pnpm-linked provider resolving a compatible peer, When report runs, Then root drift and local metadata are separate', () => {
		const root = createProject({
			providerPeers: {typescript: '^2.0.0', vitest: '>=1.0.0 <2.0.0', katex: '>=1.0.0 <2.0.0'},
		});
		const storePackage = path.join(root, 'node_modules/.pnpm/provider@1.0.0/node_modules/provider');
		fs.mkdirSync(path.dirname(storePackage), {recursive: true});
		fs.renameSync(path.join(root, 'node_modules/provider'), storePackage);
		fs.symlinkSync(storePackage, path.join(root, 'node_modules/provider'));
		const peerDirectory = path.join(path.dirname(storePackage), 'typescript');
		fs.mkdirSync(peerDirectory);
		fs.writeFileSync(path.join(peerDirectory, 'package.json'), JSON.stringify({name: 'typescript', version: '2.2.0'}));

		const result = runCli(root, 'report');

		assert.equal(result.status, 1);
		const report = JSON.parse(result.stdout);
		assert.equal(report.caps.typescript.root.requested, '1.5.0');
		assert.equal(report.caps.typescript.root.installedVersion, '1.5.0');
		const constraint = report.caps.typescript.peerConstraints.find(item => item.from === 'provider');
		assert.equal(constraint.resolvedPeer.version, '2.2.0');
		assert.equal(constraint.resolvedPeer.metadataPath, fs.realpathSync(path.join(peerDirectory, 'package.json')));
		assert.ok(report.caps.typescript.diagnostics.some(item => item.includes('root installed 1.5.0 is outside')));
	});

	for (const mode of ['missing', 'invalid', 'drift']) {
		test(
			'Given a ' +
				mode +
				' target cap, When the CLI reports then syncs, Then complete diagnostics remain and check succeeds',
			() => {
				const root = createProject({cap: mode === 'invalid' ? 'not-semver' : '^9.0.0'});
				const configPath = path.join(root, 'renovate.json');
				const config = readJson(configPath);
				if (mode === 'missing') {
					for (const rule of config.packageRules.filter(rule => rule.description?.includes('[peer-derived]'))) {
						delete rule.allowedVersions;
					}
					fs.writeFileSync(configPath, JSON.stringify(config));
				}

				const report = runCli(root, 'report');

				assert.equal(report.status, 1);
				const output = JSON.parse(report.stdout);
				assert.equal(Object.keys(output.caps).length, 3);
				assert.ok(output.references.includes('installed package metadata'));
				assert.ok(output.groups.length >= 2);
				assert.ok(output.caps.typescript.diagnostics.length > 0);
				const sync = runCli(root, 'sync');
				assert.equal(sync.status, 0, sync.stderr);
				const check = runCli(root, 'check');
				assert.equal(check.status, 0, check.stderr);
			},
		);
	}

	test('Given a second Angular membership under another group name, When check runs, Then effective duplicate membership is rejected', () => {
		const root = createProject();
		const configPath = path.join(root, 'renovate.json');
		const config = readJson(configPath);
		config.packageRules.push({groupName: 'Other Angular group', matchPackageNames: ['@angular/core']});
		fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
		const result = runCli(root, 'check');
		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /coverage mismatch/);
	});

	test('Given an engines.node drift from the checked-in Node pin, When the real check CLI runs, Then it fails closed', () => {
		const root = createProject({engines: '99.0.0'});
		const result = runCli(root, 'check');
		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /Node pin drift/);
	});

	test('Given a group rule with an unsupported manager context, When check runs, Then npm family coverage fails closed', () => {
		const root = createProject();
		const configPath = path.join(root, 'renovate.json');
		const config = readJson(configPath);
		config.packageRules[0].matchManagers = ['github-actions'];
		fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
		const result = runCli(root, 'check');
		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /expected exactly one Renovate group rule|Angular family group coverage mismatch/);
	});

	test('Given invalid installed peer metadata, When sync fails, Then Renovate bytes remain unchanged', () => {
		const root = createProject({
			providerPeers: {typescript: 'not-a-range', vitest: '>=1.0.0 <2.0.0', katex: '>=1.0.0 <2.0.0'},
		});
		const configPath = path.join(root, 'renovate.json');
		const before = fs.readFileSync(configPath);
		const result = runCli(root, 'sync');
		assert.notEqual(result.status, 0);
		assert.deepEqual(fs.readFileSync(configPath), before);
	});

	for (const [name, mutate, diagnostic] of [
		[
			'unrelated package in Angular group',
			config => config.packageRules[0].matchPackageNames.push('provider'),
			/non-family member/,
		],
		[
			'unknown selector in another npm group',
			config => config.packageRules.push({groupName: 'Other', matchPackageNames: ['*']}),
			/unsupported Renovate selector/,
		],
		[
			'conditional family group',
			config => {
				config.packageRules[0].matchDepTypes = ['devDependencies'];
			},
			/unsupported npm group condition/,
		],
		[
			'missing package selector in another npm group',
			config => config.packageRules.push({groupName: 'Everything'}),
			/explicit package selectors/,
		],
	]) {
		test('Given ' + name + ', When the CLI checks effective membership, Then the ambiguous policy is rejected', () => {
			const root = createProject();
			const configPath = path.join(root, 'renovate.json');
			const config = readJson(configPath);
			mutate(config);
			fs.writeFileSync(configPath, JSON.stringify(config));

			const result = runCli(root, 'check');

			assert.notEqual(result.status, 0, result.stdout);
			assert.match(result.stderr, diagnostic);
		});
	}

	for (const [description, metadata] of [
		['wrong package identity', {name: 'wrong-package', version: '1.2.0'}],
		['invalid installed version', {name: 'extra', version: 'not-a-version'}],
	]) {
		test(
			'Given an optional peer with ' +
				description +
				', When the CLI checks actual metadata, Then corruption is not treated as absence',
			() => {
				const root = createProject();
				const providerPath = path.join(root, 'node_modules/provider/package.json');
				const provider = readJson(providerPath);
				provider.peerDependencies.extra = '^1.0.0';
				provider.peerDependenciesMeta.extra = {optional: true};
				fs.writeFileSync(providerPath, JSON.stringify(provider));
				makeDirectory(root, 'node_modules/extra');
				fs.writeFileSync(path.join(root, 'node_modules/extra/package.json'), JSON.stringify(metadata));

				const result = runCli(root, 'check');

				assert.equal(result.status, 1);
				assert.match(result.stderr, /invalid installed peer metadata for extra/);
			},
		);
	}

	for (const [name, mutate, diagnostic] of [
		['version file drift', root => fs.writeFileSync(path.join(root, '.node-version'), '26.0.0\n'), /Node pin drift/],
		[
			'prerelease intersection',
			root => {
				const manifest = path.join(root, 'node_modules/provider/package.json');
				const provider = readJson(manifest);
				provider.peerDependencies.typescript = '>=1.0.0-alpha <2.0.0';
				fs.writeFileSync(manifest, JSON.stringify(provider));
			},
			/prerelease.*unsupported/,
		],
	]) {
		test('Given ' + name + ', When sync is requested, Then it fails without changing Renovate bytes', () => {
			const root = createProject();
			mutate(root);
			const configPath = path.join(root, 'renovate.json');
			const before = fs.readFileSync(configPath);

			const result = runCli(root, 'sync');

			assert.equal(result.status, 1);
			assert.match(result.stderr, diagnostic);
			assert.deepEqual(fs.readFileSync(configPath), before);
		});
	}

	for (const order of [
		['description', 'matchPackageNames', 'allowedVersions'],
		['description', 'allowedVersions', 'matchPackageNames'],
		['matchPackageNames', 'description', 'allowedVersions'],
		['matchPackageNames', 'allowedVersions', 'description'],
		['allowedVersions', 'description', 'matchPackageNames'],
		['allowedVersions', 'matchPackageNames', 'description'],
	]) {
		test(
			'Given target property order ' +
				order.join('/') +
				' and reversed rule order, When sync runs twice, Then identity and non-target values are preserved',
			() => {
				const root = createProject({cap: '^9.0.0'});
				const configPath = path.join(root, 'renovate.json');
				const before = readJson(configPath);
				before.packageRules = before.packageRules
					.reverse()
					.map(rule =>
						rule.description?.includes('[peer-derived]')
							? Object.fromEntries(order.map(key => [key, rule[key]]))
							: rule,
					);
				fs.writeFileSync(configPath, JSON.stringify(before));

				const first = runCli(root, 'sync');

				assert.equal(first.status, 0, first.stderr);
				const after = readJson(configPath);
				const withoutCaps = config =>
					config.packageRules.map(rule => {
						const copy = structuredClone(rule);
						if (copy.description?.includes('[peer-derived]')) delete copy.allowedVersions;
						return copy;
					});
				assert.deepEqual(withoutCaps(after), withoutCaps(before));
				assert.equal(runCli(root, 'check').status, 0);
				const bytes = fs.readFileSync(configPath);
				assert.equal(runCli(root, 'sync').status, 0);
				assert.deepEqual(fs.readFileSync(configPath), bytes);
			},
		);
	}
});

describe('Given F02-R1 selector variants, when the real CLI validates policy before writing', () => {
	for (const separator of ['/', '\\/']) {
		test(
			'supported prefix separator ' +
				JSON.stringify(separator) +
				' keeps check/report/sync equivalent and byte-idempotent',
			() => {
				const root = createProject();
				const configPath = path.join(root, 'renovate.json');
				const config = readJson(configPath);
				config.packageRules[0].matchPackageNames = ['/^@angular' + separator + '/'];
				config.packageRules[1].matchPackageNames = ['/^@typescript-eslint' + separator + '/'];
				fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
				const before = fs.readFileSync(configPath);

				for (const command of ['check', 'report', 'sync']) {
					const result = runCli(root, command);
					assert.equal(result.status, 0, result.stderr);
				}
				const report = JSON.parse(runCli(root, 'report').stdout);
				assert.deepEqual(report.groups[0].packages, config.packageRules[0].matchPackageNames);
				const firstSync = fs.readFileSync(configPath);
				assert.deepEqual(firstSync, before);
				assert.equal(runCli(root, 'sync').status, 0);
				assert.deepEqual(fs.readFileSync(configPath), firstSync);
			},
		);
	}

	for (const [label, selector, diagnostic] of [
		['literal duplicate control', '@angular/core', /coverage mismatch/],
		['brace glob', '@angular/{core,common}', /unsupported Renovate selector/],
		['character class glob', '@angular/c[oa]re', /unsupported Renovate selector/],
		['extglob', '@angular/@(core|common)', /unsupported Renovate selector/],
		['nocase literal', '@ANGULAR/CORE', /unsupported Renovate selector/],
	]) {
		test(label + ' is rejected by check, report, sync and dry-run with all target bytes unchanged', () => {
			const root = createProject();
			const configPath = path.join(root, 'renovate.json');
			const config = readJson(configPath);
			config.packageRules.push({
				groupName: 'Another Angular alias',
				matchManagers: ['npm'],
				matchPackageNames: [selector],
			});
			fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
			const before = fs.readFileSync(configPath);

			for (const args of [['check'], ['report'], ['sync'], ['sync', '--dry-run']]) {
				const result = runCli(root, ...args);

				assert.equal(result.status, 1, args.join(' ') + ': ' + result.stdout + result.stderr);
				assert.equal(result.signal, null);
				assert.match(result.stderr, diagnostic);
				assert.deepEqual(fs.readFileSync(configPath), before);
			}
		});
	}

	for (const selector of ['TypeScript', 'typescript{,}', '/^typescript/']) {
		test('unsupported peer-derived selector ' + selector + ' fails before sync can change a target', () => {
			const root = createProject();
			const configPath = path.join(root, 'renovate.json');
			const config = readJson(configPath);
			config.packageRules.find(rule => rule.description === '[peer-derived] typescript').matchPackageNames = [selector];
			fs.writeFileSync(configPath, JSON.stringify(config));
			const before = fs.readFileSync(configPath);

			for (const command of ['check', 'report', 'sync']) {
				const result = runCli(root, command);
				assert.equal(result.status, 1, result.stderr);
				assert.match(result.stderr, /unsupported Renovate selector/);
				assert.deepEqual(fs.readFileSync(configPath), before);
			}
		});
	}
});

describe('Given npm and non-npm rule contexts, when the selector gate runs', () => {
	for (const [label, context] of [
		['implicit npm', {}],
		['explicit npm manager', {matchManagers: ['npm']}],
		['explicit npm datasource', {matchDatasources: ['npm']}],
		['explicit npm manager and datasource', {matchManagers: ['npm'], matchDatasources: ['npm']}],
	]) {
		test(label + ' preserves ordinary family coverage and sync/check agreement', () => {
			const root = createProject();
			const configPath = path.join(root, 'renovate.json');
			const config = readJson(configPath);
			Object.assign(config.packageRules[0], context);
			fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');

			for (const command of ['check', 'report', 'sync']) {
				const result = runCli(root, command);
				assert.equal(result.status, 0, result.stderr);
			}
		});
	}

	test('Nix-only rules retain their separate selector universe without polluting npm membership', () => {
		const root = createProject();
		const configPath = path.join(root, 'renovate.json');
		const config = readJson(configPath);
		config.packageRules.push({
			groupName: 'Nix selector universe',
			matchManagers: ['nix'],
			matchPackageNames: ['*', '@ANGULAR/CORE'],
		});
		fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');

		for (const command of ['check', 'report', 'sync']) {
			const result = runCli(root, command);
			assert.equal(result.status, 0, result.stderr);
		}
	});

	for (const [label, rule, diagnostic] of [
		[
			'mixed manager',
			{groupName: 'Alias', matchManagers: ['npm', 'nix'], matchPackageNames: ['provider']},
			/manager\/datasource context/,
		],
		[
			'mixed datasource',
			{groupName: 'Alias', matchDatasources: ['npm', 'docker'], matchPackageNames: ['provider']},
			/manager\/datasource context/,
		],
		[
			'unknown condition',
			{groupName: 'Alias', matchPackageNames: ['provider'], matchDepTypes: ['dependencies']},
			/unsupported npm group condition/,
		],
		['non-family duplicate', {groupName: 'Alias', matchPackageNames: ['unrelated']}, /duplicate membership/],
		[
			'duplicate canonical group with a non-family selector',
			{groupName: 'Angular framework and tooling', matchPackageNames: ['provider']},
			/exactly one Renovate group rule/,
		],
	]) {
		test(label + ' fails closed in check/report/sync without writing', () => {
			const root = createProject();
			const configPath = path.join(root, 'renovate.json');
			const config = readJson(configPath);
			config.packageRules.push(rule);
			const pkg = readJson(path.join(root, 'package.json'));
			pkg.dependencies.unrelated = '1.0.0';
			fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(pkg));
			makeDirectory(root, 'node_modules/unrelated');
			fs.writeFileSync(
				path.join(root, 'node_modules/unrelated/package.json'),
				JSON.stringify({name: 'unrelated', version: '1.0.0'}),
			);
			fs.writeFileSync(configPath, JSON.stringify(config));
			const before = fs.readFileSync(configPath);

			for (const command of ['check', 'report', 'sync']) {
				const result = runCli(root, command);
				assert.equal(result.status, 1, result.stderr);
				assert.match(result.stderr, diagnostic);
				assert.deepEqual(fs.readFileSync(configPath), before);
			}
		});
	}

	test('an approved family prefix is still not a peer-derived literal identity', () => {
		const root = createProject();
		const configPath = path.join(root, 'renovate.json');
		const config = readJson(configPath);
		config.packageRules.find(rule => rule.description === '[peer-derived] typescript').matchPackageNames = [
			'/^@angular//',
		];
		fs.writeFileSync(configPath, JSON.stringify(config));
		const before = fs.readFileSync(configPath);

		const result = runCli(root, 'sync');

		assert.equal(result.status, 1);
		assert.match(result.stderr, /must select one supported literal package/);
		assert.deepEqual(fs.readFileSync(configPath), before);
	});
});

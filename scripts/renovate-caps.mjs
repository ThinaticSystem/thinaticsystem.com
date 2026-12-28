import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

/**
 * `@angular/build`が対応する範囲を、Renovateの更新上限へ写す
 * @param {string} renovate `renovate.json`の内容
 * @param {Readonly<Record<string, string>>} peerDependencies `@angular/build`が宣言する範囲
 * @returns {string} 上限だけを書き換えた内容
 * @throws 上限を書くルールが見つからないとき
 */
export function applyCaps(renovate, peerDependencies) {
	return ['typescript', 'vitest'].reduce((text, name) => {
		const cap = new RegExp(`("matchPackageNames": \\["${name}"\\],\\s*"allowedVersions": )"[^"]*"`);
		if (!cap.test(text)) throw new Error(`renovate.jsonに${name}の上限がない`);

		return text.replace(cap, (_, key) => key + JSON.stringify(peerDependencies[name]));
	}, renovate);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const {peerDependencies} = JSON.parse(readFileSync('node_modules/@angular/build/package.json', 'utf8'));
	const current = readFileSync('renovate.json', 'utf8');
	const expected = applyCaps(current, peerDependencies);

	if (process.argv.includes('--write')) {
		writeFileSync('renovate.json', expected);
	} else if (current !== expected) {
		console.error('renovate.jsonの上限が@angular/buildの対応範囲とずれている。deps:syncで直せる');
		process.exitCode = 1;
	}
}

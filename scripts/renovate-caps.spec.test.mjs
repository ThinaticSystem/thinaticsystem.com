import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {applyCaps} from './renovate-caps.mjs';

const renovateWith = (typescript, vitest) => `{
  "packageRules": [
    {
      "matchPackageNames": ["typescript"],
      "allowedVersions": "${typescript}"
    },
    {
      "matchPackageNames": ["vitest"],
      "allowedVersions": "${vitest}"
    }
  ]
}
`;

describe('Renovateの更新上限', () => {
	test('ほかの記述を変えずに、Angularの対応範囲へ揃える', () => {
		const synced = applyCaps(renovateWith('<6', '^4'), {typescript: '>=6.0 <6.1', vitest: '^4.0.8 || ^5.0.0'});

		assert.equal(synced, renovateWith('>=6.0 <6.1', '^4.0.8 || ^5.0.0'));
	});

	test('上限を書くルールが消えていたら、見逃さずに知らせる', () => {
		assert.throws(() => applyCaps('{"packageRules": []}', {typescript: '*', vitest: '*'}), /typescriptの上限がない/);
	});
});

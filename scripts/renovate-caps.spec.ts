import {applyCaps} from './renovate-caps.mjs';

const renovateWith = (typescript: string, vitest: string) => `{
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

suite('Renovateの更新上限', () => {
	test('ほかの記述を変えずに、Angularの対応範囲へ揃える', () => {
		const synced = applyCaps(renovateWith('<6', '^4'), {typescript: '>=6.0 <6.1', vitest: '^4.0.8 || ^5.0.0'});

		expect(synced).toBe(renovateWith('>=6.0 <6.1', '^4.0.8 || ^5.0.0'));
	});

	test('上限を書くルールが消えていたら、見逃さずに知らせる', () => {
		const caps = {typescript: '*', vitest: '*'};

		expect(() => applyCaps('{"packageRules": []}', caps)).toThrow('typescriptの上限がない');
	});
});

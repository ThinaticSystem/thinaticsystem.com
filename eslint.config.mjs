import {globalIgnores} from 'eslint/config';
import angular from 'angular-eslint';
import tseslint from 'typescript-eslint';

export default tseslint.config(
	globalIgnores(['projects/**/*']),
	{linterOptions: {reportUnusedDisableDirectives: 'error'}},
	{
		files: ['**/*.{ts,mts}'],
		extends: [...tseslint.configs.recommended, ...angular.configs.tsRecommended],
		processor: angular.processInlineTemplates,
		rules: {
			'@angular-eslint/no-implicit-take-until-destroyed': 'error',
			'@angular-eslint/prefer-host-metadata-property': 'error',
			'@angular-eslint/prefer-service-decorator': 'error',
			'@angular-eslint/prefer-signals': 'error',
			'@typescript-eslint/consistent-type-imports': ['error', {fixStyle: 'inline-type-imports'}],
			'@angular-eslint/directive-selector': [
				'error',
				{
					type: 'attribute',
					prefix: 'app',
					style: 'camelCase',
				},
			],
			'@angular-eslint/component-selector': [
				'error',
				{
					type: 'element',
					prefix: 'app',
					style: 'kebab-case',
				},
			],
		},
	},
	{
		files: ['src/**/*.ts'],
		languageOptions: {parserOptions: {projectService: true}},
		rules: {
			'@typescript-eslint/no-deprecated': 'error',
			'@typescript-eslint/no-floating-promises': 'error',
			'@typescript-eslint/prefer-readonly': 'error',
			'@typescript-eslint/switch-exhaustiveness-check': 'error',
		},
	},
	{
		files: ['**/*.spec.ts', '**/*.browser.test.ts'],
		rules: {
			'no-restricted-globals': [
				'error',
				{name: 'describe', message: 'suiteを使う'},
				{name: 'it', message: 'testを使う'},
			],
		},
	},
	{
		files: ['**/*.html'],
		extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
		rules: {
			'@angular-eslint/template/button-has-type': 'error',
			'@angular-eslint/template/no-duplicate-attributes': 'error',
			'@angular-eslint/template/prefer-at-else': 'error',
			'@angular-eslint/template/prefer-at-empty': 'error',
			'@angular-eslint/template/prefer-contextual-for-variables': 'error',
			'@angular-eslint/template/prefer-self-closing-tags': 'error',
		},
	},
);

import {globalIgnores} from 'eslint/config';
import angular from 'angular-eslint';
import tseslint from 'typescript-eslint';

export default tseslint.config(
	globalIgnores(['projects/**/*']),
	{
		files: ['**/*.ts'],
		extends: [...tseslint.configs.recommended, ...angular.configs.tsRecommended],
		processor: angular.processInlineTemplates,
		rules: {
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
		files: ['**/*.html'],
		extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
	},
);

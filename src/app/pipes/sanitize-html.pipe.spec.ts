import {TestBed} from '@angular/core/testing';
import {DomSanitizer} from '@angular/platform-browser';
import {vi} from 'vitest';
import {SanitizeHtmlPipe} from './sanitize-html.pipe';
import {htmlSecurityCases} from '../../test-support/html-security-cases.mjs';
describe('Generic HTML adapter', () => {
	const makePipe = () => new SanitizeHtmlPipe(TestBed.inject(DomSanitizer));
	afterEach(() => vi.restoreAllMocks());
	it('preserves normal formatting, encoded text, Japanese and a safe link', () => {
		const value = makePipe().transform(
			'<p>日本語 &amp; text <strong>太字</strong><em>斜体</em></p><ul><li>item</li></ul><a href="https://example.test/?a=1&amp;b=2">資料</a>',
		);
		const root = document.createElement('div');
		root.innerHTML = value;
		expect(root.textContent).toContain('日本語 & text 太字斜体');
		expect(root.getElementsByTagName('strong').length).toBe(1);
		expect(root.getElementsByTagName('em').length).toBe(1);
		expect(root.getElementsByTagName('li').length).toBe(1);
		expect(root.getElementsByTagName('a')[0]?.href).toBe('https://example.test/?a=1&b=2');
	});
	it.each([
		{scenario: 'null', input: null},
		{scenario: 'omitted', input: undefined},
		{scenario: 'number', input: 1},
		{scenario: 'object', input: {}},
		{scenario: 'array', input: []},
		{scenario: 'empty text', input: ''},
		{scenario: 'whitespace', input: ' \n\t'},
	])('returns safe empty content for $scenario', ({input}) => {
		const root = document.createElement('div');
		root.innerHTML = makePipe().transform(input);
		expect(root.textContent?.trim()).toBe('');
	});
	describe('reparsed HTML attack families', () => {
		beforeEach(() => {
			vi.spyOn(console, 'warn').mockImplementation(() => {});
		});
		it.each(htmlSecurityCases)('does not retain active elements or handlers for $name', ({html}) => {
			const root = document.createElement('div');
			root.innerHTML = makePipe().transform(html);
			const elements = Array.from(root.getElementsByTagName('*'));
			expect(
				elements.some(element =>
					['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE'].includes(element.tagName.toUpperCase()),
				),
			).toBe(false);
			for (const element of elements) {
				for (const attribute of Array.from(element.attributes)) {
					expect(attribute.name.toLowerCase().startsWith('on')).toBe(false);
					expect(attribute.name.toLowerCase()).not.toBe('srcdoc');
					if (['href', 'src', 'xlink:href'].includes(attribute.name.toLowerCase())) {
						expect(
							attribute.value
								.replace(/[\u0000-\u0020]/g, '')
								.toLowerCase()
								.startsWith('javascript:'),
						).toBe(false);
					}
				}
			}
		});
	});
});

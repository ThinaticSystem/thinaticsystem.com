import {TestBed} from '@angular/core/testing';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ActivatedRoute, convertToParamMap} from '@angular/router';
import {render, screen} from '@testing-library/angular';
import {of} from 'rxjs';
import {vi} from 'vitest';
import ArticleComponent from '../../blog/article/article.component';
import {appConfig} from '../../app.config';
import {htmlSecurityCases} from '../../../test-support/html-security-cases.mjs';

/** Actual app providers/options, article MarkdownPipe and innerHTML sink, not the unused HTML pipe. */
describe('Production Markdown provider to article DOM', () => {
	beforeEach(() => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
	});
	afterEach(() => {
		TestBed.inject(HttpTestingController).verify();
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	async function article(body: string) {
		const {fixture} = await render(ArticleComponent, {
			providers: [
				...appConfig.providers,
				provideHttpClientTesting(),
				{provide: ActivatedRoute, useValue: {paramMap: of(convertToParamMap({id: '1'}))}},
			],
		});
		TestBed.inject(HttpTestingController)
			.expectOne('https://cms.thinaticsystem.com/blogs/1')
			.flush({
				id: 1,
				title: 'Security fixture article',
				body: 'Security sink ready\n\n' + body,
				created_at: '2024-01-01T00:00:00.000Z',
				blogTags: [],
			});
		await fixture.whenStable();
		await screen.findByText('Security sink ready');
		return screen.getByRole('article', {name: '記事本文'});
	}

	it('renders ordinary Markdown through the production renderer and external link policy', async () => {
		const root = await article(
			'日本語 **太字**\n\n[資料](https://example.test/path?a=1&b=2)\n\n![**画像**](/uploads/fixture.png)',
		);
		expect(root.getElementsByTagName('strong')[0]?.textContent).toBe('太字');
		const link = screen.getByRole('link', {name: '資料'});
		expect(link.getAttribute('target')).toBe('_blank');
		expect(link.getAttribute('rel')).toBe('noreferrer noopener nofollow');
		expect(screen.getByRole('img', {name: '画像'}).getAttribute('src')).toBe(
			'https://cms.thinaticsystem.com/uploads/fixture.png',
		);
	});

	it.each(htmlSecurityCases)('keeps $name inert in the real article sink', async ({html}) => {
		const root = await article(html);
		for (const element of Array.from(root.getElementsByTagName('*'))) {
			expect(
				['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE'].includes(element.tagName.toUpperCase()),
			).toBe(false);
			for (const attribute of Array.from(element.attributes)) {
				expect(attribute.name.startsWith('on')).toBe(false);
				expect(attribute.name).not.toBe('srcdoc');
				if (['href', 'src', 'xlink:href'].includes(attribute.name)) {
					expect(
						attribute.value
							.replace(/[\u0000-\u0020]/g, '')
							.toLowerCase()
							.startsWith('javascript:'),
					).toBe(false);
				}
			}
		}
		if (html.includes('{{')) expect(root.textContent).toContain('{{ 7 * 7 }}');
	});
});

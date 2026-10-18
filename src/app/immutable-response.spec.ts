import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {ActivatedRoute, convertToParamMap, provideRouter} from '@angular/router';
import type {Type} from '@angular/core';
import {of} from 'rxjs';
import HomeComponent from './index/index.component';
import BlogComponent from './blog/index/index.component';
import TagComponent from './blog/tag/tag.component';
import DiscographyComponent from './discography/discography.component';

const articles = Object.freeze([
	Object.freeze({
		id: 1,
		title: 'Earlier article',
		body: '',
		published_at: '2024-01-01',
		created_at: '2024-01-01',
		updated_at: '2024-01-01',
		blogTags: Object.freeze([Object.freeze({id: 1, tag: 'fixture'})]),
		eyecatch: null,
	}),
	Object.freeze({
		id: 2,
		title: 'Later article',
		body: '',
		published_at: '2024-02-01',
		created_at: '2024-02-01',
		updated_at: '2024-02-01',
		blogTags: Object.freeze([Object.freeze({id: 1, tag: 'fixture'})]),
		eyecatch: null,
	}),
]);

/** Cross-feature integration boundary: actual template pipes must not reorder aliased HTTP snapshots. */
describe('Immutable HTTP response ownership', () => {
	afterEach(() => {
		TestBed.inject(HttpTestingController).verify();
		TestBed.resetTestingModule();
	});

	function owner(component: Type<unknown>) {
		TestBed.configureTestingModule({
			imports: [component],
			providers: [
				provideHttpClient(),
				provideHttpClientTesting(),
				provideRouter([]),
				{
					provide: ActivatedRoute,
					useValue: {paramMap: of(convertToParamMap({tag: 'fixture'})), queryParamMap: of(convertToParamMap({}))},
				},
			],
		});
		const fixture = TestBed.createComponent(component);
		fixture.detectChanges();
		return {fixture, http: TestBed.inject(HttpTestingController)};
	}

	it('orders notifications and patrons for display without mutating their frozen input rows', async () => {
		const notices = Object.freeze([
			Object.freeze({title: 'Earlier notice', url: '/about', published_at: '2024-01-01'}),
			Object.freeze({title: 'Later notice', url: '/about', published_at: '2024-02-01'}),
		]);
		const patrons = Object.freeze([
			Object.freeze({
				data: Object.freeze({
					attributes: Object.freeze({
						full_name: 'Lower support',
						lifetime_support_cents: 1,
						patron_status: 'active_patron',
					}),
				}),
			}),
			Object.freeze({
				data: Object.freeze({
					attributes: Object.freeze({
						full_name: 'Higher support',
						lifetime_support_cents: 2,
						patron_status: 'active_patron',
					}),
				}),
			}),
		]);
		const before = JSON.stringify({notices, patrons});
		const {fixture, http} = owner(HomeComponent);
		http.expectOne('https://cms.thinaticsystem.com/notifications').flush(notices);
		http.expectOne('https://thinaticsystem.com/workers/patrons').flush(patrons);
		http.expectOne('https://api.thinaticsystem.com/v1/debobigego').flush({generated: 'fixture'});
		await fixture.whenStable();
		const text: string = fixture.nativeElement.textContent;
		expect(text).toContain('Later notice');
		expect(text.indexOf('Later notice')).toBeLessThan(text.indexOf('Earlier notice'));
		expect(text.indexOf('Higher support')).toBeLessThan(text.indexOf('Lower support'));
		expect(JSON.stringify({notices, patrons})).toBe(before);
	});

	it('preserves the frozen server page order and nested blog tags', async () => {
		const page = Object.freeze([articles[1], articles[0]]);
		const before = JSON.stringify(page);
		const {fixture, http} = owner(BlogComponent);
		http.expectOne('https://cms.thinaticsystem.com/blogs?_sort=published_at:desc&_limit=6&_start=0').flush(page);
		http.expectOne('https://cms.thinaticsystem.com/blogs/count').flush(2);
		await fixture.whenStable();
		const text: string = fixture.nativeElement.textContent;
		expect(text).toContain('Later article');
		expect(text.indexOf('Later article')).toBeLessThan(text.indexOf('Earlier article'));
		expect(JSON.stringify(page)).toBe(before);
	});

	it('filters and orders tag articles using owned views instead of writing the input collection', async () => {
		const before = JSON.stringify(articles);
		const {fixture, http} = owner(TagComponent);
		http.expectOne('https://cms.thinaticsystem.com/blogs').flush(articles);
		await fixture.whenStable();
		const text: string = fixture.nativeElement.textContent;
		expect(text).toContain('Later article');
		expect(text.indexOf('Later article')).toBeLessThan(text.indexOf('Earlier article'));
		expect(JSON.stringify(articles)).toBe(before);
	});

	it('orders frozen release snapshots without changing the source array or nested artwork', async () => {
		const artwork = Object.freeze({
			alternativeText: 'Fixture artwork',
			url: '/uploads/fixture.png',
			formats: Object.freeze({small: Object.freeze({url: '/uploads/fixture.png'})}),
		});
		const releases = Object.freeze([
			Object.freeze({id: 1, title: 'Earlier release', release: '2024-01-01', artwork}),
			Object.freeze({id: 2, title: 'Later release', release: '2024-02-01', artwork}),
		]);
		const before = JSON.stringify(releases);
		const {fixture, http} = owner(DiscographyComponent);
		http.expectOne('https://cms.thinaticsystem.com/discographies').flush(releases);
		await fixture.whenStable();
		const text: string = fixture.nativeElement.textContent;
		expect(text).toContain('Later release');
		expect(text.indexOf('Later release')).toBeLessThan(text.indexOf('Earlier release'));
		expect(JSON.stringify(releases)).toBe(before);
	});
});

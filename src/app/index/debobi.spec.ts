import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {render, screen} from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import HomeComponent from './index.component';
import {DEBOBI_ENDPOINT} from './debobi-api';
import {environment} from '../../environments/environment';

async function renderHome() {
	const view = await render(HomeComponent, {providers: [provideHttpClient(), provideHttpClientTesting()]});
	const http = TestBed.inject(HttpTestingController);
	http.expectOne(environment.cmsUrl + '/notifications').flush([]);
	http.expectOne(environment.patronsUrl).flush([]);
	return {...view, http};
}

describe('Home generation independent from route content', () => {
	afterEach(() => {
		TestBed.inject(HttpTestingController).verify();
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	it('renders pending without blocking page completion, then enables copy and native sharing', async () => {
		const {fixture, http} = await renderHome();
		expect(fixture.componentInstance.loadingService.loading).toBe(false);
		expect(fixture.componentInstance.debobiPending()).toBe(true);
		expect(
			screen.getByRole('button', {name: 'デボビゲゴをクリップボードにコピーします'}).hasAttribute('disabled'),
		).toBe(true);
		expect(screen.queryByRole('link', {name: 'Xでデボビゲゴを共有します'})).toBeNull();
		http.expectOne(DEBOBI_ENDPOINT).flush({generated: '日本語 & # ? + %'});
		await fixture.whenStable();
		expect(screen.getByLabelText('生成されたデボビゲゴ').textContent?.trim()).toBe('日本語 & # ? + %');
		const share = screen.getByRole('link', {name: 'Xでデボビゲゴを共有します'});
		const url = new URL(share.getAttribute('href')!);
		expect(url.origin + url.pathname).toBe('https://twitter.com/intent/tweet');
		expect(url.searchParams.get('text')).toBe('「日本語 & # ? + %」\n');
		expect(url.searchParams.get('url')).toBe(location.href + '\n');
		expect(share.getAttribute('rel')).toBe('noopener noreferrer');
		expect(
			screen.getByRole('button', {name: 'デボビゲゴをクリップボードにコピーします'}).hasAttribute('disabled'),
		).toBe(false);
	});

	it('shows a dash and actionable error when the initial request fails', async () => {
		const {fixture, http} = await renderHome();
		http.expectOne(DEBOBI_ENDPOINT).flush({}, {status: 503, statusText: 'Unavailable'});
		await fixture.whenStable();
		expect(screen.getByLabelText('生成されたデボビゲゴ').textContent?.trim()).toBe('—');
		expect(screen.getByRole('alert').textContent).toContain('生成できませんでした');
		expect(screen.queryByRole('link', {name: 'Xでデボビゲゴを共有します'})).toBeNull();
		expect(fixture.componentInstance.debobiPending()).toBe(false);
	});

	it('retains the previous success and its copy/share value after a failed regeneration', async () => {
		const {fixture, http} = await renderHome();
		http.expectOne(DEBOBI_ENDPOINT).flush({generated: '前の成功'});
		await fixture.whenStable();
		await userEvent.setup().click(screen.getByRole('button', {name: 'デボビゲゴを生成します'}));
		http.expectOne(DEBOBI_ENDPOINT).flush({generated: ''});
		await fixture.whenStable();
		expect(fixture.componentInstance.debobi()).toBe('前の成功');
		expect(screen.getByRole('alert')).toBeTruthy();
		expect(
			screen.getByRole('button', {name: 'デボビゲゴをクリップボードにコピーします'}).hasAttribute('disabled'),
		).toBe(false);
		expect(
			new URL(screen.getByRole('link', {name: 'Xでデボビゲゴを共有します'}).getAttribute('href')!).searchParams.get(
				'text',
			),
		).toBe('「前の成功」\n');
	});

	it('cancels a superseded request before starting the next pending owner', async () => {
		const {fixture, http} = await renderHome();
		const old = http.expectOne(DEBOBI_ENDPOINT);
		fixture.componentInstance.genDebobi();
		expect(old.cancelled).toBe(true);
		expect(fixture.componentInstance.debobiPending()).toBe(true);
		const latest = http.expectOne(DEBOBI_ENDPOINT);
		latest.flush({generated: '最新の成功'});
		expect(fixture.componentInstance.debobi()).toBe('最新の成功');
		expect(fixture.componentInstance.debobiError()).toBe(false);
		expect(fixture.componentInstance.debobiPending()).toBe(false);
		expect(() => old.flush({generated: '古い成功'})).toThrow();
	});

	it('cancels pending work on destroy and does not start work from a late command', async () => {
		const {fixture, http} = await renderHome();
		const request = http.expectOne(DEBOBI_ENDPOINT);
		fixture.destroy();
		expect(request.cancelled).toBe(true);
		fixture.componentInstance.genDebobi();
		http.expectNone(DEBOBI_ENDPOINT);
		expect(fixture.componentInstance.debobi()).toBeNull();
	});
});

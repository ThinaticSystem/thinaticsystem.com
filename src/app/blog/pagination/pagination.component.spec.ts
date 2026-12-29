import {TestBed} from '@angular/core/testing';
import {provideRouter, Router} from '@angular/router';
import {render, screen} from '@testing-library/angular';
import {PaginationComponent} from './pagination.component';

const hrefOf = (name: string) => screen.getByRole('link', {name}).getAttribute('href');

async function renderAt(url: string, inputs: {current: number; last: number}) {
	const view = await render(PaginationComponent, {
		inputs,
		providers: [provideRouter([{path: '**', component: PaginationComponent}])],
	});
	await TestBed.inject(Router).navigateByUrl(url);
	view.detectChanges();

	return view;
}

suite('ページ送り', () => {
	test('前後のページと番号のそれぞれに、URLを付ける', async () => {
		await renderAt('/?page=2', {current: 2, last: 3});

		expect(hrefOf('Previous（前のページ）')).toBe('/');
		expect(hrefOf('1ページ')).toBe('/');
		expect(hrefOf('3ページ')).toBe('/?page=3');
		expect(hrefOf('Next（次のページ）')).toBe('/?page=3');
	});

	test('今のページを、支援技術へ伝える', async () => {
		await renderAt('/?page=2', {current: 2, last: 3});

		const current = screen.getAllByRole('link').filter(link => link.getAttribute('aria-current') === 'page');
		expect(current.map(link => link.textContent)).toEqual(['2']);
	});

	test('最初と最後のページでは、その先へ移れないことを示す', async () => {
		const disabledLinks = () =>
			screen
				.getAllByRole('link')
				.filter(link => link.getAttribute('aria-disabled') === 'true' && !link.hasAttribute('href'))
				.map(link => link.textContent?.trim());

		const {rerender} = await renderAt('/', {current: 1, last: 2});
		expect(disabledLinks()).toEqual(['Previous']);

		await rerender({inputs: {current: 2, last: 2}});
		expect(disabledLinks()).toEqual(['Next']);
	});

	test('離れたページは「...」にまとめ、移る先のページ番号を名前で伝える', async () => {
		await renderAt('/', {current: 1, last: 33});

		expect(screen.getByRole('link', {name: '6ページ'}).textContent).toBe('...');
		expect(screen.getByRole('link', {name: '33ページ'}).textContent).toBe('33');
	});

	test('最後より後のページを開いていれば、Previousで最後のページへ戻れる', async () => {
		await renderAt('/?page=9', {current: 9, last: 3});

		expect(hrefOf('Previous（前のページ）')).toBe('/?page=3');
	});
});

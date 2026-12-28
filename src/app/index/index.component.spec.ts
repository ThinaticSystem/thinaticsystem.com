import {screen, within} from '@testing-library/angular';
import {environment} from '../../environments/environment';
import {cms, openPage} from '../../test-support/page';
import {DEBOBI_ENDPOINT} from './debobi-api';

const NOTICES = cms('/notifications');
const PATRONS = environment.patronsUrl;

const notice = (id: number, title: string, url: string, published_at: string) => ({id, title, url, published_at});

const patron = (full_name: string, lifetime_support_cents: number, patron_status: string | null = 'active_patron') => ({
	data: {attributes: {full_name, lifetime_support_cents, patron_status}},
});

const listItems = (heading: string) => {
	const section = screen.getByRole('heading', {name: heading}).parentElement!;

	return within(section)
		.queryAllByRole('listitem')
		.map(item => item.textContent?.trim());
};

suite('トップページ', () => {
	suite('おしらせ', () => {
		test('新しい順に並べ、リンク先に合わせて開き方を変える', async () => {
			const page = await openPage('/');

			await page.respond(NOTICES, [
				notice(1, '古いおしらせ', '/about', '2024-01-01'),
				notice(2, '外部のおしらせ', 'https://example.test/news', '2024-02-01'),
				notice(3, 'リンクのないおしらせ', '', '2024-03-01'),
			]);

			const titles = listItems('おしらせ').map(item => item?.split('「')[0]);
			expect(titles).toEqual(['リンクのないおしらせ', '外部のおしらせ', '古いおしらせ']);
			expect(screen.getByRole('link', {name: /古いおしらせ/}).getAttribute('href')).toBe('/about');
			expect(screen.getByRole('link', {name: /外部のおしらせ/}).getAttribute('target')).toBe('_blank');
			expect(screen.queryByRole('link', {name: /リンクのないおしらせ/})).toBeNull();
		});

		test('取得が終わるまでを読み込み中とし、ほかの取得は待たない', async () => {
			const page = await openPage('/');
			expect(page.isLoading()).toBe(true);

			await page.respond(NOTICES, []);

			expect(page.isLoading()).toBe(false);
			page.http.expectOne(PATRONS);
			page.http.expectOne(DEBOBI_ENDPOINT);
		});

		test('取得に失敗したことを伝え、読み込み中を終える', async () => {
			const page = await openPage('/');

			await page.fail(NOTICES);

			expect(screen.getByRole('alert').textContent).toContain('おしらせを読み込めませんでした');
			expect(page.isLoading()).toBe(false);
		});
	});

	suite('支援者', () => {
		test('現在と過去の支援者を、支援額の多い順に並べる', async () => {
			const page = await openPage('/');

			await page.respond(PATRONS, [
				patron('支援者A', 100),
				patron('支援者B', 2_000, 'former_patron'),
				patron('支援者C', 9_000, 'declined_patron'),
				patron('支援者D', 9_000, null),
			]);

			expect(listItems('支援者の方々')).toEqual(['支援者B', '支援者A']);
		});

		test('取得に失敗しても、ほかの内容に影響しない', async () => {
			const page = await openPage('/');

			await page.fail(PATRONS);

			expect(listItems('支援者の方々')).toEqual([]);
			expect(screen.queryByRole('alert')).toBeNull();
		});
	});

	suite('デボビゲゴの生成', () => {
		const output = () => screen.getByLabelText('生成されたデボビゲゴ').textContent?.trim();
		const copyButton = () =>
			screen.getByRole<HTMLButtonElement>('button', {
				name: 'デボビゲゴをクリップボードにコピーします',
			});
		const shareLink = () => screen.queryByRole('link', {name: 'Xでデボビゲゴを共有します'});
		const regenerate = () => screen.getByRole('button', {name: 'デボビゲゴを生成します'}).click();

		test('生成が終わると、コピーと共有ができるようになる', async () => {
			const page = await openPage('/');
			expect(output()).toBe('—');
			expect(screen.getByText('生成中…')).toBeTruthy();
			expect(copyButton().disabled).toBe(true);
			expect(shareLink()).toBeNull();

			await page.respond(DEBOBI_ENDPOINT, {generated: '日本語 & # ? + %'});

			expect(output()).toBe('日本語 & # ? + %');
			expect(screen.queryByText('生成中…')).toBeNull();
			expect(copyButton().disabled).toBe(false);
			const share = new URL(shareLink()!.getAttribute('href')!);
			expect(share.origin + share.pathname).toBe('https://x.com/intent/tweet');
			expect(Object.fromEntries(share.searchParams)).toEqual({
				text: '「日本語 & # ? + %」\n',
				url: `${location.href}\n`,
				hashtags: 'しなちくシステム無料ガチャ',
			});
		});

		test('最初の生成に失敗したら、やり直せることを伝える', async () => {
			const page = await openPage('/');

			await page.fail(DEBOBI_ENDPOINT);

			expect(output()).toBe('—');
			expect(screen.getByRole('alert').textContent).toContain('生成できませんでした');
			expect(shareLink()).toBeNull();
		});

		test('作り直しに失敗しても、前の結果をコピーと共有に使える', async () => {
			const page = await openPage('/');
			await page.respond(DEBOBI_ENDPOINT, {generated: '前の結果'});

			regenerate();
			await page.render();
			await page.respond(DEBOBI_ENDPOINT, {generated: ''});

			expect(screen.getByRole('alert')).toBeTruthy();
			expect(output()).toBe('前の結果');
			expect(copyButton().disabled).toBe(false);
			expect(new URL(shareLink()!.getAttribute('href')!).searchParams.get('text')).toBe('「前の結果」\n');
		});

		test('生成中にもう一度押すと、前の通信を取り消して作り直す', async () => {
			const page = await openPage('/');
			const first = page.http.expectOne(DEBOBI_ENDPOINT);

			regenerate();
			await page.render();
			expect(first.cancelled).toBe(true);

			await page.respond(DEBOBI_ENDPOINT, {generated: '新しい結果'});
			expect(output()).toBe('新しい結果');
		});

		test('応答がないまま待ち続けないよう、通信に10秒の期限を付ける', async () => {
			const page = await openPage('/');
			const request = page.http.expectOne(DEBOBI_ENDPOINT);

			expect(request.request.timeout).toBe(10_000);
		});
	});

	test('取得中に別の画面へ移ると、すべての通信を取り消す', async () => {
		const page = await openPage('/');
		const requests = [NOTICES, PATRONS, DEBOBI_ENDPOINT].map(url => page.http.expectOne(url));

		await page.visit('/glossary');

		expect(requests.every(request => request.cancelled)).toBe(true);
		expect(page.isLoading()).toBe(false);
	});
});

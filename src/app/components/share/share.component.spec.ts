import {TestBed} from '@angular/core/testing';
import {render, screen} from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import {stubClipboard} from '../../../test-support/clipboard';
import {NotificationService} from '../../services/notification.service';
import {ShareComponent} from './share.component';

const copyButton = () => screen.getByRole('button', {name: 'このページのURLをコピーします'});
const tweetLink = () => screen.getByRole('link', {name: 'Twitterでこのページを共有します'});

suite('共有', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test('投稿画面を、サイトから切り離した別のタブで開く', async () => {
		await render(ShareComponent, {inputs: {share: {text: '新しい記事', url: 'https://example.test/article'}}});

		const url = new URL(tweetLink().getAttribute('href')!);
		expect(url.origin + url.pathname).toBe('https://x.com/intent/tweet');
		expect(Object.fromEntries(url.searchParams)).toEqual({
			text: '新しい記事\n',
			url: 'https://example.test/article',
		});
		expect(tweetLink().getAttribute('target')).toBe('_blank');
		expect(tweetLink().getAttribute('rel')).toBe('noopener noreferrer');
	});

	test('URLで特別な意味を持つ文字も、そのまま投稿画面へ渡す', async () => {
		const share = {text: 'A&B #C++ ?日本% /', url: 'https://example.test/a%2Fb?q=A+B&next=%23x#section'};
		await render(ShareComponent, {inputs: {share}});

		const url = new URL(tweetLink().getAttribute('href')!);
		expect(Object.fromEntries(url.searchParams)).toEqual({text: `${share.text}\n`, url: share.url});
		expect(url.hash).toBe('');
	});

	test('題名とURLをコピーし、指定された文言で完了を伝える', async () => {
		const share = {
			text: '新しい記事',
			url: 'https://example.test/article',
			copyMsg: '記事のリンクをコピーしました',
		};
		await render(ShareComponent, {inputs: {share}});
		const copy = stubClipboard();

		await userEvent.click(copyButton());

		expect(copy).toHaveBeenCalledWith('新しい記事\nhttps://example.test/article');
		expect(TestBed.inject(NotificationService).message()).toBe('記事のリンクをコピーしました');
	});

	test('コピーに失敗したときは、できなかったことを伝え、原因をコンソールに残す', async () => {
		const share = {text: '新しい記事', url: 'https://example.test/article'};
		await render(ShareComponent, {inputs: {share}});
		const error = new DOMException('許可されていない', 'NotAllowedError');
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		stubClipboard().mockRejectedValue(error);

		await userEvent.click(copyButton());

		const notification = TestBed.inject(NotificationService);
		expect(notification.message()).toBe('コピーできませんでした');
		expect(notification.type()).toBe('failure');
		expect(log).toHaveBeenCalledWith(error);
	});
});

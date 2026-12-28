import {parseDebobi} from './debobi-api';

suite('デボビゲゴAPIの応答', () => {
	test('生成された文字列を、加工せずに取り出す', () => {
		expect(parseDebobi({generated: 'デボビ ゲゴ'})).toBe('デボビ ゲゴ');
	});

	test.each([1, 256])('%i文字まで受け付ける', length => {
		expect(parseDebobi({generated: 'あ'.repeat(length)})).toHaveLength(length);
	});

	test.each([
		{name: '応答がない', response: null},
		{name: '配列', response: []},
		{name: '文字列がない', response: {}},
		{name: '数値', response: {generated: 1}},
		{name: '空文字', response: {generated: ''}},
		{name: '空白だけ', response: {generated: ' \n\t'}},
		{name: '257文字', response: {generated: 'あ'.repeat(257)}},
		{name: 'UTF-16で258単位の絵文字', response: {generated: '😀'.repeat(129)}},
	] satisfies readonly {name: string; response: unknown}[])('想定と違う応答は受け付けない: $name', ({response}) => {
		expect(() => parseDebobi(response)).toThrow(TypeError);
	});
});

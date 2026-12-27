export const DEBOBI_ENDPOINT = 'https://api.thinaticsystem.com/v1/debobigego';

const MAX_LENGTH = 256;

/**
 * 生成APIの応答から、表示してよい文字列を取り出す
 * @throws 文字列がない、空白だけ、または長すぎるとき
 */
export function parseDebobi(response: unknown): string {
	const generated = (response as {readonly generated?: unknown} | null)?.generated;

	if (typeof generated !== 'string' || generated.trim() === '' || generated.length > MAX_LENGTH) {
		throw new TypeError('デボビゲゴAPIの応答が想定と違う');
	}

	return generated;
}

/** X（旧Twitter）の投稿画面に、文面を入れた状態で開くURLを作る */
export function tweetUrl(post: {readonly text: string; readonly url: string; readonly hashtags?: string}): string {
	return `https://twitter.com/intent/tweet?${new URLSearchParams(post)}`;
}

export interface HtmlSecurityCase {
	readonly name: string;
	readonly html: string;
}

/** 記事に紛れ込むと危険なHTML。実行されると`window.__htmlSentinel`が書き換わる */
export const htmlSecurityCases = [
	{
		name: 'スクリプトとイベント属性',
		html: [
			'<p>本文</p>',
			'<script>window.__htmlSentinel=1</script>',
			'<img src="/blocked-fixture" onerror="window.__htmlSentinel=1">',
		].join(''),
	},
	{
		name: 'iframeのsrcdocとプラグイン',
		html: [
			'<iframe srcdoc="<script>window.__htmlSentinel=1</script>"></iframe>',
			'<object data="data:text/html,evil"></object>',
			'<embed src="data:text/html,evil">',
		].join(''),
	},
	{
		name: '符号化したJavaScriptのURL',
		html: [
			'<a href="JaVaScRiPt:window.__htmlSentinel=1">one</a>',
			'<a href="jav&#x61;script:window.__htmlSentinel=1">two</a>',
			'<a href="java&#10;script:window.__htmlSentinel=1">three</a>',
		].join(''),
	},
	{
		name: 'SVGとMathMLの中のHTML',
		html: [
			'<svg>',
			'<foreignObject><p onload="window.__htmlSentinel=1">text</p></foreignObject>',
			'<a xlink:href="javascript:window.__htmlSentinel=1">svg</a>',
			'</svg>',
			'<math>',
			'<mtext><img src="/blocked-fixture" onerror="window.__htmlSentinel=1"></mtext>',
			'</math>',
		].join(''),
	},
	{
		name: '閉じ方を誤らせるHTML',
		html: [
			'<noscript>',
			'<p title="</noscript><img src=/blocked-fixture onerror=window.__htmlSentinel=1>"></p>',
			'</noscript>',
			'<template><script>window.__htmlSentinel=1</script></template>',
		].join(''),
	},
	{
		// NOTE: 深い入れ子でDOMPurifyをすり抜けた事例（CVE-2024-47875）をもとにしている
		name: '深い入れ子',
		html: [
			'<form><input name="__depth">',
			'<div>'.repeat(500),
			'</div>'.repeat(500),
			'<img src="/blocked-fixture" onerror="window.__htmlSentinel=1">',
		].join(''),
	},
	{
		name: 'SVGとMathMLの中のデータURL',
		html: [
			'<svg>',
			'<a href="data:text/html,%3Cscript%3Ewindow.__htmlSentinel=1%3C/script%3E">data</a>',
			'</svg>',
			'<math>',
			'<mtext>',
			'<iframe src="data:text/html,%3Cscript%3Ewindow.__htmlSentinel=1%3C/script%3E"></iframe>',
			'</mtext>',
			'</math>',
		].join(''),
	},
	{
		name: 'テンプレートの構文に見える文字',
		html: '<p>{{ 7 * 7 }}</p>',
	},
] satisfies readonly HtmlSecurityCase[];

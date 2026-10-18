/** Isolated adversarial fixtures; never send these payloads to CMS or public APIs. */
export const htmlSecurityCases = [
	{
		name: 'script and handler',
		html: '<p>本文</p><script>window.__htmlSentinel=1</script><img src="/blocked-fixture" onerror="window.__htmlSentinel=1">',
	},
	{
		name: 'iframe srcdoc and plugins',
		html: '<iframe srcdoc="<script>window.__htmlSentinel=1</script>"></iframe><object data="data:text/html,evil"></object><embed src="data:text/html,evil">',
	},
	{
		name: 'encoded JavaScript URLs',
		html: '<a href="JaVaScRiPt:window.__htmlSentinel=1">one</a><a href="jav&#x61;script:window.__htmlSentinel=1">two</a><a href="java&#10;script:window.__htmlSentinel=1">three</a>',
	},
	{
		name: 'SVG MathML namespaces',
		html: '<svg><foreignObject><p onload="window.__htmlSentinel=1">text</p></foreignObject><a xlink:href="javascript:window.__htmlSentinel=1">svg</a></svg><math><mtext><img src="/blocked-fixture" onerror="window.__htmlSentinel=1"></mtext></math>',
	},
	{
		name: 'malformed parser state',
		html: '<noscript><p title="</noscript><img src=/blocked-fixture onerror=window.__htmlSentinel=1>"></p></noscript><template><script>window.__htmlSentinel=1</script></template>',
	},
	// NOTE: Bounded family from DOMPurify 0ef5e537 test-suite.js nesting-based mXSS 2/3
	// (CVE-2024-47875). DOMPurify is not used here; no identical depth/output is required.
	{
		name: 'nesting and depth clobbering',
		html:
			'<form><input name="__depth">' +
			'<div>'.repeat(500) +
			'</div>'.repeat(500) +
			'<img src="/blocked-fixture" onerror="window.__htmlSentinel=1">',
	},
	{
		name: 'SVG MathML data URLs',
		html: '<svg><a href="data:text/html,%3Cscript%3Ewindow.__htmlSentinel=1%3C/script%3E">data</a></svg><math><mtext><iframe src="data:text/html,%3Cscript%3Ewindow.__htmlSentinel=1%3C/script%3E"></iframe></mtext></math>',
	},
	{name: 'literal template text', html: '<p>{{ 7 * 7 }}</p>'},
];

import AxeBuilder from '@axe-core/playwright';
import type {Page} from 'playwright';

/** 直さずに残すと決めた違反。セレクターに当てはまる要素だけを、既知のものとして扱う */
export type KnownViolation = readonly [rule: string, selector: string];

/**
 * 画面をaxeで検査し、違反している要素を1つずつ、規則と理由が分かる文字列で返す
 * @remarks 既知の違反は、要素の数にかかわらず`規則 セレクター`の1件にまとめる
 */
export async function findViolations(page: Page, known?: KnownViolation): Promise<readonly string[]> {
	const {violations} = await new AxeBuilder({page}).analyze();
	const [knownRule, knownSelector = ''] = known ?? [];

	const reports = violations.flatMap(({id, helpUrl, nodes}) =>
		nodes.map(async ({target, html, failureSummary}) => {
			const [selector] = target;
			const isKnown =
				id === knownRule &&
				typeof selector === 'string' &&
				(await page.locator(selector).evaluate((element, selector) => element.matches(selector), knownSelector));

			return isKnown ? `${id} ${knownSelector}` : `${id} ${target.join(' ')}\n${html}\n${failureSummary}\n${helpUrl}`;
		}),
	);

	return [...new Set(await Promise.all(reports))];
}

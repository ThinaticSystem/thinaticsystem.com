import AxeBuilder from '@axe-core/playwright';
import type {Page} from 'playwright';

/** 直さずに残すと決めた違反。セレクターに当てはまる要素だけを、既知のものとして扱う */
export type KnownViolation = readonly [rule: string, selector: string];

/**
 * 画面をaxeで検査し、対応が要るものを1件ずつ、規則と要素と理由が分かる文字列で返す
 * @returns 既知のもの以外の違反。既知の違反が見つからなくなったときも、記録を消せるように知らせる
 */
export async function findProblems(page: Page, known?: KnownViolation): Promise<readonly string[]> {
	const {violations} = await new AxeBuilder({page}).analyze();
	const [knownRule, knownSelector = ''] = known ?? [];

	const reports = await Promise.all(
		violations.flatMap(({id, helpUrl, nodes}) =>
			nodes.map(async ({target, html, failureSummary}) => {
				const [selector] = target;
				const isKnown =
					id === knownRule &&
					typeof selector === 'string' &&
					(await page.locator(selector).evaluate((element, selector) => element.matches(selector), knownSelector));

				return isKnown ? null : `${id} ${target.join(' ')}\n${html}\n${failureSummary}\n${helpUrl}`;
			}),
		),
	);

	const problems = reports.filter(report => report !== null);
	const isKnownFixed = known !== undefined && problems.length === reports.length;

	return isKnownFixed ? [...problems, `既知の違反がなくなった: ${known.join(' ')}`] : problems;
}

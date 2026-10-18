import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildEvents, buildRegistry, REPO_ROOT} from './oracle.mjs';

const commands = {
	angular: {command: 'isolated adapter fixture', exitCode: 0},
	node: {command: 'isolated adapter fixture', exitCode: 0},
};
const emptyAngularReport = {testResults: []};
const report = data => JSON.stringify({type: 'test:pass', data}) + '\n';

test('A passing Node suite summary does not masquerade as an individual assertion case', () => {
	const events = buildEvents(
		emptyAngularReport,
		report({name: 'fixture summary', details: {type: 'suite'}}),
		[],
		commands,
	);
	assert.deepEqual(events, []);
});

test('A failed Node suite or setup is rejected instead of being hidden by summary filtering', () => {
	const failure = JSON.stringify({type: 'test:fail', data: {name: 'fixture setup', details: {type: 'suite'}}});
	assert.throws(() => buildEvents(emptyAngularReport, failure, [], commands), /suite\/setup failed/);
});

test('A nested Node context test binds to its real reported callee and preserves the whole assertion body', () => {
	const registry = buildRegistry(null);
	const nested = registry.find(
		item => item.file === 'scripts/pages-patrons-proxy.spec.test.mjs' && item.title === 'malformed JSON',
	);
	assert.ok(nested);
	const event = {
		name: nested.title,
		file: REPO_ROOT + '/' + nested.file,
		line: nested.reporterSourceRange.startLine,
		column: nested.reporterSourceRange.startColumn,
		details: {type: 'test'},
	};
	const [bound] = buildEvents(emptyAngularReport, report(event), registry, commands);
	assert.deepEqual(bound.sourceRange, nested.range);
	assert.deepEqual(bound.reporterSourceRange, nested.reporterSourceRange);
	assert.ok(
		bound.assertions.some(
			value =>
				value.operator === 'assert' &&
				value.matcher === 'equal' &&
				value.operands.includes('r.status') &&
				value.operands.includes('502'),
		),
	);
	assert.throws(
		() => buildEvents(emptyAngularReport, report({...event, column: event.column + 1}), registry, commands),
		/source binding/,
	);
});

import {evaluateFunctionalBudget} from '../functional-budget-contract.mjs';
import {validateInputWiring} from './input-revision.mjs';
import {evidence} from './v4-test-fixtures.mjs';
import {evaluatePerformance} from './contract.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync, cpSync, readFileSync, writeFileSync, mkdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {
	loadInputRevision,
	validateRevision,
	derivePolicy,
	validateEffectivePolicy,
	validateDebobiRequests,
	inputSelection,
} from './input-revision.mjs';
import {fixtureFor} from './fixtures.mjs';

const root = process.cwd();
const revision = JSON.parse(readFileSync(inputSelection.path, 'utf8'));
const policy = JSON.parse(readFileSync(revision.policy.path, 'utf8'));

test('N1 exact fixed selection and only four owned policy fields are admitted', () => {
	const result = loadInputRevision('pr83-debobi-v1');
	assert.equal(result.type, 'success', JSON.stringify(result.errors));
	assert.deepEqual(validateRevision(revision), []);
	assert.deepEqual(validateEffectivePolicy(policy, result.effectivePolicy, revision), []);
	assert.notEqual(result.effectivePolicy, policy);
	const withoutWarm = structuredClone(result.effectivePolicy);
	withoutWarm.warmScope = structuredClone(policy.warmScope);
	assert.deepEqual(withoutWarm, policy);
});

for (const id of ['unknown', '../fixtures/performance-policy-v4.json', null, '']) {
	test('N1 rejects unregistered selection ' + String(id), () => {
		assert.equal(loadInputRevision(id).type, 'error');
	});
}

for (const [name, mutate] of [
	[
		'null hash',
		value => {
			value.artifacts[2].sha256 = null;
		},
	],
	[
		'unknown field',
		value => {
			value.extra = true;
		},
	],
	[
		'unknown nested field',
		value => {
			value.addition.response.headers.extra = 'x';
		},
	],
	[
		'missing artifact',
		value => {
			value.artifacts.pop();
		},
	],
	[
		'duplicate artifact',
		value => {
			value.artifacts[1] = structuredClone(value.artifacts[0]);
		},
	],
	[
		'changed baseline source',
		value => {
			value.baseline.sourceSha = 'e'.repeat(40);
		},
	],
	[
		'changed recorder',
		value => {
			value.artifacts[1].sha256 = 'e'.repeat(64);
		},
	],
	[
		'reordered artifacts',
		value => {
			value.artifacts.reverse();
		},
	],
]) {
	test('N1 rejects ' + name + ' before measurement', () => {
		const input = structuredClone(revision);
		mutate(input);
		assert(validateRevision(input).length > 0);
	});
}

for (const [name, mutate] of [
	[
		'cap +1',
		value => {
			value.caps.initial.rawBytes++;
		},
	],
	[
		'anchor',
		value => {
			value.anchor.reference = 'moved';
		},
	],
	[
		'noise',
		value => {
			value.noiseDecision.tailClaim = 'accepted';
		},
	],
	[
		'noise key order',
		value => {
			value.noiseDecision = Object.fromEntries(Object.entries(value.noiseDecision).reverse());
		},
	],
	[
		'schedule',
		value => {
			value.schedule.reverse();
		},
	],
	[
		'warm status',
		value => {
			value.warmScope.status = 'unreviewed';
		},
	],
]) {
	test('N2 refuses effective-policy drift in ' + name, () => {
		const effective = derivePolicy(policy, revision);
		mutate(effective);
		assert(validateEffectivePolicy(policy, effective, revision).length > 0);
	});
}

test('N1/N2 actual file corruption cannot be blessed by co-editing the input JSON', () => {
	const temporary = mkdtempSync(join(tmpdir(), 'debobi-input-'));
	try {
		const files = [
			inputSelection,
			revision.policy,
			revision.evaluator,
			revision.baseline.fixture,
			...revision.artifacts,
		];
		for (const artifact of files) {
			const target = join(temporary, artifact.path);
			mkdirSync(dirname(target), {recursive: true});
			cpSync(join(root, artifact.path), target);
		}
		assert.equal(loadInputRevision('pr83-debobi-v1', temporary).type, 'success');
		writeFileSync(join(temporary, revision.policy.path), readFileSync(revision.policy.path, 'utf8') + ' ');
		assert.equal(loadInputRevision('pr83-debobi-v1', temporary).type, 'error');
		writeFileSync(join(temporary, inputSelection.path), JSON.stringify({...revision, extra: true}));
		assert.equal(loadInputRevision('pr83-debobi-v1', temporary).type, 'error');
	} finally {
		rmSync(temporary, {recursive: true, force: true});
	}
});

test('N3 exact fixture has known 37-byte decoded body and no synthetic live claim', () => {
	const response = fixtureFor(revision.addition.url, 'GET');
	assert.deepEqual(response, revision.addition.response);
	assert.equal(Buffer.byteLength(response.body), 37);
});

for (const [url, method] of [
	['http://api.thinaticsystem.com/v1/debobigego', 'GET'],
	['https://evil.invalid/v1/debobigego', 'GET'],
	[revision.addition.url + '?x=1', 'GET'],
	[revision.addition.url + '/', 'GET'],
	['https://user@api.thinaticsystem.com/v1/debobigego', 'GET'],
	[revision.addition.url, 'POST'],
	[revision.addition.url, 'HEAD'],
]) {
	test('N3 does not fulfill unreviewed ' + method + ' ' + url, () => {
		assert.equal(fixtureFor(url, method), null);
	});
}

function rawCandidate() {
	const owners = ['desktop.home', 'setup.return-home', 'setup.mobile-home', 'setup.home-pixels'];
	const rows = owners.map((id, index) => ({
		id,
		requestCount: 1,
		resources: [
			{
				id: String(index),
				url: revision.addition.url,
				category: 'api',
				terminal: 'finished',
				decodedBodySizeInBytes: 37,
				scope: 'action',
			},
		],
	}));
	return {journeys: rows.slice(0, 1), setup: rows.slice(1)};
}

test('N4 baseline zero/candidate four are different application behavior under common inputs', () => {
	assert.equal(validateDebobiRequests({journeys: [], setup: []}, 'baseline').valid, true);
	assert.equal(validateDebobiRequests(rawCandidate(), 'candidate').valid, true);
	assert.equal(validateDebobiRequests(rawCandidate(), 'baseline').valid, false);
});

for (const [name, mutate] of [
	[
		'missing',
		value => {
			value.setup.pop();
		},
	],
	[
		'duplicate',
		value => {
			value.setup.push(structuredClone(value.setup[0]));
		},
	],
	[
		'misclassified',
		value => {
			value.journeys[0].resources[0].category = 'code';
		},
	],
	[
		'unknown bytes',
		value => {
			value.journeys[0].resources[0].decodedBodySizeInBytes = null;
		},
	],
	[
		'unfinished',
		value => {
			value.journeys[0].resources[0].terminal = 'unknown';
		},
	],
	[
		'wrong owner',
		value => {
			value.setup[0].id = 'desktop.blog-list';
		},
	],
	[
		'tail reassignment',
		value => {
			value.journeys[0].resources[0].scope = 'tail';
		},
	],
	[
		'inconsistent total',
		value => {
			value.journeys[0].requestCount++;
		},
	],
]) {
	test('N4 rejects ' + name + ' Debobi resource evidence', () => {
		const input = rawCandidate();
		mutate(input);
		assert.equal(validateDebobiRequests(input, 'candidate').valid, false);
	});
}

for (const [name, mutate, expected] of [
	[
		'missing sample',
		input => {
			input.observations.pop();
		},
		'INVALID_EVIDENCE',
	],
	[
		'reordered samples',
		input => {
			input.observations.reverse();
		},
		'INVALID_EVIDENCE',
	],
	[
		'mixed old/new fixture',
		input => {
			input.observations[0].fixtureSha256 = 'e'.repeat(64);
		},
		'INVALID_EVIDENCE',
	],
	[
		'different A/A output',
		input => {
			input.calibration[1].buildSha256 = 'e'.repeat(64);
		},
		'INVALID_EVIDENCE',
	],
	[
		'bad cleanup',
		input => {
			input.receipts.observations[0].cleanup = false;
		},
		'INVALID_EVIDENCE',
	],
	[
		'fixed cap exceeded',
		input => {
			input.assets.allEmittedJsCssRawBytes = input.assets.baseline.allEmittedJsCssRawBytes + 200_000;
		},
		'FAIL',
	],
]) {
	test('N7 new input preserves the old evaluator verdict for ' + name, () => {
		const input = evidence();
		input.policy = derivePolicy(policy, revision);
		for (const group of [input.observations, input.calibration])
			for (const observation of group) {
				observation.fixtureSha256 = revision.warmScope.fixtureSha256;
				observation.harnessSha256 = revision.warmScope.harnessSha256;
			}
		assert.equal(evaluatePerformance(input).verdict, 'PASS_WITH_NOTES');
		mutate(input);
		assert.equal(evaluatePerformance(input).verdict, expected);
	});
}

test('N8 CI explicitly selects and tests the new lane and always retains both receipt lanes', () => {
	const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
	const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
	assert.deepEqual(validateInputWiring(scripts, workflow), []);
	assert(validateInputWiring({...scripts, 'perf:current': 'node scripts/performance/run.mjs'}, workflow).length > 0);
	assert(
		validateInputWiring(scripts, workflow.replace('            .artifacts/performance-input-pr83-debobi-v1/\n', ''))
			.length > 0,
	);
	assert(validateInputWiring(scripts, workflow.replace('if: always()', 'if: success()')).length > 0);
});

test('N8 one extra request fails the unchanged non-increase rule even below the fixed absolute cap', () => {
	const old = JSON.parse(readFileSync('test/functional-budget-v1.json', 'utf8'));
	const counters = (name, requestCount) => ({
		timesInMs: [100, 100, 100, 100],
		requestCounts: Array(4).fill(requestCount),
		resourceSummaries: Array.from({length: 4}, () => ({
			count: old.journeys[name].resourceCount,
			decodedBodySizeInBytes: old.journeys[name].rawBytes,
			transferSizeInBytes: 0,
		})),
	});
	const measurement = {
		initial: {...old.initial},
		baselineInitial: {...old.initial},
		detailChunkRawBytes: old.detailChunkRawBytes,
		allEmittedJsCssRawBytes: old.allEmittedJsCssRawBytes,
		journeys: Object.entries(old.journeys).map(([name, cap]) => ({
			name,
			baseline: counters(name, name === 'desktop.home' ? cap.requestCount - 1 : cap.requestCount),
			candidate: counters(name, name === 'desktop.home' ? cap.requestCount - 1 : cap.requestCount),
		})),
	};
	const control = evaluateFunctionalBudget(old, measurement);
	assert.equal(control.valid, true);
	assert.equal(control.requests.status, 'PASS');
	const home = measurement.journeys.find(row => row.name === 'desktop.home');
	home.candidate.requestCounts = home.candidate.requestCounts.map(count => count + 1);
	assert.equal(Math.max(...home.candidate.requestCounts), old.journeys['desktop.home'].requestCount);
	const result = evaluateFunctionalBudget(old, measurement);
	assert.equal(result.valid, true);
	assert.equal(result.requests.status, 'FAIL');
	assert.equal(result.overall, 'FAIL');
});

test('N8 current observation DTO cannot be substituted into the legacy gate', () => {
	const old = JSON.parse(readFileSync('test/functional-budget-v1.json', 'utf8'));
	const result = evaluateFunctionalBudget(old, {
		schema: 'thinaticsystem/performance-observation/v1',
		side: 'candidate',
		journeys: [],
		setup: [],
	});
	assert.equal(result.valid, false);
	assert.equal(result.overall, 'FAIL');
});

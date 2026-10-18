import {readFileSync} from 'node:fs';
import {resolve, dirname, join} from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {fixtureFor, fixtureSha256} from './fixtures.mjs';

export const inputSelection = Object.freeze({
	path: 'scripts/performance/fixtures/performance-input-pr83-debobi-v1.json',
	sha256: 'd6dc291c9d31ba91e54b43de1b0c013cbf343fa0b8a49483982cd60a66f36b52',
});
const design = {
	schema: 'thinaticsystem/performance-input-revision/v1',
	id: 'pr83-debobi-v1',
	scope: 'input-only; unchanged-v4-evaluator; not-legacy-functional-acceptance',
	policy: {
		path: 'scripts/performance/fixtures/performance-policy-v4.json',
		sha256: 'c7616a3b863b04657b67a638f265e4e92d76a6b88b992ccc931bacbb3840da21',
	},
	evaluator: {
		path: 'scripts/performance/contract.mjs',
		sha256: 'e6e5d0a35e2dc32e361ce41c0ce1d9e10fe5e71efdf0a7ac837931594787f3e9',
	},
	baseline: {
		sourceSha: '7a8352242951516a2380e8fc69c5fb902b0c0e5d',
		fixture: {
			path: 'scripts/performance/fixtures/performance-baseline-v3.json',
			sha256: 'ceb1e6367ad73557d06b6dee824c325a651d4739eb259add5fee9eceaca8d349',
		},
	},
	artifacts: [
		{
			path: 'scripts/performance/collector.mjs',
			sha256: '1b1ba8ceea71675cd4a25b0565b89f878c5dde067a515600c149e386e8b8aef0',
		},
		{
			path: 'scripts/performance/recorder.mjs',
			sha256: 'deae49b255ff2cfd25a2aa63f101a412a028370c823269245f7305a105771017',
		},
		{path: 'scripts/performance/fixtures.mjs', sha256: null},
		{
			path: 'scripts/browser-environment.mjs',
			sha256: 'a1a7231808da6d97e403be51b0e7e81951f160ba1e6813943691978638fe0132',
		},
		{path: 'scripts/paired-identity.mjs', sha256: '92024653755291a13ec6710ef6fe0b05adeb590bb12e8a849278ae9b9fa47f30'},
		{path: 'scripts/performance/run.mjs', sha256: null},
		{path: 'scripts/performance-check.mjs', sha256: 'dd5f8ed2dc7867502099b4afa1299f8d5dc6039073a6ba79171c7b011eca163d'},
		{path: 'scripts/paired-process.mjs', sha256: 'ff850d791b4e5a6cdf9aedb7a693bbd1f90d66378beba9ba4d6aed170ae78440'},
		{path: 'scripts/paired-supervisor.c', sha256: 'cf1b2a1b86048491c906b861bd98fb1c535dbc6c3e359e467d4a51df6c45c707'},
	],
	warmScope: {
		status: 'REVIEWED_COMPATIBLE',
		fixtureSha256: null,
		harnessSha256: null,
		reviewReference: 'kanban:t_1e6f5cce/U-PERF-IDENTITY',
		scope: 'decoded-code-action-and-tail',
		reason:
			'Additive exact Debobi GET fixture; unchanged v4 readiness, decoded code scope and evaluator; no legacy-functional waiver.',
	},
	addition: {
		method: 'GET',
		url: 'https://api.thinaticsystem.com/v1/debobigego',
		response: {
			status: 200,
			contentType: 'application/json',
			body: '{"generated":"性能検証デボビ"}',
			headers: {'access-control-allow-origin': '*'},
		},
	},
};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const validHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

/** One reviewed input shape; only fixture/run hashes and the two input digests are newly bound. */
export function validateRevision(revision) {
	if (!revision || typeof revision !== 'object') return ['Revision must be a record'];
	const expected = structuredClone(design);
	expected.artifacts[2].sha256 = revision.artifacts?.[2]?.sha256;
	expected.artifacts[5].sha256 = revision.artifacts?.[5]?.sha256;
	expected.warmScope.fixtureSha256 = revision.warmScope?.fixtureSha256;
	expected.warmScope.harnessSha256 = revision.warmScope?.harnessSha256;
	if (!isDeepStrictEqual(revision, expected))
		return ['Unexpected revision shape, fixed values, artifact order or historical identity'];
	const hashes = [
		revision.policy.sha256,
		revision.evaluator.sha256,
		revision.baseline.fixture.sha256,
		...revision.artifacts.map(item => item.sha256),
		revision.warmScope.fixtureSha256,
		revision.warmScope.harnessSha256,
	];
	return hashes.every(validHash) ? [] : ['Null, placeholder or malformed hash'];
}

/** Produce an owned policy copy, never rewrite the frozen v4 bytes. */
export function derivePolicy(policy, revision) {
	const copy = structuredClone(policy);
	for (const field of ['fixtureSha256', 'harnessSha256', 'reviewReference', 'reason'])
		copy.warmScope[field] = revision.warmScope[field];
	return copy;
}

export function validateEffectivePolicy(policy, effective, revision) {
	return isDeepStrictEqual(derivePolicy(policy, revision), effective) &&
		isDeepStrictEqual(Object.keys(policy.noiseDecision), Object.keys(effective.noiseDecision))
		? []
		: ['Effective policy differs outside the four admitted fields or changes frozen noise ordering'];
}

/** Load the sole fixed selection before any install/build/measurement effect. */
export function loadInputRevision(id, root = process.cwd()) {
	try {
		if (id !== 'pr83-debobi-v1') throw new Error('Unknown input revision');
		const bytes = readFileSync(resolve(root, inputSelection.path));
		if (digest(bytes) !== inputSelection.sha256) throw new Error('Input selection pin mismatch');
		const revision = JSON.parse(bytes);
		const shapeErrors = validateRevision(revision);
		if (shapeErrors.length) throw new Error(shapeErrors.join('; '));
		for (const artifact of [revision.policy, revision.evaluator, revision.baseline.fixture, ...revision.artifacts]) {
			if (digest(readFileSync(resolve(root, artifact.path))) !== artifact.sha256)
				throw new Error('Artifact mismatch: ' + artifact.path);
		}
		const harness = createHash('sha256');
		for (const file of [
			'collector.mjs',
			'recorder.mjs',
			'fixtures.mjs',
			'../browser-environment.mjs',
			'../paired-identity.mjs',
		]) {
			harness
				.update(file)
				.update('\0')
				.update(readFileSync(join(root, 'scripts/performance', file)));
		}
		if (
			harness.digest('hex') !== revision.warmScope.harnessSha256 ||
			fixtureSha256 !== revision.warmScope.fixtureSha256
		)
			throw new Error('Actual fixture or harness identity mismatch');
		if (!isDeepStrictEqual(fixtureFor(revision.addition.url, revision.addition.method), revision.addition.response))
			throw new Error('Exact GET fixture does not match the reviewed addition');
		const policyBytes = readFileSync(resolve(root, revision.policy.path));
		const policy = JSON.parse(policyBytes);
		const effectivePolicy = derivePolicy(policy, revision);
		return {type: 'success', revision, selection: inputSelection, bytes, policyBytes, policy, effectivePolicy};
	} catch (error) {
		return {type: 'error', errors: [String(error.message ?? error)]};
	}
}

/** Input-specific presence/decoded-bytes correctness, not a new numerical performance policy. */
export function validateDebobiRequests(observation, buildSide) {
	const errors = [];
	const requests = [];
	const expectedOwners = ['desktop.home', 'setup.return-home', 'setup.mobile-home', 'setup.home-pixels'];
	for (const row of [...observation.journeys, ...observation.setup]) {
		if (row.requestCount !== row.resources.length) errors.push('Raw request total mismatch: ' + row.id);
		for (const resource of row.resources)
			if (resource.url === design.addition.url) {
				requests.push({owner: row.id, ...resource});
				if (resource.category !== 'api' || resource.terminal !== 'finished' || resource.decodedBodySizeInBytes !== 37)
					errors.push('Debobi classification, completion or decoded bytes invalid');
				if (resource.scope !== 'action') errors.push('Initial Debobi GET was not begin-owned by its home action');
			}
	}
	const expected = buildSide === 'candidate' ? expectedOwners : [];
	if (!isDeepStrictEqual(requests.map(request => request.owner).sort(), [...expected].sort()))
		errors.push('Debobi request owner/count mismatch');
	if (new Set(requests.map(request => request.id)).size !== requests.length) errors.push('Duplicate Debobi request ID');
	return {
		valid: errors.length === 0,
		errors,
		expectedBuild: buildSide,
		totalRequests: [...observation.journeys, ...observation.setup].reduce((sum, row) => sum + row.resources.length, 0),
		apiRequests: [...observation.journeys, ...observation.setup]
			.flatMap(row => row.resources)
			.filter(item => item.category === 'api').length,
		requests,
	};
}

/** Narrow current CI adapter: the new lane is explicit and both historical/new receipts remain always-uploaded. */
export function validateInputWiring(scripts, workflow) {
	const errors = [];
	if (scripts['perf:current'] !== 'node scripts/performance/run.mjs --input-revision pr83-debobi-v1')
		errors.push('Explicit new-lane selection missing');
	if (!scripts['test:performance-contract']?.includes('scripts/performance/input-revision.spec.test.mjs'))
		errors.push('Input contract is not registered');
	const steps = workflow.split('\n      - name: ');
	const performance = steps.find(step => step.startsWith('Calibrated same-runner current performance\n'));
	if (!performance?.includes('run: corepack pnpm run perf:current')) errors.push('Required performance step missing');
	const upload = steps.find(step => step.startsWith('Upload verification artifacts\n'));
	if (!upload?.includes('if: always()')) errors.push('Always upload missing');
	for (const path of ['.artifacts/performance-v4/', '.artifacts/performance-input-pr83-debobi-v1/'])
		if (!upload?.includes('            ' + path + '\n')) errors.push('Receipt upload missing: ' + path);
	return errors;
}

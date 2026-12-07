'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { blockerChain } = require('../src/actions/blocker-chain');
const { makeIssue, mockClient, issueLookupHandler } = require('./helpers/mock-jira');

const NOW = new Date('2026-12-06T00:00:00.000Z');
const CAROL = { accountId: 'acc-carol', displayName: 'Carol C' };

// APP-1 <- APP-2 <- APP-3 (root). APP-3 also directly blocks APP-4.
const CHAIN = {
  'APP-1': makeIssue({
    key: 'APP-1',
    summary: 'Ship the release',
    blockedBy: [{ key: 'APP-2', done: false }],
  }),
  'APP-2': makeIssue({
    key: 'APP-2',
    summary: 'Finish payments integration',
    blockedBy: [{ key: 'APP-3', done: false }],
    blocks: [{ key: 'APP-1', done: false }],
  }),
  'APP-3': makeIssue({
    key: 'APP-3',
    summary: 'Provision production database',
    assignee: CAROL,
    blocks: [
      { key: 'APP-2', done: false },
      { key: 'APP-4', done: false },
    ],
  }),
  'APP-4': makeIssue({
    key: 'APP-4',
    summary: 'Load test the checkout',
    blockedBy: [{ key: 'APP-3', done: false }],
  }),
};

const CYCLE = {
  'CYC-1': makeIssue({ key: 'CYC-1', blockedBy: [{ key: 'CYC-2', done: false }] }),
  'CYC-2': makeIssue({ key: 'CYC-2', blockedBy: [{ key: 'CYC-1', done: false }] }),
};

test('traces the chain to the root blocker and counts what it holds up', async () => {
  const { client } = mockClient([issueLookupHandler(CHAIN)]);
  const result = await blockerChain(client, { issueKey: 'APP-1' }, {}, NOW);

  assert.equal(result.cycleDetected, false);
  assert.equal(result.rootBlockers.length, 1);
  const root = result.rootBlockers[0];
  assert.equal(root.key, 'APP-3');
  assert.equal(root.assignee, 'Carol C');
  // APP-3 holds up APP-2 and APP-1 through the chain, plus APP-4 directly.
  assert.equal(root.holdingUp, 3);
  assert.deepEqual(new Set(root.downstream), new Set(['APP-1', 'APP-2', 'APP-4']));

  assert.deepEqual(
    result.chain.map((n) => [n.key, n.depth]),
    [
      ['APP-1', 0],
      ['APP-2', 1],
      ['APP-3', 2],
    ],
  );
  assert.match(result.summary, /APP-3/);
});

test('an issue with only resolved blockers is not blocked', async () => {
  const issues = {
    'APP-9': makeIssue({ key: 'APP-9', blockedBy: [{ key: 'APP-3', done: true }] }),
    'APP-3': CHAIN['APP-3'],
  };
  const { client } = mockClient([issueLookupHandler(issues)]);
  const result = await blockerChain(client, { issueKey: 'APP-9' }, {}, NOW);
  assert.equal(result.rootBlockers.length, 0);
  assert.match(result.summary, /not blocked by any unresolved issue/);
});

test('a circular dependency terminates and is reported as a cycle', async () => {
  const { client } = mockClient([issueLookupHandler(CYCLE)]);
  const result = await blockerChain(client, { issueKey: 'CYC-1' }, {}, NOW);

  assert.equal(result.cycleDetected, true);
  assert.equal(result.rootBlockers.length, 0);
  assert.equal(result.chain.length, 2); // both nodes visited exactly once
  assert.match(result.summary, /circular dependency/);
});

test('rejects an invalid issue key without calling the API', async () => {
  const { client, calls } = mockClient([issueLookupHandler(CHAIN)]);
  const result = await blockerChain(client, { issueKey: 'not a key' }, {}, NOW);
  assert.equal(result.error, 'invalid-issue-key');
  assert.equal(calls.length, 0);
});

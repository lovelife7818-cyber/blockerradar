'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { findStalledIssues } = require('../src/actions/find-stalled-issues');
const { makeIssue, mockClient } = require('./helpers/mock-jira');

const NOW = new Date('2026-12-06T00:00:00.000Z');
const ALICE = { accountId: 'acc-alice', displayName: 'Alice A' };

const ALL_ISSUES = [
  makeIssue({
    key: 'PROJ-1',
    summary: 'Oldest critical',
    priority: 'Highest',
    assignee: ALICE,
    updated: '2026-11-20T00:00:00.000Z', // 16 days quiet
  }),
  makeIssue({
    key: 'PROJ-2',
    summary: 'Quiet medium',
    priority: 'Medium',
    assignee: ALICE,
    updated: '2026-11-28T00:00:00.000Z', // 8 days quiet
  }),
  makeIssue({
    key: 'PROJ-3',
    summary: 'Fresh issue',
    priority: 'High',
    assignee: ALICE,
    updated: '2026-12-05T00:00:00.000Z', // 1 day quiet -> excluded
  }),
  makeIssue({
    key: 'OPS-9',
    summary: 'Ancient unassigned',
    priority: 'High',
    assignee: null,
    updated: '2026-11-01T00:00:00.000Z', // 35 days quiet
  }),
];

function searchHandler({ method, pathname, body }) {
  if (method !== 'POST' || pathname !== '/rest/api/3/search/jql') return null;
  let issues = ALL_ISSUES;
  const projectMatch = body.jql.match(/project = "([A-Z]+)"/);
  if (projectMatch) {
    issues = issues.filter((i) => i.fields.project.key === projectMatch[1]);
  }
  return { issues, isLast: true, nextPageToken: null };
}

test('finds stalled issues, excludes fresh ones, groups by project and assignee', async () => {
  const { client } = mockClient([searchHandler]);
  const result = await findStalledIssues(client, { daysQuiet: 7 }, {}, NOW);

  assert.equal(result.totalStalled, 3);
  assert.deepEqual(
    result.groups.map((g) => g.project),
    ['OPS', 'PROJ'],
  );

  const proj = result.groups.find((g) => g.project === 'PROJ');
  assert.equal(proj.total, 2);
  assert.equal(proj.byAssignee.length, 1);
  assert.equal(proj.byAssignee[0].assignee, 'Alice A');
  // Ranked by priority first: Highest (PROJ-1) before Medium (PROJ-2).
  assert.deepEqual(
    proj.byAssignee[0].issues.map((i) => i.key),
    ['PROJ-1', 'PROJ-2'],
  );
  assert.equal(proj.byAssignee[0].issues[0].daysQuiet, 16);

  const ops = result.groups.find((g) => g.project === 'OPS');
  assert.equal(ops.byAssignee[0].assignee, 'Unassigned');
  assert.equal(ops.byAssignee[0].issues[0].daysQuiet, 35);
});

test('sends a JQL with the quiet threshold and ordering', async () => {
  const { client, calls } = mockClient([searchHandler]);
  await findStalledIssues(client, { daysQuiet: 14 }, {}, NOW);
  const search = calls.find((c) => c.pathname === '/rest/api/3/search/jql');
  assert.ok(search.body.jql.includes('statusCategory != Done'));
  assert.ok(search.body.jql.includes('updated <= -14d'));
  assert.ok(search.body.jql.includes('ORDER BY priority DESC, updated ASC'));
});

test('project filter is applied in JQL and results', async () => {
  const { client, calls } = mockClient([searchHandler]);
  const result = await findStalledIssues(client, { daysQuiet: 7, projectKey: 'proj' }, {}, NOW);
  const search = calls.find((c) => c.pathname === '/rest/api/3/search/jql');
  assert.ok(search.body.jql.includes('project = "PROJ"'));
  assert.equal(result.totalStalled, 2);
  assert.deepEqual(
    result.groups.map((g) => g.project),
    ['PROJ'],
  );
});

test('defaults to 7 days when daysQuiet is missing or invalid', async () => {
  const { client } = mockClient([searchHandler]);
  const result = await findStalledIssues(client, {}, {}, NOW);
  assert.equal(result.daysQuiet, 7);
  assert.equal(result.totalStalled, 3);
});

test('reports zero stalled issues cleanly', async () => {
  const { client } = mockClient([searchHandler]);
  const result = await findStalledIssues(client, { daysQuiet: 60 }, {}, NOW);
  assert.equal(result.totalStalled, 0);
  assert.match(result.summary, /No stalled issues found/);
});

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { sprintHealth } = require('../src/actions/sprint-health');
const { makeIssue, mockClient } = require('./helpers/mock-jira');

const NOW = new Date('2026-12-06T00:00:00.000Z');
const BOB = { accountId: 'acc-bob', displayName: 'Bob B' };

const SPRINT_12 = {
  id: 55,
  name: 'Sprint 12',
  state: 'active',
  originBoardId: 10,
  startDate: '2026-11-30T00:00:00.000Z',
  endDate: '2026-12-13T00:00:00.000Z',
};

const SPRINT_ISSUES = [
  makeIssue({
    key: 'APP-1',
    status: 'Done',
    statusCategory: 'done',
    updated: '2026-12-04T00:00:00.000Z',
    sprint: SPRINT_12,
  }),
  makeIssue({
    key: 'APP-2',
    status: 'In Progress',
    statusCategory: 'indeterminate',
    updated: '2026-12-05T00:00:00.000Z', // active yesterday: fine
    sprint: SPRINT_12,
  }),
  makeIssue({
    key: 'APP-3',
    status: 'In Progress',
    statusCategory: 'indeterminate',
    updated: '2026-11-25T00:00:00.000Z', // 11 days quiet: stalled
    sprint: SPRINT_12,
  }),
  makeIssue({
    key: 'APP-4',
    status: 'To Do',
    statusCategory: 'new',
    assignee: BOB,
    duedate: '2026-12-10', // due before sprint end, not started: at risk
    updated: '2026-12-04T00:00:00.000Z',
    sprint: SPRINT_12,
  }),
  makeIssue({
    key: 'APP-5',
    status: 'To Do',
    statusCategory: 'new',
    assignee: null, // unassigned and blocked: unassigned blocker
    blockedBy: [{ key: 'APP-3', done: false }],
    updated: '2026-12-04T00:00:00.000Z',
    sprint: SPRINT_12,
  }),
  makeIssue({
    key: 'APP-6',
    status: 'To Do',
    statusCategory: 'new',
    assignee: BOB,
    duedate: '2026-12-20', // due after sprint end: not at risk
    updated: '2026-12-04T00:00:00.000Z',
    sprint: SPRINT_12,
  }),
];

// JQL-only flow: field lookup finds the Sprint custom field, then one search
// for issues in open sprints.
function jqlHandlers(issues = SPRINT_ISSUES) {
  return [
    ({ method, pathname }) => {
      if (method === 'GET' && pathname === '/rest/api/3/field') {
        return [
          {
            id: 'customfield_10020',
            name: 'Sprint',
            custom: true,
            schema: { custom: 'com.pyxis.greenhopper.jira:gh-sprint' },
          },
        ];
      }
      return null;
    },
    ({ method, pathname, body }) => {
      if (method === 'POST' && pathname === '/rest/api/3/search/jql') {
        return { issues, isLast: true, nextPageToken: null };
      }
      return null;
    },
  ];
}

test('computes completion, stalled, unassigned blockers and due-at-risk', async () => {
  const { client } = mockClient(jqlHandlers());
  const result = await sprintHealth(client, {}, {}, NOW);

  assert.equal(result.sprints.length, 1);
  const sprint = result.sprints[0];
  assert.equal(sprint.sprintName, 'Sprint 12');
  assert.equal(sprint.total, 6);
  assert.equal(sprint.done, 1);
  assert.equal(sprint.inProgress, 2);
  assert.equal(sprint.todo, 3);
  assert.equal(sprint.completionPct, 17);

  assert.deepEqual(
    sprint.stalled.map((i) => i.key),
    ['APP-3'],
  );
  assert.equal(sprint.stalled[0].daysQuiet, 11);

  assert.deepEqual(
    sprint.unassignedBlockers.map((i) => i.key),
    ['APP-5'],
  );
  assert.deepEqual(sprint.unassignedBlockers[0].blockedBy, ['APP-3']);

  assert.deepEqual(
    sprint.dueAtRisk.map((i) => i.key),
    ['APP-4'],
  );

  assert.match(result.summary, /Sprint 12: 17% complete/);
});

test('project key is passed to the search JQL', async () => {
  const { client, calls } = mockClient(jqlHandlers());
  await sprintHealth(client, { projectKey: 'app' }, {}, NOW);
  const searchCall = calls.find((c) => c.pathname === '/rest/api/3/search/jql');
  assert.match(searchCall.body.jql, /project = APP/);
  assert.match(searchCall.body.jql, /sprint in openSprints\(\)/);
});

test('no active sprint returns an empty digest, not an error', async () => {
  const { client } = mockClient(jqlHandlers([]));
  const result = await sprintHealth(client, {}, {}, NOW);
  assert.deepEqual(result.sprints, []);
  assert.match(result.summary, /No active sprint found/);
});

test('issues only in closed sprints are ignored', async () => {
  const closed = makeIssue({
    key: 'APP-9',
    status: 'To Do',
    statusCategory: 'new',
    sprint: { ...SPRINT_12, id: 54, name: 'Sprint 11', state: 'closed' },
  });
  const { client } = mockClient(jqlHandlers([closed]));
  const result = await sprintHealth(client, {}, {}, NOW);
  assert.deepEqual(result.sprints, []);
  assert.match(result.summary, /No active sprint found/);
});

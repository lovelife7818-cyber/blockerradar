'use strict';

const { createJiraClient, describeRoute } = require('../../src/jira-client');

/** Build a Jira-shaped issue fixture. */
function makeIssue({
  key,
  summary = `Issue ${key}`,
  status = 'In Progress',
  statusCategory = 'indeterminate',
  assignee = null,
  priority = 'Medium',
  updated = '2026-12-01T00:00:00.000Z',
  duedate = null,
  project = null,
  blockedBy = [], // [{ key, done }]
  blocks = [], // [{ key, done }]
  sprint = null, // sprint object { id, name, state, startDate, endDate, originBoardId }
} = {}) {
  const projectKey = project || key.split('-')[0];
  const issuelinks = [
    ...blockedBy.map((b) => ({
      type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
      inwardIssue: {
        key: b.key,
        fields: {
          summary: `Issue ${b.key}`,
          status: {
            name: b.done ? 'Done' : 'In Progress',
            statusCategory: { key: b.done ? 'done' : 'indeterminate' },
          },
        },
      },
    })),
    ...blocks.map((b) => ({
      type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
      outwardIssue: {
        key: b.key,
        fields: {
          summary: `Issue ${b.key}`,
          status: {
            name: b.done ? 'Done' : 'To Do',
            statusCategory: { key: b.done ? 'done' : 'new' },
          },
        },
      },
    })),
  ];
  return {
    key,
    fields: {
      summary,
      status: { name: status, statusCategory: { key: statusCategory } },
      assignee: assignee
        ? { accountId: assignee.accountId, displayName: assignee.displayName }
        : null,
      priority: { name: priority },
      updated,
      duedate,
      project: { key: projectKey },
      issuelinks,
      customfield_10020: sprint ? [sprint] : [],
    },
  };
}

/**
 * Build a mock transport from route handlers.
 * Each handler: ({ method, pathname, query, body }) => data | null.
 * Returning null passes to the next handler; no match -> 404 response.
 * Returns { request, calls } — pass `request` to createJiraClient.
 */
function createMockTransport(handlers) {
  const calls = [];
  async function request(routeDescriptor, options = {}) {
    const rawUrl = describeRoute(routeDescriptor);
    const url = new URL(rawUrl, 'https://mock.atlassian.net');
    const body = options.body ? JSON.parse(options.body) : undefined;
    const ctx = {
      method: options.method || 'GET',
      pathname: url.pathname,
      query: url.searchParams,
      body,
      rawUrl,
    };
    calls.push(ctx);
    for (const handler of handlers) {
      // eslint-disable-next-line no-await-in-loop
      const data = await handler(ctx);
      if (data !== null && data !== undefined) {
        return { ok: true, status: 200, json: async () => data, text: async () => JSON.stringify(data) };
      }
    }
    return {
      ok: false,
      status: 404,
      json: async () => ({}),
      text: async () => `No mock handler for ${ctx.method} ${ctx.pathname}`,
    };
  }
  return { request, calls };
}

/** Convenience: a real Jira client (src/jira-client.js) over mock transport. */
function mockClient(handlers) {
  const transport = createMockTransport(handlers);
  return { client: createJiraClient(transport.request), calls: transport.calls };
}

/** Handler factory: serve getIssue from a { key: issue } map. */
function issueLookupHandler(issueMap) {
  return ({ method, pathname }) => {
    if (method !== 'GET') return null;
    const match = pathname.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)$/);
    if (!match) return null;
    const issue = issueMap[match[1]];
    return issue || null;
  };
}

module.exports = { makeIssue, createMockTransport, mockClient, issueLookupHandler };

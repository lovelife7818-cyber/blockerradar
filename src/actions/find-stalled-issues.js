'use strict';

const { wholeDaysSince } = require('../lib/dates');
const { quoteJqlValue, isValidProjectKey } = require('../lib/jql');
const { PRIORITY_WEIGHTS, assigneeOf } = require('../lib/issues');

const FIELDS = ['summary', 'status', 'assignee', 'priority', 'updated', 'project', 'duedate'];
const DEFAULT_DAYS_QUIET = 7;
const MAX_PAGES = 5;

function clampDays(value) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return DEFAULT_DAYS_QUIET;
  return Math.min(90, Math.max(1, n));
}

function clampMaxResults(value) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return 50;
  return Math.min(100, Math.max(1, n));
}

function buildJql({ daysQuiet, projectKey }) {
  let jql = `statusCategory != Done AND updated <= -${daysQuiet}d`;
  if (projectKey) jql += ` AND project = ${quoteJqlValue(projectKey)}`;
  jql += ' ORDER BY priority DESC, updated ASC';
  return jql;
}

/**
 * find-stalled-issues action.
 *
 * @param {object} client  Jira client (see src/jira-client.js)
 * @param {object} payload Action inputs: { daysQuiet?, projectKey?, maxResults? }
 * @param {object} _context Forge action context (unused)
 * @param {Date}   now     Injectable clock for tests
 */
async function findStalledIssues(client, payload = {}, _context = {}, now = new Date()) {
  const daysQuiet = clampDays(payload.daysQuiet);
  const maxResults = clampMaxResults(payload.maxResults);
  const projectKey =
    payload.projectKey && isValidProjectKey(payload.projectKey)
      ? String(payload.projectKey).toUpperCase()
      : null;

  const jql = buildJql({ daysQuiet, projectKey });

  const issues = [];
  let nextPageToken;
  for (let page = 0; page < MAX_PAGES && issues.length < maxResults; page += 1) {
    // eslint-disable-next-line no-await-in-loop
    const result = await client.searchIssues({ jql, fields: FIELDS, maxResults, nextPageToken });
    issues.push(...(result.issues || []));
    if (result.isLast || !result.nextPageToken) break;
    nextPageToken = result.nextPageToken;
  }

  // Client-side re-check: JQL `updated <= -Nd` is the filter, but re-computing
  // keeps behaviour identical against any backend and lets us rank by age.
  const stalled = issues
    .map((issue) => ({
      issue,
      days: wholeDaysSince(issue.fields && issue.fields.updated, now),
    }))
    .filter((entry) => entry.days >= daysQuiet)
    .slice(0, maxResults);

  const byProject = new Map();
  for (const { issue, days } of stalled) {
    const project = (issue.fields.project && issue.fields.project.key) || 'UNKNOWN';
    if (!byProject.has(project)) byProject.set(project, new Map());
    const byAssignee = byProject.get(project);
    const assignee = assigneeOf(issue);
    const assigneeName = assignee ? assignee.displayName : 'Unassigned';
    if (!byAssignee.has(assigneeName)) {
      byAssignee.set(assigneeName, {
        assignee: assigneeName,
        accountId: assignee ? assignee.accountId : null,
        issues: [],
      });
    }
    byAssignee.get(assigneeName).issues.push({
      key: issue.key,
      summary: issue.fields.summary,
      status: issue.fields.status && issue.fields.status.name,
      priority: (issue.fields.priority && issue.fields.priority.name) || null,
      daysQuiet: days,
      updated: issue.fields.updated,
      duedate: issue.fields.duedate || null,
    });
  }

  const groups = [...byProject.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([project, byAssignee]) => {
      const assignees = [...byAssignee.values()].map((group) => ({
        ...group,
        issues: group.issues.sort(
          (a, b) =>
            (PRIORITY_WEIGHTS[b.priority] || 0) - (PRIORITY_WEIGHTS[a.priority] || 0) ||
            b.daysQuiet - a.daysQuiet,
        ),
      }));
      assignees.sort((a, b) => b.issues.length - a.issues.length);
      return {
        project,
        total: assignees.reduce((sum, g) => sum + g.issues.length, 0),
        byAssignee: assignees,
      };
    });

  const totalStalled = groups.reduce((sum, g) => sum + g.total, 0);
  const scope = projectKey ? ` in project ${projectKey}` : '';
  const summary =
    totalStalled === 0
      ? `No stalled issues found${scope}: every open issue has been updated within the last ${daysQuiet} days.`
      : `Found ${totalStalled} stalled issue${totalStalled === 1 ? '' : 's'}${scope} with no update for at least ${daysQuiet} days.`;

  return {
    summary,
    daysQuiet,
    projectKey,
    totalStalled,
    groups,
    generatedAt: now.toISOString(),
  };
}

module.exports = { findStalledIssues, buildJql, FIELDS };

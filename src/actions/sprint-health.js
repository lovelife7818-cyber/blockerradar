'use strict';

const { wholeDaysSince, parseDate } = require('../lib/dates');
const { isValidProjectKey } = require('../lib/jql');
const { statusCategoryKey, isDone, assigneeOf, blockerLinks } = require('../lib/issues');

const FIELDS = ['summary', 'status', 'assignee', 'priority', 'updated', 'duedate', 'issuelinks'];
const STALLED_DAYS = 3;
const MAX_SPRINTS = 3;
const MAX_ISSUES = 100;
// Conventional Sprint custom field id; listFields() confirms the real one.
const FALLBACK_SPRINT_FIELD_ID = 'customfield_10020';

/**
 * Find the Sprint custom field id on this site (the gh-sprint custom field).
 * Falls back to the conventional id when the lookup fails or finds nothing.
 */
async function findSprintFieldId(client) {
  try {
    const fields = await client.listFields();
    const sprint = (fields || []).find(
      (f) => f && f.schema && f.schema.custom === 'com.pyxis.greenhopper.jira:gh-sprint',
    );
    if (sprint && sprint.id) return sprint.id;
  } catch (_) {
    // fall through to the conventional id
  }
  return FALLBACK_SPRINT_FIELD_ID;
}

function sprintMetrics(sprint, issues, now) {
  const total = issues.length;
  const done = issues.filter((i) => isDone(i)).length;
  const inProgress = issues.filter((i) => statusCategoryKey(i) === 'indeterminate').length;
  const todo = issues.filter((i) => statusCategoryKey(i) === 'new').length;

  const stalled = issues
    .filter((i) => !isDone(i) && wholeDaysSince(i.fields.updated, now) >= STALLED_DAYS)
    .map((i) => ({
      key: i.key,
      summary: i.fields.summary,
      status: i.fields.status && i.fields.status.name,
      daysQuiet: wholeDaysSince(i.fields.updated, now),
      assignee: (assigneeOf(i) || {}).displayName || null,
    }))
    .sort((a, b) => b.daysQuiet - a.daysQuiet);

  const unassignedBlockers = issues
    .filter(
      (i) =>
        !isDone(i) &&
        !i.fields.assignee &&
        blockerLinks(i).some((b) => !b.done),
    )
    .map((i) => ({
      key: i.key,
      summary: i.fields.summary,
      blockedBy: blockerLinks(i)
        .filter((b) => !b.done)
        .map((b) => b.key),
    }));

  const endDate = parseDate(sprint.endDate);
  const dueAtRisk = issues
    .filter((i) => {
      if (isDone(i) || statusCategoryKey(i) !== 'new') return false;
      const due = parseDate(i.fields.duedate);
      if (!due) return false;
      // Due before the sprint ends (or already overdue) and not yet started.
      return !endDate || due <= endDate;
    })
    .map((i) => ({
      key: i.key,
      summary: i.fields.summary,
      duedate: i.fields.duedate,
      assignee: (assigneeOf(i) || {}).displayName || null,
    }));

  return {
    sprintId: sprint.id,
    sprintName: sprint.name,
    boardId: sprint.originBoardId || null,
    startDate: sprint.startDate || null,
    endDate: sprint.endDate || null,
    total,
    done,
    inProgress,
    todo,
    completionPct: total === 0 ? 100 : Math.round((done / total) * 100),
    stalled,
    unassignedBlockers,
    dueAtRisk,
  };
}

/**
 * sprint-health action (JQL-only).
 *
 * NOTE: the first version used the Jira Agile REST API (/rest/agile/1.0/*),
 * but the Forge app token gets 401 "scope does not match" on those
 * endpoints. Sprint membership is therefore read from the Sprint custom
 * field via the platform search API, which works with read:jira-work.
 *
 * @param {object} client  Jira client (see src/jira-client.js)
 * @param {object} payload Action inputs: { projectKey? }
 * @param {object} _context Forge action context (unused)
 * @param {Date}   now     Injectable clock for tests
 */
async function sprintHealth(client, payload = {}, _context = {}, now = new Date()) {
  const projectKey =
    payload.projectKey && isValidProjectKey(payload.projectKey)
      ? String(payload.projectKey).toUpperCase()
      : null;

  const sprintFieldId = await findSprintFieldId(client);
  const jqlParts = ['sprint in openSprints()'];
  if (projectKey) jqlParts.unshift(`project = ${projectKey}`);
  const searchResult = await client.searchIssues({
    jql: jqlParts.join(' AND '),
    fields: [...FIELDS, sprintFieldId],
    maxResults: MAX_ISSUES,
  });
  const issues = searchResult.issues || [];

  // Group issues by their active sprint (an issue's Sprint field lists every
  // sprint it was ever in; only the active one counts here).
  const bySprint = new Map();
  for (const issue of issues) {
    const sprints = (issue.fields && issue.fields[sprintFieldId]) || [];
    const active = sprints.find((s) => s && s.state === 'active');
    if (!active) continue;
    if (!bySprint.has(active.id)) bySprint.set(active.id, { sprint: active, issues: [] });
    bySprint.get(active.id).issues.push(issue);
  }
  const sprints = [...bySprint.values()]
    .slice(0, MAX_SPRINTS)
    .map(({ sprint, issues: sprintIssues }) => sprintMetrics(sprint, sprintIssues, now));

  if (sprints.length === 0) {
    return {
      summary: projectKey
        ? `No active sprint found for project ${projectKey}.`
        : 'No active sprint found on any board.',
      projectKey,
      sprints: [],
      generatedAt: now.toISOString(),
    };
  }

  const parts = sprints.map((s) => {
    const risks = [];
    if (s.stalled.length) risks.push(`${s.stalled.length} stalled`);
    if (s.unassignedBlockers.length) risks.push(`${s.unassignedBlockers.length} unassigned blocker(s)`);
    if (s.dueAtRisk.length) risks.push(`${s.dueAtRisk.length} due-before-end item(s) not started`);
    return (
      `${s.sprintName}: ${s.completionPct}% complete (${s.done}/${s.total} done)` +
      (risks.length ? `; risks: ${risks.join(', ')}` : '; no risks flagged')
    );
  });

  return {
    summary: `Sprint health: ${parts.join(' | ')}`,
    projectKey,
    sprints,
    generatedAt: now.toISOString(),
  };
}

module.exports = { sprintHealth, sprintMetrics, FIELDS, STALLED_DAYS };

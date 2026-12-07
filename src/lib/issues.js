'use strict';

/** Shared helpers for reading Jira issue fields. */

const PRIORITY_WEIGHTS = {
  Highest: 5,
  High: 4,
  Medium: 3,
  Low: 2,
  Lowest: 1,
};

function priorityWeight(issue) {
  const name = issue && issue.fields && issue.fields.priority && issue.fields.priority.name;
  return PRIORITY_WEIGHTS[name] || 0;
}

function statusCategoryKey(issue) {
  const status = issue && issue.fields && issue.fields.status;
  return (status && status.statusCategory && status.statusCategory.key) || 'new';
}

function isDone(issue) {
  return statusCategoryKey(issue) === 'done';
}

function assigneeOf(issue) {
  const a = issue && issue.fields && issue.fields.assignee;
  if (!a) return null;
  return { accountId: a.accountId || null, displayName: a.displayName || 'Unknown' };
}

/**
 * Keys of issues that block `issue` (the inward side of a "Blocks" link,
 * labelled "is blocked by"), each with its resolution state as reported by
 * the link payload: [{ key, done }].
 */
function blockerLinks(issue) {
  const links = (issue && issue.fields && issue.fields.issuelinks) || [];
  const out = [];
  for (const link of links) {
    if (!link || !link.type || link.type.name !== 'Blocks') continue;
    const inward = link.inwardIssue;
    if (!inward || !inward.key) continue;
    const cat =
      inward.fields && inward.fields.status && inward.fields.status.statusCategory
        ? inward.fields.status.statusCategory.key
        : undefined;
    out.push({ key: inward.key, done: cat === 'done' });
  }
  return out;
}

/** Keys of issues that `issue` blocks (the outward side of a "Blocks" link). */
function blockedLinks(issue) {
  const links = (issue && issue.fields && issue.fields.issuelinks) || [];
  const out = [];
  for (const link of links) {
    if (!link || !link.type || link.type.name !== 'Blocks') continue;
    const outward = link.outwardIssue;
    if (!outward || !outward.key) continue;
    out.push(outward.key);
  }
  return out;
}

/** Details of issues that `issue` blocks: [{ key, done }] from link payloads. */
function blockedLinkDetails(issue) {
  const links = (issue && issue.fields && issue.fields.issuelinks) || [];
  const out = [];
  for (const link of links) {
    if (!link || !link.type || link.type.name !== 'Blocks') continue;
    const outward = link.outwardIssue;
    if (!outward || !outward.key) continue;
    const cat =
      outward.fields && outward.fields.status && outward.fields.status.statusCategory
        ? outward.fields.status.statusCategory.key
        : undefined;
    out.push({ key: outward.key, done: cat === 'done' });
  }
  return out;
}

module.exports = {
  PRIORITY_WEIGHTS,
  priorityWeight,
  statusCategoryKey,
  isDone,
  assigneeOf,
  blockerLinks,
  blockedLinks,
  blockedLinkDetails,
};

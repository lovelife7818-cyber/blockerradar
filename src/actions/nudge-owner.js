'use strict';

const { isValidIssueKey } = require('../lib/jql');
const { assigneeOf } = require('../lib/issues');

/**
 * Build the ADF (Atlassian Document Format) comment body for a nudge.
 * Pure function so the exact payload can be unit-tested.
 *
 * @param {object} args
 * @param {{accountId: string, displayName: string}|null} args.assignee
 * @param {string} [args.contextText]  Why the issue needs attention.
 * @param {number} [args.daysQuiet]    Days since the last update, if known.
 * @returns {object} ADF document
 */
/**
 * Coerce an action input to plain text. Rovo sometimes delivers a string
 * input as a structured object; String() on such a value would produce the
 * literal "[object Object]" in the posted comment (seen live 7 Dec 2026).
 * Prefer a .text/.value/.description string; otherwise drop the value.
 */
function asText(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    for (const key of ['text', 'value', 'description']) {
      if (typeof value[key] === 'string' && value[key]) return value[key];
    }
  }
  return undefined;
}

function buildNudgeComment({ assignee, contextText, daysQuiet } = {}) {
  const content = [];

  if (assignee && assignee.accountId) {
    content.push({
      type: 'mention',
      attrs: { id: assignee.accountId, text: `@${assignee.displayName}` },
    });
    content.push({ type: 'text', text: ' ' });
  }

  let text = 'BlockerRadar check-in: this issue needs an update.';
  const context = asText(contextText);
  if (context) text += ` ${context}`;
  if (Number.isInteger(daysQuiet) && daysQuiet > 0) {
    text += ` It has had no update for ${daysQuiet} day${daysQuiet === 1 ? '' : 's'}.`;
  }
  if (!assignee) {
    text += ' It is currently unassigned, so nobody is being notified about it.';
  }
  text +=
    ' Could someone post a short status update? If the work is waiting on another issue, ' +
    'linking it here with an "is blocked by" link will make the dependency visible to the team.';

  content.push({ type: 'text', text });

  return {
    type: 'doc',
    version: 1,
    content: [{ type: 'paragraph', content }],
  };
}

/**
 * nudge-owner action: posts the nudge comment on the issue, @mentioning the
 * assignee when there is one.
 *
 * @param {object} client  Jira client (see src/jira-client.js)
 * @param {object} payload Action inputs: { issueKey, context?, daysQuiet? }
 */
async function nudgeOwner(client, payload = {}) {
  const issueKey = String(payload.issueKey || '').toUpperCase();
  if (!isValidIssueKey(issueKey)) {
    return {
      success: false,
      error: 'invalid-issue-key',
      summary: `Cannot nudge: "${payload.issueKey}" is not a valid Jira issue key.`,
    };
  }

  const issue = await client.getIssue(issueKey, ['summary', 'status', 'assignee']);
  const assignee = assigneeOf(issue);
  const daysQuiet = Number.parseInt(payload.daysQuiet, 10);

  const adfBody = buildNudgeComment({
    assignee,
    contextText: asText(payload.context),
    daysQuiet: Number.isNaN(daysQuiet) ? undefined : daysQuiet,
  });

  const comment = await client.addComment(issueKey, adfBody);

  return {
    success: true,
    issueKey,
    commentId: comment && comment.id ? comment.id : null,
    mentionedAccountId: assignee ? assignee.accountId : null,
    mentionedName: assignee ? assignee.displayName : null,
    commentBody: adfBody,
    summary: assignee
      ? `Posted a nudge comment on ${issueKey} mentioning ${assignee.displayName}.`
      : `Posted a nudge comment on ${issueKey}. The issue is unassigned, so no one was mentioned.`,
  };
}

module.exports = { nudgeOwner, buildNudgeComment };

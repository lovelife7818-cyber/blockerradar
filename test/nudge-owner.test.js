'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { nudgeOwner, buildNudgeComment } = require('../src/actions/nudge-owner');
const { makeIssue, mockClient, issueLookupHandler } = require('./helpers/mock-jira');

const CAROL = { accountId: 'acc-carol', displayName: 'Carol C' };

function commentCaptureHandler(captured) {
  return ({ method, pathname, body }) => {
    const match = pathname.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/comment$/);
    if (method !== 'POST' || !match) return null;
    captured.push({ issueKey: match[1], body });
    return { id: '10001', body: body.body };
  };
}

function allText(adf) {
  const texts = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'text') texts.push(node.text);
    (node.content || []).forEach(walk);
  };
  walk(adf);
  return texts.join('');
}

function allMentions(adf) {
  const mentions = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'mention') mentions.push(node);
    (node.content || []).forEach(walk);
  };
  walk(adf);
  return mentions;
}

test('posts a comment mentioning the assignee with context and quiet days', async () => {
  const captured = [];
  const issues = { 'APP-3': makeIssue({ key: 'APP-3', assignee: CAROL }) };
  const { client } = mockClient([issueLookupHandler(issues), commentCaptureHandler(captured)]);

  const result = await nudgeOwner(client, {
    issueKey: 'APP-3',
    context: 'It is the root blocker for APP-1 and APP-2.',
    daysQuiet: 12,
  });

  assert.equal(result.success, true);
  assert.equal(result.commentId, '10001');
  assert.equal(result.mentionedAccountId, 'acc-carol');

  assert.equal(captured.length, 1);
  assert.equal(captured[0].issueKey, 'APP-3');
  const adf = captured[0].body.body;
  assert.equal(adf.type, 'doc');
  assert.equal(adf.version, 1);

  const mentions = allMentions(adf);
  assert.equal(mentions.length, 1);
  assert.deepEqual(mentions[0].attrs, { id: 'acc-carol', text: '@Carol C' });

  const text = allText(adf);
  assert.match(text, /root blocker for APP-1 and APP-2/);
  assert.match(text, /no update for 12 days/);
});

test('unassigned issue gets a comment with no mention', async () => {
  const captured = [];
  const issues = { 'APP-7': makeIssue({ key: 'APP-7', assignee: null }) };
  const { client } = mockClient([issueLookupHandler(issues), commentCaptureHandler(captured)]);

  const result = await nudgeOwner(client, { issueKey: 'APP-7' });

  assert.equal(result.success, true);
  assert.equal(result.mentionedAccountId, null);
  assert.equal(allMentions(captured[0].body.body).length, 0);
  assert.match(allText(captured[0].body.body), /currently unassigned/);
  assert.match(result.summary, /unassigned/);
});

test('buildNudgeComment is deterministic for the same inputs', () => {
  const a = buildNudgeComment({ assignee: CAROL, contextText: 'X.', daysQuiet: 3 });
  const b = buildNudgeComment({ assignee: CAROL, contextText: 'X.', daysQuiet: 3 });
  assert.deepEqual(a, b);
});

test('a non-string context never leaks "[object Object]" into the comment', async () => {
  const captured = [];
  const issues = { 'APP-3': makeIssue({ key: 'APP-3', assignee: CAROL }) };
  const { client } = mockClient([issueLookupHandler(issues), commentCaptureHandler(captured)]);

  // Rovo delivered the context input as a structured object in the live
  // re-test (7 Dec 2026); the posted comment then contained "[object Object]".
  const result = await nudgeOwner(client, {
    issueKey: 'APP-3',
    context: { someField: 'root blocker', other: 123 },
    daysQuiet: 5,
  });

  assert.equal(result.success, true);
  const text = allText(captured[0].body.body);
  assert.doesNotMatch(text, /\[object Object\]/);
  assert.match(text, /no update for 5 days/);
});

test('a context object with a text field is used as text', async () => {
  const captured = [];
  const issues = { 'APP-3': makeIssue({ key: 'APP-3', assignee: CAROL }) };
  const { client } = mockClient([issueLookupHandler(issues), commentCaptureHandler(captured)]);

  await nudgeOwner(client, {
    issueKey: 'APP-3',
    context: { text: 'It blocks the release.' },
  });

  assert.match(allText(captured[0].body.body), /It blocks the release\./);
});

test('rejects an invalid issue key and posts nothing', async () => {
  const captured = [];
  const { client } = mockClient([commentCaptureHandler(captured)]);
  const result = await nudgeOwner(client, { issueKey: 'bogus' });
  assert.equal(result.success, false);
  assert.equal(result.error, 'invalid-issue-key');
  assert.equal(captured.length, 0);
});

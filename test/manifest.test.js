'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const manifest = yaml.load(
  fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8'),
);
const handlers = require('../src/index.js');

const EXPECTED_ACTIONS = ['find-stalled-issues', 'blocker-chain', 'sprint-health', 'nudge-owner'];
const ALLOWED_VERBS = ['GET', 'CREATE', 'UPDATE', 'DELETE', 'TRIGGER'];

test('manifest declares one rovo:agent wired to the four actions', () => {
  const agents = manifest.modules['rovo:agent'];
  assert.equal(agents.length, 1);
  const agent = agents[0];
  assert.equal(agent.key, 'blockerradar-agent');
  assert.ok(agent.name.length <= 30, 'agent name must not exceed 30 characters');
  assert.ok(typeof agent.prompt === 'string' && agent.prompt.length > 50);
  assert.deepEqual(agent.actions, EXPECTED_ACTIONS);
  assert.ok(Array.isArray(agent.conversationStarters) && agent.conversationStarters.length >= 3);
});

test('every action is fully specified and backed by a function + handler', () => {
  const actions = manifest.modules.action;
  assert.deepEqual(
    actions.map((a) => a.key),
    EXPECTED_ACTIONS,
  );

  const functions = new Map(manifest.modules.function.map((f) => [f.key, f]));
  for (const action of actions) {
    assert.ok(action.name, `${action.key} needs a name`);
    assert.ok(ALLOWED_VERBS.includes(action.actionVerb), `${action.key} has a valid actionVerb`);
    assert.ok(action.description && action.description.length > 20, `${action.key} needs a description`);
    assert.ok(action.inputs && Object.keys(action.inputs).length >= 1, `${action.key} needs inputs`);
    for (const [inputName, input] of Object.entries(action.inputs)) {
      assert.ok(input.title, `${action.key}.${inputName} needs a title`);
      assert.ok(['string', 'integer', 'number', 'boolean'].includes(input.type));
      assert.equal(typeof input.required, 'boolean');
      assert.ok(input.description, `${action.key}.${inputName} needs a description`);
    }
    const fn = functions.get(action.function);
    assert.ok(fn, `${action.key} references missing function ${action.function}`);
    const match = fn.handler.match(/^index\.(\w+)$/);
    assert.ok(match, `${action.key} handler must be index.<export>`);
    assert.equal(typeof handlers[match[1]], 'function', `src/index.js must export ${match[1]}`);
  }
});

test('app runtime and Jira scopes are declared', () => {
  assert.equal(manifest.app.runtime.name, 'nodejs24.x');
  assert.ok(manifest.app.id.startsWith('ari:cloud:ecosystem::app/'));
  assert.deepEqual(manifest.permissions.scopes, ['read:jira-work', 'write:jira-work']);
});

test('index.js createHandlers wires all four actions', async () => {
  const wired = handlers.createHandlers({});
  for (const name of ['findStalledIssues', 'blockerChain', 'sprintHealth', 'nudgeOwner']) {
    assert.equal(typeof wired[name], 'function');
  }
});

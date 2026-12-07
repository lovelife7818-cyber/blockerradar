'use strict';

/**
 * Forge function handlers for the BlockerRadar Rovo agent actions.
 * Handler names here are referenced from manifest.yml (`index.<name>`).
 *
 * Each action's logic lives in src/actions/ and takes an injected Jira
 * client; the handlers below wire in the production `@forge/api` client.
 * `createHandlers` is exported so tests can verify the wiring with a mock.
 */

const { createForgeJiraClient } = require('./jira-client');
const { findStalledIssues } = require('./actions/find-stalled-issues');
const { blockerChain } = require('./actions/blocker-chain');
const { sprintHealth } = require('./actions/sprint-health');
const { nudgeOwner } = require('./actions/nudge-owner');

function createHandlers(client) {
  return {
    async findStalledIssues(payload, context) {
      return findStalledIssues(client, payload, context);
    },
    async blockerChain(payload, context) {
      return blockerChain(client, payload, context);
    },
    async sprintHealth(payload, context) {
      return sprintHealth(client, payload, context);
    },
    async nudgeOwner(payload, context) {
      return nudgeOwner(client, payload, context);
    },
  };
}

let defaultHandlers = null;
function getDefaultHandlers() {
  if (!defaultHandlers) {
    defaultHandlers = createHandlers(createForgeJiraClient());
  }
  return defaultHandlers;
}

module.exports = {
  createHandlers,
  findStalledIssues: (payload, context) => getDefaultHandlers().findStalledIssues(payload, context),
  blockerChain: (payload, context) => getDefaultHandlers().blockerChain(payload, context),
  sprintHealth: (payload, context) => getDefaultHandlers().sprintHealth(payload, context),
  nudgeOwner: (payload, context) => getDefaultHandlers().nudgeOwner(payload, context),
};

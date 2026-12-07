'use strict';

/**
 * Thin Jira client used by all BlockerRadar actions.
 *
 * The client never talks to `@forge/api` directly. It is constructed with a
 * low-level `request(routeDescriptor, options)` function where
 * `routeDescriptor` is the `{ strings, values }` pair captured from a tagged
 * template call, e.g. req`/rest/api/3/issue/${key}`. In production the Forge
 * adapter (see `createForgeJiraClient`) turns that pair into a real
 * `route`...`` call; in tests a mock adapter rebuilds the URL from the pair
 * and answers from fixtures. This keeps every Jira REST call behind one seam
 * so actions are unit-testable with mocked API responses.
 */

class JiraApiError extends Error {
  constructor(status, bodyText, path) {
    super(`Jira API request failed (${status}) for ${path}: ${bodyText}`);
    this.name = 'JiraApiError';
    this.status = status;
    this.path = path;
  }
}

/** Tag function capturing a route template as a { strings, values } pair. */
function req(strings, ...values) {
  return { strings, values };
}

function describeRoute(routeDescriptor) {
  const { strings, values } = routeDescriptor;
  let out = '';
  strings.forEach((part, i) => {
    out += part;
    if (i < values.length) out += String(values[i]);
  });
  return out;
}

function createJiraClient(request) {
  if (typeof request !== 'function') {
    throw new TypeError('createJiraClient requires a request function');
  }

  async function call(routeDescriptor, options = {}) {
    const path = describeRoute(routeDescriptor);
    const response = await request(routeDescriptor, {
      method: options.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    if (!response.ok) {
      let bodyText = '';
      if (typeof response.text === 'function') {
        bodyText = await response.text();
      }
      throw new JiraApiError(response.status, bodyText, path);
    }
    if (response.status === 204) return null;
    return response.json();
  }

  return {
    /**
     * Enhanced JQL search (POST /rest/api/3/search/jql).
     * Returns the raw page: { issues, isLast, nextPageToken }.
     */
    async searchIssues({ jql, fields = [], maxResults = 50, nextPageToken } = {}) {
      const body = { jql, fields, maxResults };
      if (nextPageToken) body.nextPageToken = nextPageToken;
      return call(req`/rest/api/3/search/jql`, { method: 'POST', body });
    },

    /** Fetch one issue with the given fields. */
    async getIssue(issueKey, fields = []) {
      if (!fields.length) return call(req`/rest/api/3/issue/${issueKey}`);
      // The '?' must be part of the static template: once it appears, later
      // interpolations are treated as query parameters (percent-encoded).
      // Interpolating a '?fields=...' string while still in path mode makes
      // @forge/api's route() reject it as path manipulation.
      return call(req`/rest/api/3/issue/${issueKey}?fields=${fields.join(',')}`);
    },

    /** Add a comment (Atlassian Document Format body) to an issue. */
    async addComment(issueKey, adfBody) {
      return call(req`/rest/api/3/issue/${issueKey}/comment`, {
        method: 'POST',
        body: { body: adfBody },
      });
    },

    /** List all fields (used to find the Sprint custom field id). */
    async listFields() {
      return call(req`/rest/api/3/field`);
    },
  };
}

/**
 * Production adapter: builds a client backed by `@forge/api`
 * (`api.asApp().requestJira(route`...`)`). Required lazily so unit tests
 * never load `@forge/api`.
 */
function createForgeJiraClient() {
  // eslint-disable-next-line global-require
  const api = require('@forge/api');
  const request = (routeDescriptor, options) => {
    const { strings, values } = routeDescriptor;
    const routeString = api.route(strings, ...values);
    return api.asApp().requestJira(routeString, options);
  };
  return createJiraClient(request);
}

module.exports = { createJiraClient, createForgeJiraClient, JiraApiError, describeRoute };

'use strict';

/** Escape a value for safe inclusion inside a double-quoted JQL string. */
function quoteJqlValue(value) {
  return '"' + String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

/** Validate a Jira project key (letters, digits, underscore; starts with a letter). */
function isValidProjectKey(key) {
  return /^[A-Za-z][A-Za-z0-9_]*$/.test(String(key || ''));
}

/** Validate a Jira issue key such as PROJ-123. */
function isValidIssueKey(key) {
  return /^[A-Za-z][A-Za-z0-9_]*-\d+$/.test(String(key || ''));
}

module.exports = { quoteJqlValue, isValidProjectKey, isValidIssueKey };

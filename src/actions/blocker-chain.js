'use strict';

const { isValidIssueKey } = require('../lib/jql');
const { isDone, assigneeOf, blockerLinks, blockedLinkDetails } = require('../lib/issues');
const { wholeDaysSince } = require('../lib/dates');

const FIELDS = ['summary', 'status', 'assignee', 'priority', 'issuelinks', 'updated'];
const MAX_NODES = 50;
const MAX_DEPTH = 10;

function nodeInfo(issue, depth) {
  const assignee = assigneeOf(issue);
  return {
    key: issue.key,
    summary: issue.fields.summary,
    status: issue.fields.status && issue.fields.status.name,
    done: isDone(issue),
    assignee: assignee ? assignee.displayName : null,
    assigneeAccountId: assignee ? assignee.accountId : null,
    priority: (issue.fields.priority && issue.fields.priority.name) || null,
    blocks: blockedLinkDetails(issue).map((b) => b.key),
    depth,
  };
}

/**
 * blocker-chain action.
 *
 * Traverses "is blocked by" links breadth-first from the start issue.
 * - Only unresolved blockers extend the chain (a Done blocker no longer
 *   blocks anything).
 * - Root blockers are unresolved issues in the visited graph with no
 *   unresolved blockers of their own.
 * - Cycles are detected via the visited set: traversal terminates, the
 *   cycle is reported, and nodes in a cycle are never reported as roots.
 * - For each root blocker, `holdingUp` counts the unresolved issues in the
 *   visited graph that (transitively) depend on it.
 *
 * @param {object} client  Jira client (see src/jira-client.js)
 * @param {object} payload Action inputs: { issueKey }
 * @param {object} _context Forge action context (unused)
 * @param {Date}   now     Injectable clock for tests
 */
async function blockerChain(client, payload = {}, _context = {}, now = new Date()) {
  const startKey = String(payload.issueKey || '').toUpperCase();
  if (!isValidIssueKey(startKey)) {
    return {
      summary: `Cannot trace blockers: "${payload.issueKey}" is not a valid Jira issue key.`,
      error: 'invalid-issue-key',
      startIssue: null,
      chain: [],
      rootBlockers: [],
      cycleDetected: false,
      truncated: false,
    };
  }

  const nodes = new Map(); // key -> nodeInfo
  const rawIssues = new Map(); // key -> raw Jira issue (for link payloads)
  const edges = []; // { from, to } meaning "from is blocked by to"
  const visited = new Set();
  const cycles = [];
  let truncated = false;

  const queue = [{ key: startKey, depth: 0 }];
  visited.add(startKey);

  while (queue.length > 0) {
    const { key, depth } = queue.shift();
    if (nodes.size >= MAX_NODES) {
      truncated = true;
      break;
    }
    // eslint-disable-next-line no-await-in-loop
    const issue = await client.getIssue(key, FIELDS);
    rawIssues.set(key, issue);
    nodes.set(key, { ...nodeInfo(issue, depth), daysQuiet: wholeDaysSince(issue.fields.updated, now) });

    if (depth >= MAX_DEPTH) {
      if (blockerLinks(issue).some((b) => !b.done)) truncated = true;
      continue;
    }
    for (const blocker of blockerLinks(issue)) {
      if (blocker.done) continue; // resolved blockers do not extend the chain
      edges.push({ from: key, to: blocker.key });
      if (visited.has(blocker.key)) {
        // Edge back into an already-visited node: part of a cycle (or a
        // diamond). Record it as a cycle candidate only if it points to an
        // ancestor-or-self in the current graph; either way, do not loop.
        cycles.push({ from: key, to: blocker.key });
        continue;
      }
      visited.add(blocker.key);
      queue.push({ key: blocker.key, depth: depth + 1 });
    }
  }

  // A recorded back-edge is a true cycle only if `to` can reach `from`
  // through blocker edges (i.e. they are mutually dependent). Diamonds
  // (two paths to the same blocker) are not cycles.
  const adjacency = new Map();
  for (const e of edges) {
    if (!adjacency.has(e.from)) adjacency.set(e.from, []);
    adjacency.get(e.from).push(e.to);
  }
  const reaches = (from, target) => {
    const seen = new Set([from]);
    const stack = [from];
    while (stack.length) {
      const cur = stack.pop();
      if (cur === target) return true;
      for (const next of adjacency.get(cur) || []) {
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    return false;
  };
  const cycleEdges = cycles.filter((c) => reaches(c.to, c.from));
  const cycleDetected = cycleEdges.length > 0;
  const inCycle = new Set();
  for (const c of cycleEdges) {
    inCycle.add(c.from);
    inCycle.add(c.to);
  }

  // Reverse adjacency for downstream ("holding up") counts.
  const reverse = new Map();
  for (const e of edges) {
    if (!reverse.has(e.to)) reverse.set(e.to, []);
    reverse.get(e.to).push(e.from);
  }
  const downstreamOf = (rootKey) => {
    const seen = new Set();
    const stack = [...(reverse.get(rootKey) || [])];
    while (stack.length) {
      const cur = stack.pop();
      if (cur === rootKey || seen.has(cur)) continue;
      seen.add(cur);
      for (const next of reverse.get(cur) || []) stack.push(next);
    }
    // Only unresolved issues count as "held up".
    const held = new Set([...seen].filter((k) => nodes.has(k) && !nodes.get(k).done));
    // The root's own issue payload also lists issues it directly blocks,
    // which may sit outside the traversed chain (never fetched as nodes).
    const rawRoot = rawIssues.get(rootKey);
    if (rawRoot) {
      for (const b of blockedLinkDetails(rawRoot)) {
        if (!b.done && b.key !== rootKey) held.add(b.key);
      }
    }
    return [...held];
  };

  const blockedByUnresolved = new Set(edges.map((e) => e.from));
  const rootBlockers = [...nodes.values()]
    .filter((n) => !n.done && !blockedByUnresolved.has(n.key) && n.key !== startKey)
    .map((n) => ({ ...n, holdingUp: downstreamOf(n.key).length, downstream: downstreamOf(n.key) }));

  const chain = [...nodes.values()].sort((a, b) => a.depth - b.depth || a.key.localeCompare(b.key));
  const startNode = nodes.get(startKey) || null;

  let summary;
  if (cycleDetected) {
    summary =
      `Blocker chain for ${startKey} contains a circular dependency ` +
      `(${cycleEdges.map((c) => `${c.from} <-> ${c.to}`).join(', ')}). ` +
      'The issues in the cycle block each other, so there is no single root blocker; the cycle must be broken first.';
  } else if (rootBlockers.length === 0) {
    summary = `${startKey} is not blocked by any unresolved issue.`;
  } else {
    const parts = rootBlockers.map(
      (r) =>
        `${r.key} (${r.summary}; owner: ${r.assignee || 'unassigned'}) is holding up ${r.holdingUp} issue${r.holdingUp === 1 ? '' : 's'}`,
    );
    summary = `Blocker chain for ${startKey}: root blocker${rootBlockers.length === 1 ? '' : 's'}: ${parts.join('; ')}.`;
  }
  if (truncated) summary += ' (Chain truncated at traversal limits.)';

  return {
    summary,
    startIssue: startNode,
    chain,
    edges,
    rootBlockers,
    cycleDetected,
    cycleEdges,
    truncated,
    generatedAt: now.toISOString(),
  };
}

module.exports = { blockerChain, FIELDS };

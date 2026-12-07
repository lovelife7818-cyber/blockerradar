# BlockerRadar

A Forge app for Jira built around a **Rovo agent** that finds blocked and
silently-stalled work and acts on it. Built for **Codegeist 2026**
(category: Apps for Software Teams; target: Best Agents bonus).

A team lead opens Rovo Chat and asks things like *"What's blocking the
release?"*, *"Which issues on my project have gone quiet?"* or *"Give me a
health check on the current sprint"* — the agent answers from live Jira data
via four reusable actions, and can post a nudge comment on an issue when
asked.

## Actions

| Action key | Verb | What it does |
|---|---|---|
| `find-stalled-issues` | GET | Open issues with no update for N days (default 7), grouped by project and assignee, ranked by priority and age. |
| `blocker-chain` | GET | Follows "is blocked by" links from an issue to the root blocker; reports its owner and how many issues it holds up. Cycle-safe. |
| `sprint-health` | GET | Active-sprint digest: completion %, stalled items, unassigned blockers, due-before-sprint-end items not yet started. |
| `nudge-owner` | CREATE | Posts a comment on an issue @mentioning the assignee, with the blocking context. The one write action. |

All logic is deterministic JQL / REST / link traversal via `@forge/api` —
no Forge LLM APIs, so the app costs $0 to run and behaves identically in any
Jira site.

## Privacy

BlockerRadar stores nothing: no database, no external storage, no caching.
It reads Jira data only for the request you made and never copies personal
data outside Atlassian. See [PRIVACY.md](PRIVACY.md).

## Layout

```
manifest.yml            Forge manifest: rovo:agent + 4 action + 4 function modules
src/index.js            Forge handlers (index.*) wiring the production client
src/jira-client.js      Thin Jira client; all REST calls behind one seam
src/actions/            The four action implementations (client injected)
src/lib/                JQL helpers, date helpers, issue-field helpers
test/                   node:test suite with mocked Jira responses (offline)
```

## Tests

```bash
npm install   # dev-only dependencies: js-yaml (manifest test), @forge/cli
npm test      # 23 tests, fully offline
```

## Status

Phase 1 (offline build) is complete — see `STATUS.md` for what is done, the
doc pages the manifest was verified against, and the exact Phase-2 steps
(deploy to a `forge site provision` demo site, enable the agent in Rovo
Chat, demo video, Devpost submission).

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

## Install (for judges)

The production build is shared via an installation link — open it, pick
your Jira Cloud site, and confirm:

https://developer.atlassian.com/console/install/9275c12a-1f5b-48aa-8389-b6b6b4d4cfe6?signature=AYABeMu8HVtOtjG8PRln%2B%2FBYZLwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBjWs1tjkX1clRNdyTTm%2B7fQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDH2SWD%2BS7yfLs1zyIQIBEIA7OWAy2Nd8YgAyazyeXr3WqbSsJUdbb%2BU7Coxb%2B3JRcRI%2F9aGO67pbacfVNtbY910hvffyVXin0vMBkl8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFrd%2FZEeXr9YRqkv5g3utsZAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMwIIKHqZszJozkNoaAgEQgDuHGbo%2BzLpYjfmwv9kHd9Ip4vefs%2FcdONPMmTn67ndAIV8PzItM%2FwGt9Z%2FHNc93x59qej9amUrnvJok%2BgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARu7RaPTjY7nvvD8GMlCn6MAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzC7ba8Taak57cJ190CARCAO5dOoSL5awE%2FE6EzetaB0tD5qstnPQOLFlcIt951pzZ9fhpJcgcI5N15E3s0PWHcpxeYqSg8jdU5Q%2BH2AgAAAAAMAAAQAAAAAAAAAAAAAAAAAHq%2FeCollWwFh4olsGRosWf%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJwnSL1Twkc4047L2ZsREi7cSgpdW8rrBHj9j65NxMpsyNgNk8Zg2Fk6OqhMPrWho38CHJhuaTapXPaR6QqL6ZW9iI%3D&product=jira

Then open Rovo Chat, pick BlockerRadar, and ask e.g. "What's blocking the
release?" or "Give me a health check on the current sprint".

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

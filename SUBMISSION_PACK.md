# Codegeist 2026 — Devpost submission pack (BlockerRadar)

Target: submit by 20 Dec 2026. Hard deadline: 22 Dec 2026 12:00 PT
(23 Dec 2026 04:00 CST). Category: Apps for Software Teams.
Bonus: Best Agents.

## 1. Video (public YouTube)

URL: https://www.youtube.com/watch?v=L2ZwGLZNYo8 (PUBLIC, verified live
via oEmbed: title matches, author Rock Macro, channel @CyrusC-g5y).

- 115 seconds, 1920×1080, captioned, no narration.
- Rendered from verbatim transcripts of real runs on the demo site
  (7 Dec 2026); file also in the repo: demo/blockerradar-demo.mp4.

## 2. Project name and one-line pitch

**BlockerRadar** — a Jira Rovo agent that finds blocked and
silently-stalled work, traces blocker chains to the root blocker,
checks sprint health, and nudges issue owners.

## 3. Description (Devpost form field)

BlockerRadar is a Rovo agent for team leads, scrum masters and release
managers. Work stalls quietly: an issue sits untouched for months, or
waits on another issue that waits on another. BlockerRadar finds it
before the stand-up does.

Four actions, all live Jira data, no mock data:

- **Find stalled issues** — open issues with no update for N days
  (default 7), grouped by project and assignee, ranked by priority
  and age. On the demo site it found 50 stalled issues in PLAT, the
  oldest quiet for 1,936 days — most of them marked Critical.
- **Trace blocker chain** — follows "is blocked by" links from any
  issue to the root blocker and reports how many issues the root is
  holding up. BR-1 is blocked by BR-2, which is blocked by BR-3
  ("Gateway sandbox credentials expired").
- **Sprint health check** — completion %, stalled items, unassigned
  blockers, and items due before the sprint ends that are still in
  To Do. BR Sprint 1: 0% complete (0 of 4 done), Dec 7–21, 2026,
  no risks flagged.
- **Nudge issue owner** — posts a comment @-mentioning the assignee
  and asking for an update. It runs only when the user explicitly
  asks, and only after the user confirms in Rovo Chat. It handles
  unassigned issues with a general check-in instead of a mention.

The intelligence is deterministic JQL and link traversal, not LLM
improvisation, so the app behaves identically in any Jira site. It
stores nothing: no database, no external storage, no caching, and no
personal data ever leaves Atlassian. It costs $0 to run (no Forge LLM
APIs). Source code: https://github.com/lovelife7818-cyber/blockerradar

## 4. How it meets the technology requirement

BlockerRadar is a Forge app built with the `rovo:agent` module and four
reusable `action` modules (`find-stalled-issues`, `blocker-chain`,
`sprint-health`, `nudge-owner`), each backed by a `function` module,
integrating with Jira Cloud via `@forge/api` (Jira REST + JQL). It uses
the `read:jira-work` and `write:jira-work` scopes — reads are JQL
searches and issue/link lookups; the single write is the confirmed
nudge comment. The app is deployed to production and shared via
Forge's installation-link flow, so judges can install it into their
own Jira site and use it immediately. Runtime `nodejs24.x`.

## 5. Installation instructions for judges

1. Open the installation link:
   https://developer.atlassian.com/console/install/9275c12a-1f5b-48aa-8389-b6b6b4d4cfe6?signature=AYABeMu8HVtOtjG8PRln%2B%2FBYZLwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBjWs1tjkX1clRNdyTTm%2B7fQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDH2SWD%2BS7yfLs1zyIQIBEIA7OWAy2Nd8YgAyazyeXr3WqbSsJUdbb%2BU7Coxb%2B3JRcRI%2F9aGO67pbacfVNtbY910hvffyVXin0vMBkl8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFrd%2FZEeXr9YRqkv5g3utsZAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMwIIKHqZszJozkNoaAgEQgDuHGbo%2BzLpYjfmwv9kHd9Ip4vefs%2FcdONPMmTn67ndAIV8PzItM%2FwGt9Z%2FHNc93x59qej9amUrnvJok%2BgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARu7RaPTjY7nvvD8GMlCn6MAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzC7ba8Taak57cJ190CARCAO5dOoSL5awE%2FE6EzetaB0tD5qstnPQOLFlcIt951pzZ9fhpJcgcI5N15E3s0PWHcpxeYqSg8jdU5Q%2BH2AgAAAAAMAAAQAAAAAAAAAAAAAAAAAHq%2FeCollWwFh4olsGRosWf%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJwnSL1Twkc4047L2ZsREi7cSgpdW8rrBHj9j65NxMpsyNgNk8Zg2Fk6OqhMPrWho38CHJhuaTapXPaR6QqL6ZW9iI%3D&product=jira
2. Pick your Jira Cloud site and confirm the install (scopes:
   read and write Jira work). No configuration is needed.
3. Open Rovo Chat, switch the agent to BlockerRadar, and try:
   - "Which issues have gone quiet in project X?"
   - "What is the root blocker holding [issue] up?"
   - "Give me a health check on the current sprint for project X."
   - "Please nudge the owner of [issue]." (it will ask for
     confirmation before posting anything)
4. The agent works on any Jira data — no seeded demo data required.
   It needs Jira Cloud with Rovo; no other setup.

## 6. Category and bonus

- Category: **Apps for Software Teams**
- Bonus: **Best Agents** (Forge app using the `rovo:agent` module
  with four reusable `action` modules other agents can invoke).

## 8. Additional info answers (filled 7 Dec 2026 evening)

- Country of Residence: China. Province: N/A.
- Project start date: 2026-12-06. New project (nothing before 27 Oct 2026).
- Track choice: BlockerRadar lives inside Jira and serves software
  teams directly (team leads, scrum masters, release managers).
- Forge experience: CLI deploy/install, Rovo agent + action modules and
  @forge/api worked well; struggled with the no-Rovo Bundle site trap,
  the Agile API 401 (rewrote sprint health JQL-only), the route()
  query-string trap, and one-demo-site-per-account.
- AI tools: Muse (Meta's AI agent) as development assistant; the app
  itself is a Rovo agent.
- Hackathon helped develop new skills: A lot. Likely to use Forge again.
- Eligibility attestations: all three confirmed true (age of majority,
  36; China eligible per the verified rules; not a Promoter employee).
- Rules + Devpost ToS agreement checked; "Submit project" clicked.
- Draft URL: https://devpost.com/submit-to/31572-codegeist-2026-build-with-context-ship-with-confidence/manage/submissions/1339245-blockerradar/project-overview
- App ID confirmed: 9275c12a-1f5b-48aa-8389-b6b6b4d4cfe6 (matches manifest).
- **SUBMITTED 7 Dec 2026 19:06.** Public page:
  https://devpost.com/software/blockerradar-c2fdqv (verified live).
  Editable until 22 Dec 2026 12:00 PT. Judging 5 Jan–3 Feb 2027,
  winners ~15 Feb 2027.

1. Video URL is the PUBLIC YouTube link; open it logged out and
   confirm it plays.
2. Installation link opens and shows BlockerRadar by Rock Macro.
3. README renders on https://github.com/lovelife7818-cyber/blockerradar
   with no secrets anywhere (grep-checked before every push).
4. Form fields pasted from §2–§5 exactly; category and bonus set.
5. Submit well before 22 Dec 2026 12:00 PT.

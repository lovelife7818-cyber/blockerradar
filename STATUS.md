# BlockerRadar — Status

**Phase 1 (offline build): COMPLETE — 6 Dec 2026.**
Nothing deployed, nothing provisioned, no Atlassian API token created, no
login attempted, $0 spent. Everything below was built and tested locally.

## What was built (`~/workspace/codegeist-2026/project/`)

- **`manifest.yml`** — complete Forge manifest:
  - one `rovo:agent` module (`blockerradar-agent`, name "BlockerRadar")
    with a full routing prompt, 4 conversation starters, and the four
    action keys;
  - four `action` modules (`find-stalled-issues`, `blocker-chain`,
    `sprint-health`, `nudge-owner`), each with name, function reference,
    actionVerb (GET/GET/GET/CREATE), description, and fully-specified
    inputs (title/type/required/description);
  - four `function` modules with handlers `index.findStalledIssues`,
    `index.blockerChain`, `index.sprintHealth`, `index.nudgeOwner`;
  - `app.runtime.name: nodejs24.x`; scopes `read:jira-work` +
    `write:jira-work`.
  - `app.id` is a **placeholder ARI** — `forge register` replaces it in
    Phase 2 before the first deploy. Do not deploy with the placeholder.
- **`src/jira-client.js`** — thin Jira client. All Jira REST calls
  (enhanced JQL search `POST /rest/api/3/search/jql`, issue get, comment
  post, Agile board/sprint endpoints) sit behind one injected
  `request(routeDescriptor, options)` seam; the production adapter turns
  the captured template into `api.asApp().requestJira(route`...`)` via
  `@forge/api` (lazy-required, so tests never load it).
- **`src/actions/`** — the four action implementations, each taking the
  injected client (+ an injectable clock):
  - `find-stalled-issues.js` — JQL `statusCategory != Done AND updated <=
    -Nd` (+ optional project), client-side age re-check, grouping by
    project → assignee, ranking by priority then age.
  - `blocker-chain.js` — BFS over "is blocked by" links; resolved blockers
    don't extend the chain; roots are unresolved issues with no unresolved
    blockers; per-root "holding up" count combines reverse traversal of
    the fetched graph with the root's own outward "blocks" link payloads;
    true cycles are distinguished from diamonds via a reachability check
    and reported as circular dependencies; node/depth caps with a
    `truncated` flag.
  - `sprint-health.js` — JQL-only (rewritten 7 Dec): Sprint custom
    field lookup + `sprint in openSprints()` via the platform search
    API, grouped by active sprint; computes completion %, stalled (≥3
    days quiet), unassigned blockers, and due-before-sprint-end items
    still in To Do. (Agile REST API version removed: 401 scope mismatch.)
  - `nudge-owner.js` — pure `buildNudgeComment` ADF builder (@mention node
    for the assignee + context + quiet days) and the action that fetches
    the assignee and posts the comment.
- **`src/index.js`** — Forge handlers + `createHandlers(client)` for
  wiring tests.
- **`test/`** — offline suite (node:test, mocked Jira transport through the
  real client): stalled detection/grouping/ranking, blocker-chain to the
  root (holding-up count = 3 incl. a direct block outside the chain),
  resolved-blocker case, **cycle case** (terminates, reported as circular,
  no root), sprint-health metrics, nudge ADF payload (mention attrs,
  context text, unassigned case), invalid-key guards, and a manifest test
  that parses `manifest.yml` and cross-checks every action/function/handler
  against `src/index.js`.

## Test result

```
npm test   →   21 passed, 0 failed   (Node v24.22.1, fully offline)
```
(20 on 6 Dec; 21 on 7 Dec after the sprint-health JQL rewrite added the
closed-sprint test.)

## Phase 2 progress — 7 Dec 2026 (evening)

- **API token:** created 7 Dec (Mac browser, "BlockerRadar-forge", expires
  14 Dec 2026). Token value used transiently for the CLI login and the
  temp file deleted; **not stored anywhere** — re-login means creating a
  fresh token via the same browser flow (proven, ~3 min).
- **Forge CLI:** `@forge/cli` 16.1.0 on the cloud VM. Login quirk: the
  default config path `~/.config/@forge/cli-nodejs/` fails with EPERM on
  chown in this VM — run login/deploy with
  `XDG_CONFIG_HOME=/tmp/forge-xdg` (tmpfs, chown works). The resulting
  config was copied to the persistent path; later commands work with the
  default config except deploys (deploy writes config → same EPERM →
  always deploy with the XDG override).
- **Developer Space:** "Rock Macro", id
  `e5394cce-d6e1-4e3e-a79a-6d11297143dc` (no payment method, no charge).
  `forge register` now REQUIRES a Developer Space; `--personal` does not
  bypass it.
- **App registered:** id
  `ari:cloud:ecosystem::app/9275c12a-1f5b-48aa-8389-b6b6b4d4cfe6`
  (in manifest.yml), 3 environments created.
- **Demo site provisioned:** `one-atlas-xsdh.atlassian.net` (the CLI
  watch timed out after ~3 min but the job finished server-side; the
  flood of product-invite emails is the provisioning happening).
- **Atlassian profile renamed to "Rock Macro"** 7 Dec (was the user's
  real name from the 6 Dec Google sign-in).
- **Deploy 2.0.0:** first deploy failed lint — two action descriptions
  exceeded the 255-char limit (blocker-chain 305, nudge-owner 300).
  Shortened both to ~200 chars; deploy then passed lint and deployed.
- **Installed:** `forge install --demo-site --product Jira --environment
  development` → installed in Jira on one-atlas-xsdh.atlassian.net.
- **Smoke test 7 Dec 16:19–16:26 (Mac browser, Rovo Chat): 1 of 4
  actions worked.**
  - find-stalled-issues: WORKED, real data (50 stalled: PLAT 40, CLSD 1,
    SECOPS 5, EO 4; top PLAT-31, 1,936 days quiet, Mitch Davis).
  - blocker-chain (PLAT-31): FAILED — technical error.
  - sprint-health: FAILED — "technical authorization issue with the
    Jira Agile API".
  - nudge-owner (PLAT-31): Rovo invoked it twice with confirmation, but
    the backend returned 500 both times; verified in Jira: NO comment
    posted. (FRGE-1601 invocation itself is NOT the problem — Rovo
    invokes it; the backend call fails.)
  - Note: no explicit "Enable" button exists in the Browse Agents UI —
    the agent was already available to chat with.
- **Root causes (from `forge logs`, exact):**
  1. `getIssue` route bug: the client interpolated a `?fields=...`
     string while `@forge/api` `route()` was still in path mode, so it
     threw "Disallowing path manipulation attempt". The `?` must be in
     the static template so later interpolations are treated as query
     params (percent-encoded). This broke blocker-chain AND nudge-owner
     (both call getIssue first). Fixed in `src/jira-client.js`.
  2. Agile API 401: `/rest/agile/1.0/board` returns 401 "scope does not
     match" for the Forge app token (read:jira-work does not cover the
     Agile API). sprint-health rewritten JQL-only: field lookup for the
     Sprint custom field + `sprint in openSprints()` via
     `/rest/api/3/search/jql`, grouped by active sprint. Agile client
     methods deleted. Tests rewritten + one new closed-sprint test.
- **Deploy 2.1.0:** tests 21/21 pass; deployed 7 Dec evening.
- **Seeding (step 7) DONE 7 Dec 17:4x:** fresh token "BlockerRadar-seed"
  (expires 14 Dec 2026) created via Mac browser (step-up code relayed by
  the user); the old 82-char token copy was incomplete and 401'd. Seeded
  via the API token: BR project (Scrum, board 211), 4 issues BR-1..BR-4
  (all assigned to Rock Macro), chain BR-3 blocks BR-2 blocks BR-1,
  sprint 5207 "BR Sprint 1" ACTIVE (14 days) with all 4 issues. Verified
  via API (links + sprint state). Token temp file and seed scripts
  deleted right after. Sprint start needed `name` in the PUT body
  (400 "Sprint name is required" without it).
- **Re-test 7 Dec 17:50–17:54 (Mac browser, Rovo Chat): ALL 4 ACTIONS
  PASS.** find-stalled-issues correct ("no stalled issues in BR", fresh
  data); blocker-chain traced BR-1 → BR-2 → BR-3, root BR-3 holding up 2;
  sprint-health reported BR Sprint 1, 0% (0/4), Dec 7–Dec 21; nudge
  posted a real comment on BR-1, verified in Jira. **Kill condition
  CLEARED:** the agent is live in the provisioned site with
  find-stalled-issues + blocker-chain working on real data — the line
  continues past 10 Dec.
- **Cosmetic defect found in the re-test:** the posted nudge comment
  contained a literal "[object Object]" after "this issue needs an
  update." — Rovo delivered the `context` input as a structured object
  and `String()` on it produced that text. Fixed in
  `src/actions/nudge-owner.js` (`asText()` helper: prefers .text/.value/
  .description, otherwise drops the value; also guards
  `buildNudgeComment` directly). 2 new unit tests; suite now 23/23.
- **Forge CLI vanished mid-session (VM replacement wiped the global
  install outside ~):** reinstalled as a project devDependency
  (`npm install --save-dev @forge/cli@16.1.0`, `./node_modules/.bin/forge`)
  so it survives replacements. Login credentials survived (keychain is
  file-backed in home); `developer-spaces list` still works. **Deploy
  2.2.0 (nudge fix) DONE 7 Dec evening** with the XDG override.
- **Nudge-fix live verification 7 Dec 17:57–18:02 (Mac browser): PASS.**
  Comment on BR-2 is clean — no "[object Object]", @Rock Macro renders
  as a proper blue mention chip with avatar. (The in-chat draft preview
  shows "@[assignee]" as a placeholder, but the posted comment resolves
  it correctly — cosmetic only, no action.)
- **Step 8 hardening 7 Dec 18:03–18:11 (Mac browser): ALL GRACEFUL.**
  New FRESH project (Scrum template, 2 plain unassigned issues FRESH-1/2,
  no links, no due dates; its template sprint is unstarted and empty):
  (a) stalled in FRESH → "No stalled issues"; (b) root blocker of
  FRESH-1 → "not blocked by any unresolved issues"; (c) sprint health
  for FRESH → "No active sprint was found"; (d) nudge on unassigned
  FRESH-1 → comment posted correctly ("currently unassigned, so nobody
  is being notified"). No errors, no invented keys, no hardcoded BR keys.
  One flaw: the agent's pre-confirmation DRAFT said "Hi @assignee"
  (presumed an assignee) — the posted comment itself was correct.
  Fixed by a prompt sentence (never invent an assignee name in the
  preview); redeployed to development as 2.3.0. The fix will be verified
  in the demo-video take (the nudge preview is on screen there).
- **Step 9 sharing — DONE 7 Dec 18:13–18:16 (Mac browser):** Distribution
  is now "Sharing with anyone". Installation link (Jira):
  https://developer.atlassian.com/console/install/9275c12a-1f5b-48aa-8389-b6b6b4d4cfe6?signature=AYABeMu8HVtOtjG8PRln%2B%2FBYZLwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBjWs1tjkX1clRNdyTTm%2B7fQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDH2SWD%2BS7yfLs1zyIQIBEIA7OWAy2Nd8YgAyazyeXr3WqbSsJUdbb%2BU7Coxb%2B3JRcRI%2F9aGO67pbacfVNtbY910hvffyVXin0vMBkl8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFrd%2FZEeXr9YRqkv5g3utsZAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMwIIKHqZszJozkNoaAgEQgDuHGbo%2BzLpYjfmwv9kHd9Ip4vefs%2FcdONPMmTn67ndAIV8PzItM%2FwGt9Z%2FHNc93x59qej9amUrnvJok%2BgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARu7RaPTjY7nvvD8GMlCn6MAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzC7ba8Taak57cJ190CARCAO5dOoSL5awE%2FE6EzetaB0tD5qstnPQOLFlcIt951pzZ9fhpJcgcI5N15E3s0PWHcpxeYqSg8jdU5Q%2BH2AgAAAAAMAAAQAAAAAAAAAAAAAAAAAHq%2FeCollWwFh4olsGRosWf%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJwnSL1Twkc4047L2ZsREi7cSgpdW8rrBHj9j65NxMpsyNgNk8Zg2Fk6OqhMPrWho38CHJhuaTapXPaR6QqL6ZW9iI%3D&product=jira
  (also in README.md). No Marketplace listing, no licence added.
- **Step 9 DONE:** production proven to install from the link and work
  (swap test 18:19–18:27); dev 2.3.0 reinstalled and re-verified
  18:28–18:31 (Connected apps + Rovo root-blocker answer BR-3 correct).
  Sharing enabled, installation link in README + STATUS.
- **Nudge re-take DONE 7 Dec 18:44–18:48:** preview accepted and
  confirmed; comment posted on BR-1 @-mentioning Rock Macro, no
  "[object Object]". All video material is captured.
- **Video FIXED and VERIFIED 7 Dec 18:54:** re-rendered (115.0 s,
  1,174,627 bytes); both fixed frames clean ("PLAT-31 Marketing…",
  "BR-3 Gateway…"). Committed to the repo (e8f1784: render script +
  mp4 + manifest 2.4.0). **YouTube upload DONE 7 Dec 18:54–18:56:**
  PUBLIC video https://www.youtube.com/watch?v=L2ZwGLZNYo8 (1:56),
  verified playable logged-out via oEmbed (author Rock Macro).
- **Step 11 Devpost submission — SUBMITTED 7 Dec 19:06 (Mac browser):**
  banner "Project submitted! Continue to edit your project until the
  hackathon deadline: December 22, 2026 at 03:00pm EST." Public page
  https://devpost.com/software/blockerradar-c2fdqv — independently
  verified via a fresh page read (video embedded, full description,
  repo link, "Published: 2026-12-07"). Solo entry, category Apps for
  Software Teams, bonus Best Agents. Editable until the deadline.
  Settlement: judging 5 Jan–3 Feb 2027, winners ~15 Feb 2027; if not
  among the 33 cash places, the line closes at $0.
- **Production redeploy of the 2.4.0 prompt — STILL PENDING (attempted
  7 Dec ~19:15, BLOCKED):** judges installing from the link currently
  get production **2.0.0** (older nudge-preview prompt, quotes invented
  comment wording); the video shows **2.4.0** behaviour. A background
  run tried `forge deploy --environment production` and it failed with
  "Server error: undefined" — the GraphQL POST to api.atlassian.com is
  denied in that session by an egress policy
  (`hitl_domain_allow_atlassian_com`, "proactivity_read_only_preparation").
  Verified NOT an auth problem: CLI credentials intact in
  ~/.local/share/Atlassian/Forge/credentials.json (192-char token,
  expires 14 Dec), network to api.atlassian.com reachable (GET 400 as
  expected). **Run the deploy from the main session**, where deploys
  2.0.0–2.4.0 all succeeded. After deploying, re-check the production
  version and that the existing installation link still installs the
  updated build (swap test if needed, restore dev afterward).
- **Proactive check 7 Dec ~16:50 (no message sent — the approval widget
  from 16:40 is still in front of the user, only minutes old):** site
  reachable again (200 in ~1.1 s); Forge CLI local commands work, but
  Forge API calls (`forge logs`, `forge developer-spaces list`) both
  returned "Server error: undefined" in this session — inconclusive,
  re-check from the main session before treating it as an auth/CLI
  problem. Note: the 16:04 "不用等我确认" rule does NOT by itself
  unblock seeding — no Atlassian API token is stored anywhere (a fresh
  one needs the user in the Mac browser + an emailed code), and the
  Rovo re-test needs the Mac browser too. The user's tap on the pending
  widget is still the trigger; once tapped, the token step comes first.

## Manifest verification — doc pages used

The manifest was written against Atlassian's official developer docs,
fetched 6 Dec 2026 (not from memory):

1. **Rovo Agent module** —
   https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/
   (`rovo:agent` properties: key/name ≤30 chars/prompt mandatory,
   conversationStarters, actions, followUpPrompt.)
2. **Action module** —
   https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/
   (**the module key in the manifest is `action`, not `rovo:action`** —
   confirmed here and in the tutorial below. Properties: key, name,
   function, actionVerb ∈ GET/CREATE/UPDATE/DELETE/TRIGGER, description,
   inputs{title,type,required,description}; function payload/context
   contract; return string or JSON.)
3. **Manifest overview** —
   https://developer.atlassian.com/platform/forge/manifest-reference/
   (required top-level `app`/`modules`/`permissions`; `app.runtime.name`
   values — `nodejs24.x` recommended.)
4. **Tutorial: Build a Jira issue analyst Rovo Agent** —
   https://developer.atlassian.com/platform/forge/build-a-jira-issue-analyst-rovo-agent
   (complete working manifest with `rovo:agent` + `action` + `function` +
   `read:jira-work` scope — the structural template this manifest follows.)

### Known platform risk to watch in Phase 2

Community reports (developer community thread on Rovo action invocation,
Forge ticket **FRGE-1601**) say actions with actionVerb other than `GET`
have been unreliable to invoke from Rovo Chat in some apps. `nudge-owner`
is semantically a CREATE and is declared as such; **on Day 1 of Phase 2,
test the nudge invocation early** — if Rovo won't invoke it, that is a
platform bug to work around (e.g. re-test after redeploy), not a manifest
error: the manifest follows the official schema.

## Remaining Phase-2 steps (exact, in order)

From `PROJECT_PLAN.md` Days 0–5; nothing here was started in Phase 1.

1. **API token (needs the user, secure flow):** user creates an Atlassian
   API token in the existing Atlassian account (lovelife7818@gmail.com);
   store it ONLY via the secure connector/vault. Never print it.
   **UPDATE 7 Dec 2026 — the secure-flow plan does NOT work for this
   token:** Atlassian API tokens authenticate as email+token Basic auth,
   and `credentials.request_api_access` declined the provider as "not an
   API credential" (website authentication). The vault cannot feed the
   token to the Forge CLI login. `forge login --read-token` (stdin) or
   `FORGE_EMAIL`/`FORGE_API_TOKEN` env vars (verified in the official
   CLI docs 7 Dec) needs the token value at the login prompt. The token
   step is still the only Phase-2 blocker; awaiting the user's decision
   on how to get the token to the login step, or park the line.
2. **Forge CLI:** `npm install -g @forge/cli`, then `forge login` with the
   token (email + token).
3. **Register the app:** in `project/`, run `forge register` — it replaces
   the placeholder `app.id` in `manifest.yml` with the real ARI. Commit
   that change.
4. **Provision the site:** `forge site provision` → the free 90-day demo
   site with Jira + Rovo Enterprise + seeded data. Do NOT use a free Cloud
   Developer Bundle site (no Rovo — see SETUP_BRIEF.md). If provisioning
   fails twice on different days, the plan's secondary stop rule triggers
   (treat as kill).
5. **Deploy + install:** `forge deploy`, then
   `forge install --demo-site`.
6. **Enable the agent:** in the provisioned site, open Rovo Chat →
   Browse Agents → enable **BlockerRadar**. Smoke-test the four demo
   questions end-to-end; **test the `nudge-owner` CREATE invocation
   explicitly** (FRGE-1601 risk above).
7. **Seed extra test data** via the Jira REST API (a project with a
   realistic blocker web + stale tickets) and re-run the four actions
   against live data; tune the agent prompt if routing is off.
8. **Fresh-site hardening:** install on a second, fresh Jira site with
   different project keys; verify graceful behaviour with no blockers, no
   active sprint, no stale issues.
9. **Production + sharing:** `forge deploy --environment production`,
   enable sharing in the developer console, generate the judges'
   installation link, verify a clean install from the link. (Keep any
   Marketplace-listing experiment on a separate app copy — see the
   installation-link trap in SETUP_BRIEF.md.)
10. **Demo video:** <5 min, public YouTube ("Rock Macro" channel),
    captioned screen recording, no narration: the three questions + the
    nudge-owner confirmation card, end-to-end.
11. **Devpost submission:** description, technology-requirement
    explanation, judge installation instructions; category = Apps for
    Software Teams; bonus = Best Agents. **Target: 20 Dec 2026** (hard
    deadline 22 Dec 2026 12:00 PT = 23 Dec 04:00 CST).

## Kill condition (from PROJECT_PLAN.md)

**If, by the end of 10 December 2026 (China time), BlockerRadar's agent is
not running in the provisioned Atlassian Cloud demo site — enabled in Rovo
Chat and answering with at least the find-stalled-issues and blocker-chain
actions working against real site data — the Codegeist line is abandoned**
and the remaining days go back to the Twilio line.

Secondary stop rule: if `forge site provision` cannot produce a
Rovo-enabled site after two attempts on different days, treat that as the
kill condition triggering early.

Settlement date: winners announced ~15 Feb 2027; if BlockerRadar is not
among the 33 cash places, the line closes at $0.

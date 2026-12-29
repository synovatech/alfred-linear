# CLAUDE.md — Alfred Linear Workflow

## What this is

An Alfred 5 workflow that searches, views, and creates Linear issues. A single esbuild bundle (`workflow-folder/js/main.js`) is called by Alfred's nodes. OAuth 2.0 PKCE, no client secret. Tests mock the SDK entirely — no real network calls in `npm test`.

## Commands

```bash
make setup        # npm ci: makes a fresh checkout or worktree ready (idempotent, no prompts)
make check        # the baseline checks: npm run typecheck, then npm test
npm run build     # compile TS + copy workflow/info.plist + workflow/icon.png → workflow-folder/ (main checkout) or dist/workflow/ (worktree)
npm test          # vitest, all SDK calls mocked
npm run sync      # pull Alfred UI edits back: workflow-folder/{info.plist,icon.png} → workflow/
npm run typecheck # tsc --noEmit
```

The baseline checks are `make check`. There's no lint step and no env file; tests need no network or running services. CI (`.github/workflows/ci.yml`) runs `make setup`, `make check` and `npm run build` on every PR. Its last job, `CI`, passes only when every other job did; it's the required check (with `Review Gate`) once the org ruleset adds it (KIN-932). Add any new job to `CI`'s `needs:`. Autoapprove won't approve a PR unless CI is green.

**Worktrees and the live workflow.** `workflow-folder` is a tracked symlink to the installed Alfred workflow, so it points at the same live folder from every checkout. `npm run build` only installs into it from the main checkout; in a linked worktree (or anywhere the symlink target is missing, such as CI) it builds into `dist/workflow/` instead. Never run `npm run sync` from a worktree: it copies the live workflow's files over the branch's `workflow/`.

## Linear
- Project: Alfred Linear — https://linear.app/synovatech/project/alfred-linear-9e8ed2cbcc32
- Product Owner: Adam Horner (adamhorner)
- Product Builder: Adam Horner (adamhorner)
- Product Architect: Adam Horner (adamhorner)

## Repository layout

```
src/
  index.ts          entry point — arg parsing, auth check, dispatch
  auth.ts           OAuth PKCE, token storage, refresh
  linear.ts         getClient() with auto-refresh
  alfred.ts         Alfred JSON output helpers
  activity.ts       Activity section for --detail (history + comments, merged)
  config.ts         LINEAR_CLIENT_ID, OAUTH_CALLBACK_PORT, scopes
  commands/
    search.ts       → AlfredItem[]   (stdout: Alfred JSON via alfredOutput)
    detail.ts       → Markdown str   (stdout: plain text to Text View; ends with the Activity section)
    create.ts       → URL str        (stdout: plain URL to Open URL node)
workflow/           Tracked source-of-truth copies of Alfred assets
  info.plist
  icon.png
workflow-folder/    Symlink → Alfred.alfredpreferences/workflows/user.workflow.…
  js/main.js        Built bundle (git-ignored)
  auth.json         OAuth tokens (git-ignored, mode 0600)
```

## Output format rules — do not mix these up

| Command path | stdout content | Consumer |
|---|---|---|
| Script Filter (no flag) | `alfredOutput(items)` — Alfred JSON | Alfred Script Filter |
| `--detail` | plain Markdown string | Alfred Text View |
| `--create` | plain URL string | Alfred Open URL node |
| `--auth` | nothing (process exits) | Alfred waits for exit |

Issue result items also carry modifier actions, routed by Script Filter connections in `info.plist`: **⌘↩** opens the issue URL (`{var:url}`), **⌥↩** copies the issue's `branchName` to the clipboard (item `mods.alt.arg` → Copy to Clipboard output node). An item-level `mods` entry only works if there's a matching modifier connection, so add both together.

The `--detail` Markdown ends with a `## Activity` section (`src/activity.ts`): the created line, history events and comments merged oldest first. It is fail-soft: a failed fetch shows `_Activity unavailable_`, and a broken history entry is skipped.

Errors in `--detail` must be plain text (shown in Text View). Errors in `--create` have no good outlet — they surface as a garbled URL attempt. The Script Filter catch-all uses `alfredOutput`.

## Search syntax & smart options

Default search is **active-only**: it applies `ACTIVE_STATE_FILTER` (`src/smartOptions.ts`), a filter on the meta-state `state.type` — `in: ['triage','backlog','unstarted','started']` (see `ACTIVE_STATE_TYPES`). This excludes `completed`, `canceled`, and `duplicate`. A positive `in` list is deliberate: `type` is a fixed enum, and a negative filter would wrongly let `duplicate` through.

**Exact ticket codes bypass the default.** A term that is exactly `TEAM-123` (`IDENTIFIER_TERM` in `src/query.ts`) parses to `mode: 'identifier'` and is resolved by `findByIdentifier` (`commands/search.ts`) via a direct `client.issues({ number, team.key })` lookup with **no** active-only default — so `lin KIN-206` finds a completed ticket. The team key is uppercased, so `kin-206` works. Explicitly-requested filters *do* still apply (`lookupFilter` = `assembleFilter(mods, false)`), so `:mine KIN-206` returns nothing if it isn't yours; a contradictory `:team ENG KIN-206` falls back to plain search. If the direct lookup misses (typo'd/non-existent code), it falls through to an ordinary full-text `searchIssues` on the same term.

A `:`-prefixed **smart-option** namespace composes filters. Options chain left-to-right before the free-text term; all combine with AND.

| Option | Kind | Filter |
|---|---|---|
| `:all` | flag | clears the state filter (every state) |
| `:done` | flag | `state.type eq completed` |
| `:mine` | flag | `assignee.isMe eq true` |
| `:team <KEY>` | arg | `team.key eq KEY` — arg autocompleted from live teams |
| `:project "<Name>"` | arg | `project.name eq Name` — arg autocompleted from live projects, scoped to a `:team` chosen earlier |
| `:priority <Level>` | arg | `priority eq N` — static picker (Urgent/High/Medium/Low/None → 1/2/3/4/0) |
| `:due <DATE\|keyword>` | arg | `dueDate` — parsed in `src/dueDate.ts` (uses `date-fns`) |

State options (`:all`, `:done`, default) are one dimension — last in the chain wins. Adding an option = one entry in `SMART_OPTIONS`; a new async arg source also needs a fetcher in `commands/lookups.ts` and an item builder in `alfred.ts`.

**`:due` grammar** (`src/dueDate.ts`): explicit dates `yyyy-mm-dd` / `dd-mm-yyyy` / `dd-mm-yy` (day-first, `20yy`) / `yyyymmdd` (`-` or `/`), normalized to `YYYY-MM-DD` and round-trip validated. Operators glue to the date: `<DATE`→`dueDate.lt`, `>DATE`→`dueDate.gt` (exclusive), bare→`eq`. Keywords (hyphenated single tokens, week starts Monday): `today`/`yesterday`/`tomorrow`, `this|last|next-week`, `this|last|next-month`, `overdue` (`lt today`), `soon` (next 7 days), `no-due`/`has-due` (`null`). `parseDue(value, now?)` returns a filter fragment or `null`; `now` is injectable for deterministic tests. A completed unparseable value → `{ mode:'error' }` → a `valid:false` item; the arg picker also shows a persistent format-hint item.

**Trailing space is the "token complete" signal** (standard Alfred multi-arg pattern). Token abbreviations resolve by **unique prefix** (`:proj`→project; `:p`/`:pr` are ambiguous with priority→picker). Behaviour:
- `:` / `:pro` (no trailing space) → option picker (`valid:false` items whose `autocomplete` rebuilds the whole chain + `:token `).
- `:team ` / `:team EN` → team suggestions; `:team ENG :proj ` → ENG-scoped project suggestions.
- `:priority ` → the five static levels.
- `:mine ` / `:team ENG ` (filters, **no free-text term**) → **list mode**: `client.issues({filter, orderBy: UpdatedAt})` (browse), not full-text search.
- `<filters> <term>` → `searchIssues(term, filter)`.

Split across `src/query.ts` (pure tokenizer + `parseQuery` + `assembleFilter`), `src/smartOptions.ts` (registry), `src/commands/lookups.ts` (team/project fetch), `src/dueDate.ts` (date parsing). All handled inside the Script Filter (main.js) — no `info.plist` routing (suggestion items are `valid:false`; only Tab-complete, never Enter).

## Alfred workflow wiring (info.plist)

The Conditional uses `matchmode: 6` (ICU regex) with patterns `^setup::` and `^create::`. Else branch routes to detail.

Run Script nodes use `$alfred_preferences/workflows/$alfred_workflow_uid` for the DIR — **not** `${BASH_SOURCE[0]}`, which resolves to Alfred's script cache and not the workflow folder.

Run Script nodes pass the incoming arg as `$1` (`scriptargtype: 1`). Do not use `{query}` substitution in script text — it is not reliably substituted when scripts run from the cache directory.

After editing `info.plist` programmatically, Alfred needs to reload. Close and re-open Alfred Preferences, or click away from the workflow and back.

## Build direction vs sync direction

`npm run build` copies **workflow/ → workflow-folder/** (repo is source of truth; `dist/workflow/` from a worktree, see Commands).  
`npm run sync` copies **workflow-folder/ → workflow/** (captures Alfred UI edits for committing).

If you have unsaved Alfred UI changes, run `npm run sync` **before** `npm run build`, or the build will overwrite them.

## Linear SDK notes

- `client.issue(uuid)` takes the internal UUID, not the `TEAM-123` identifier.
- `client.issues({ filter: { number: { eq: n }, team: { key: { eq: key } } } })` is the correct way to look up by identifier.
- `client.issueSearch()` is deprecated — do not use it.
- `issue.state`, `issue.assignee`, `issue.team` are lazy Promise properties (plain property access).
- `issue.attachments()`, `issue.children()` are methods returning `{ nodes: [...] }`.
- The installed version is pinned at `^86.0.0`.

## Testing conventions

All tests mock `../../src/linear` with `{ getClient: vi.fn() }`. The mock client needs all methods used by the command under test (`issues`, `attachments`, `children`, etc.). `makeMockIssue()` in `detail.test.ts` is the reference for what shape the SDK returns; it also needs `history` and `comments` (connections with `pageInfo`), `creator`, `project`, and a `team` with `key`. `vitest.config.mts` sets `TZ=UTC` so Activity timestamps are deterministic.

---

## Outstanding ideas (not yet implemented)

These were either listed in the original design spec as future phases, or surfaced during development and deferred.

### Actions on existing issues
- Move an issue through statuses (e.g. `→ In Progress`, `→ Done`) as an action on a search result
- Assign an issue to a team member
- Set or change priority
- Add issue to the current cycle
- Copy issue URL to clipboard as an alternate `↩` action (⌥↩ is taken by copy-branch-name; ⌘↩ opens the URL)
- Add a comment to an issue

### Richer search and navigation
- ~~Filter search by team, project, assignee, status, or label~~ **Done** (except label): `:all`/`:done` (status), `:mine` (assignee), `:team KEY`, `:project "Name"`, `:priority Level`, composable, with live autocomplete. Add more via the `SMART_OPTIONS` registry — a new flag is one entry; a new async arg source also needs a `commands/lookups.ts` fetcher + `alfred.ts` item builder. `:label` is the obvious next one. `:due` (due-date filtering with explicit dates + relative keywords) is also **done** — see `src/dueDate.ts`.
- Search for projects and display their issues
- Browse by team → project → issues
- List views / custom views and browse their contents
- List and navigate to cycles

### Creation enhancements
- Set priority when creating (`+TCP!2 title` or similar)
- Set assignee when creating
- Set project when creating
- Create a project

### Alfred workflow configuration
- User-configurable default team (`userconfigurationconfig` in `info.plist`) so `+` alone defaults to that team
- User-configurable default assignee (e.g. self)

### Infrastructure
- `npm run package` — zip `workflow-folder/` into `alfred-linearis.alfredworkflow` for one-click install without needing the repo
- Paginate search results (currently returns the first page from the SDK with no "load more")
- Show issue labels in search subtitles (detail view **done**: `* **Labels:**` after Assignee with one nested bullet per label, like Attachments; grouped labels as `Group: Name`, sorted, omitted when empty)
- Display priority indicator in search results and detail view

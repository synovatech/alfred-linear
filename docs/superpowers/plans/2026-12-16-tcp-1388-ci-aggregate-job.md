---
linear: TCP-1388
---

# TCP-1388: `CI` aggregate job Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** End `.github/workflows/ci.yml` with a job named `CI` that passes only when every other job succeeded.

**Architecture:** Rename the main job's id `ci` → `checks`; append an aggregate job (id `ci`, name `CI`, `if: always()`, `needs: [checks]`) whose one step evaluates `needs.*.result` and exits non-zero unless all are `success`. Update the header comment and the matching sentence in `CLAUDE.md`.

**Tech Stack:** GitHub Actions YAML; `actionlint` (on PATH, with `shellcheck`) for validation.

**Spec:** `docs/superpowers/specs/2026-12-16-tcp-1388-ci-aggregate-job-design.md`

## Global Constraints

- The main job keeps its `name: Typecheck, test, build`, `timeout-minutes: 10` and every step unchanged.
- No `paths:` / `paths-ignore:` on the workflow triggers.
- Exactly one job named `CI`; no third-party action in it.
- `make check` stays green.

## Review Focus

- A needed job that is `skipped` (e.g. a future `if:` on it) → `CI` must fail, not pass. Covered by the Step 3 expression and the Step 1 shell check.
- A cancelled run (e.g. superseded push) → `CI` must fail. Same coverage.
- A future job added to the file but not to `needs:` → silently unchecked. Covered by the header/aggregate comment telling editors to add it.

---

### Task 1: Rename the main job and add the `CI` aggregate

**Files:**
- Modify: `.github/workflows/ci.yml`
- Modify: `CLAUDE.md:18` (the "It isn't a required check" sentence)

**Interfaces:** none (single task).

- [x] **Step 1: Write the failing check**

Run, from the worktree root:

```bash
actionlint .github/workflows/ci.yml && \
grep -Eq '^  checks:$' .github/workflows/ci.yml && \
grep -Eq '^    name: CI$' .github/workflows/ci.yml && \
[ "$(grep -c '^    name: CI$' .github/workflows/ci.yml)" = 1 ] && \
! grep -Ev '^[[:space:]]*#' .github/workflows/ci.yml | grep -Eq 'paths(-ignore)?:' && \
! grep -q "isn't a required check\|Not a required check" .github/workflows/ci.yml CLAUDE.md && echo PASS
```

Expected now: no `PASS` (fails at the `checks:` grep).

- [x] **Step 2: Edit `ci.yml`**

1. Job id `ci:` → `checks:` (nothing else in that job).
2. Append, after the `checks` job (blank line between):

```yaml
  # Required check (with Review Gate) once KIN-932's org ruleset change lands.
  # Keep this job last, and add every other job in this file to `needs`.
  ci:
    name: CI
    if: always()
    needs: [checks]
    runs-on: ubuntu-latest
    steps:
      - run: '[ "${{ !contains(needs.*.result, ''failure'') && !contains(needs.*.result, ''cancelled'') && !contains(needs.*.result, ''skipped'') }}" = true ]'
```

3. Replace the two-line header comment with:

```yaml
# The `CI` job (last) is a required check, with Review Gate, in the org ruleset
# (KIN-932): it fails unless every other job succeeded. Never add a `paths:`
# filter, or the required check won't report on some PRs. Autoapprove also
# won't approve a PR unless CI is green after the last push.
```

- [x] **Step 3: Edit `CLAUDE.md`**

In the Commands paragraph, replace `It isn't a required check, but Autoapprove won't approve a PR unless it's green.` with:
`Its last job, \`CI\`, passes only when every other job did; it's the required check (with \`Review Gate\`) once the org ruleset adds it (KIN-932). Add any new job to \`CI\`'s \`needs:\`. Autoapprove won't approve a PR unless CI is green.`

- [x] **Step 4: Run the check and the shell truth test**

Run the Step 1 command. Expected: `PASS`.

Then: `[ "true" = true ] && echo ok-pass; [ "false" = true ] || echo ok-fail` → prints `ok-pass` and `ok-fail` (the step's shell test after Actions substitutes the expression).

Then `make check < /dev/null` → all tests pass.

- [x] **Step 5: Commit**

```bash
git add .github/workflows/ci.yml CLAUDE.md
git commit -m "ci: end ci.yml with a CI job that passes only when every other job passed [TCP-1388]"
```

(with the run's `Co-authored-by:` trailer).
